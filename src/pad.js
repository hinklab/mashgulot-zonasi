import { tr } from './i18n.js';
import { clamp } from './util.js';
import { WEAPONS } from './weapons.js';
const $ = (id) => document.getElementById(id), px = (el, v) => parseFloat(getComputedStyle(el).getPropertyValue(v)) || 0;
/**
 * Sensorli tugmalarning odatdagi joyi. x - markazidan o'ng chetgacha (joystikda chap chetgacha), y - pastgacha, d - diametri; birligi #tc dagi --u.
 * Hammasi o'ng chetga va yuqoriga yig'ilgan: ekran o'rtasi kamerani barmoq bilan surish uchun bo'sh turadi.
 */
const PAD = {
  fire: { id: 'tFire', name: tr('Otish'), x: 128, y: 92, d: 86 }, roll: { id: 'tRoll', name: tr('Dumalash'), x: 42, y: 44, d: 56 }, jump: { id: 'tJump', name: tr('Sakrash'), x: 42, y: 118, d: 56 },
  aim: { id: 'tAim', name: tr('Aniq nishon'), x: 82, y: 180, d: 56 }, reload: { id: 'tReload', name: tr('Qayta o\u2018qlash'), x: 154, y: 178, d: 56 }, duck: { id: 'tDuck', name: tr('O\u2018tirish'), x: 206, y: 42, d: 56 },
  spear: { id: 'tSpear', name: tr('Nayza'), x: 46, y: 238, d: 56 }, gun: { id: 'tGun', name: tr('Qurol almashtirish'), x: 118, y: 242, d: 56 }, stick: { id: 'stick', name: tr('Yurish'), x: 96, y: 96, d: 124, left: true },
};
const KEYS = Object.keys(PAD), MOVE = 0.4;
/** Ekranning chap shu ulushi joystikniki, qolgani kameraniki */
export { MOVE };

