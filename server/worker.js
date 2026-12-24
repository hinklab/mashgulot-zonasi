import { DurableObject } from 'cloudflare:workers';

const MAX = { coop: 4, duel: 2 }, KEEP = 10 * 60e3, BIG = 8192, RATE = 60;
const clean = (s) => [...String(s || '').replace(/[\p{C}<>]/gu, '').trim()].slice(0, 14).join('') || 'O\u2018yinchi';

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname, m = /^\/ws\/(\d{5}|m[0-9a-f]{20})$/.exec(path), find = path === '/find';
    if (!m && !find) return new Response('Mashg\u2018ulot Zonasi serveri ishlayapti', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket kerak', { status: 426 });
    if (!env.ORIGINS.split(',').includes(req.headers.get('Origin'))) return new Response('Ruxsat yo\u2018q', { status: 403 });
    if (find) return env.QUEUE.get(env.QUEUE.idFromName('duel')).fetch(req);
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};

/**
 * 1x1 raqib topish navbati. Ikki kishi yig'ilishi bilan ularga maxfiy xona nomi beriladi va ulanish yopiladi.
 * Aloqasi jim uzilgan odam navbatda qolib ketmasin: 15 soniya so'rov yubormagan kutuvchi hisobga olinmaydi.
 */
export class Queue extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q')); }
  async fetch(req) {
    const pid = String(new URL(req.url).searchParams.get('pid') || '').slice(0, 40), now = Date.now(), { 0: client, 1: ws } = new WebSocketPair(); this.ctx.acceptWebSocket(ws);
    let foe = null; for (const w of this.ctx.getWebSockets()) {
      const a = w !== ws && w.readyState === 1 && w.deserializeAttachment(); if (!a) continue;
      if (a.pid === pid || now - Math.max(a.at, +(this.ctx.getWebSocketAutoResponseTimestamp(w) || 0)) > 15e3) { w.serializeAttachment(null); w.send('{"c":"dup"}'); w.close(4001, 'eski'); } else if (!foe || a.at < foe.deserializeAttachment().at) foe = w;
    }
    if (!pid) ws.close(4000, 'bad'); else if (foe) { const m = JSON.stringify({ c: 'match', code: 'm' + crypto.randomUUID().replace(/-/g, '').slice(0, 20) }); for (const w of [foe, ws]) { w.serializeAttachment(null); w.send(m); w.close(1000, 'match'); } }
    else { ws.serializeAttachment({ pid, at: now }); ws.send('{"c":"wait"}'); }
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage() { /* navbatda faqat 'p' yuboriladi, unga avtomatik javob bor */ }
  webSocketClose(ws) { try { ws.close(1000); } catch { /* allaqachon yopilgan */ } }
}

