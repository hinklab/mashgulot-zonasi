import { V, clamp } from './util.js';
import { WEAPONS } from './weapons.js';

/** Qoidalar: 3 raundgacha, raund 90 soniya, uzilgan raqib 12 soniya kutiladi */
export const WINS = 3; const FIGHT = 90, COUNT = 3.4, OVER = 3.2, WAIT = 12, HP = 200, MAXR = 9;
const PHASE = ['wait', 'count', 'fight', 'over', 'end'];
/** Boshlanish joylari: ikkinchi o'yinchi markazga nisbatan qarama-qarshi tomonda turadi, orada to'siq bor */
const SPAWN = [[0, 24], [-24, 12], [25, 0], [-12, 25], [6, 24]];
/** Ikki tomon uchun teng taqsimlangan jon va o'qlar */
export const DUEL_SPOTS = [[20, -21, 'hp'], [-20, 21, 'hp'], [10, 18, 'ammo'], [-10, -18, 'ammo'], [26, 5, 'ammo'], [-26, -5, 'ammo']];

/**
 * 1x1 jang. Raundlarni host yuritadi, holat (raund, bosqich, vaqt, natijalar) har xabarda boradi, shuning uchun qayta kirgan o'yinchi ham davom eta oladi.
 * Zarar: otgan o'yinchi tekkanini o'z ekranida aniqlaydi, jonni esa faqat egasining qurilmasi kamaytiradi.
 */
export class Duel {
  constructor(g) { Object.assign(this, { g, round: 0, phase: 'wait', t: 0, res: [], winner: null, ko: 0, gone: 0, foeHp: HP, dealt: 0, beep: 0, shield: false, quit: false }); }
  get foe() { return this.g.net.mates.values().next().value; }
  get me() { return this.g.net.slot; }
  /** Harakat va otish yopiq: raund hali boshlanmagan */
  get still() { return this.phase === 'wait' || this.phase === 'count'; }
  wins(slot) { return this.res.filter((x) => x === slot).length; }
  get mine() { return this.wins(this.me); }
  get theirs() { return this.wins(1 - this.me); }
  get score() { return `${this.mine} : ${this.theirs}`; }

