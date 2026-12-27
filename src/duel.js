import { tr } from './i18n.js';
import { V, clamp } from './util.js';
import { WEAPONS } from './weapons.js';

/** Qoidalar: 3 raundgacha; raund 90 soniya, har jamoaga qo'shilgan odam uchun yana 20; raqiblarning hammasi uzilsa, 30 soniya kutiladi */
export const WINS = 3; const FIGHT = 90, MORE = 20, COUNT = 3.4, OVER = 3.2, WAIT = 30, HP = 200, MAXR = 9;
const PHASE = ['wait', 'count', 'fight', 'over', 'end'];
/** Boshlanish joylari: ikkinchi jamoa markazga nisbatan qarama-qarshi tomonda turadi, orada to'siq bor */
const SPAWN = [[0, 24], [-24, 12], [25, 0], [-12, 25], [6, 24]], GAP = 2.2;
/** Ikki tomon uchun teng taqsimlangan jon va o'qlar; jamoalar katta bo'lsa, yana qo'shiladi */
const SPOTS = [[20, -21, 'hp'], [-20, 21, 'hp'], [10, 18, 'ammo'], [-10, -18, 'ammo'], [26, 5, 'ammo'], [-26, -5, 'ammo']], EXTRA = [[-21, -20, 'hp'], [21, 20, 'hp']];

/**
 * Jang: 1x1 dan 4x4 gacha, jamoalar teng bo'lmasligi ham mumkin. Raundlarni host yuritadi, holat (raund, bosqich, vaqt, natijalar, jonlar) har xabarda boradi,
 * shuning uchun qayta kirgan o'yinchi ham davom eta oladi. Jamoa (side) 0 yoki 1; res - raundlarni yutgan jamoalar (-1 durang).
 * Zarar: otgan o'yinchi tekkanini o'z ekranida aniqlaydi, jonni esa faqat egasining qurilmasi kamaytiradi. O'z jamoasiga zarar yo'q.
 */
export class Duel {
  constructor(g) {
    const A = g.net.all, n = [0, 1].map((t) => A.filter((x) => x.t === t).length); Object.assign(this, { g, side: g.net.side, big: A.length > 2, len: FIGHT + MORE * (Math.max(...n) - 1), round: 0, phase: 'wait', t: 0, res: [], winner: null, ko: 0, hold: 0, gone: 0, hp: Array(8).fill(HP), kills: Array(8).fill(0), by: -1, dealt: 0, beep: 0, shield: false, quit: '', eye: -1 });
    this.names = Object.fromEntries(A.map((x) => [x.s, x])); this.rivals = A.filter((x) => x.t !== this.side).map((x) => x.n);
  }
  get spots() { return this.big ? SPOTS.concat(EXTRA) : SPOTS; }
  /** Harakat va otish yopiq: raund hali boshlanmagan */
  get still() { return this.phase === 'wait' || this.phase === 'count'; }
  wins(side) { return this.res.filter((x) => x === side).length; }
  get mine() { return this.wins(this.side); }
  get theirs() { return this.wins(1 - this.side); }
  get score() { return `${this.mine} : ${this.theirs}`; }
  mates(foe) { return [...this.g.net.mates.values()].filter((m) => m.foe === foe); }
  /** Tiriklar soni: [biz, raqib] */
  get alive() { const n = (foe) => this.mates(foe).filter((m) => m.live && !m.dead).length; return [n(false) + (this.g.player.dead ? 0 : 1), n(true)]; }

  // ---------- kuzatuv ----------
  /** Yiqilgan o'yinchi raund oxirigacha tirik sherigini kuzatadi */
  get watch() { const P = this.g.player; if (!P.dead || P.deadT < 1.7 || this.phase !== 'fight') return null; const L = this.mates(false).filter((m) => m.live && !m.dead && !m.gone); return L.find((m) => m.slot === this.eye) || L[0] || null; }
  /** Keyingi sherikka o'tish */
  turn() { const m = this.watch, L = this.mates(false).filter((x) => x.live && !x.dead && !x.gone); if (m) this.eye = L[(L.indexOf(m) + 1) % L.length].slot; }

