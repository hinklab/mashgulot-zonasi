import { tr, named, NO_NAME } from './i18n.js';
import * as THREE from 'three';
import { Enemy, TYPES } from './enemies.js';
import { Mate, pack } from './mate.js';
import { Duel } from './duel.js';
import { LEVELS } from './levels.js';
import { V, clamp, lerp, wrapAngle } from './util.js';

/** Server manzili: Cloudflare'dagi server (server/ papkasi). Bo'sh bo'lsa, tugma ko'rinmaydi */
const LIVE = 'wss://mashgulot.ipage-uz.workers.dev', VER = 4;        // VER - xabarlar versiyasi: server eski sahifani yangi turdagi xonaga kiritmaydi
export const SERVER = import.meta.env.DEV ? `ws://${location.hostname}:8787` : location.protocol === 'file:' ? '' : LIVE;
const $ = (id) => document.getElementById(id), r = (x) => Math.round(x * 100) / 100, el = (cls, txt = '') => { const e = document.createElement('div'); e.className = cls; e.textContent = txt; return e; };
const KINDS = Object.keys(TYPES), ACTS = [null, 'wind', 'slash', 'crouch', 'leap', 'land', 'stun', 'aim', 'fire', 'roar', 'slam', 'volley', 'jump', 'rockets', 'charge', 'brace', 'bash', 'open', 'fuse'], PICK = ['hp', 'ammo', 'shield'];
const NOW = new Set(['h', 'b', 'p', 'H']);        // bular navbat kutmasdan bajariladi
const TEXT = { none: tr('Bunday xona topilmadi. Kodni tekshiring.'), full: tr('Xona to\u2018lgan.'), started: tr('Bu xonada o\u2018yin boshlangan. Tugashini kuting.'), busy: tr('Xona ochilmadi. Yana bir marta bosing.'), net: tr('Serverga ulanib bo\u2018lmadi. Internetni tekshiring.'), bad: tr('O\u2018yin yangilangan. Sahifani yangilang.') };
const mem = { get(k) { try { return sessionStorage.getItem('mz:' + k); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem('mz:' + k, v); } catch { /* xotira yopiq */ } } };

/**
 * Sheriklar rejimi. Bitta qurilma (host) robotlar, to'lqinlar va bochkalarni hisoblab, soniyasiga 15 marta holatni yuboradi.
 * Har kim o'z o'yinchisini, o'z o'qlarini va o'ziga tekkan zararni o'zi hisoblaydi, shuning uchun aloqa sekin bo'lsa ham boshqaruv kechikmaydi.
 * Xabar: [vaqt, o'yinchi, hodisalar, dunyo?, robotlar?]
 */
