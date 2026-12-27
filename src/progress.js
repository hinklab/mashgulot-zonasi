import { tr } from './i18n.js';
import { LEVELS } from './levels.js';
import { WEAPONS, UPGRADES, STATS, advise } from './weapons.js';

/** Vaqtincha beriladigan kuchaytirishlar: har biri hamma o'yin uslubiga yaraydi */
const LEND = ['dmg', 'hp', 'reload', 'leech'];
const KEY = 'progress', VERSION = 1, int = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

/**
 * Doimiy yutuqlar: o'tilgan levellar, yulduzlar va kuchaytirishlar. Hammasi bitta yozuvda va versiya raqami bilan turadi, keyin serverga ko'chirish oson.
 * Yozuv: { v, levels: { id: { clean, fast, time } }, ups: { id: soni }, offer: [id, id, id] }
 * Ochiq qurollar, ochiq levellar va olinmagan kuchaytirishlar soni saqlanmaydi, o'tilgan levellardan hisoblanadi: ular hech qachon bir-biriga zid kelmaydi.
 */
export class Progress {
  /** free - hamma level ochiq (faqat ishlab chiqishda: ?ochiq) */
  constructor(store, levels = LEVELS, free = false) { this.store = store; this.free = free; this.all = levels; this.load(); }
  /** Boshqa oynada o'ynalgan bo'lishi mumkin, shuning uchun har o'zgarishdan oldin qayta o'qiladi. Buzilgan yozuv o'yinni to'xtatmaydi */
  load() {
    if (this.saved === false) return this;        // xotira yopiq: yutuqlar hech bo'lmasa sahifa yopilguncha turadi
    const d = this.store.get(KEY, null) || {}, L = d.levels && typeof d.levels === 'object' ? d.levels : {}, U = d.ups && typeof d.ups === 'object' ? d.ups : {};
    this.levels = {}; for (const [id, x] of Object.entries(L)) if (x && typeof x === 'object') this.levels[id] = { clean: !!x.clean, fast: !!x.fast, time: Number.isFinite(x.time) ? x.time : 0 };
    this.ups = {}; for (const u of UPGRADES) { const n = int(U[u.id], u.max); if (n) this.ups[u.id] = n; }
    this.offer = Array.isArray(d.offer) ? d.offer.filter((id) => UPGRADES.some((u) => u.id === id)) : []; return this;
  }
  #save() { this.saved = this.store.set(KEY, { v: VERSION, levels: this.levels, ups: this.ups, offer: this.offer }) !== false; }

  done(lv) { return !!this.levels[lv.id]; }
  open(lv) { const i = this.all.indexOf(lv); return this.free || this.done(lv) || this.all.slice(0, Math.max(0, i)).every((l) => this.done(l)); }
  stars(lv) { const x = this.levels[lv.id]; return x ? 1 + x.clean + x.fast : 0; }
  get total() { return this.all.reduce((s, l) => s + this.stars(l), 0); }
  /** Davom ettiriladigan level: birinchi o'tilmagani, hammasi o'tilgan bo'lsa oxirgisi */
  get current() { return this.all.find((l) => !this.done(l)) || this.all.at(-1); }
  after(lv) { return this.all[this.all.indexOf(lv) + 1] || null; }
  /** Nechta qurol ochiq */
  get guns() { return this.all.reduce((n, l) => (this.done(l) && l.gives ? Math.max(n, l.gives + 1) : n), 1); }
  /** Tanlanmagan kuchaytirishlar soni: har o'tilgan level bitta beradi */
  get owed() { const got = Object.values(this.ups).reduce((s, n) => s + n, 0), room = UPGRADES.some((u) => (this.ups[u.id] || 0) < u.max); return room ? Math.max(0, this.all.filter((l) => this.done(l)).length - got) : 0; }
  get list() { return UPGRADES.filter((u) => this.ups[u.id]).map((u) => ({ ...u, n: this.ups[u.id] })); }