/** Tugmalar joyi, o'lchami va ko'rinishi; "Tugmalarni joylashtirish" oynasi */
export class Pad {
  constructor(g) {
    this.g = g; this.own = g.store.get('pad', {}) || {}; this.sel = null; this.drag = null; this.undo = null; this.at = { x: 0, y: 0 };
    for (const [id, k] of [['laySize', 'k'], ['layOp', 'o']]) $(id).addEventListener('input', () => { for (const q of this.sel ? [this.sel] : KEYS) (this.own[q] ||= {})[k] = +$(id).value; this.#changed(); });
    $('layReset').onclick = () => { if (this.undo) { this.own = this.undo; this.undo = null; } else { this.undo = this.own; this.own = {}; } this.sel = null; this.apply(); this.#save(); this.#sync(); };
    // Oynaning o'zi ham suriladi: tagida qolgan tugmani ko'rish uchun
    const h = $('layT'), box = $('layBox'); let s = null; h.addEventListener('pointerdown', (e) => { s = { x: e.clientX - this.at.x, y: e.clientY - this.at.y, r: box.getBoundingClientRect(), a: { ...this.at } }; h.setPointerCapture(e.pointerId); });
    h.addEventListener('pointermove', (e) => { if (!s) return; const { r, a } = s; this.at.x = clamp(e.clientX - s.x, a.x - r.left, a.x + innerWidth - r.right); this.at.y = clamp(e.clientY - s.y, a.y - r.top, a.y + innerHeight - r.bottom); box.style.transform = `translate(${this.at.x}px, ${this.at.y}px)`; });
    for (const t of ['pointerup', 'pointercancel']) h.addEventListener(t, () => (s = null)); this.apply();
  }
  /** Ekran o'lchami: tugma birligida */
  #area() { const u = px($('tc'), '--u') || 1, R = document.documentElement, l = px(R, '--sl'), r = px(R, '--sr'), b = px(R, '--sb'); return { u, l, r, b, w: (innerWidth - l - r) / u, h: (innerHeight - b) / u }; }
  /** Tugmaning hozirgi holati. Boshqa o'lchamdagi ekranda ham chetdan chiqib ketmaydi */
  #get(k, A) { const c = { k: 1, o: 1, ...PAD[k], ...this.own[k] }, r = (c.d * c.k) / 2 + 2; c.x = clamp(c.x, r, Math.max(r, c.left ? A.w * MOVE : A.w - r)); c.y = clamp(c.y, r, Math.max(r, A.h - r)); return c; }
  apply() { const A = this.#area(); for (const k of KEYS) { const c = this.#get(k, A), s = $(c.id).style; for (const [n, v] of [['--px', c.x], ['--py', c.y], ['--d', c.d], ['--k', c.k], ['--o', c.o]]) s.setProperty(n, v); } }
  #save() { this.g.store.set('pad', this.own); }
  #changed() { this.undo = null; this.apply(); this.#save(); this.#sync(); }

  // ---------- joylashtirish oynasi ----------
  open() { this.sel = this.drag = this.undo = null; this.at = { x: 0, y: 0 }; $('layBox').style.transform = ''; const p = $('tGun').querySelector('path'); if (!p.getAttribute('d')) p.setAttribute('d', WEAPONS[1].icon); this.apply(); this.#sync(); }
  close() { if (this.drag) this.#save(); this.sel = this.drag = null; for (const k of KEYS) $(PAD[k].id).classList.remove('sel', 'clash'); $('layBox').classList.remove('dim'); }
  down(e) {
    if (this.drag) return; e.preventDefault(); const id = e.target.closest('.tb, #stick')?.id, k = KEYS.find((q) => PAD[q].id === id) || null; this.sel = k;
    if (k) { const A = this.#area(), c = this.#get(k, A); this.drag = { p: e.pointerId, A, x: e.clientX, y: e.clientY, cx: c.x, cy: c.y, on: false }; } this.#sync();
  }
  move(e) {
    const d = this.drag; if (!d || d.p !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.on && Math.hypot(dx, dy) < 5) return; d.on = true; $('layBox').classList.add('dim');        // shunchaki bosish joyini o'zgartirmaydi
    const o = (this.own[this.sel] ||= {}), side = PAD[this.sel].left ? 1 : -1; o.x = d.cx + (side * dx) / d.A.u; o.y = d.cy - dy / d.A.u; const c = this.#get(this.sel, d.A); o.x = Math.round(c.x); o.y = Math.round(c.y); this.undo = null; this.apply(); this.#sync();
  }
  up(e) { if (this.drag?.p !== e.pointerId) return; if (this.drag.on) this.#save(); this.drag = null; $('layBox').classList.remove('dim'); }
  #sync() {
    const A = this.#area(), L = KEYS.map((k) => { const c = this.#get(k, A); return { q: k, ...c, X: c.left ? c.x : A.w - c.x, r: (c.d * c.k) / 2 }; }), bad = new Set();
    for (const a of L) for (const b of L) if (a !== b && Math.hypot(a.X - b.X, a.y - b.y) < a.r + b.r - 1) bad.add(a.q);
    for (const c of L) { const s = $(c.id).classList; s.toggle('sel', c.q === this.sel); s.toggle('clash', bad.has(c.q)); }
    const S = this.sel ? L.filter((c) => c.q === this.sel) : L, avg = (n) => S.reduce((s, c) => s + c[n], 0) / S.length; $('layN').textContent = bad.size ? tr('Qizil tugmalar bir-birining ustiga chiqib qolgan') : this.sel ? tr`Tanlangan: ${PAD[this.sel].name}` : tr('Tugmani suring yoki bosib tanlang. Hozir hammasi tanlangan');
    for (const [i, o, n] of [['laySize', 'layK', 'k'], ['layOp', 'layO', 'o']]) { const e = $(i), v = avg(n); e.value = v; e.style.setProperty('--p', ((v - e.min) / (e.max - e.min)) * 100 + '%'); $(o).textContent = Math.round(v * 100) + '%'; }
    const r = $('layReset'); r.textContent = this.undo ? tr('Qaytarish') : tr('Asl holatiga'); r.disabled = !this.undo && !Object.keys(this.own).length;
  }
}