export class Net {
  constructor(g) { this.g = g; this.on = false; this.over = false; this.room = null; this.slot = 0; this.host = true; this.mates = new Map(); this.out = []; this.sendT = 0; this.left = 0; this.rev = 0; this.W = null; this.ws = null; this.code = ''; this.opN = 0; this.seek = false; this.anon = false; this.endT = 0; this.nx = null; this.pid = mem.get('pid') || crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now(); mem.set('pid', this.pid); this.pingAt = this.seen = 0; setInterval(() => this.#alive(), 2000); }
  get ready() { return !!SERVER; }
  /** Robotlar tanlashi mumkin bo'lgan o'yinchilar */
  team() { const P = this.g.player; if (!this.on) return [P]; const L = [P]; for (const m of this.mates.values()) if (m.live && !m.away) L.push(m); return L; }
  /** Jang qatnashchilari ({ s: joy, t: jamoa, n: ism }), aloqasi uzilganlari ham. Butunlay chiqib ketgan odam ro'yxatdan tushadi */
  get all() { return this.room?.all || this.room?.list || []; }
  /** Jangdagi jamoam: 0 yoki 1 */
  get side() { return this.room?.list.find((x) => x.s === this.room.you)?.t || 0; }
  /** Xabarlar oralig'i: odam ko'paysa, internet va server yuklanmasligi uchun sal siyraklashadi */
  get every() { return 1 / (this.room?.list.length > 4 ? 12 : 15); }
  name(slot) { return this.room?.list.find((x) => x.s === slot)?.n || tr('Sherik'); }
  /** say - har kim yuboradigan hodisa, tell - faqat host */
  say(...e) { if (this.on && this.mates.size) this.out.push(e.map((x) => (typeof x === 'number' ? r(x) : x))); }
  tell(...e) { if (this.host) this.say(...e); }

  // ---------- ulanish ----------
  /** lv - level nomi (mode 'level' bo'lsa) */
  async create(name, mode, lv) { let e; for (let i = 0; i < 5; i++) { e = await this.#open(String(10000 + Math.floor(Math.random() * 90000)), name, mode || 'coop', lv); if (e !== 'busy') break; } return TEXT[e] || e; }
  async join(code, name) { const e = await this.#open(code, name); return TEXT[e] || e; }
  /** Navbatdan size x size jangga odam yig'adi va ular bilan bitta xonaga kiradi. Bekor qilinsa null qaytadi */
  async find(name, size) {
    this.seek = true; const all = size * 2; let bad = 0; this.g.scr.lobby();
    try {
      for (;;) {
        const code = await this.#queue(size); if (!this.seek) return null; if (!code) { if (++bad > 2) return TEXT.net; await wait(1200); if (!this.seek) return null; continue; }
        const e = await this.#open(code, name, 'duel'); if (!this.seek) { this.leave(); return null; } if (e) { if (++bad > 2) return TEXT[e] || e; continue; } bad = 0;
        this.ready(true); for (let i = 0; i < 50 && this.seek && this.room && !this.on && this.room.list.length < all; i++) await wait(200);
        if (this.on || this.room?.list.length >= all) return ''; this.leave(); if (!this.seek) return null;        // kimdir ulanmadi: yana qidiramiz
      }
    } finally { this.seek = false; this.g.scr.lobby(); }
  }
  #queue(size) {
    return new Promise((res) => {
      let ws, tick; const done = (c) => { clearInterval(tick); this.stopQ = null; res(c); ws?.close(); }; this.stopQ = () => done(null);
      try { ws = new WebSocket(`${SERVER}/find?pid=${encodeURIComponent(this.pid)}&v=${VER}&n=${size}`); } catch { done(null); return; }
      let at = performance.now(); tick = setInterval(() => { if (performance.now() - at > 16000) done(null); else if (ws.readyState === 1) ws.send('p'); }, 5000);
      ws.onmessage = ({ data: s }) => { at = performance.now(); if (s === 'q') return; const m = JSON.parse(s); if (m.c === 'match') { this.g.audio.wave(); done(m.code); } else if (m.c === 'wait') this.g.scr.queue(m.n, m.of); else if (m.c === 'dup') { this.seek = false; done(null); } }; ws.onclose = () => done(null);
    });
  }
  #open(code, name, mode, lv) {
    this.#drop(); const id = ++this.opN; return new Promise((res) => {
      let ws, ok = false; const done = (e) => { clearTimeout(t); res(e); }, t = setTimeout(() => { done('net'); if (!ok) ws?.close(); }, 9000);
      try { ws = new WebSocket(`${SERVER}/ws/${code}?pid=${encodeURIComponent(this.pid)}&name=${encodeURIComponent(name)}${mode ? '&new=1&mode=' + mode + (lv ? '&lv=' + lv : '') : ''}&v=${VER}`); } catch { done('net'); return; }
      ws.onmessage = ({ data: s }) => {
        if (id !== this.opN) { ws.close(); done('net'); return; }
        this.seen = performance.now(); if (s === 'q') return; if (s[0] !== '{') { if (this.ws === ws) this.#take(+s[0], JSON.parse(s.slice(1))); return; }
        const m = JSON.parse(s); if (m.c === 'dup') { if (this.ws === ws) this.leave(tr('O\u2018yin boshqa oynada ochildi.')); return; } if (m.c === 'err') done(m.e); else if (m.c === 'room') { if (!ok) this.anon = name !== NO_NAME && m.list.find((x) => x.s === m.you)?.n === NO_NAME; for (const x of [...m.list, ...(m.all || [])]) x.n = named(x.n); if (!ok) { ok = true; this.pingAt = 0; this.ws = ws; this.code = code; this.me = name; if (/^\d/.test(code)) history.replaceState(null, '', '#xona=' + code); done(''); } if (this.ws === ws) this.#room(m); }
      };
      ws.onclose = () => { if (!ok) done('net'); else if (this.ws === ws) { this.ws = null; this.#again(); } };
    });
  }
  /** Hali ulanmagan urinishni bekor qiladi */
  cancel() { this.opN++; this.seek = false; this.stopQ?.(); }
  #drop() { const w = this.ws; this.ws = null; w?.close(); }
  /** Aloqa uzilsa, o'sha joyga qayta kiradi. Jangda raqiblar 30 soniya kutadi, shuncha vaqt urinib ko'riladi */
  async #again() {
    if (!this.room) return; const code = this.code, end = performance.now() + 33e3; if (this.on) this.g.ui.toast(tr('ALOQA UZILDI'), tr('Qayta ulanmoqda')); this.g.scr.lobby(tr('Aloqa uzildi, qayta ulanmoqda\u2026'));
    while (this.room && this.code === code && performance.now() < end) { const e = await this.#open(code, this.me); if (!e) { if (this.on) this.g.ui.toast(tr('ALOQA TIKLANDI')); if (document.hidden) this.away(true); this.g.scr.lobby(); return; } if (e !== 'net') break; await new Promise((f) => setTimeout(f, 1500)); }
    if (this.room && this.code === code) this.leave(tr('Aloqa uzildi. Xonaga qayta kirib ko\u2018ring.'));
  }
  /** Aloqa tirikmi: so'rovga 4 soniyada javob kelmasa, uzilgan deb hisoblanadi */
  #alive() {
    const now = performance.now(); if (this.ws?.readyState !== 1) return; if (this.pingAt > this.seen) { if (now - this.pingAt > 4000) { this.pingAt = 0; this.#drop(); this.#again(); } return; }
    if (now - this.pingAt > (this.on ? 1900 : 9000)) { this.pingAt = now; this.ws.send('p'); }
  }
  #ctl(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  start() { this.nx = null; this.#ctl({ c: 'start' }); }
  /** Xona egasimanmi: levelni u tanlaydi va o'yinni u boshlaydi */
  get own() { const r = this.room; return !!r && (r.own ?? r.host) === r.you; }
  /** Xonada tanlangan level (zavod yoki jang bo'lsa null) */
  get level() { return this.room?.mode === 'level' ? LEVELS.find((l) => l.id === this.room.lv) || null : null; }
  /** Xona egasi level tanlaydi, null - zavod */
  pick(lv) { this.nx = null; this.#ctl({ c: 'pick', lv: lv?.id || '' }); }
  /** Natija oynasidan keyingi levelga: hamma xonaga qaytgan zahoti boshlanadi, kutmasdan "Boshlash"ni bosish ham mumkin */
  next(lv) { this.nx = lv; this.g.toLobby(); this.#auto(); }
  /** Natija oynasini yopib, xonaga qaytdim */
  back() { const r = this.room; if (r && !r.started && r.list.find((x) => x.s === r.you)?.b) this.#ctl({ c: 'back' }); }
  #auto() {
    const r = this.room, lv = this.nx; if (!lv || !r || r.started) return; if (!this.own) { this.nx = null; return; } if (r.lv !== lv.id || r.mode !== 'level') { this.#ctl({ c: 'pick', lv: lv.id }); return; }
    if (r.list.length > 1 && r.list.every((x) => x.s === r.you || !x.b)) this.start();
  }
  /** Hali birorta ham xabari kelmagan sherik bormi (sahnani tayyorlayapti) */
  get loading() { return [...this.mates.values()].some((m) => !m.live && !m.gone); }
  /** Jang: tayyorman. Hamma tayyor bo'lsa, server jangni boshlaydi */
  ready(v) { this.#ctl({ c: 'ready', v: v ? 1 : 0 }); }
  /** Narigi jamoaga o'tish */
  swap() { this.#ctl({ c: 'team' }); }
  /** Navbatdan kelganlar xonasi: kodi yo'q, do'st chaqirib bo'lmaydi */
  get quick() { return this.code[0] === 'm'; }
  get duel() { return this.room?.mode === 'duel'; }
  away(v) { if (this.room) this.#ctl({ c: 'away', v: v ? 1 : 0 }); }
  /** Xonadan chiqish. text - sababi (o'zi chiqqan bo'lsa bo'sh) */
  leave(text = '') { if (!this.room) return; const on = this.on; this.#ctl({ c: 'bye' }); this.room = this.nx = null; this.over = false; this.stop(); this.opN++; this.#drop(); history.replaceState(null, '', location.pathname + location.search); if (text) { if (on) this.g.toMenu(); this.g.scr.coop(text); } }
  stop() { this.on = false; this.host = true; this.slot = 0; this.out.length = 0; for (const m of this.mates.values()) m.dispose(); this.mates.clear(); this.#hud(); }
  /** Natija ekrani chiqdi: sheriklar ham ulgurgach, host xonani qayta ochadi */
  finish() { this.on = false; this.over = !!this.room?.started; this.#hud(); if (this.host) this.#close(); }
  #close() { clearTimeout(this.endT); this.endT = setTimeout(() => { if (this.over) this.#ctl({ c: 'end' }); }, 1500); }

  #room(m) {
    const g = this.g, was = this.host; this.room = m; if (!m.started) this.over = false; else if (this.over && m.host === m.you) this.#close();        // host natija ekranida chiqib ketgan bo'lsa ham xona ochiladi
    if (m.mode === 'level' && !this.level) { this.leave(TEXT.bad); return; }
    if (this.on && !m.started && g.camp && !g.ended) { const f = [...this.mates.values()].flatMap((q) => q.frames).findLast((q) => q.W?.end); if (f) { g.camp.apply(f.W.camp); g.ended = f.W.end; g.endT = 0.3; } }        // oynasi yopiq turgan odam level tugaganini shu yerda biladi
    if (this.on) for (const q of this.mates.values()) q.at = performance.now();
    if (this.on) {
      this.slot = m.you; this.host = m.host === m.you; this.#sync(); if (!m.started && !g.ended) { const d = g.duel; g.toLobby(); g.scr.lobby(d ? tr('Aloqangiz uzoq uzilgani uchun jang tugadi.') : tr('O\u2018yin to\u2018xtadi. Yana boshlash mumkin.')); return; }
      if (this.host && !was) this.#lead(); else if (!this.host && was) { g.queue.length = 0; for (const e of g.enemies) { e.net = true; e.N = null; } }
    } else if (m.started && !this.over) { this.slot = m.you; this.host = m.host === m.you; g.startCoop(); return; }
    if (!m.started) { if (g.state === 'menu') this.back(); const lv = this.level; if (this.own && lv && !g.prog.load().open(lv)) this.pick(g.prog.current); else this.#auto(); }        // egalik o'tgan odam o'ziga ochiq levelni tanlaydi
    g.scr.lobby();
  }
  /** O'yin boshlandi: sheriklar sahnaga chiqadi */
  begin() { this.on = true; this.nx = null; this.pingAt = 0; this.W = null; this.left = 0; this.rev = 0; this.waitT = 0; this.downT = 0; this.out.length = 0; for (const m of this.mates.values()) m.dispose(); this.mates.clear(); this.#sync(true); }
  #sync(quiet) {
    const g = this.g, L = this.room.list; for (const { s, n, a, t } of L) { if (s === this.slot) continue; let m = this.mates.get(s); if (!m) { this.mates.set(s, (m = new Mate(g, s, n, this.duel ? t || 0 : undefined))); if (!quiet) g.ui.feed(tr`${n} qaytdi`); } m.away = a; }
    for (const [s, m] of this.mates) if (!L.some((x) => x.s === s)) { m.dispose(); this.mates.delete(s); if (g.duel) g.ui.feed(this.all.some((x) => x.s === s) ? tr`${m.name} aloqasi uzildi` : tr`${m.name} jangdan chiqdi`); else g.ui.toast(tr`${m.name} chiqdi`, this.mates.size ? '' : tr('Jangni yolg\u2018iz davom ettirasiz')); } this.#hud();
  }
  /** Avvalgi host chiqib ketdi: robotlarni endi shu qurilma boshqaradi */
  #lead() {
    const g = this.g, W = this.W; for (const e of g.enemies) e.wake(); g.queue = []; if (W) { W.q.forEach((n, i) => { for (let j = 0; j < n; j++) g.queue.push(KINDS[i]); }); g.queue.sort((a, b) => (b === 'boss') - (a === 'boss') || Math.random() - 0.5); } g.spawnT = 1; g.waveT = Math.max(g.waveT, 2); this.waitT = 0; g.camp?.lead();
    for (const b of g.world.barrels) if (b.alive && b.hp <= 0) b.hp = 1;
  }

  // ---------- almashinuv ----------
  #take(slot, a) {
    if (!this.on) return; const m = this.mates.get(slot); if (!m) return; const f = { T: a[0], ps: a[1], ev: a[2] }; if (a[3]) { const [wave, between, done, end, left, score, combo, bar, tally, q, waveT, duel, camp] = a[3]; f.W = { wave, between, done, end, left, score, combo, bar, tally, q, waveT, duel, camp }; f.M = new Map(a[4].map((s) => [s[0], s])); }
    f.ev = f.ev.filter((e) => !NOW.has(e[0]) || this.#event(m, e)); m.take(f, performance.now());
  }
  #event(m, e) {
    const g = this.g, lead = m.slot === this.room.host, [k, a, b, c, d, x, y, z] = e;
    switch (k) {
      case 'h': { const en = this.host && g.enemies.find((q) => q.id === a); if (en) g.damageEnemy(en, b, !!c, V(d, 0, x), y, m.slot); break; }
      case 'H': if (g.duel) { if (g.duel.struck(m, a, b, c)) g.player.char.hurt = 1; if (document.hidden) this.#send(); } break;
      case 'w': if (g.duel && b === this.slot) { g.duel.dealt += a; g.ui.hit(false, false); g.audio.hit(false); } break;
      case 'b': if (this.host) g.damageBarrel(g.world.barrels[a], b, 0.05, m.slot); break;
      case 'p': { const q = g.pickups.find((i) => i.id === a); if (q && q.on) { q.on = false; q.t = 0; q.mesh.visible = false; } break; }
      case 'f': m.shot(a, e.slice(2)); break;
      case 'q': m.loud = g.time + 2.5; m.spear(V(a, b, c), V(d, x, y)); break;
      case 'e': g.explode(V(a, b, c), d, m.foe ? 110 : 0, x, y, m.slot, true); break;
      case 'z': g.fx.bolt(V(a, b, c), V(d, x, y)); g.audio.zap(V(d, x, y)); break;
      case 'd': m.fall = [a, b]; if (g.duel) { g.duel.fell(m.slot, c); break; } g.ui.toast(tr`${m.name} yiqildi`, tr('Yoniga borsangiz, turg\u2018azasiz')); break;
      case 'u': g.ui.feed(tr`${m.name} turdi`); break;
      default: if (lead && !this.host) this.#lead2(e);
    }
    return false;
  }
  /** Faqat hostdan keladigan hodisalar */
  #lead2([k, a, b, c, d, x, y, z, w, u]) {
    const g = this.g, id = () => g.enemies.find((q) => q.id === a);
    switch (k) {
      case 'k': { const e = id(); if (e) g.fell(e, !!b, V(c, 0, d), x, y, z); break; }
      case 's': { const e = id(), o = V(b, c, d); g.enemyShot(o, V(x, y, z), w, u); if (e && (e.fxT || 0) < g.time) { e.fxT = g.time + 0.04; e.sq.v -= 0.7; g.fx.flash(o, e.type === 'boss' ? 2 : 0.85, 'red', 0.08); g.audio.laser(o); } break; }
      case 'v': g.shockwave(V(a, b, c), d, x); break;
      case 't': g.strike(V(a, b, c), d, x, y, !!z); break;
      case 'o': g.slam(V(a, b, c), d, x, y); break;
      case 'l': g.launch(V(a, b, c)); break;
      case 'B': { const q = g.world.barrels[a]; if (q.alive) { g.world.removeBarrel(q); g.explode(V(q.x, 0.7, q.z), 5, 95, 'barrel', 'fire', b ?? -1, true); } break; }
      case 'P': g.addPickup(b, c, PICK[d], true, a); break;
    }
  }
  #send() {
    const g = this.g, m = [Math.round(performance.now()), pack(g.player, this.rev, g.duel ? g.duel.round : g.upN), this.out.splice(0, 90)];
    if (this.host) {
      const q = KINDS.map((t) => g.queue.filter((x) => x === t).length); m.push([g.wave, g.between ? 1 : 0, g.done, g.ended || 0, g.remaining(), g.score, g.combo, g.world.barrels.reduce((s, b, i) => s | (b.alive ? 1 << i : 0), 0), g.tally, q, r(g.waveT), g.duel ? g.duel.state() : 0, g.camp ? g.camp.state() : 0]);
      m.push(g.enemies.map((e) => [e.id, KINDS.indexOf(e.type), r(e.pos.x), r(e.pos.y), r(e.pos.z), r(e.yaw), Math.ceil(e.hp), Math.round(e.maxHp), ACTS.indexOf(e.act), r(e.t), e.P.slot ?? this.slot, (e.sees ? 1 : 0) | (e.grounded ? 2 : 0) | (e.roll > 0.7 ? 4 : 0), e.burst]));
    }
    if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 60000) this.ws.send(JSON.stringify(m));
  }

  /** Har kadrda, o'yin qadamidan oldin */
  update(dt) {
    if (!this.on) return; const g = this.g, now = performance.now();
    for (const m of this.mates.values()) {
      const R = m.clock(now, dt), L = m.frames; for (const f of L) { if (f.T > R) break; if (f.done) continue; f.done = true; for (const e of f.ev) this.#event(m, e); if (f.W && !this.host && m.slot === this.room.host) this.#world(f.W); if (!this.on) return; }
      while (L.length > 1 && L[1].T <= R) L.shift(); m.update(dt); if (m.foe) m.look(dt); if (!this.host && m.slot === this.room.host && L[0]?.M && L[0].done) this.#enemies(L[0], L[1], R);
    }
    this.#rescue(dt); if ((this.sendT -= dt) <= 0) { this.sendT = Math.max(0, this.sendT + this.every); if (this.mates.size) this.#send(); else this.out.length = 0; }
  }
  #world(W) {
    const g = this.g; this.W = W; if (g.duel) { if (W.duel) g.duel.sync(W.duel); this.#barrels(W.bar); return; } this.left = W.left; g.score = W.score; g.combo = W.combo; g.comboT = 2; g.tally = W.tally; if (g.camp) { if (W.camp && !g.ended) g.camp.apply(W.camp); this.#barrels(W.bar); if (W.end && !g.ended) { g.ended = W.end; g.endT = 0.5; g.player.invuln = 99; } return; } g.waveT = W.waveT; if (W.wave !== g.wave) { g.wave = W.wave; if (!W.between) g.waveToast(W.left); } g.between = !!W.between; if (W.done > g.done) g.cleared(W.done);
    this.#barrels(W.bar); if (W.end && !g.ended) { g.ended = W.end; g.endT = 2; }
  }
  #barrels(bar) { const g = this.g; g.world.barrels.forEach((b, i) => { if (b.alive && !(bar & (1 << i)) && !g.ended) g.world.removeBarrel(b); }); }
  /** Robotlar: ikki xabar orasidagi holat. Harakat (act) aynan hostdagi paytida almashadi */
  #enemies(A, B, R) {
    const g = this.g; if (g.ended) return; const k = B ? clamp((R - A.T) / (B.T - A.T), 0, 1) : 0; for (let i = g.enemies.length - 1; i >= 0; i--) if (!A.M.has(g.enemies[i].id)) { g.enemies[i].dispose(); g.enemies.splice(i, 1); }
    for (const a of A.M.values()) {
      let e = g.enemies.find((q) => q.id === a[0]); if (!e) { e = new Enemy(g, KINDS[a[1]], a[2], a[4]); e.id = a[0]; e.net = true; e.pos.y = a[3]; e.yaw = a[5]; g.eid = Math.max(g.eid, a[0] + 1); g.enemies.push(e); g.spawnFx(e); }
      const b = B?.M?.get(a[0]), N = (e.N ||= {}), mix = (i) => (b ? lerp(a[i], b[i], k) : a[i]); N.x = mix(2); N.y = mix(3); N.z = mix(4); N.yaw = b ? a[5] + wrapAngle(b[5] - a[5]) * k : a[5]; N.act = ACTS[a[8]]; N.t = a[9] + (R - A.T) / 1000;
      if (b) { if (b[8] === a[8] && b[9] >= a[9]) N.t = lerp(a[9], b[9], k); else { const at = B.T - b[9] * 1000; if (R >= at) { N.act = ACTS[b[8]]; N.t = (R - at) / 1000; } } }
      N.hp = a[6]; N.max = a[7]; N.P = a[10] === this.slot ? g.player : this.mates.get(a[10]) || g.player; N.sees = !!(a[11] & 1); N.ground = !!(a[11] & 2); N.roll = !!(a[11] & 4); N.burst = a[12];
    }
  }
  /** Yiqilganda: sherik yonida 3 soniya tursa, o'yinchi turadi */
  #rescue(dt) {
    const g = this.g, P = g.player; if (!P.dead || g.ended || g.duel) { this.rev = 0; return; } let near = false; for (const m of this.mates.values()) if (m.live && !m.away && !m.dead && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < 2.2 && Math.abs(m.pos.y - P.pos.y) < 1.6) near = true;
    this.rev = clamp(this.rev + (near ? dt / 3 : -dt / 5), 0, 1); if (this.rev >= 1) { this.rev = 0; P.revive(0.4); this.say('u'); }
  }
  /** Host: tirik o'yinchi qolmadimi */
  lost(dt) { this.downT = this.team().every((p) => p.dead) ? this.downT + dt : 0; return this.downT > 0.9; }
  /** Host: hamma kuchaytirish tanladimi (30 soniyadan keyin kutilmaydi) */
  chosen(dt) { const n = this.g.done; if (this.g.upN >= n && this.team().every((p) => p === this.g.player || p.upN >= n)) { this.waitT = 0; return true; } if ((this.waitT += dt) < 30) return false; return true; }
  /** Yonida yiqilgan sherik (turg'azish yozuvi uchun) */
  helping() { const p = this.g.player.pos; if (this.g.player.dead || this.g.duel) return null; for (const m of this.mates.values()) if (m.dead && !m.away && Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < 2.2) return m; return null; }

  // ---------- ko'rsatkichlar ----------
  /** Radar ostidagi ro'yxat va sheriklar tepasidagi ism */
  #hud() {
    this.rows = new Map(); $('mates').replaceChildren(); $('tags').replaceChildren(); if (!this.on) return;
    for (const m of this.mates.values()) { const d = el('mate'), n = el('mn', m.name), b = el('bar'), i = el(''), t = el('tag'), tn = el('mn', m.name), tb = el('bar'), ti = el(''); for (const q of [d, t]) q.style.setProperty('--c', m.color); b.append(i); tb.append(ti); d.append(n, b); t.append(tn, tb); if (!m.foe || !this.g.duel?.big) $('mates').append(d); $('tags').append(t); this.rows.set(m, { d, t, i, ti, n, tn, key: '' }); }
  }
  /** Kamera yangilangandan keyin: yorliqlar joyi */
  draw(cam) {
    if (!this.on || !this.rows) return; const w = innerWidth, h = innerHeight;
    for (const [m, u] of this.rows) {
      const k = clamp(m.hp / m.maxHp, 0, 1), st = m.away ? 'away' : m.dead ? 'down' : '', key = Math.round(k * 50) + st + Math.round(m.rev * 25); if (key !== u.key) { u.key = key; const v = m.dead ? m.rev : k; u.i.style.transform = u.ti.style.transform = `scaleX(${v})`; u.d.className = 'mate ' + st; u.t.className = 'tag ' + st; u.n.textContent = u.tn.textContent = m.away ? tr`${m.name} (kutmoqda)` : m.dead ? tr`${m.name} yiqildi` : m.name; }
      const p = _p.set(m.pos.x, m.pos.y + (m.dead ? 0.9 : m.low ? 1.5 : 2.15), m.pos.z).project(cam), back = p.z > 1, edge = back || Math.abs(p.x) > 0.96 || Math.abs(p.y) > 0.9; if (!m.live || (edge && !m.dead) || (this.g.duel && (m.dead || (m.foe && !m.sees)))) { u.t.style.display = 'none'; continue; }
      let x = p.x, y = p.y; if (edge) { if (back) { x = -x; y = -y; } const s = Math.max(Math.abs(x) / 0.8, Math.abs(y) / 0.62, 1e-3); x /= s; y /= s; } u.t.style.display = ''; u.t.style.transform = `translate(${((x + 1) / 2 * w).toFixed(1)}px, ${((1 - y) / 2 * h).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
}
const _p = new THREE.Vector3(), wait = (ms) => new Promise((f) => setTimeout(f, ms));
