import { DurableObject } from 'cloudflare:workers';
import { stats } from './stats.js';
import { clean } from './names.js';
import { allowed } from './origin.js';
export { Stats } from './stats.js';

/** TEAM - jangda bir jamoaga sig'adigan odam, MUTE - o'yin paytida shuncha jim turgan soket uzilgan hisoblanadi */
const TEAM = 4, KEEP = 10 * 60e3, BIG = 8192, RATE = 60, MUTE = 10e3, LV = /^[a-z0-9-]{1,16}$/;
/** Shu turdagi xonaga kira oladigan eng eski sayt versiyasi. Sayt yangilangandan keyin ham ochiq turgan eski sahifalar zavod va janglarda ishlayveradi */
const NEED = { coop: 0, duel: 3, level: 4 };
const size = (x) => (/^[1-4]$/.test(x) ? +x : 1);

export default {
  async fetch(req, env) {
    const u = new URL(req.url), path = u.pathname, m = /^\/ws\/(\d{5}|m[0-9a-f]{20})$/.exec(path), find = path === '/find', me = /^\/me\/([1-9]\d{7})$/.exec(path);
    if (path === '/son' || path === '/natija' || path === '/natija/son') return stats(req, env, path);
    if (!m && !find && !me) return new Response('Mashg\u2018ulot Zonasi serveri ishlayapti', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket kerak', { status: 426 });
    if (!allowed(req.headers.get('Origin'), env.ORIGINS)) return new Response('Ruxsat yo\u2018q', { status: 403 });
    if (find) { const n = size(u.searchParams.get('n')); return env.QUEUE.get(env.QUEUE.idFromName(n > 1 ? 'duel' + n : 'duel')).fetch(req); }
    if (me) return env.USERS.get(env.USERS.idFromName(me[1])).fetch(req);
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
    if (!(+q.get('v') >= NEED.duel)) { ws.send(JSON.stringify({ c: 'match', code })); ws.close(1000, 'match'); return res; }        // eski sahifa: xona unga "sahifani yangilang" deb javob beradi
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
 * Turi (mode): coop - zavod, 4 kishigacha, ega boshlaydi; level - xuddi shunday, lekin tunel leveli (lv - uning nomi, ma'nosini server bilmaydi); duel - ikki jamoa, har birida 1 dan 4 kishigacha, hamma tayyor bo'lsa server boshlaydi.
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
    const ver = +q.get('v') || 0, lv = LV.test(q.get('lv')) ? q.get('lv') : ''; const no = (e) => { ws.accept(); ws.send(JSON.stringify({ c: 'err', e })); ws.close(4000, e); return new Response(null, { status: 101, webSocket: client }); };
    if (!pid) return no('bad'); let live = this.list(); const alive = this.r && (live.length || now - this.r.seen < KEEP);
    if (q.get('new')) { if (alive && this.r.owner !== pid && !quick) return no('busy'); if (!alive) { this.r = { mode: quick || q.get('mode') === 'duel' ? 'duel' : lv && q.get('mode') === 'level' ? 'level' : 'coop', lv, size: quick ? size(code[1]) : 0, owner: pid, host: 0, started: false, known: {}, seen: now }; } } else if (!alive) return no('none');
    if (ver < (NEED[this.r.mode] || 0)) return no('bad'); const old = live.find((x) => x[1].pid === pid)?.[1];
    for (const [w, a] of live) if (a.pid === pid) { w.serializeAttachment(null); this.send(w, { c: 'dup' }); w.close(4001, 'replaced'); } live = live.filter((x) => x[1].pid !== pid);
    if (this.r.started && !(pid in this.r.known)) return no('started'); if (live.length >= this.max) return no('full');
    const k = this.r.started && this.r.known[pid]; let slot = k ? k.s ?? k : 0, t = k?.t ?? old?.t; if (!this.r.started) while (live.some((x) => x[1].slot === slot)) slot++;
    if (t === undefined) t = this.r.mode === 'duel' && live.filter((x) => x[1].t).length < live.filter((x) => !x[1].t).length ? 1 : 0;        // yangi kelgan odam kichikroq jamoaga tushadi
    this.ctx.acceptWebSocket(ws); ws.serializeAttachment({ pid, slot, t, v: ver, name: clean(q.get('name')), away: false, at: now }); this.r.code = code; await this.sync(); return new Response(null, { status: 101, webSocket: client });
  }

  /** Kim hostligini aniqlaydi va hammaga xona holatini yuboradi */
  async sync(skip, bye) {
    const L = this.list(skip), r = this.r; r.seen = Date.now(); if (!L.length) { r.started = false; r.known = {}; return this.save(); }        // o'yin tugadi, ismlar ham o'chadi
    const ok = L.filter((x) => !x[1].away), now = L.find((x) => x[1].slot === r.host), own = L.find((x) => x[1].pid === r.owner);
    r.host = r.started ? (now && !now[1].away ? r.host : (ok[0] || L[0])[1].slot) : (own || L[0])[1].slot; await this.save();
    const list = L.map(([, a]) => ({ s: a.slot, n: a.name, a: a.away, r: a.ready, t: a.t || 0, b: a.busy ? 1 : 0 })), all = r.started && r.mode === 'duel' ? Object.values(r.known).filter((x) => x.n) : undefined; for (const [w, a] of L) this.send(w, { c: 'room', mode: r.mode || 'coop', bye, code: r.code, host: r.host, own: (own || L[0])[1].slot, lv: r.mode === 'level' ? r.lv : undefined, started: r.started, you: a.slot, size: r.size || 0, list, all });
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
    else if (m.c === 'pick' && host && !this.r.started && this.r.mode !== 'duel' && a.v >= NEED.level && (m.lv === '' || LV.test(m.lv))) {        // xona egasi level tanladi, bo'sh - zavod
      this.r.lv = m.lv; this.r.mode = m.lv ? 'level' : 'coop'; if (m.lv) for (const [w, x] of this.list()) if (!(x.v >= NEED.level)) { w.serializeAttachment(null); this.send(w, { c: 'err', e: 'bad' }); w.close(4000, 'bad'); }        // eski sahifa levelni bilmaydi
      await this.sync();
    } else if (m.c === 'back') { if (a.busy) { a.busy = false; ws.serializeAttachment(a); await this.sync(); } }        // natija oynasini yopib, xonaga qaytdi
    else if (m.c === 'end' && host && this.r.started) { this.r.started = false; if (this.r.mode !== 'duel') for (const [w, x] of this.list()) if (x.v >= NEED.level) { x.busy = true; w.serializeAttachment(x); } await this.sync(); await this.begin(true); }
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
    for (const [w, a] of L) if (a.ready || a.busy) { a.ready = a.busy = false; w.serializeAttachment(a); } r.started = true; r.known = Object.fromEntries(L.map((x) => [x[1].pid, { s: x[1].slot, t: x[1].t || 0, n: x[1].name }])); await this.sync(); return true;
  }
  async webSocketClose(ws, code) { this.rate.delete(ws); this.heard.delete(ws); try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* allaqachon yopilgan */ } if (ws.deserializeAttachment()) await this.sync(ws); }
  async webSocketError(ws) { await this.webSocketClose(ws); }
}

const PALS = 40, ASKS = 30, FRESH = 90e3, DAY = 864e5, CODE = /^[1-9]\d{7}$/;
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Bitta odamning do'stlar daftari, nomi - uning 8 xonali do'stlik kodi. Hisob ham, parol ham yo'q: kodni birinchi ochgan qurilma maxfiy kalitini qoldiradi (bu yerda faqat izi turadi).
 * u: { k: kalit izi, n: ism, f: do'stlar { kod: { n, at } }, in: kelgan so'rovlar { kod: ism }, out: yuborilganlari { kod: vaqt }, no: rad etilganlari { kod: vaqt } }
 * Do'stlar daftari boshqa-boshqa joyda turadi, ular bir-biriga ask, agree, drop, seen, invite orqali murojaat qiladi. Bular tashqaridan chaqirilmaydi.
 * Soket holati: st 0 - menyuda, 1 - xonada, 2 - o'yinda.
 */
export class User extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.u = null; this.rate = new Map(); this.adds = []; ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q')); ctx.blockConcurrencyWhile(async () => { this.u = (await ctx.storage.get('user')) || null; }); }
  save() { return this.ctx.storage.put('user', this.u); }
  pal(code) { return this.env.USERS.get(this.env.USERS.idFromName(code)); }
  /** Kalitini ko'rsatgan soketlar */
  live(skip) { return this.ctx.getWebSockets().filter((w) => w !== skip && w.readyState === 1).map((w) => [w, w.deserializeAttachment()]).filter((x) => x[1]?.ok); }
  /** Do'stlarga ko'rinadigan holat. Jim uzilgan soket 90 soniyadan keyin hisobga olinmaydi */
  state(skip) { const now = Date.now(), L = this.live(skip).filter(([w, a]) => now - Math.max(a.at, +(this.ctx.getWebSocketAutoResponseTimestamp(w) || 0)) < FRESH); return { n: this.u.n, on: L.length ? 1 : 0, st: Math.max(0, ...L.map((x) => x[1].st)) }; }
  send(w, m) { try { w.send(JSON.stringify(m)); } catch { /* soket yopilgan */ } }
  tell(m) { for (const [w] of this.live()) this.send(w, m); }

  async fetch(req) {
    const code = new URL(req.url).pathname.slice(4), { 0: client, 1: ws } = new WebSocketPair(), old = this.ctx.getWebSockets().filter((w) => !w.deserializeAttachment()?.ok); if (old.length > 12) old[0].close(4000, 'jim');
    this.ctx.acceptWebSocket(ws); ws.serializeAttachment({ code, at: Date.now(), st: 0 }); return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > 400) return; const a = ws.deserializeAttachment(); if (!a) return; const sec = Math.floor(Date.now() / 1000), k = this.rate.get(ws); if (!k || k.sec !== sec) this.rate.set(ws, { sec, n: 1 }); else if (++k.n > 10) return;
    let m; try { m = JSON.parse(msg); } catch { return; } if (!m || typeof m !== 'object') return; if (!a.ok) { if (m.c === 'hi') await this.enter(ws, a, m); return; }
    const me = a.code, u = this.u, to = CODE.test(m.to) ? String(m.to) : '', no = (e) => this.send(ws, { c: 'err', e, to });
    if (m.c === 'st') { const st = [0, 1, 2].includes(m.v) ? m.v : 0; if (st === a.st) return; const was = this.state().st; a.st = st; ws.serializeAttachment(a); if (this.state().st !== was) await this.spread(me); }
    else if (m.c === 'name') { const n = clean(m.n); this.send(ws, { c: 'name', n }); if (n === u.n) return; await this.rename(me, n); await this.spread(me); }
    else if (m.c === 'list') await this.list(me);
    else if (!to) no('none');
    else if (m.c === 'add') {
      if (to === me) return no('self'); if (u.f[to]) return no('have'); if (Object.keys(u.f).length >= PALS) return no('many'); if (u.in[to] !== undefined) { await this.accept(me, to, no); return; }
      const now = Date.now(); this.adds = this.adds.filter((t) => now - t < 60e3); if (this.adds.length >= 10 || Object.keys(u.out).length >= ASKS) return no('slow'); this.adds.push(now);
      delete u.no[to]; u.out[to] = now; await this.save(); const r = await this.pal(to).ask(me, u.n);        // javobdan oldin yoziladi: ikkalasi bir vaqtda so'rasa ham do'st bo'ladi
      if (r === 'none' || r === 'many') { delete u.out[to]; await this.save(); return no(r === 'none' ? 'none' : 'full'); } if (r?.n) { delete u.out[to]; u.f[to] = { n: r.n, at: now }; await this.save(); } this.send(ws, { c: 'ok', to, pal: r?.n }); await this.list(me);
    } else if (m.c === 'yes') { if (u.in[to] !== undefined) await this.accept(me, to, no); }
    else if (m.c === 'no') { if (u.in[to] === undefined) return; delete u.in[to]; u.no[to] = Date.now(); await this.save(); await this.list(me); }
    else if (m.c === 'del') { if (!u.f[to] && !u.out[to]) return; delete u.f[to]; delete u.out[to]; await this.save(); await this.pal(to).drop(me); await this.list(me); }
    else if (m.c === 'inv') { if (!u.f[to] || !/^\d{5}$/.test(m.room)) return no('none'); if (!(await this.pal(to).invite(me, u.n, String(m.room), ['duel', 'level'].includes(m.mode) ? m.mode : 'coop', LV.test(m.lv) ? m.lv : undefined))) return no('off'); this.send(ws, { c: 'sent', to }); }
    else if (m.c === 'late') { if (u.f[to]) await this.pal(to).late(me); }
  }
  /** Birinchi xabar: kod egasi ekanini maxfiy kalit bilan tasdiqlaydi. Yangi kod shu yerda ochiladi */
  async enter(ws, a, m) {
    const bad = (e) => { this.send(ws, { c: 'err', e }); ws.close(4000, e); }; if (typeof m.key !== 'string' || !/^[0-9a-f]{32}$/.test(m.key)) return bad('key'); const k = await hash(a.code + m.key);
    if (!this.u) { if (!m.neu) return bad('key'); this.u = { k, n: clean(m.n), f: {}, in: {}, out: {}, no: {} }; await this.save(); } else if (this.u.k !== k) return bad('key');
    const n = clean(m.n); if (n !== this.u.n) await this.rename(a.code, n); const L = this.live(); if (L.length > 5) { L[0][0].serializeAttachment(null); L[0][0].close(4001, 'eski'); }
    a.ok = 1; a.at = Date.now(); a.st = [0, 1, 2].includes(m.st) ? m.st : 0; ws.serializeAttachment(a); await this.list(a.code);
  }
  /** Yangi ism. Do'stlar uni spread() dan biladi, javob bermaganlarning daftaridagi so'rovda esa shu yerda almashadi: eski ism hech qayerda qolmaydi */
  async rename(me, n) { this.u.n = n; await this.save(); await Promise.allSettled(Object.keys(this.u.out).map((c) => this.pal(c).renamed(me, n))); }
  /** Hamma do'stga o'z holatini aytadi, ularnikini so'raydi: { kod: holat | null (do'stlikdan chiqargan) } */
  async spread(me, skip) { const my = this.state(skip), C = Object.keys(this.u.f), R = await Promise.allSettled(C.map((c) => this.pal(c).seen(me, my))); return Object.fromEntries(C.map((c, i) => [c, R[i].value])); }
  async list(me) {
    const S = await this.spread(me), u = this.u, now = Date.now(); let ch = false;
    for (const [c, s] of Object.entries(S)) { const f = u.f[c]; if (!f) continue; if (s === null && now - f.at > 60e3) { delete u.f[c]; ch = true; } else if (s && s.n !== f.n) { f.n = s.n; ch = true; } }
    for (const [c, t] of Object.entries(u.no)) if (now - t > 7 * DAY) { delete u.no[c]; ch = true; } if (ch) await this.save();
    this.tell({ c: 'list', code: me, f: Object.entries(u.f).map(([c, f]) => ({ c, n: f.n, on: S[c]?.on || 0, st: S[c]?.st || 0 })), in: Object.entries(u.in).map(([c, n]) => ({ c, n })), out: Object.keys(u.out) });
  }
  async accept(me, to, no) {
    const u = this.u; if (Object.keys(u.f).length >= PALS) return no('many'); const n = u.in[to]; delete u.in[to]; delete u.out[to]; delete u.no[to]; u.f[to] = { n, at: Date.now() }; await this.save();
    if (!(await this.pal(to).agree(me, u.n))) { delete u.f[to]; await this.save(); no('gone'); } await this.list(me);
  }

  // ---------- boshqa odamning daftaridan keladigan murojaatlar ----------
  /** Do'stlik so'rovi. Bu odam ham uni so'ragan bo'lsa, darhol do'st bo'lishadi */
  async ask(from, n) {
    const u = this.u; if (!u) return 'none'; if (u.f[from]) return { n: u.n }; if (u.out[from] && Object.keys(u.f).length < PALS) { delete u.out[from]; delete u.in[from]; u.f[from] = { n, at: Date.now() }; await this.save(); this.tell({ c: 'pal', to: from, n }); return { n: u.n }; }
    if (Date.now() - (u.no[from] || 0) < 7 * DAY) return 'ok';        // rad etilgan odam buni bilmaydi va qayta-qayta bezovta qila olmaydi
    if (u.in[from] === undefined && Object.keys(u.in).length >= ASKS) return 'many'; const neu = u.in[from] === undefined; u.in[from] = n; await this.save(); if (neu) this.tell({ c: 'ask', to: from, n }); return 'ok';
  }
  async renamed(from, n) { const u = this.u; if (u?.in[from] === undefined || u.in[from] === n) return; u.in[from] = n; await this.save(); }
  /** So'rovim qabul qilindi. So'rov bekor qilingan yoki joy qolmagan bo'lsa, rad javobi qaytadi */
  async agree(from, n) { const u = this.u; if (!u) return false; if (u.f[from]) return true; if (!u.out[from] || Object.keys(u.f).length >= PALS) return false; delete u.out[from]; delete u.in[from]; u.f[from] = { n, at: Date.now() }; await this.save(); this.tell({ c: 'pal', to: from, n }); return true; }
  /** Narigi tomon do'stlikdan chiqardi yoki so'rovini qaytarib oldi */
  async drop(from) { const u = this.u; if (!u || (!u.f[from] && u.in[from] === undefined)) return; delete u.f[from]; delete u.in[from]; await this.save(); this.tell({ c: 'gone', to: from }); }
  async seen(from, x) { const f = this.u?.f[from]; if (!f) return null; if (f.n !== x.n) { f.n = x.n; await this.save(); } this.tell({ c: 'f', to: from, ...x }); return this.state(); }
  invite(from, n, room, mode, lv) { if (!this.u?.f[from] || !this.state().on) return false; this.tell({ c: 'inv', to: from, n, room, mode, lv }); return true; }
  late(from) { if (this.u?.f[from]) this.tell({ c: 'late', to: from, n: this.u.f[from].n }); }
  async webSocketClose(ws, code) { this.rate.delete(ws); const a = ws.deserializeAttachment(); try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* allaqachon yopilgan */ } if (a?.ok && this.u) { ws.serializeAttachment(null); await this.spread(a.code, ws); } }
  async webSocketError(ws) { await this.webSocketClose(ws); }
}