/**
 * Bitta xona. Boshqaruv xabarlari JSON obyekt ({c: ...}), o'yin xabarlari esa massiv: ular ochib o'qilmaydi, faqat yuboruvchi raqami qo'shib uzatiladi.
 * Xona egasi (owner) - uni ochgan odam; host - robotlarni hisoblayotgan qurilma. O'yin paytida host uzilsa yoki oynasini yopsa, boshqasiga o'tadi.
 * Turi (mode): coop - 4 kishigacha, ega boshlaydi; duel - 2 kishi, ikkalasi tayyor bo'lsa server boshlaydi. 'm' bilan boshlangan nom - navbatdan kelganlar xonasi.
 */
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.rate = new Map(); this.r = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q'));        // aloqa tirikligini xonani uyg'otmasdan tekshirish
    ctx.blockConcurrencyWhile(async () => { this.r = (await ctx.storage.get('room')) || null; });
  }
  save() { return this.ctx.storage.put('room', this.r); }
  /** Ulangan o'yinchilar: [soket, ma'lumot], joy raqami bo'yicha */
  list(skip) { return this.ctx.getWebSockets().filter((w) => w !== skip && w.readyState === 1).map((w) => [w, w.deserializeAttachment()]).filter((x) => x[1]).sort((a, b) => a[1].slot - b[1].slot); }

  async fetch(req) {
    const q = new URL(req.url).searchParams, code = req.url.match(/\/ws\/(\w+)/)[1], quick = code[0] === 'm', pid = String(q.get('pid') || '').slice(0, 40), now = Date.now(), { 0: client, 1: ws } = new WebSocketPair();
    const no = (e) => { ws.accept(); ws.send(JSON.stringify({ c: 'err', e })); ws.close(4000, e); return new Response(null, { status: 101, webSocket: client }); };
    if (!pid) return no('bad'); let live = this.list(); const alive = this.r && (live.length || now - this.r.seen < KEEP);
    if (q.get('new')) { if (alive && this.r.owner !== pid && !quick) return no('busy'); if (!alive) { this.r = { mode: quick || q.get('mode') === 'duel' ? 'duel' : 'coop', owner: pid, host: 0, started: false, known: {}, seen: now }; } } else if (!alive) return no('none');
    if (this.r.mode === 'duel' && q.get('v') !== '2') return no('bad');
    for (const [w, a] of live) if (a.pid === pid) { w.serializeAttachment(null); this.send(w, { c: 'dup' }); w.close(4001, 'replaced'); } live = live.filter((x) => x[1].pid !== pid);
    if (this.r.started && !(pid in this.r.known)) return no('started'); if (live.length >= (MAX[this.r.mode] || 4)) return no('full');
    let slot = this.r.started ? this.r.known[pid] : 0; if (!this.r.started) while (live.some((x) => x[1].slot === slot)) slot++;
    this.ctx.acceptWebSocket(ws); ws.serializeAttachment({ pid, slot, name: clean(q.get('name')), away: false }); this.r.code = code; await this.sync(); return new Response(null, { status: 101, webSocket: client });
  }

  /** Kim hostligini aniqlaydi va hammaga xona holatini yuboradi */
  async sync(skip, bye) {
    const L = this.list(skip), r = this.r; r.seen = Date.now(); if (!L.length) { r.started = false; return this.save(); }
    const ok = L.filter((x) => !x[1].away), now = L.find((x) => x[1].slot === r.host), own = L.find((x) => x[1].pid === r.owner);
    r.host = r.started ? (now && !now[1].away ? r.host : (ok[0] || L[0])[1].slot) : (own || L[0])[1].slot; await this.save();
    const list = L.map(([, a]) => ({ s: a.slot, n: a.name, a: a.away, r: a.ready })); for (const [w, a] of L) this.send(w, { c: 'room', mode: r.mode || 'coop', bye, code: r.code, host: r.host, started: r.started, you: a.slot, list });
  }
  send(w, m) { try { w.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* soket yopilgan */ } }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > BIG) return; const a = ws.deserializeAttachment(); if (!a) return;
    const sec = Math.floor(Date.now() / 1000), k = this.rate.get(ws); if (!k || k.sec !== sec) this.rate.set(ws, { sec, n: 1 }); else if (++k.n > RATE) return;
    if (msg[0] === '[') { if (!this.r?.started) return; const m = a.slot + msg; for (const w of this.ctx.getWebSockets()) if (w !== ws && w.readyState === 1) this.send(w, m); return; }
    let m; try { m = JSON.parse(msg); } catch { return; } const host = a.slot === this.r.host;
    if (m.c === 'start' && host && !this.r.started && this.r.mode !== 'duel') await this.begin();
    else if (m.c === 'ready' && this.r.mode === 'duel') { a.ready = !!m.v; ws.serializeAttachment(a); if (!(await this.begin())) await this.sync(); }
    else if (m.c === 'end' && host && this.r.started) { this.r.started = false; await this.sync(); await this.begin(true); }
    else if (m.c === 'away') { a.away = !!m.v; ws.serializeAttachment(a); await this.sync(); }
    else if (m.c === 'bye') { delete this.r.known[a.pid]; if (this.r.owner === a.pid) this.r.owner = this.list(ws)[0]?.[1].pid || a.pid; ws.serializeAttachment(null); ws.close(1000, 'bye'); await this.sync(ws, a.slot); }
  }
  /** O'yinni boshlaydi. Duelda ikkalasi tayyor bo'lishi shart; auto - faqat duel uchun (revansh oldindan bosilgan bo'lsa) */
  async begin(auto) {
    const L = this.list(), r = this.r, duel = r.mode === 'duel'; if (r.started || L.length < 2 || (duel ? !L.every((x) => x[1].ready) : auto)) return false;
    for (const [w, a] of L) if (a.ready) { a.ready = false; w.serializeAttachment(a); } r.started = true; r.known = Object.fromEntries(L.map((x) => [x[1].pid, x[1].slot])); await this.sync(); return true;
  }
  async webSocketClose(ws, code) { this.rate.delete(ws); try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* allaqachon yopilgan */ } if (ws.deserializeAttachment()) await this.sync(ws); }
  async webSocketError(ws) { await this.webSocketClose(ws); }
}