  /** Level o'tildi. Yulduzlar yig'iladi: bir safar yiqilmasdan, boshqa safar tez o'tilsa, uchalasi ham beriladi */
  finish(lv, { falls, fast, time }) {
    this.load(); const old = this.levels[lv.id], was = this.stars(lv), guns = this.guns, best = !!old && time < old.time;
    this.levels[lv.id] = { clean: !falls || !!old?.clean, fast: fast || !!old?.fast, time: old ? Math.min(old.time, time) : time }; this.#save();
    return { first: !old, was, stars: this.stars(lv), best, gun: this.guns > guns ? this.guns - 1 : 0 };
  }

  /** Kuchaytirishlar qo'shilgan ko'rsatkichlar (miltiq bilan) */
  stats(ups = this.ups) { const P = { ...STATS, hp: STATS.maxHp, spears: 0, reload: 1.6, get reloadTime() { return this.reload * this.reloadK; } }; for (const u of UPGRADES) for (let i = 0; i < (ups[u.id] || 0); i++) u.f(P); return P; }
  /**
   * Sheriklar bilan o'ynalganda kuchi yetmagan odamga shu level uchun vaqtincha qo'shiladigan narsalar: levelgacha o'zi yetib kelganda nechta kuchaytirish va qaysi qurollar bo'lsa, shuncha.
   * guns - jami ochiq qurollar, ups - qo'shiladigan kuchaytirishlar, names - ularning nomlari (hech narsa yetishmasa bo'sh). Xotiraga yozilmaydi.
   */
  loan(lv) {
    const i = Math.max(0, this.all.indexOf(lv)), guns = Math.max(this.guns, ...this.all.slice(0, i).map((l) => (l.gives || 0) + 1)), ups = {}, has = (id) => (this.ups[id] || 0) + (ups[id] || 0);
    for (let n = i - Object.values(this.ups).reduce((s, k) => s + k, 0); n > 0; n--) { const id = LEND.reduce((a, b) => (has(b) < has(a) ? b : a)); ups[id] = (ups[id] || 0) + 1; }
    return { guns, ups, names: [...WEAPONS.slice(this.guns, guns).map((w) => w.name), ...UPGRADES.filter((u) => ups[u.id]).map((u) => u.name + (ups[u.id] > 1 ? ` \u00d7${ups[u.id]}` : ''))] };
  }
  /** Level boshida o'yinchiga beradi. extra - loan() natijasi */
  give(P, extra) { const ups = { ...this.ups }; for (const [id, n] of Object.entries(extra?.ups || {})) ups[id] = (ups[id] || 0) + n; P.owned = extra?.guns || this.guns; for (const u of UPGRADES) for (let i = 0; i < (ups[u.id] || 0); i++) u.f(P); return ups; }
  /** Uchta taklif. Sahifa yopilib ochilsa ham o'zgarmaydi: yoqmagan taklifni yangilab bo'lmaydi. run - oxirgi o'yin: { falls, shotsHit, shotsCrit } */
  choices(run = {}, rnd = Math.random) {
    const P = this.stats(), free = UPGRADES.filter((u) => (this.ups[u.id] || 0) < u.max), keep = this.offer.filter((id) => free.some((u) => u.id === id));
    if (keep.length < Math.min(3, free.length)) { const rest = free.map((u) => u.id).filter((id) => !keep.includes(id)); while (keep.length < 3 && rest.length) keep.push(rest.splice(Math.floor(rnd() * rest.length), 1)[0]); this.offer = keep; this.#save(); }
    const L = keep.slice(0, 3).map((id) => { const u = free.find((x) => x.id === id); return { ...u, n: this.ups[id] || 0, rows: u.rows(P).filter((r) => r[0] !== tr('Hozirgi jon')) }; });
    const A = advise(L, { ...P, shotsHit: run.shotsHit || 0, shotsCrit: run.shotsCrit || 0 }, 0, { falls: run.falls || 0, boss: this.current.parts.some((p) => p.waves.some((w) => w.boss)) }); for (const u of L) if (u.id === A?.id) u.why = A.why; return L;
  }
  pick(id) { this.load(); if (!this.owed || !this.offer.includes(id)) return false; this.ups[id] = (this.ups[id] || 0) + 1; this.offer = []; this.#save(); return true; }
}
