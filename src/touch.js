import { tr } from './i18n.js';
import { clamp } from './util.js';
import { Pad, MOVE } from './pad.js';
const $ = (id) => document.getElementById(id), body = document.body;
const PRESS = { jump: 'jumpPressed', roll: 'rollPressed', reload: 'reloadPressed', spear: 'spearPressed', cover: 'coverPressed' };        // qolganlari #down ichida
const DUCK = 'M12 4v10M6.5 8.5L12 14l5.5-5.5M5 19.5h14', COVER = 'M3.5 20V7H12v13zM3.5 11.3H12M3.5 15.7H12M7.7 7v4.3M6 11.3v4.4M9.7 15.7V20M17.5 11.5a1.8 1.8 0 1 0 0-3.6a1.8 1.8 0 0 0 0 3.6zM15 20v-3.5a2.5 2.5 0 0 1 5 0V20';
const JUMP = 'M12 16V4M6.5 9.5L12 4l5.5 5.5M5 20h14', CLIMB = 'M3 20.5V11h8.5v9.5M17 20V5M12.8 9.2L17 5l4.2 4.2';
const LOOK = 2.4;            // barmoq sichqonchaga qaraganda qisqaroq yo'l bosadi

/** Telefon boshqaruvi: chapda joystik, o'ngda kamera va tugmalar */
export class Touch {
  constructor(g) {
    this.g = g; this.on = false; this.x = this.y = 0; this.amp = 1; this.sprint = false; this.ptr = new Map(); this.box = $('tc'); this.pad = new Pad(g);
    this.set(matchMedia('(pointer: coarse)').matches);
    // Sensorli noutbukda oxirgi ishlatilgan qurilmaga moslashadi
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') this.set(true); else if (matchMedia('(any-pointer: fine)').matches) this.set(false); }, true);
    const b = this.box; b.addEventListener('pointerdown', (e) => this.#down(e)); b.addEventListener('pointermove', (e) => this.#move(e));
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, (e) => this.#up(e));
    $('turnB').onclick = () => (this.edit ? g.scr.arranged() : g.pause());
    // Orqaga tugmasi to'liq ekranni yopsa, o'yin to'xtab tursin
    document.addEventListener('fullscreenchange', () => { if (this.on && !document.fullscreenElement) g.pause(); });
  }
  set(on) { if (this.on === on) return; this.on = on; body.classList.toggle('touch', on); this.g.gyro?.sync(); this.g.resize?.(); }
  clear() { this.ptr.clear(); this.box.querySelectorAll('.down').forEach((b) => b.classList.remove('down')); this.#stick(null); this.aim(false); }
  aim(v) { this.g.inp.aim = v; $('tAim').classList.toggle('on', v); $('tAim').setAttribute('aria-pressed', v); }

  /** Tugmalarni joylashtirish oynasi ochiqmi */
  get edit() { return this.g.scr?.name === 'layout'; }

  #down(e) {
    if (this.edit) { this.pad.down(e); return; } if (this.g.state !== 'play') return; e.preventDefault();
    const btn = e.target.closest('[data-b]'), k = btn?.dataset.b, I = this.g.inp, p = { x: e.clientX, y: e.clientY, k, btn };
    if (k === 'pause') { this.g.pause(); return; }
    if (!k && e.clientX < innerWidth * MOVE && ![...this.ptr.values()].some((q) => q.k === 'stick')) { p.k = 'stick'; this.#stick(p); }
    this.ptr.set(e.pointerId, p); btn?.classList.add('down');
    if (this.g.watch) I.firePressed = true; else if (k === 'fire') I.fire = I.firePressed = true; else if (k === 'aim') this.aim(!I.aim); else if (k === 'gun') I.cycle = 1; else if (PRESS[k]) I[PRESS[k]] = true;
  }
  #move(e) {
    if (this.edit) { this.pad.move(e); return; }
    const p = this.ptr.get(e.pointerId); if (!p) return; e.preventDefault();
    if (p.k === 'stick') { this.#stick(p, e.clientX, e.clientY); return; }
    // Tugmani bosib turib surish ham kamerani buradi: otayotganda nishonni kuzatish uchun
    const I = this.g.inp; I.dx += clamp(e.clientX - p.x, -120, 120) * LOOK; I.dy += clamp(e.clientY - p.y, -120, 120) * LOOK; p.x = e.clientX; p.y = e.clientY;
  }
  #up(e) {
    if (this.edit) this.pad.up(e);
    const p = this.ptr.get(e.pointerId); if (!p) return; this.ptr.delete(e.pointerId); p.btn?.classList.remove('down');
    if (p.k === 'stick') this.#stick(null); else if (p.k === 'fire') this.g.inp.fire = false;
  }
  #stick(p, x = p?.x, y = p?.y) {
    const s = $('stick'); s.classList.toggle('live', !!p);
    if (!p) { this.x = this.y = 0; this.amp = 1; this.sprint = false; for (const k of ['left', 'top', 'bottom', '--x', '--y']) s.style.removeProperty(k); s.classList.remove('run'); return; }
    const R = s.offsetWidth / 2; if (!p.cx) { p.cx = clamp(p.x, R + 6, innerWidth); p.cy = clamp(p.y, R + 6, innerHeight - R - 6); s.style.left = p.cx - R + 'px'; s.style.top = p.cy - R + 'px'; s.style.bottom = 'auto'; }
    const dx = x - p.cx, dy = y - p.cy, d = Math.hypot(dx, dy), k = Math.min(1, d / R), a = d ? 1 / d : 0; const live = k > 0.16;
    this.x = live ? dx * a : 0; this.y = live ? -dy * a : 0; this.amp = clamp(k * 1.35, 0.4, 1);
    this.sprint = d > R * (this.sprint ? 0.9 : 1.05) && this.y > 0.5; s.classList.toggle('run', this.sprint);
    s.style.setProperty('--x', dx * a * k * R + 'px'); s.style.setProperty('--y', dy * a * k * R + 'px');
  }
  /** Nayzalar soni va qayta o'qlash holati */
  update(p) {
    if (!this.on) return; const u = this.g.ui; u.text('tSpN', p.spears); u.set('tSpear', p.spears > 0, (e, v) => e.classList.toggle('empty', !v));
    // Bitta tugma: pana yonida "berkinish", boshqa joyda "o'tirish"
    u.set('tDuck', p.cover ? 'in' : p.crouch ? 'low' : p.near ? 'near' : '', (e, v) => { e.classList.toggle('on', v === 'in' || v === 'low'); e.classList.toggle('near', v === 'near'); e.querySelector('path').setAttribute('d', v === 'near' || v === 'in' ? COVER : DUCK); e.setAttribute('aria-label', { in: tr('Panadan chiqish'), low: tr('Turish'), near: tr('Panaga berkinish') }[v] || tr('O\u2018tirish')); });
    u.set('tJump', !!p.up, (e, v) => { e.classList.toggle('near', v); e.querySelector('path').setAttribute('d', v ? CLIMB : JUMP); e.setAttribute('aria-label', v ? tr('Tirmashish') : tr('Sakrash')); });
    u.set('tReload', p.reloadT >= 0 ? 'busy' : p.mag <= p.magSize * 0.34 && p.spare ? 'need' : '', (e, v) => { e.classList.toggle('busy', v === 'busy'); e.classList.toggle('need', v === 'need'); });
  }
}
