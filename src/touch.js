import { clamp } from './util.js';
const $ = (id) => document.getElementById(id), body = document.body;
const PRESS = { jump: 'jumpPressed', roll: 'rollPressed', reload: 'reloadPressed', spear: 'spearPressed' };
const LOOK = 2.4;            // barmoq sichqonchaga qaraganda qisqaroq yo'l bosadi

/** Telefon boshqaruvi: chapda joystik, o'ngda kamera va tugmalar */
export class Touch {
  constructor(g) {
    this.g = g; this.on = false; this.x = this.y = 0; this.amp = 1; this.sprint = false; this.ptr = new Map(); this.box = $('tc');
    this.set(matchMedia('(pointer: coarse)').matches);
    // Sensorli noutbukda oxirgi ishlatilgan qurilmaga moslashadi
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') this.set(true); else if (matchMedia('(any-pointer: fine)').matches) this.set(false); }, true);
    const b = this.box; b.addEventListener('pointerdown', (e) => this.#down(e)); b.addEventListener('pointermove', (e) => this.#move(e));
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, (e) => this.#up(e));
    $('turnB').onclick = () => g.pause();
    // Orqaga tugmasi to'liq ekranni yopsa, o'yin to'xtab tursin
    document.addEventListener('fullscreenchange', () => { if (this.on && !document.fullscreenElement) g.pause(); });
  }
  set(on) { if (this.on === on) return; this.on = on; body.classList.toggle('touch', on); this.g.resize?.(); }
  /** Brauzer satrlarini yashirib, ekranni yotiq holatda ushlaydi (iPhone buni qo'llamaydi) */
  async full() {
    if (this.g.noFull) return;
    try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { /* ruxsat bo'lmasa ham o'yin ishlaydi */ }
  }
  clear() { this.ptr.clear(); this.box.querySelectorAll('.down').forEach((b) => b.classList.remove('down')); this.#stick(null); this.aim(false); }
  aim(v) { this.g.inp.aim = v; $('tAim').classList.toggle('on', v); $('tAim').setAttribute('aria-pressed', v); }

  #down(e) {
    if (this.g.state !== 'play') return; e.preventDefault();
    const btn = e.target.closest('[data-b]'), k = btn?.dataset.b, I = this.g.inp, p = { x: e.clientX, y: e.clientY, k, btn };
    if (k === 'pause') { this.g.pause(); return; }
    if (!k && e.clientX < innerWidth * 0.45 && ![...this.ptr.values()].some((q) => q.k === 'stick')) { p.k = 'stick'; this.#stick(p); }
    this.ptr.set(e.pointerId, p); btn?.classList.add('down');
    if (k === 'fire') I.fire = I.firePressed = true; else if (k === 'aim') this.aim(!I.aim); else if (PRESS[k]) I[PRESS[k]] = true;
  }
  #move(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return; e.preventDefault();
    if (p.k === 'stick') { this.#stick(p, e.clientX, e.clientY); return; }
    // Tugmani bosib turib surish ham kamerani buradi: otayotganda nishonni kuzatish uchun
    const I = this.g.inp; I.dx += clamp(e.clientX - p.x, -120, 120) * LOOK; I.dy += clamp(e.clientY - p.y, -120, 120) * LOOK; p.x = e.clientX; p.y = e.clientY;
  }
  #up(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return; this.ptr.delete(e.pointerId); p.btn?.classList.remove('down');
    if (p.k === 'stick') this.#stick(null); else if (p.k === 'fire') this.g.inp.fire = false;
  }
  #stick(p, x = p?.x, y = p?.y) {
    const s = $('stick'); s.classList.toggle('live', !!p);
    if (!p) { this.x = this.y = 0; this.amp = 1; this.sprint = false; s.style.cssText = ''; s.classList.remove('run'); return; }
    const R = s.offsetWidth / 2; if (!p.cx) { p.cx = clamp(p.x, R + 6, innerWidth); p.cy = clamp(p.y, R + 6, innerHeight - R - 6); s.style.left = p.cx - R + 'px'; s.style.top = p.cy - R + 'px'; s.style.bottom = 'auto'; }
    const dx = x - p.cx, dy = y - p.cy, d = Math.hypot(dx, dy), k = Math.min(1, d / R), a = d ? 1 / d : 0; const live = k > 0.16;
    this.x = live ? dx * a : 0; this.y = live ? -dy * a : 0; this.amp = clamp(k * 1.35, 0.4, 1);
    this.sprint = d > R * (this.sprint ? 0.9 : 1.05) && this.y > 0.5; s.classList.toggle('run', this.sprint);
    s.style.setProperty('--x', dx * a * k * R + 'px'); s.style.setProperty('--y', dy * a * k * R + 'px');
  }
  /** Nayzalar soni va qayta o'qlash holati */
  update(p) {
    if (!this.on) return; const u = this.g.ui; u.text('tSpN', p.spears); u.set('tSpear', p.spears > 0, (e, v) => e.classList.toggle('empty', !v));
    u.set('tReload', p.reloadT >= 0 ? 'busy' : p.mag <= p.magSize * 0.34 && p.reserve ? 'need' : '', (e, v) => { e.classList.toggle('busy', v === 'busy'); e.classList.toggle('need', v === 'need'); });
  }
}
