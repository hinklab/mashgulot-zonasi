/**
 * O'lchov: necha marta kirildi, jang boshlandi va qayerda tashlab ketildi. Faqat umumiy sonlar yig'iladi.
 * Serverga "shu kunning shu soniga 1 qo'sh" degan xabar ketadi, xolos: ism, o'yinchi yoki qurilma raqami, aniq vaqt yuborilmaydi, shuning uchun serverda bir odamni boshqasidan ajratib bo'lmaydi.
 * Birinchi marta kirgani yoki ertasiga qaytganini qurilmaning o'zi biladi va serverga faqat natijasini aytadi.
 *
 * Tashrif - o'yin ochilgandan tashlab ketilguncha, orada yarim soatgacha tanaffus bilan. Har tashrif shu sonlarga qo'shiladi:
 *   open, new, back - kirdi, birinchi marta kirdi, birinchi kunining ertasiga qaytdi
 *   start, min, sec - jang boshladi, 1 daqiqa jang qildi, necha soniya jang qildi (shug'ullanish zonasi hisobga kirmaydi)
 *   in:joy, at:joy  - shu joyga yetdi, shu joyda chiqib ketdi (at: bitta tashrifda bitta). Joylar: #place
 *   fps0, fps1, fps2 - jangdagi o'rtacha tezlik soniyasiga 30 kadrdan past, 30-49, 50 va undan yuqori (bitta tashrifda bitta)
 */
const KEY = 'stat', GAP = 30 * 60e3;
/** Kun raqami, Toshkent vaqti bilan. Serverda ham shunday hisoblanadi (server/count.js) */
export const dayOf = (t) => Math.floor((t + 5 * 36e5) / 864e5);

export class Stats {
  /** send - xabarni yuboradi; old - o'lchovdan oldin ham o'ynagan odam, u yangi hisoblanmaydi */
  constructor(store, send, { phone = false, old = false, now = Date.now } = {}) { Object.assign(this, { store, send, phone, old, now, g: null, broken: false, on: false, t0: 0, f0: 0, r: {}, v: null }); }

  /** Sahifa ko'rindi: yangi tashrif, yarim soat ichida qaytgan bo'lsa esa o'shaning davomi. Telefon brauzeri sahifani tez-tez qayta yuklaydi, shuning uchun tashrif xotirada turadi */
  show() {
    const t = this.now(), day = dayOf(t), s = this.store.get(KEY, null), r = (this.r = s && typeof s === 'object' ? s : this.r); this.on = false; if (r.v?.sent && Math.abs(t - r.v.t) < GAP) { this.v = r.v; return; }
    const got = { open: 1 }; if (r.first === undefined) { r.first = this.old ? 0 : day; if (!this.old) got.new = 1; } else if (day - r.first === 1 && r.last !== day) got.back = 1;
    r.last = day; this.v = r.v = { day, t, at: '', got, sec: 0, n: 0, sent: {} }; this.#tell();
  }
  /** Sahifa yashirildi yoki yopildi: odam qaytmasligi mumkin, shuning uchun hammasi hozir aytiladi */
  hide() { if (!this.v) return; this.look(); this.#tell(); }

  /** O'yin tayyor bo'ldi */
  watch(g) { this.g = g; this.look(); }

  /** Qayerda turibdi. Menyuga qaytgan odamning joyi - oxirgi o'ynagan joyi: u aynan o'sha yerda to'xtagan */
  get #place() {
    const g = this.g, at = this.v.at; if (this.broken) return 'fail'; if (!g) return at || 'load';
    if (g.state === 'menu') return g.net.room || g.net.seek ? 'wait' : ['', 'load', 'fail'].includes(at) ? 'menu' : at;
    return g.camp ? `${g.levelNo}.${g.ended === 'win' ? 'w' : g.camp.part + 1}` : g.mode === 'range' || g.mode === 'duel' ? g.mode : 'yard';
  }
  /** Har soniyada: joyi, jang vaqti va chizilgan kadrlar. Kadr chizilmagan vaqt (ustini boshqa oyna yopgan, kompyuter uxlagan) jangga kirmaydi */
  look(t = performance.now()) {
    const g = this.g, v = this.v; if (!v) return; const at = this.#place, f = g ? g.meter.all : 0, s = (t - this.t0) / 1000, on = !!g && g.state === 'play' && !g.hold && at !== 'range';
    if (at !== v.at) { v.at = at; if (at !== 'load') v.got['in:' + at] = 1; }
    if (on) { v.got.start = 1; if (this.on && s < 3 && f > this.f0) { v.sec += s; v.n += f - this.f0; } } Object.assign(this, { on, t0: t, f0: f });
  }
  /** Avval aytilganidan farqini aytadi. Odam qaytib kelib davom etgan bo'lsa, at: va fps eski sonidan ayirilib, yangisiga qo'shiladi */
  #tell() {
    const v = this.v, k = { ...v.got }, d = {}, f = v.n / v.sec; v.t = this.now(); if (v.at) k['at:' + v.at] = 1; if (v.sec >= 1) k.sec = Math.round(v.sec); if (v.sec >= 60) k.min = 1; if (v.sec >= 5) k['fps' + (f < 30 ? 0 : f < 50 ? 1 : 2)] = 1;
    for (const x in { ...v.sent, ...k }) { const n = (k[x] || 0) - (v.sent[x] || 0); if (n) d[x] = n; }
    if (Object.keys(d).length && this.send({ day: v.day, ph: +this.phone, k: d }) !== false) v.sent = k; this.store.set(KEY, this.r);
  }
}

/** Hech narsa yozmaydigan xotira. Portalda (CrazyGames) o'lchov o'yinchining brauzeriga iz qoldirmaydi: tashrif sahifa ochiq turguncha esda turadi, "birinchi marta" va "ertasiga qaytdi" sanalmaydi, ularni portalning o'zi ko'rsatadi */
export const NOWHERE = { get: (k, d) => d, set: () => true };
/** Sanashni boshlaydi. ?sanoq=0 bilan ochilgan qurilma (o'yin egasiniki) sanalmaydi, ?sanoq=1 uni qaytaradi. server bo'sh bo'lsa (fayldan ochilgan o'yin), hech narsa yuborilmaydi */
export function startStats(store, server, portal = false) {
  const q = new URLSearchParams(location.search).get('sanoq'), url = server.replace(/^ws/, 'http') + '/son'; if (q) store.set('sanoq', q !== '0');
  const S = new Stats(portal ? NOWHERE : store, (m) => navigator.sendBeacon?.(url, JSON.stringify(m)), { phone: matchMedia('(pointer: coarse)').matches, old: portal || ['progress', 'best', 'lesson', 'settings', 'name'].some((k) => store.get(k, null) !== null) });
  if (!server || navigator.webdriver || !store.get('sanoq', true)) return S;
  if (!document.hidden) S.show(); setInterval(() => S.look(), 1000); addEventListener('pagehide', () => S.hide()); document.addEventListener('visibilitychange', () => (document.hidden ? S.hide() : S.show())); return S;
}
