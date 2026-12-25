import { clamp, lerp, rand } from './util.js';
/** Barcha ovozlar WebAudio bilan kodda sintez qilinadi. */
export class Sound {
  constructor() { this.vol = 0.7; this.ctx = null; this.head = null; this.buses = new Map(); this.treadT = -1; this.beat = 0; this.next = 0; this.intensity = 0; this.src = null; this.mul = 1; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.vol;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6;
    this.master.connect(comp).connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = 0.32; this.music.connect(this.master);
    this.buf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  /** Uzoqdagi manba: f ichidagi hamma ovoz pos nuqtadan eshitiladi */
  from(pos, f, k = 1) { this.src = pos; this.mul = k; f(); this.src = null; this.mul = 1; }
  #gain(pos, v) { v *= this.mul; if (pos && this.head) { const e = this.head.ear; v *= clamp(1.15 - Math.hypot(pos.x - e.x, (pos.y || 0) - e.y, pos.z - e.z) / 42, 0.06, 1); } return v; }
  /**
   * Quloqchin uchun yo'nalish: ovoz manba tomondagi quloqqa balandroq va 0,6 ms gacha oldinroq, narigi quloqqa esa bosh to'sgani uchun pastroq va bo'g'iqroq yetadi.
   * Orqadagi ovoz ikkala quloqda ham xiraroq. Har yo'nalishning kanali bir marta yasaladi (9 yo'nalish x oldi, yoni, orqasi) va hamma ovoz undan foydalanadi:
   * har ovozga yangisini yasash robotlar ko'payganda telefonda kadrni ushlab qolardi. head - tinglovchi: ear (joyi) va yaw (kamera yo'nalishi).
   */
  #ear(pos) {
    const c = this.ctx; if (!pos || !this.head) return this.master; const e = this.head.ear, dx = pos.x - e.x, dz = pos.z - e.z, d = Math.hypot(dx, dz);
    const s = Math.sin(this.head.yaw), k = Math.cos(this.head.yaw), near = clamp(d / 1.2, 0, 1) / (d || 1), side = Math.round((dz * s - dx * k) * near * 4) / 4, back = Math.round(clamp(-(dx * s + dz * k) * near, 0, 1) * 2) / 2;        // side: -1 chap, 1 o'ng
    const key = side * 8 + back, old = this.buses.get(key); if (old) return old;
    const inp = c.createGain(), out = c.createChannelMerger(2), a = (1 + side * 0.88) * Math.PI / 4;
    for (const i of [0, 1]) {
      const far = clamp(i ? -side : side, 0, 1), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = Math.min(lerp(19000, 2600, Math.sqrt(far)), lerp(19000, 4200, back)); g.gain.value = Math.SQRT2 * (i ? Math.sin(a) : Math.cos(a)) * (1 - back * 0.12); let n = inp.connect(f);
      if (far > 0.02) { const t = c.createDelay(0.002); t.delayTime.value = 0.00062 * far; n = n.connect(t); } n.connect(g).connect(out, 0, i);
    }
    out.connect(this.master); this.buses.set(key, inp); return inp;
  }
  noise({ dur = 0.1, f = 2000, f2 = f, q = 0.8, type = 'lowpass', v = 0.3, pos = this.src, at = 0, out }) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + at;
    const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf; fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(Math.max(0.0001, this.#gain(pos, v)), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(out || this.#ear(pos)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  tone({ dur = 0.1, f = 440, f2 = f, type = 'sine', v = 0.2, pos = this.src, at = 0, out }) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(Math.max(0.0001, this.#gain(pos, v)), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out || this.#ear(pos)); o.start(t); o.stop(t + dur + 0.02);
  }
  shot() { const k = rand(0.93, 1.07); this.noise({ dur: 0.13, f: 5200 * k, f2: 500, v: 0.42 }); this.tone({ dur: 0.09, f: 210 * k, f2: 55, type: 'triangle', v: 0.45 }); this.noise({ dur: 0.03, f: 4200, type: 'highpass', v: 0.16 }); }
  shotgun() { const k = rand(0.94, 1.06); this.noise({ dur: 0.34, f: 3600 * k, f2: 180, v: 0.75 }); this.tone({ dur: 0.2, f: 150 * k, f2: 36, type: 'triangle', v: 0.8 }); this.noise({ at: 0.32, dur: 0.05, f: 1700, type: 'bandpass', q: 3, v: 0.3 }); this.noise({ at: 0.45, dur: 0.05, f: 2300, type: 'bandpass', q: 3, v: 0.3 }); }
  sniper() { const k = rand(0.96, 1.04); this.noise({ dur: 0.5, f: 6500 * k, f2: 220, v: 0.6 }); this.tone({ dur: 0.3, f: 1500 * k, f2: 70, type: 'sawtooth', v: 0.22 }); this.tone({ dur: 0.24, f: 170, f2: 34, type: 'triangle', v: 0.7 }); }
  swap() { this.noise({ dur: 0.05, f: 1500, type: 'bandpass', q: 3, v: 0.35 }); this.noise({ at: 0.09, dur: 0.05, f: 2500, type: 'bandpass', q: 3, v: 0.35 }); }
  zap(pos) { this.noise({ dur: 0.16, f: 5200, f2: 1500, type: 'bandpass', q: 1.5, v: 0.4, pos }); this.tone({ dur: 0.12, f: 1900, f2: 300, type: 'sawtooth', v: 0.12, pos }); }
  lowAmmo(k) { this.tone({ dur: 0.045, f: 1500 + k * 1100, type: 'square', v: 0.05 + k * 0.05 }); }
  ready() { this.noise({ dur: 0.06, f: 2400, type: 'bandpass', q: 3, v: 0.5 }); this.tone({ dur: 0.09, f: 740, type: 'triangle', v: 0.17 }); this.tone({ at: 0.07, dur: 0.12, f: 1110, type: 'triangle', v: 0.17 }); }
  heart() { this.tone({ dur: 0.13, f: 68, f2: 42, v: 0.75 }); this.tone({ at: 0.2, dur: 0.15, f: 60, f2: 38, v: 0.55 }); }
  dry() { this.noise({ dur: 0.03, f: 3000, type: 'bandpass', v: 0.25 }); }
  /** O'qlash: qurolni silkib eski o'qdonni tashlash, yangisini urib kiritish, zatvorni tortib qo'yib yuborish */
  reload(T = 1.6) {
    this.noise({ at: 0.02, dur: 0.1, f: 900, f2: 1900, type: 'bandpass', q: 1.2, v: 0.16 });
    for (const [k, f, v, d] of [[0.16, 1900, 0.4, 0.05], [0.55, 1100, 0.62, 0.07], [0.7, 1700, 0.42, 0.06], [0.76, 2700, 0.55, 0.05]]) { this.noise({ at: k * T, dur: d, f, type: 'bandpass', q: 3, v }); this.tone({ at: k * T, dur: d, f: f / 7, f2: f / 12, type: 'square', v: v * 0.14 }); }
  }
  /** Qalqonga tekkan o'q */
  shield(pos) { this.tone({ dur: 0.22, f: 1500, f2: 620, type: 'sine', v: 0.16, pos }); this.noise({ dur: 0.09, f: 3600, f2: 1400, type: 'bandpass', q: 5, v: 0.22, pos }); }
  /** Robot qalqoniga tekkan o'q: jarangdor temir */
  clang(pos) { const k = rand(0.92, 1.1); this.tone({ dur: 0.16, f: 640 * k, f2: 560 * k, type: 'square', v: 0.07, pos }); this.tone({ dur: 0.26, f: 1730 * k, f2: 1600 * k, type: 'triangle', v: 0.12, pos }); this.noise({ dur: 0.05, f: 3200, type: 'bandpass', q: 3, v: 0.3, pos }); }
  beep(pos, f = 1200) { this.tone({ dur: 0.05, f, type: 'square', v: 0.09, pos }); }
  shieldOn() { [330, 495, 660, 990].forEach((f, i) => this.tone({ at: i * 0.05, dur: 0.3, f, type: 'sine', v: 0.14 })); }
  shieldOff() { this.tone({ dur: 0.35, f: 620, f2: 180, type: 'sine', v: 0.15 }); }
  /** Nishon ko'tarildi / sindi */
  pop(pos) { this.noise({ dur: 0.07, f: 1200, f2: 2000, type: 'bandpass', q: 3, v: 0.14, pos }); }
  smash(pos) { this.noise({ dur: 0.16, f: 5200, f2: 1600, type: 'bandpass', q: 1.2, v: 0.4, pos }); for (const at of [0.05, 0.11, 0.19]) this.noise({ at, dur: 0.04, f: 3000 + at * 9000, type: 'bandpass', q: 5, v: 0.16, pos }); }
  cover() { this.noise({ dur: 0.14, f: 620, f2: 160, v: 0.34 }); this.noise({ at: 0.03, dur: 0.12, f: 1500, f2: 700, type: 'bandpass', q: 1, v: 0.12 }); }
  crouch(on) { this.noise({ dur: 0.12, f: on ? 900 : 600, f2: on ? 400 : 1100, type: 'bandpass', q: 1, v: 0.13 }); }
  /** Yiqilgan gavda (kuchli) yoki qo'ldan tushgan qurol (past k) */
  fall(k) { if (k > 0.7) { this.noise({ dur: 0.22, f: 320, f2: 60, v: 0.75 }); this.tone({ dur: 0.18, f: 90, f2: 34, v: 0.6 }); } else for (const at of [0, 0.09]) this.noise({ at, dur: 0.06, f: 2100, f2: 1300, type: 'bandpass', q: 4, v: at ? 0.18 : 0.34 }); }
  hit(crit) { this.tone({ dur: 0.05, f: crit ? 1700 : 1050, f2: crit ? 1300 : 800, type: 'triangle', v: crit ? 0.22 : 0.12 }); }
  impact(pos) { this.noise({ dur: 0.05, f: 2600, type: 'bandpass', q: 2, v: 0.1, pos }); }
  kill() { this.tone({ dur: 0.08, f: 620, type: 'triangle', v: 0.17 }); this.tone({ at: 0.06, dur: 0.12, f: 930, type: 'triangle', v: 0.17 }); }
  explode(pos, big = 1) { this.noise({ dur: 0.9 * big, f: 1500, f2: 60, v: 0.85, pos }); this.tone({ dur: 0.55 * big, f: 120, f2: 28, v: 0.8, pos }); this.noise({ dur: 0.12, f: 5000, v: 0.4, pos }); }
  spear() { this.noise({ dur: 0.3, f: 900, f2: 4200, type: 'bandpass', q: 2, v: 0.5 }); this.tone({ dur: 0.18, f: 300, f2: 90, type: 'sawtooth', v: 0.14 }); }
  laser(pos) { this.tone({ dur: 0.14, f: 900, f2: 210, type: 'sawtooth', v: 0.13, pos }); this.noise({ dur: 0.06, f: 3000, v: 0.12, pos }); }
  charge(pos) { this.tone({ dur: 0.38, f: 260, f2: 980, type: 'sine', v: 0.09, pos }); }
  /** pos - zarba kelgan tomon */
  hurt(pos) { this.from(pos, () => this.#hurt()); }
  #hurt() { this.tone({ dur: 0.2, f: 190, f2: 70, type: 'sawtooth', v: 0.26 }); this.noise({ dur: 0.12, f: 900, v: 0.35 }); }
  step(run) { this.noise({ dur: 0.06, f: 420, f2: 120, v: run ? 0.2 : 0.13 }); }
  /** Robot qadami. Bir paytda bosgan bir nechta robotdan bittasi eshitiladi */
  tread(pos, v) { const t = this.ctx?.currentTime; if (t === undefined || (t >= this.treadT && t - this.treadT < 0.05)) return; this.treadT = t; this.noise({ dur: 0.05, f: 900, f2: 260, type: 'bandpass', q: 2, v, pos }); }
  jump() { this.noise({ dur: 0.12, f: 500, f2: 1100, type: 'bandpass', v: 0.14 }); }
  land() { this.noise({ dur: 0.11, f: 380, f2: 80, v: 0.38 }); }
  skid() { this.noise({ dur: 0.15, f: 1500, f2: 420, type: 'bandpass', q: 1.4, v: 0.26 }); }
  dash() { this.noise({ dur: 0.28, f: 700, f2: 2400, type: 'bandpass', q: 1.2, v: 0.32 }); }
  pickup() { [523, 659, 880].forEach((f, i) => this.tone({ at: i * 0.06, dur: 0.14, f, type: 'triangle', v: 0.16 })); }
  /** Tunel: chiroq yonishi, temir eshik yopilishi, yo'l ochilishi */
  lamp() { this.noise({ dur: 0.05, f: 2600, f2: 900, type: 'bandpass', q: 4, v: 0.22 }); this.tone({ dur: 0.35, f: 118, f2: 112, type: 'sawtooth', v: 0.035 }); }
  /** Generator ishga tushdi */
  power(pos) { this.noise({ dur: 0.12, f: 1500, f2: 300, v: 0.5, pos }); this.tone({ at: 0.08, dur: 1.6, f: 34, f2: 96, type: 'sawtooth', v: 0.16, pos }); this.tone({ at: 0.5, dur: 1.4, f: 190, f2: 380, type: 'triangle', v: 0.1, pos }); this.noise({ at: 0.1, dur: 1.5, f: 200, f2: 700, type: 'bandpass', q: 2, v: 0.3, pos }); }
  gate(pos) { this.noise({ dur: 0.4, f: 420, f2: 60, v: 0.7 }); this.tone({ dur: 0.32, f: 82, f2: 34, v: 0.55 }); this.noise({ at: 0.06, dur: 0.18, f: 1900, f2: 700, type: 'bandpass', q: 4, v: 0.2 }); }
  opened() { [392, 587, 784].forEach((f, i) => this.tone({ at: i * 0.1, dur: 0.3, f, type: 'triangle', v: 0.17 })); this.noise({ at: 0.15, dur: 1.1, f: 300, f2: 520, type: 'bandpass', q: 2, v: 0.3 }); }
  /** Poyezd: uzoq gudok, ogohlantiruvchi jom va o'tib ketishi */
  horn(pos) { for (const [f, at] of [[233, 0], [277, 0.02], [349, 0.04]]) { this.tone({ at, dur: 0.5, f, f2: f * 0.98, type: 'sawtooth', v: 0.13, pos }); this.tone({ at: at + 0.62, dur: 1.1, f, f2: f * 0.94, type: 'sawtooth', v: 0.15, pos }); } }
  bell(pos) { this.tone({ dur: 0.3, f: 1180, type: 'triangle', v: 0.2, pos }); this.tone({ dur: 0.16, f: 2360, type: 'sine', v: 0.08, pos }); }
  train(pos) { this.noise({ dur: 3.4, f: 240, f2: 900, v: 0.9 }); this.tone({ dur: 3.2, f: 52, f2: 44, type: 'sawtooth', v: 0.3 }); this.noise({ at: 0.2, dur: 2.6, f: 2600, f2: 3600, type: 'bandpass', q: 2, v: 0.14, pos }); for (let i = 0; i < 9; i++) for (const d of [0, 0.1]) this.noise({ at: 0.5 + i * 0.29 + d, dur: 0.06, f: 900, f2: 300, v: 0.42 }); }
  ring() { [660, 880, 1320].forEach((f, i) => this.tone({ at: i * 0.11, dur: 0.22, f, type: 'triangle', v: 0.16 })); }
  ui() { this.tone({ dur: 0.05, f: 680, type: 'triangle', v: 0.13 }); }
  wave() { [147, 147, 220].forEach((f, i) => this.tone({ at: i * 0.17, dur: 0.32, f, type: 'sawtooth', v: 0.15 })); }
  roar(pos) { this.tone({ dur: 1.3, f: 90, f2: 38, type: 'sawtooth', v: 0.5, pos }); this.noise({ dur: 1.2, f: 700, f2: 120, v: 0.45, pos }); }
  win() { [392, 494, 587, 784].forEach((f, i) => this.tone({ at: i * 0.15, dur: 0.55, f, type: 'triangle', v: 0.2 })); }
  lose() { [294, 233, 175, 117].forEach((f, i) => this.tone({ at: i * 0.22, dur: 0.6, f, type: 'sawtooth', v: 0.13 })); }

  /** Jang shiddatiga moslashadigan oddiy musiqa */
  update(playing, intensity) {
    const c = this.ctx; if (!c) return;
    this.intensity += (intensity - this.intensity) * 0.02;
    if (!playing) { this.next = 0; return; }
    if (!this.next || this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.12) {
      const at = Math.max(0, this.next - c.currentTime), b = this.beat++, s = b % 16, bar = Math.floor(b / 16) % 4, out = this.music, I = this.intensity;
      const root = [55, 55, 65.4, 49][bar];
      if (s % 2 === 0 || I > 0.6) this.tone({ at, dur: 0.16, f: root * (s % 8 === 6 ? 1.5 : 1), type: 'sawtooth', v: 0.18 + I * 0.1, out });
      if (s % 4 === 0) this.tone({ at, dur: 0.16, f: 130, f2: 38, v: 0.3 + I * 0.45, out });
      if (I > 0.25 && s % 8 === 4) this.noise({ at, dur: 0.14, f: 1900, type: 'bandpass', v: 0.4 * I, out });
      if (I > 0.4) this.noise({ at, dur: 0.035, f: 7500, type: 'highpass', v: s % 2 ? 0.05 : 0.11, out });
      if (s === 0) for (const m of [2, 2.4, 3]) this.tone({ at, dur: 1.9, f: root * m, type: 'triangle', v: 0.085, out });
      this.next += 60 / 122 / 4;
    }
  }
}