  // ---------- bosqichlar ----------
  /** O'yinchini raund boshiga qo'yadi. Jamoa a'zolari yonma-yon, ochiq joylarga turadi */
  place(P) {
    const N = this.g.net, w = this.g.world, i = Math.max(0, N.all.filter((x) => x.t === this.side).map((x) => x.s).sort().indexOf(N.slot)), [x, z] = SPAWN[(Math.max(1, this.round) - 1) % SPAWN.length], k = this.side ? -1 : 1, d = Math.hypot(x, z), p = V(); let at = [x * k, z * k], n = 0;
    for (const o of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) { const a = (x - (z / d) * o * GAP) * k, b = (z + (x / d) * o * GAP) * k; if (o) { if (!w.inside(a, b, 2) || w.ground(a, b, 0.6, 3) > 0.1) continue; p.set(a, 0.1, b); w.resolve(p, 0.6, 1.8); if (Math.hypot(p.x - a, p.z - b) > 0.05) continue; } at = [a, b]; if (n++ === i) break; }
    P.pos.set(at[0], 0, at[1]); P.yaw = P.facing = Math.atan2(-P.pos.x, -P.pos.z); P.lvx = P.lvz = 0; P.hp = P.maxHp = HP; P.owned = WEAPONS.length; P.critK = 1.5; P.shieldMax = 4; P.reserve = 270;
  }
  #enter(phase) {
    const g = this.g, big = this.big; this.phase = phase; this.beep = this.hold = 0;
    if (phase === 'count') g.ui.toast(tr`${this.round}-RAUND`, this.round === 1 ? big ? tr`${WINS} raund yutgan jamoa g\u2018olib` : tr`${WINS} raund yutgan g\u2018olib` : tr`Hisob ${this.score}`);
    if (phase === 'fight') { g.audio.wave(); g.ui.toast(tr('BOSHLANDI')); }
    if (phase === 'over') { const w = this.res[this.res.length - 1], me = w === this.side; g.ui.toast(w < 0 ? tr('DURANG') : me ? (big ? tr('RAUND BIZNIKI') : tr('RAUND SIZNIKI')) : tr('RAUND RAQIBNIKI'), tr`Hisob ${this.score}`); if (w >= 0) me ? g.audio.shieldOn() : g.audio.shieldOff(); g.shots.length = 0; }
    if (phase === 'end') { g.ended = this.winner < 0 ? 'draw' : this.winner === this.side ? 'win' : 'lose'; g.endT = this.quit ? 0.9 : 0.4; }
  }
  #round(n) { this.round = n; this.ko = 0; this.by = -1; this.eye = -1; this.shield = false; this.hp.fill(HP); this.g.newRound(); }
  #next() { this.#round(this.round + 1); this.t = COUNT; this.#enter('count'); }
  #decide(w) { this.res.push(w); this.t = OVER; this.#enter('over'); }
  #finish(w) { this.winner = w; this.#enter('end'); }

  // ---------- tarmoq ----------
  state() { return [this.round, PHASE.indexOf(this.phase), Math.round(this.t * 100) / 100, this.res, this.winner, this.hp, this.kills]; }
  /** Hostdan kelgan holat */
  sync([round, ph, t, res, winner, hp, kills]) {
    if (this.phase === 'end') return; const first = !this.round && round, phase = PHASE[ph], P = this.g.player; this.res = res; this.t = t; this.winner = winner; this.kills = kills; const mine = hp[this.g.net.slot];
    if (round !== this.round) this.#round(round); this.hp = hp; if (phase !== this.phase) this.#enter(phase);
    if (first && phase === 'fight') { if (mine > 0) P.hp = clamp(mine, 1, HP); else { this.by = -2; P.hurt(HP, null); } }        // sahifani yangilab jonni tiklab bo'lmaydi
  }
  /** Raqib o'qi tegdi. false - hisoblanmadi (boshqa odamga otilgan, qalqon, dumalash yoki raund tugagan) */
  struck(m, round, dmg, to) { if (to !== this.g.net.slot || !m.foe || round !== this.round || this.phase !== 'fight' || !(dmg > 0)) return false; this.by = m.slot; return this.g.player.hurt(Math.min(dmg, 400), m.pos.clone()); }
  /** Kimdir yiqildi. by - kim yiqitgani (bochka yoki o'zi bo'lsa, hisoblanmaydi) */
  fell(who, by) {
    const g = this.g, a = this.names[by], b = this.names[who]; if (!b) return; const real = a && a.t !== b.t; if (real) this.kills[by]++;
    if (real && by === g.net.slot) { g.ui.hit(true, true); g.audio.kill(); } if (this.big || who !== g.net.slot) g.ui.feed(this.big && real ? `${a.n} \u2192 ${b.n}` : tr`${b.n} yiqildi`);
  }

  // ---------- har qadamda ----------
  update(dt) {
    const g = this.g, P = g.player, N = g.net; if (this.phase === 'end') return; if (!N.ws) { this.t = Math.max(0, this.t - dt); return; }        // o'zimizning aloqamiz uzilgan: raqib uchun vaqt hisoblanmaydi
    if (!N.all.some((x) => x.t !== this.side)) { this.quit = 'left'; this.#finish(this.side); return; }
    // Raqiblarning birortasi ham aloqada emas: raund vaqti to'xtaydi, 30 soniyadan keyin jang tugaydi
    const M = [...N.mates.values()], many = this.rivals.length > 1, off = !M.some((m) => m.foe && !m.gone);
    if (off) { const was = Math.ceil(WAIT - this.gone); this.gone += dt; const n = Math.ceil(WAIT - this.gone); if (n !== was || this.gone === dt) g.ui.toast(many ? tr('RAQIBLAR UZILDI') : tr('RAQIB UZILDI'), tr`${Math.max(0, n)} soniya kutamiz`); if (this.gone >= WAIT) { this.quit = 'lost'; this.#finish(this.side); } return; }
    if (this.gone) { this.gone = 0; g.ui.toast(tr('RAQIB QAYTDI')); } this.t = Math.max(0, this.t - dt); this.hold += dt;
    if (this.phase === 'count') { const n = Math.ceil(this.t); if (n !== this.beep && n > 0 && n < 4) { this.beep = n; g.audio.tone({ dur: 0.09, f: 440, type: 'triangle', v: 0.2 }); if (n < 3) g.ui.toast(String(n), tr`${this.round}-raund`); } }
    if (!N.host) return;
    // Oynasini yopib, yangi raundga o'tmagan odam hisobga olinmaydi; endi kirayotgani (ok emas) kutiladi
    const all = [{ t: this.side, pos: P.pos, hp: P.hp, dead: P.dead, ok: true, s: N.slot }]; for (const m of M) { const ok = m.live && m.upN === this.round; if (m.live && (ok || !m.gone)) all.push({ t: m.side, pos: m.pos, hp: m.hp, dead: ok && m.dead, ok, s: m.slot }); }
    const T = [0, 1].map((t) => all.filter((x) => x.t === t)); if (!T[0].length || !T[1].length) return; if (this.round) for (const x of all) if (x.ok) this.hp[x.s] = x.dead ? 0 : Math.max(0, Math.ceil(x.hp));
    if (this.phase === 'wait') { if (M.every((m) => m.live || m.gone) || this.hold > 8) this.#next(); }
    else if (this.phase === 'count') { if (this.t <= 0 && T.every((L) => L.some((x) => x.ok)) && (all.every((x) => x.ok) || this.hold > COUNT + 5)) { this.t = this.len; this.#enter('fight'); } }
    else if (this.phase === 'fight') {
      const [a, b] = T.map((L) => L.every((x) => x.dead)), sum = (L) => L.reduce((s, x) => s + (x.dead || !x.ok ? 0 : Math.round(x.hp)), 0);
      if (a || b) { if ((this.ko += dt) > 0.4) this.#decide(a && b ? -1 : b ? 0 : 1); }        // bir vaqtda yiqilishsa, ikkinchi xabar ulgurishi uchun
      else if (this.t <= 0) { const x = sum(T[0]), y = sum(T[1]); this.#decide(x === y ? -1 : x > y ? 0 : 1); }
      else if (!this.shield && this.t < this.len - 25) { this.shield = true; const mid = (L) => { const A = L.filter((x) => !x.dead); return { x: A.reduce((s, q) => s + q.pos.x, 0) / A.length, z: A.reduce((s, q) => s + q.pos.z, 0) / A.length }; }; this.#dropShield(mid(T[0]), mid(T[1])); }
    } else if (this.phase === 'over' && this.t <= 0) {
      const a = this.wins(0), b = this.wins(1); if (a >= WINS || b >= WINS || this.res.length >= MAXR) this.#finish(a === b ? -1 : a > b ? 0 : 1); else this.#next();
    }
  }
  /** 25 soniyadan keyin ikkala tomonga deyarli teng uzoqlikdagi ochiq joyda qalqon paydo bo'ladi */
  #dropShield(a, b) {
    const g = this.g, w = g.world, p = V(); let best = null, bk = 1e9;
    for (let i = 0; i < 40; i++) { const x = Math.random() * 44 - 22, z = Math.random() * 44 - 22; p.set(x, 0.1, z); w.resolve(p, 0.6, 1.8); if (Math.hypot(p.x - x, p.z - z) > 0.05 || w.ground(x, z, 0.5, 3) > 0.1) continue; const k = Math.abs(Math.hypot(x - a.x, z - a.z) - Math.hypot(x - b.x, z - b.z)); if (k < bk) { bk = k; best = [x, z]; } }
    if (best) g.addPickup(best[0], best[1], 'shield', true);
  }
}
