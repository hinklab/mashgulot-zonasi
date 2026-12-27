import { tr } from './i18n.js';

const TURN = 0.9, WALK = 3.5, OK = 0.7;        // necha radian burilsa va necha metr yurilsa yetarli; OK - bajarilgan qadam yashil bo'lib turadigan vaqt
/**
 * Qadamlar tartib bilan. hold - bajarilguncha robotlar kelmaydi, when - qachon kerak bo'ladi, max - necha soniya ko'rsatiladi (o'yinchi to'xtab qolmasin),
 * keys - klaviaturadagi tugmalar, btn - telefondagi tugma: u yonib turadi, touch - telefondagi matn (tugmasi yo'q harakatlar uchun).
 */
export const STEPS = [
  { id: 'move', hold: true, max: 14, text: tr('Yuring'), touch: tr('Chap tomonda barmog\u2018ingizni suring'), keys: ['W', 'A', 'S', 'D'], btn: 'stick', done: (L) => L.walk > WALK },
  { id: 'look', hold: true, max: 14, text: tr('Atrofga qarang'), touch: tr('O\u2018ng tomonda barmog\u2018ingizni suring'), keys: [tr('Sichqoncha')], done: (L) => L.turn > TURN },
  { id: 'jump', hold: true, max: 8, text: tr('Sakrang'), keys: ['Space'], btn: 'tJump', done: (L, P) => !!P.vault || P.vel.y > 3 },
  { id: 'fire', text: tr('Robotni otib tushiring'), keys: [tr('Chap tugma')], btn: 'tFire', when: (L, P, g) => g.enemies.some((e) => e.dist < 40), done: (L, P, g) => g.kills > 0 },
  { id: 'roll', max: 8, text: tr('Robot yaqin, dumalab qoching'), keys: ['C'], btn: 'tRoll', when: (L, P, g) => g.enemies.some((e) => e.dist < 6), done: (L, P) => P.rollT >= 0 || P.slideT >= 0 },
  { id: 'reload', max: 8, text: tr('O\u2018q kam, qayta o\u2018qlang'), keys: ['R'], btn: 'tReload', when: (L, P) => P.mag <= P.magSize * 0.34 && P.spare > 0, done: (L, P) => P.reloadT >= 0 },
];

/**
 * 1-level boshidagi o'rgatish: jang ichida, bittadan. O'yinchi o'zi bilib qilgan harakat so'ralmaydi.
 * Birinchi robot yengilguncha robotlar zarar yetkazmaydi. Faqat yakka o'yinda va 1-levelni hali o'tmagan odamga chiqadi.
 */
export class Lesson {
  static need(g, level) { return g.levelNo === 1 && !g.net.on && !g.prog.done(level) && !Lesson.#seen(g); }
  /** Yangi o'yinchi: birorta level o'tmagan, zavodda natijasi yo'q va o'rgatishni tugatmagan. "O'ynash" uni levellar oynasisiz to'g'ri 1-levelga kiritadi */
  static fresh(g) { return !g.prog.free && !g.prog.total && !g.best && !Lesson.#seen(g); }
  /** Brauzer xotirasi yopiq bo'lsa ham, sahifa yopilguncha ikkinchi marta o'rgatilmaydi */
  static #seen(g) { return !!g.taught || !!g.store.get('lesson', false); }
  constructor(g) { this.g = g; this.left = STEPS.map((s) => ({ s, t: 0 })); this.now = null; this.ok = 0; this.walk = this.turn = 0; this.x = null; }
  /** Robotlar hali kutib tursinmi */
  get hold() { return this.left.some((q) => q.s.hold); }
  #has(id) { return this.left.some((q) => q.s.id === id); }
  update(dt) {
    const g = this.g, P = g.player, busy = P.dead || g.ui.toastT > 0;
    if (this.x !== null) { this.walk += Math.min(1, Math.hypot(P.pos.x - this.x, P.pos.z - this.z)); this.turn += Math.abs(Math.atan2(Math.sin(P.yaw - this.yaw), Math.cos(P.yaw - this.yaw))); } this.x = P.pos.x; this.z = P.pos.z; this.yaw = P.yaw;
    if (this.#has('fire')) P.invuln = Math.max(P.invuln, 0.2);
    this.left = this.left.filter((q) => { if (!q.s.done(this, P, g)) return !(q.t > q.s.max); if (q === this.now) { this.ok = OK; g.audio.ready(); } return false; });
    if ((this.ok -= dt) > 0) { g.ui.lesson(this.now.s, true); return; }
    const first = this.left[0]; this.now = busy || !first ? null : first.s.hold || first.s.id === 'fire' ? (!first.s.when || first.s.when(this, P, g) ? first : null) : this.left.find((q) => q === this.now || q.s.when(this, P, g)) || null;
    if (this.now) this.now.t += dt; g.ui.lesson(this.now?.s || null);
    if (!this.left.length) this.finish();
  }
  /** Hammasi ko'rsatildi: qaytib chiqmaydi */
  finish() { this.over = this.g.taught = true; this.g.store.set('lesson', true); this.g.ui.lesson(null); }
  dispose() { this.g.ui.lesson(null); }
}
