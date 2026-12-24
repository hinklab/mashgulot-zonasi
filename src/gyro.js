import { clamp } from './util.js';
const RAD = Math.PI / 180, M = globalThis.DeviceMotionEvent, IOS = /iP(hone|ad|od)|Mac/.test(navigator.userAgent);
const NEED = typeof M?.requestPermission === 'function';        // iPhone va yangi Chrome'da
/** iPhone har ochilganda ruxsat so'raydi, shuning uchun u yerda o'yinchi o'zi yoqadi */
export const GYRO_MODE = IOS ? 'off' : 'aim';

/** Giroskop: telefon burilganda kamera ham shuncha buriladi. Rejim: off | aim (faqat nishonda) | on */
export class Gyro {
  constructor(g) {
    this.g = g; this.state = 'wait'; this.live = false; this.ok = !NEED; this.yaw = this.pitch = 0; this.at = -1e9; this.onChange = null;
    this.f = (e) => this.#motion(e); this.sync();
  }
  get mode() { return this.g.touch.on ? this.g.settings.gyro : 'off'; }
  #set(s) { if (this.state !== s) { this.state = s; this.onChange?.(); } }
  /** Datchik faqat kerak paytda tinglanadi */
  sync() {
    const on = this.mode !== 'off'; if (on === this.live) return; this.live = on; clearTimeout(this.t);
    if (!on) { removeEventListener('devicemotion', this.f); this.yaw = this.pitch = 0; return; }
    addEventListener('devicemotion', this.f); if (this.ok) this.t = setTimeout(() => { if (this.state === 'wait') this.#set('none'); }, 2000);
  }
  /** Brauzer ruxsatni faqat bosish paytida so'rashga qo'yadi */
  ask() {
    if (this.mode === 'off') return; if (this.ok || this.state === 'ok') { this.sync(); return; }
    M.requestPermission().then((r) => { this.ok = r === 'granted'; if (!this.ok) this.#set('denied'); else if (this.live) { removeEventListener('devicemotion', this.f); this.live = false; if (this.state !== 'ok') this.#set('wait'); } this.sync(); }, () => this.#set('denied'));
  }
  #motion(e) {
    const r = e.rotationRate; if (!r || r.alpha === null || r.beta === null) { if (this.ok && this.state === 'wait') this.#set('none'); return; } this.#set('ok');
    // Telefon o'qlaridan ekran o'qlariga: u = ekran tepasi, s = ekran o'ngi, n = ekrandan o'yinchiga
    const a = (window.orientation ?? screen.orientation?.angle ?? 0) * RAD, S = Math.sin(a), C = Math.cos(a), wu = r.alpha * S + r.beta * C, ws = r.alpha * C - r.beta * S, wn = r.gamma || 0;
    // Telefon qiya ushlanganda ham chapga-o'ngga burilish to'g'ri chiqsin: og'irlik kuchi tikka yo'nalishni beradi
    const G = e.accelerationIncludingGravity; let yaw = wu;
    if (G && G.x !== null) {
      const gu = G.x * S + G.y * C, gn = G.z || 0, l = Math.hypot(G.x, G.y, gn);
      if (l > 3) { const k = (Math.abs(gu) > l * 0.3 ? Math.sign(gu) : IOS ? -1 : 1) / l, w = (wu * gu + wn * gn) * k; yaw = Math.sign(w) * Math.min(Math.abs(w) * 1.41, Math.hypot(wu, wn)); }
    }
    // Qo'l titrashi va datchik shovqini kamerani qimirlatmaydi
    const q = Math.min(1, Math.hypot(yaw, ws) / 1.5) * RAD; this.yaw += (yaw * q - this.yaw) * 0.7; this.pitch += (ws * q - this.pitch) * 0.7; this.at = performance.now();
  }
  /** Shu kadrdagi burilish (radian) inp.gx va inp.gy ga yoziladi */
  read(dt, inp, zoom) {
    const m = this.mode; inp.gx = inp.gy = 0; if (!this.live || performance.now() - this.at > 150 || !(m === 'on' || (m === 'aim' && inp.aim))) return false;
    const k = this.g.settings.gsens * (inp.aim ? Math.min(1, zoom / 48) : 1) * dt; inp.gx = clamp(this.yaw * k, -0.6, 0.6); inp.gy = clamp(this.pitch * k, -0.6, 0.6); return true;
  }
}