  // ---------- bosqichlar ----------
  /** O'yinchini raund boshiga qo'yadi */
  place(P) {
    const [x, z] = SPAWN[(Math.max(1, this.round) - 1) % SPAWN.length], k = this.me ? -1 : 1; P.pos.set(x * k, 0, z * k); P.yaw = P.facing = Math.atan2(-P.pos.x, -P.pos.z); P.lvx = P.lvz = 0;
    P.hp = P.maxHp = HP; P.owned = WEAPONS.length; P.critK = 1.5; P.shieldMax = 4; P.reserve = 270;
  }
  #enter(phase) {
    const g = this.g; this.phase = phase; this.beep = 0;
    if (phase === 'count') g.ui.toast(`${this.round}-RAUND`, this.round === 1 ? `${WINS} raund yutgan g\u2018olib` : `Hisob ${this.score}`);
    if (phase === 'fight') { g.audio.wave(); g.ui.toast('BOSHLANDI'); }
    if (phase === 'over') { const w = this.res[this.res.length - 1], me = w === this.me; g.ui.toast(w < 0 ? 'DURANG' : me ? 'RAUND SIZNIKI' : 'RAUND RAQIBNIKI', `Hisob ${this.score}`); if (w >= 0) me ? g.audio.shieldOn() : g.audio.shieldOff(); g.shots.length = 0; }
    if (phase === 'end') { g.ended = this.winner < 0 ? 'draw' : this.winner === this.me ? 'win' : 'lose'; g.endT = this.quit ? 0.9 : 0.4; }
  }
  #round(n) { this.round = n; this.ko = 0; this.shield = false; this.g.newRound(); }
  #next() { this.#round(this.round + 1); this.t = COUNT; this.#enter('count'); }
  #decide(w) { this.res.push(w); this.t = OVER; this.#enter('over'); }
  #finish(w) { this.winner = w; this.#enter('end'); }

  // ---------- tarmoq ----------
  state() { return [this.round, PHASE.indexOf(this.phase), Math.round(this.t * 100) / 100, this.res, this.winner, this.foeHp]; }
  /** Hostdan kelgan holat */
  sync([round, ph, t, res, winner, hp]) {
    if (this.phase === 'end') return; const first = !this.round && round, phase = PHASE[ph]; this.res = res; this.t = t; this.winner = winner;
    if (round !== this.round) { this.#round(round); if (first && phase === 'fight') this.g.player.hp = clamp(hp, 1, HP); }        // sahifani yangilab jonni tiklab bo'lmaydi
    if (phase !== this.phase) this.#enter(phase);
  }
  /** Raqib o'qi tegdi. false - hisoblanmadi (qalqon, dumalash yoki raund tugagan) */
  struck(m, round, dmg) { if (round !== this.round || this.phase !== 'fight' || !(dmg > 0)) return false; return this.g.player.hurt(Math.min(dmg, 400), m.pos.clone()); }

  // ---------- har qadamda ----------
  update(dt) {
    const g = this.g, P = g.player, foe = this.foe; this.t = Math.max(0, this.t - dt); if (this.phase === 'end') return;
    // Raqib yo'q yoki oynasini yopgan: biroz kutiladi, keyin g'alaba. O'zimizning aloqamiz uzilgan bo'lsa, hisoblanmaydi
    if (!g.net.ws) return; const lost = this.round && (!foe || foe.away); if (this.quit) { this.#finish(this.me); return; }
    if (lost) { const was = Math.ceil(WAIT - this.gone); this.gone += dt; const n = Math.ceil(WAIT - this.gone); if (n !== was || this.gone === dt) g.ui.toast('RAQIB UZILDI', `${Math.max(0, n)} soniya kutamiz`); if (this.gone > WAIT) { this.quit = true; this.#finish(this.me); return; } } else if (this.gone) { this.gone = 0; g.ui.toast('RAQIB QAYTDI'); }
    if (this.phase === 'count') { const n = Math.ceil(this.t); if (n !== this.beep && n > 0 && n < 4) { this.beep = n; g.audio.tone({ dur: 0.09, f: 440, type: 'triangle', v: 0.2 }); if (n < 3) g.ui.toast(String(n), `${this.round}-raund`); } }
    if (!g.net.host || !foe) return; const ready = foe.live && foe.upN === this.round; if (ready) this.foeHp = Math.max(0, foe.hp);
    if (this.phase === 'wait') { if (foe.live) this.#next(); }
    else if (this.phase === 'count') { if (this.t <= 0 && ready) { this.t = FIGHT; this.#enter('fight'); } }
    else if (this.phase === 'fight') {
      const a = P.dead, b = ready && foe.dead;
      if (a || b) { if ((this.ko += dt) > 0.4) this.#decide(a && b ? -1 : b ? this.me : foe.slot); }        // bir vaqtda yiqilishsa, ikkinchi xabar ulgurishi uchun
      else if (this.t <= 0) this.#decide(Math.round(P.hp) === Math.round(foe.hp) ? -1 : P.hp > foe.hp ? this.me : foe.slot);
      else if (!this.shield && this.t < FIGHT - 25) { this.shield = true; this.#dropShield(P.pos, foe.pos); }
    } else if (this.phase === 'over' && this.t <= 0) {
      const a = this.mine, b = this.theirs; if (a >= WINS || b >= WINS || this.res.length >= MAXR) this.#finish(a === b ? -1 : a > b ? this.me : foe.slot); else this.#next();
    }
  }
  /** 25 soniyadan keyin ikkalasiga deyarli teng uzoqlikdagi ochiq joyda qalqon paydo bo'ladi */
  #dropShield(a, b) {
    const g = this.g, w = g.world, p = V(); let best = null, bk = 1e9;
    for (let i = 0; i < 40; i++) { const x = Math.random() * 44 - 22, z = Math.random() * 44 - 22; p.set(x, 0.1, z); w.resolve(p, 0.6, 1.8); if (Math.hypot(p.x - x, p.z - z) > 0.05 || w.ground(x, z, 0.5, 3) > 0.1) continue; const k = Math.abs(Math.hypot(x - a.x, z - a.z) - Math.hypot(x - b.x, z - b.z)); if (k < bk) { bk = k; best = [x, z]; } }
    if (best) g.addPickup(best[0], best[1], 'shield', true);
  }
}
