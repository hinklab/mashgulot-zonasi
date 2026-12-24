import { DurableObject } from 'cloudflare:workers';

/** TEAM - jangda bir jamoaga sig'adigan odam, MUTE - o'yin paytida shuncha jim turgan soket uzilgan hisoblanadi */
const TEAM = 4, KEEP = 10 * 60e3, BIG = 8192, RATE = 60, MUTE = 10e3, VER = '3';
const clean = (s) => [...String(s || '').replace(/[\p{C}<>]/gu, '').trim()].slice(0, 14).join('') || 'O\u2018yinchi';
const size = (x) => (/^[1-4]$/.test(x) ? +x : 1);

export default {
  async fetch(req, env) {
    const u = new URL(req.url), path = u.pathname, m = /^\/ws\/(\d{5}|m[0-9a-f]{20})$/.exec(path), find = path === '/find';
    if (!m && !find) return new Response('Mashg\u2018ulot Zonasi serveri ishlayapti', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket kerak', { status: 426 });
    if (!env.ORIGINS.split(',').includes(req.headers.get('Origin'))) return new Response('Ruxsat yo\u2018q', { status: 403 });
    if (find) { const n = size(u.searchParams.get('n')); return env.QUEUE.get(env.QUEUE.idFromName(n > 1 ? 'duel' + n : 'duel')).fetch(req); }
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};

/**
 * Raqib topish navbati: 1x1, 2x2, 3x3 va 4x4 uchun alohida. Kerakli odam yig'ilishi bilan ularga maxfiy xona nomi beriladi va ulanish yopiladi.
 * Aloqasi jim uzilgan odam navbatda qolib ketmasin: 15 soniya so'rov yubormagan kutuvchi hisobga olinmaydi.
 */
export class Queue extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q')); }
  async fetch(req) {
    const q = new URL(req.url).searchParams, n = size(q.get('n')), pid = String(q.get('pid') || '').slice(0, 40), now = Date.now(), { 0: client, 1: ws } = new WebSocketPair(); this.ctx.acceptWebSocket(ws);
    const code = 'm' + n + crypto.randomUUID().replace(/-/g, '').slice(0, 19), res = new Response(null, { status: 101, webSocket: client }); if (!pid) { ws.close(4000, 'bad'); return res; }
    if (q.get('v') !== VER) { ws.send(JSON.stringify({ c: 'match', code })); ws.close(1000, 'match'); return res; }        // eski sahifa: xona unga "sahifani yangilang" deb javob beradi
    for (const [w, a] of this.list()) if (a.pid === pid || now - Math.max(a.at, +(this.ctx.getWebSocketAutoResponseTimestamp(w) || 0)) > 15e3) { w.serializeAttachment(null); w.send('{"c":"dup"}'); w.close(4001, 'eski'); }
    ws.serializeAttachment({ pid, at: now, of: n * 2 }); const L = this.list(); if (L.length >= n * 2) for (const [w] of L.splice(0, n * 2)) { w.serializeAttachment(null); w.send(JSON.stringify({ c: 'match', code })); w.close(1000, 'match'); }
    this.tell(L); return res;
  }
  /** Kutayotganlar, kelgan tartibida */
  list() { return this.ctx.getWebSockets().filter((w) => w.readyState === 1).map((w) => [w, w.deserializeAttachment()]).filter((x) => x[1]).sort((a, b) => a[1].at - b[1].at); }
  /** Hammaga nechta odam yig'ilganini aytadi */
  tell(L) { for (const [w, a] of L) try { w.send(JSON.stringify({ c: 'wait', n: L.length, of: a.of })); } catch { /* soket yopilgan */ } }
  webSocketMessage() { /* navbatda faqat 'p' yuboriladi, unga avtomatik javob bor */ }
  webSocketClose(ws) { const a = ws.deserializeAttachment(); ws.serializeAttachment(null); try { ws.close(1000); } catch { /* allaqachon yopilgan */ } if (a) this.tell(this.list()); }
}

/**
 * Bitta xona. Boshqaruv xabarlari JSON obyekt ({c: ...}), o'yin xabarlari esa massiv: ular ochib o'qilmaydi, faqat yuboruvchi raqami qo'shib uzatiladi.
 * Xona egasi (owner) - uni ochgan odam; host - robotlarni hisoblayotgan qurilma. O'yin paytida host uzilsa yoki oynasini yopsa, boshqasiga o'tadi.
 * Turi (mode): coop - 4 kishigacha, ega boshlaydi; duel - ikki jamoa, har birida 1 dan 4 kishigacha, hamma tayyor bo'lsa server boshlaydi.
 * 'm' bilan boshlangan nom - navbatdan kelganlar xonasi: keyingi raqam jamoa kattaligi, birinchi jang xona to'lgandagina boshlanadi.
 * known - boshlangan o'yin qatnashchilari ({ s: joy, t: jamoa, n: ism }), uzilganlari ham.
 */
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.rate = new Map(); this.heard = new Map(); this.swept = this.woke = Date.now(); this.r = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q'));        // aloqa tirikligini xonani uyg'otmasdan tekshirish
    ctx.blockConcurrencyWhile(async () => { this.r = (await ctx.storage.get('room')) || null; });
  }
  /** Xonaga sig'adigan odam */
  get max() { return this.r.mode !== 'duel' ? 4 : this.r.size ? this.r.size * 2 : TEAM * 2; }
  save() { return this.ctx.storage.put('room', this.r); }
  /** Ulangan o'yinchilar: [soket, ma'lumot], joy raqami bo'yicha */
  list(skip) { return this.ctx.getWebSockets().filter((w) => w !== skip && w.readyState === 1).map((w) => [w, w.deserializeAttachment()]).filter((x) => x[1]).sort((a, b) => a[1].slot - b[1].slot); }

  async fetch(req) {
    const q = new URL(req.url).searchParams, code = req.url.match(/\/ws\/(\w+)/)[1], quick = code[0] === 'm', pid = String(q.get('pid') || '').slice(0, 40), now = Date.now(), { 0: client, 1: ws } = new WebSocketPair();
    const no = (e) => { ws.accept(); ws.send(JSON.stringify({ c: 'err', e })); ws.close(4000, e); return new Response(null, { status: 101, webSocket: client }); };
    if (!pid) return no('bad'); let live = this.list(); const alive = this.r && (live.length || now - this.r.seen < KEEP);
    if (q.get('new')) { if (alive && this.r.owner !== pid && !quick) return no('busy'); if (!alive) { this.r = { mode: quick || q.get('mode') === 'duel' ? 'duel' : 'coop', size: quick ? size(code[1]) : 0, owner: pid, host: 0, started: false, known: {}, seen: now }; } } else if (!alive) return no('none');
    if (this.r.mode === 'duel' && q.get('v') !== VER) return no('bad'); const old = live.find((x) => x[1].pid === pid)?.[1];
    for (const [w, a] of live) if (a.pid === pid) { w.serializeAttachment(null); this.send(w, { c: 'dup' }); w.close(4001, 'replaced'); } live = live.filter((x) => x[1].pid !== pid);
    if (this.r.started && !(pid in this.r.known)) return no('started'); if (live.length >= this.max) return no('full');
    const k = this.r.started && this.r.known[pid]; let slot = k ? k.s ?? k : 0, t = k?.t ?? old?.t; if (!this.r.started) while (live.some((x) => x[1].slot === slot)) slot++;
    if (t === undefined) t = this.r.mode === 'duel' && live.filter((x) => x[1].t).length < live.filter((x) => !x[1].t).length ? 1 : 0;        // yangi kelgan odam kichikroq jamoaga tushadi
    this.ctx.acceptWebSocket(ws); ws.serializeAttachment({ pid, slot, t, name: clean(q.get('name')), away: false, at: now }); this.r.code = code; await this.sync(); return new Response(null, { status: 101, webSocket: client });
  }

  /** Kim hostligini aniqlaydi va hammaga xona holatini yuboradi */
  async sync(skip, bye) {
    const L = this.list(skip), r = this.r; r.seen = Date.now(); if (!L.length) { r.started = false; return this.save(); }
    const ok = L.filter((x) => !x[1].away), now = L.find((x) => x[1].slot === r.host), own = L.find((x) => x[1].pid === r.owner);
    r.host = r.started ? (now && !now[1].away ? r.host : (ok[0] || L[0])[1].slot) : (own || L[0])[1].slot; await this.save();
    const list = L.map(([, a]) => ({ s: a.slot, n: a.name, a: a.away, r: a.ready, t: a.t || 0 })), all = r.started && r.mode === 'duel' ? Object.values(r.known).filter((x) => x.n) : undefined; for (const [w, a] of L) this.send(w, { c: 'room', mode: r.mode || 'coop', bye, code: r.code, host: r.host, started: r.started, you: a.slot, size: r.size || 0, list, all });
  }
  send(w, m) { try { w.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* soket yopilgan */ } }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > BIG) return; const a = ws.deserializeAttachment(); if (!a) return;
    const sec = Math.floor(Date.now() / 1000), k = this.rate.get(ws); if (!k || k.sec !== sec) this.rate.set(ws, { sec, n: 1 }); else if (++k.n > RATE) return;
    if (msg[0] === '[') { if (!this.r?.started) return; const now = Date.now(); this.heard.set(ws, now); if (now - this.swept > 3000) { this.swept = now; await this.sweep(now); } const m = a.slot + msg; for (const w of this.ctx.getWebSockets()) if (w !== ws && w.readyState === 1) this.send(w, m); return; }
    let m; try { m = JSON.parse(msg); } catch { return; } const host = a.slot === this.r.host;
    if (m.c === 'start' && host && !this.r.started && this.r.mode !== 'duel') await this.begin();
    else if (m.c === 'ready' && this.r.mode === 'duel') { a.ready = !!m.v; ws.serializeAttachment(a); if (!(await this.begin())) await this.sync(); }
    else if (m.c === 'team' && this.r.mode === 'duel' && !this.r.started) { const to = a.t ? 0 : 1; if (this.list().filter((x) => x[1].t === to).length >= TEAM) return; a.t = to; a.ready = false; ws.serializeAttachment(a); await this.sync(); }
    else if (m.c === 'end' && host && this.r.started) { this.r.started = false; await this.sync(); await this.begin(true); }
    else if (m.c === 'away') { a.away = !!m.v; ws.serializeAttachment(a); await this.sync(); }
    else if (m.c === 'bye') { delete this.r.known[a.pid]; if (this.r.owner === a.pid) this.r.owner = this.list(ws)[0]?.[1].pid || a.pid; ws.serializeAttachment(null); ws.close(1000, 'bye'); await this.sync(ws, a.slot); }
  }
  /** Internetsiz qolgan qurilma soketni yopmaydi: o'yin paytida uzoq jim turganini xonadan uzadi (joyi saqlanadi) */
  async sweep(now) {
    const from = Math.max(this.woke, this.r.begun || 0); let bad = false;        // kutish xonasida aloqa siyrak tekshiriladi, shuning uchun sanoq o'yin boshlanishidan yuradi
    for (const [w, a] of this.list()) if (now - Math.max(from, a.at || 0, this.heard.get(w) || 0, +(this.ctx.getWebSocketAutoResponseTimestamp(w) || 0)) > MUTE) { w.serializeAttachment(null); this.heard.delete(w); w.close(4002, 'jim'); bad = true; }
    if (bad) await this.sync();
  }
  /** O'yinni boshlaydi. Jangda ikkala jamoada odam bo'lib, hamma tayyor bo'lishi shart; auto - faqat jang uchun (revansh oldindan bosilgan bo'lsa) */
  async begin(auto) {
    const L = this.list(), r = this.r, duel = r.mode === 'duel'; if (r.started || L.length < 2 || (duel ? !L.every((x) => x[1].ready) || !L.some((x) => x[1].t) || L.every((x) => x[1].t) || (r.size && !r.played && L.length < r.size * 2) : auto)) return false; r.played = true; r.begun = this.swept = Date.now();
    for (const [w, a] of L) if (a.ready) { a.ready = false; w.serializeAttachment(a); } r.started = true; r.known = Object.fromEntries(L.map((x) => [x[1].pid, { s: x[1].slot, t: x[1].t || 0, n: x[1].name }])); await this.sync(); return true;
  }
  async webSocketClose(ws, code) { this.rate.delete(ws); this.heard.delete(ws); try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* allaqachon yopilgan */ } if (ws.deserializeAttachment()) await this.sync(ws); }
  async webSocketError(ws) { await this.webSocketClose(ws); }
}
