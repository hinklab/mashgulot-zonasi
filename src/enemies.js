import * as THREE from 'three';
import { Builder, Limb, V, rbox, cyl, sph, torus, damp, dampAngle, clamp, rand, wrapAngle, smooth, lerp, Spring } from './util.js';

const PI = Math.PI, std = (o) => new THREE.MeshStandardMaterial(o);
const HULL = std({ color: 0x3a4250, roughness: 0.42, metalness: 0.75 }), TRIM = std({ color: 0x9c5f38, roughness: 0.4, metalness: 0.8 });
const DARK = std({ color: 0x15171d, roughness: 0.6, metalness: 0.4 }), EYE = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.35, 0.12) }), BLADE = std({ color: 0xb9c2d0, roughness: 0.2, metalness: 0.95 });
const CORE = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.1, 2.8) });
const X = [PI / 2, 0, 0];

export const TYPES = {
  runner: { hp: 46, r: 0.42, h: 1.3, speed: 5.1, score: 100, hits: [[0.72, 0.42, 0], [1.12, 0.3, 1]] },
  shooter: { hp: 78, r: 0.48, h: 1.9, speed: 2.9, score: 150, hits: [[0.75, 0.42, 0], [1.2, 0.46, 0], [1.75, 0.27, 1]] },
  drone: { hp: 40, r: 0.5, h: 0.8, speed: 5.2, score: 130, hits: [[0, 0.58, 0]] },
  boss: { hp: 2700, r: 1.25, h: 4.6, speed: 2.3, score: 2500, hits: [[1.2, 0.9, 0], [2.5, 1.25, 0], [3.9, 0.6, 1]], big: true },
};

/* ---------- Modellar ---------- */
function leg(k, foot) {
  const u = new Builder(), l = new Builder(), f = new Builder();
  u.add(DARK, cyl(0.07 * k, 0.055 * k, 0.34 * k, 10), { p: [0, -0.17 * k, 0] }); u.add(TRIM, sph(0.1 * k, 14, 10)); u.add(HULL, rbox(0.15 * k, 0.24 * k, 0.16 * k, 0.03 * k), { p: [0, -0.15 * k, 0.01 * k] });
  l.add(TRIM, sph(0.085 * k, 14, 10)); l.add(HULL, cyl(0.075 * k, 0.05 * k, 0.32 * k, 10), { p: [0, -0.18 * k, 0] }); l.add(TRIM, rbox(0.11 * k, 0.17 * k, 0.05 * k, 0.02 * k), { p: [0, -0.1 * k, 0.07 * k] });
  f.add(DARK, rbox(0.17 * k * foot, 0.08 * k, 0.32 * k * foot, 0.02 * k), { p: [0, -0.03 * k, 0.05 * k] }); f.add(TRIM, rbox(0.13 * k * foot, 0.06 * k, 0.1 * k, 0.02 * k), { p: [0, 0.01 * k, 0.15 * k * foot] });
  return [u.build(), l.build(), f.build()];
}
class Biped {
  constructor(k, hip, width, foot = 1) {
    this.root = new THREE.Group(); this.k = k; this.hip = hip; this.w = width; this.cyc = rand(1); this.ph = 0; Object.assign(this, { spd: 0, g: 0, mx: 0, mz: 1, yaw: 0, dir: 1, air: 0, run: 0, stepped: false });
    this.body = new THREE.Group(); this.body.position.y = hip; this.root.add(this.body);
    this.legs = [0, 1].map(() => new Limb(this.root, 0.35 * k, 0.35 * k, ...leg(k, foot)));
  }
  /**
   * Qadam tizimi personajniki bilan bir xil: qadam uzunligi = 2A / duty, shuning uchun tayanch oyoq sirpanmaydi.
   * mx, mz - robotga nisbatan haqiqiy tezlik (m/s); o: {lean, sway, grounded}
   */
  walk(dt, mx, mz, { lean = 0.1, sway = 1, grounded = true } = {}) {
    const k = this.k, speed = Math.hypot(mx, mz), v = this.spd = damp(this.spd, speed, 12, dt), g = this.g = clamp((v / k - 2) / 4, 0, 1), TAU = PI * 2;
    this.air = damp(this.air, grounded ? 0 : 1, 14, dt); const move = this.run = clamp(v / (0.9 * Math.sqrt(k)), 0, 1) * (1 - this.air);
    if (speed > 0.3) { this.mx = damp(this.mx, mx / speed, 12, dt); this.mz = damp(this.mz, mz / speed, 12, dt); }
    const duty = lerp(0.62, 0.34, g), A0 = lerp(0.3, 0.41, g) * k, A = A0 * move, prev = this.cyc;
    this.cyc += grounded ? (speed * dt * duty) / (2 * A0) : dt * 0.5; this.ph = this.cyc * TAU;
    this.stepped = grounded && speed > 0.4 && Math.floor(prev * 2) !== Math.floor(this.cyc * 2);
    // Oyoqlar bloki harakat tomonga buriladi, gavda esa nishonda qoladi (mexanik bel)
    let ang = Math.atan2(this.mx, this.mz), sign = 1; if (Math.abs(ang) > 1.9) { ang += ang > 0 ? -PI : PI; sign = -1; }
    this.yaw = damp(this.yaw, clamp(ang, -1.4, 1.4) * move, 9, dt); this.dir = damp(this.dir, sign, 10, dt);
    const u0 = this.cyc - Math.floor(this.cyc), v2 = (u0 * 2) % 1, side = Math.cos((u0 - duty / 2) * TAU), sw = Math.cos(u0 * TAU), B = this.body;
    const drop = lerp(0.035, 0.075, g) * k * move, bob = -Math.cos((v2 - lerp(0.1, duty, g)) * TAU) * lerp(0.028, 0.06, g) * k * move;
    const hx = -side * lerp(0.05, 0.015, g) * k * move * sway; B.position.set(hx, this.hip - drop + bob, 0);
    B.rotation.set(lean * move * this.dir * Math.cos(this.yaw) - Math.cos((v2 - 0.3) * TAU) * 0.025 * move, -sw * 0.2 * g * move * this.dir, side * lerp(0.06, 0.03, g) * move * sway - lean * move * Math.sin(this.yaw) * this.dir);
    const c = Math.cos(this.yaw), n = Math.sin(this.yaw), dl = Math.hypot(this.mx, this.mz) || 1, dx = this.mx / dl, dz = this.mz / dl, ankle = 0.07 * k;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, u = (u0 + i * 0.5) % 1; let along, lift, foot;
      if (u < duty) { const q = u / duty, off = smooth((q - 0.55) / 0.45); along = lerp(A, -A, q); lift = off * lerp(0.08, 0.13, g) * k * move; foot = (off * lerp(0.45, 0.8, g) - (1 - smooth(q / 0.2)) * lerp(0.25, 0.08, g)) * move; }
      else { const q = (u - duty) / (1 - duty); along = lerp(-A, A, smooth(q)); lift = (Math.sin(PI * Math.pow(q, 0.65)) * lerp(0.17, 0.34, g) + (1 - smooth(q / 0.35)) * lerp(0.08, 0.13, g)) * k * move; foot = lerp(lerp(0.45, 0.85, g), -lerp(0.25, 0.08, g), smooth((q - 0.2) / 0.7)) * move; }
      const w = this.w + lerp(0.05, -0.02, g * move) * k;
      _S.set(hx + s * this.w * c, B.position.y, -s * this.w * n); _T.set(s * w * c + dx * along, ankle + lift, -s * w * n + dz * along);
      if (this.air > 0.01) { _P.set(hx + s * w, B.position.y - (i ? 0.52 : 0.4) * k, (i ? -0.22 : 0.24) * k); _T.lerp(_P, this.air); }
      _P.set(n + s * 0.18 * c, 0, c - s * 0.18 * n); const L = this.legs[i]; L.solve(_S, _T, _P); L.end.rotation.set(foot * this.dir + this.air * 0.5, this.yaw + s * 0.1, 0, 'YXZ');
    }
  }
}
const _S = V(), _T = V(), _P = V();

const MODELS = {
  runner() {
    const m = new Biped(0.85, 0.52, 0.17), b = new Builder();
    b.add(HULL, rbox(0.46, 0.34, 0.5, 0.09), { p: [0, 0.2, 0] }); b.add(TRIM, rbox(0.36, 0.1, 0.52, 0.04), { p: [0, 0.38, -0.02] }); b.add(DARK, cyl(0.14, 0.18, 0.12, 14), { p: [0, 0.0, 0] });
    b.add(HULL, sph(1, 20, 14), { p: [0, 0.56, 0.1], s: [0.21, 0.18, 0.23] }); b.add(EYE, sph(1, 16, 10), { p: [0, 0.57, 0.28], s: [0.095, 0.06, 0.06] }); b.add(TRIM, torus(0.105, 0.022, PI * 2, 18), { p: [0, 0.57, 0.285], s: [1, 0.7, 1] });
    for (const s of [-1, 1]) { b.add(DARK, cyl(0, 0.045, 0.24, 8), { p: [s * 0.14, 0.76, 0.02], r: [-0.3, 0, -s * 0.4] }); b.add(EYE, rbox(0.03, 0.1, 0.02, 0.005), { p: [s * 0.14, 0.2, 0.252] }); }
    m.body.add(b.build());
    m.arms = [-1, 1].map((s) => {
      const g = new THREE.Group(), a = new Builder(); a.add(TRIM, sph(0.11, 14, 10)); a.add(DARK, cyl(0.05, 0.05, 0.3, 10), { p: [0, -0.1, 0.12], r: [-0.9, 0, 0] });
      a.add(HULL, rbox(0.1, 0.12, 0.2, 0.03), { p: [0, -0.2, 0.28] }); a.add(BLADE, cyl(0, 0.075, 0.62, 4), { p: [0, -0.18, 0.64], r: X, s: [0.35, 1, 1] }); g.add(a.build()); g.position.set(s * 0.32, 0.3, 0.02); m.body.add(g); return g;
    });
    return m;
  },
  shooter() {
    const m = new Biped(1.15, 0.76, 0.2), b = new Builder();
    b.add(DARK, cyl(0.075, 0.1, 0.26, 12), { p: [0, 0.75, 0.01] }); b.add(TRIM, torus(0.09, 0.02, PI * 2, 16), { p: [0, 0.7, 0.01], r: X });
    b.add(DARK, cyl(0.16, 0.2, 0.18, 14), { p: [0, 0.04, 0] }); b.add(HULL, rbox(0.62, 0.52, 0.42, 0.1), { p: [0, 0.4, 0] }); b.add(TRIM, rbox(0.4, 0.3, 0.1, 0.04), { p: [0, 0.42, 0.2] }); b.add(EYE, cyl(0.06, 0.06, 0.02, 16), { p: [0, 0.44, 0.255], r: X });
    b.add(TRIM, torus(0.07, 0.018, PI * 2, 18), { p: [0, 0.44, 0.255] }); b.add(DARK, rbox(0.4, 0.4, 0.2, 0.04), { p: [0, 0.42, -0.28] }); for (const s of [-1, 1]) b.add(TRIM, cyl(0.05, 0.06, 0.34, 12), { p: [s * 0.13, 0.66, -0.3] });
    m.body.add(b.build()); m.head = new THREE.Group(); m.head.position.set(0, 0.82, 0.02); const h = new Builder();
    h.add(HULL, rbox(0.34, 0.28, 0.34, 0.07), { p: [0, 0.12, 0] }); h.add(EYE, rbox(0.27, 0.06, 0.03, 0.01), { p: [0, 0.13, 0.168] }); h.add(TRIM, rbox(0.37, 0.06, 0.37, 0.02), { p: [0, 0.23, 0] }); h.add(DARK, cyl(0.012, 0.012, 0.3, 6), { p: [0.14, 0.38, -0.08] }); m.head.add(h.build()); m.body.add(m.head);
    m.arms = [-1, 1].map((s) => {
      const g = new THREE.Group(), a = new Builder(); a.add(TRIM, sph(0.17, 16, 12)); a.add(HULL, rbox(0.2, 0.22, 0.3, 0.05), { p: [0, -0.05, 0.16] }); a.add(DARK, cyl(0.08, 0.1, 0.42, 14), { p: [0, -0.06, 0.45], r: X });
      a.add(TRIM, torus(0.095, 0.022, PI * 2, 16), { p: [0, -0.06, 0.6] }); a.add(EYE, cyl(0.055, 0.055, 0.01, 14), { p: [0, -0.06, 0.662], r: X }); g.add(a.build()); g.position.set(s * 0.43, 0.5, 0.02); m.body.add(g); return g;
    });
    return m;
  },
  drone() {
    const root = new THREE.Group(), body = new THREE.Group(), b = new Builder(); root.add(body);
    b.add(HULL, sph(0.32, 24, 16), { s: [1, 0.78, 1] }); b.add(TRIM, torus(0.34, 0.05), { r: X }); b.add(TRIM, torus(0.14, 0.03, PI * 2, 20), { p: [0, -0.02, 0.27] }); b.add(EYE, sph(0.125, 16, 10), { p: [0, -0.02, 0.22] });
    b.add(DARK, cyl(0.035, 0.045, 0.3, 10), { p: [0, -0.2, 0.2], r: X });
    const rot = [];
    for (let i = 0; i < 4; i++) {
      const a = PI / 4 + (i * PI) / 2, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62;
      b.add(DARK, rbox(0.42, 0.05, 0.07, 0.015), { p: [x * 0.7, 0.03, z * 0.7], r: [0, -a, 0] }); b.add(TRIM, torus(0.2, 0.022, PI * 2, 22), { p: [x, 0.05, z], r: X });
      const r = new Builder(); r.add(DARK, new THREE.BoxGeometry(0.36, 0.012, 0.045)); r.add(DARK, new THREE.BoxGeometry(0.045, 0.012, 0.36)); const g = r.build(false); g.position.set(x, 0.05, z); body.add(g); rot.push(g);
    }
    body.add(b.build()); return { root, body, rot };
  },
  boss() {
    const m = new Biped(2.5, 1.6, 0.55, 1.35), b = new Builder();
    b.add(DARK, cyl(0.5, 0.6, 0.5, 20), { p: [0, 0.1, 0] }); b.add(HULL, sph(1, 28, 20), { p: [0, 0.98, 0], s: [1.15, 0.92, 0.85] }); b.add(TRIM, torus(1.0, 0.1), { p: [0, 0.7, 0], r: X, s: [1.08, 0.82, 1] });
    b.add(CORE, sph(0.36, 24, 16), { p: [0, 0.98, 0.62] }); b.add(TRIM, torus(0.42, 0.09), { p: [0, 0.98, 0.76] }); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; b.add(DARK, rbox(0.12, 0.26, 0.12, 0.03), { p: [Math.cos(a) * 0.56, 0.98 + Math.sin(a) * 0.56, 0.7], r: [0, 0, a + PI / 2] }); }
    for (const s of [-1, 1]) { b.add(TRIM, new THREE.SphereGeometry(0.58, 24, 14, 0, PI * 2, 0, PI / 2), { p: [s * 1.2, 1.35, 0], r: [0, 0, -s * 0.35] }); b.add(DARK, cyl(0.17, 0.2, 1, 14), { p: [s * 0.45, 1.75, -0.65], r: [-0.25, 0, 0] }); b.add(EYE, cyl(0.12, 0.12, 0.02, 14), { p: [s * 0.45, 2.24, -0.78], r: [-0.25, 0, 0] }); }
    m.body.add(b.build()); m.head = new THREE.Group(); m.head.position.set(0, 1.85, 0.25); const h = new Builder();
    h.add(HULL, rbox(0.72, 0.6, 0.72, 0.16), { p: [0, 0.3, 0] }); h.add(TRIM, rbox(0.78, 0.13, 0.78, 0.05), { p: [0, 0.52, 0] }); h.add(DARK, rbox(0.5, 0.2, 0.1, 0.03), { p: [0, 0.12, 0.36] });
    for (const s of [-1, 1]) { h.add(EYE, sph(1, 14, 10), { p: [s * 0.18, 0.34, 0.35], s: [0.12, 0.05, 0.05], r: [0, 0, s * 0.35] }); h.add(DARK, cyl(0, 0.13, 0.8, 12), { p: [s * 0.45, 0.78, 0], r: [0, 0, -s * 0.5] }); } m.head.add(h.build()); m.body.add(m.head);
    m.arms = [-1, 1].map((s) => {
      const g = new THREE.Group(), a = new Builder(); a.add(DARK, sph(0.36, 18, 12)); a.add(HULL, cyl(0.26, 0.3, 0.9, 16), { p: [0, -0.5, 0.05] }); a.add(TRIM, sph(0.32, 18, 12), { p: [0, -0.95, 0.08] });
      if (s < 0) { a.add(HULL, cyl(0.36, 0.3, 0.9, 20), { p: [0, -1.0, 0.55], r: X }); for (let i = 0; i < 5; i++) { const q = (i / 5) * PI * 2; a.add(DARK, cyl(0.09, 0.09, 0.6, 12), { p: [Math.cos(q) * 0.2, -1.0 + Math.sin(q) * 0.2, 1.2], r: X }); } a.add(TRIM, torus(0.33, 0.06), { p: [0, -1.0, 1.0] }); a.add(EYE, cyl(0.1, 0.1, 0.02, 14), { p: [0, -1.0, 1.45], r: X }); }
      else { a.add(HULL, cyl(0.24, 0.24, 0.7, 14), { p: [0, -1.25, 0.15] }); a.add(TRIM, rbox(0.95, 0.75, 0.95, 0.12), { p: [0, -1.75, 0.18] }); a.add(DARK, rbox(1.02, 0.2, 1.02, 0.05), { p: [0, -1.75, 0.18] }); }
      g.add(a.build()); g.position.set(s * 1.35, 1.25, 0); m.body.add(g); return g;
    });
    return m;
  },
};

/** Zarbada chaqnashi uchun har bir dushmanga alohida material nusxasi */
function buildVisual(type) {
  const m = MODELS[type](), map = new Map([[HULL, HULL.clone()], [TRIM, TRIM.clone()]]);
  m.root.traverse((o) => { if (o.isMesh && map.has(o.material)) o.material = map.get(o.material); });
  m.mats = [...map.values()]; m.mats.forEach((x) => x.emissive.setRGB(1, 0.75, 0.5)); m.mats.forEach((x) => (x.emissiveIntensity = 0)); return m;
}
const pools = { runner: [], shooter: [], drone: [], boss: [] };
export function prewarm(scene) { const list = Object.entries({ runner: 5, shooter: 4, drone: 4, boss: 1 }).flatMap(([t, n]) => Array.from({ length: n }, () => { const v = buildVisual(t); pools[t].push(v); scene.add(v.root); return v; })); return () => list.forEach((v) => scene.remove(v.root)); }

const _d = V(), _e = V(), _f = V(), _c = V();

export class Enemy {
  constructor(g, type, x, z, hpMul = 1) {
    this.g = g; this.type = type; this.T = TYPES[type]; this.m = pools[type].pop() || buildVisual(type);
    this.pos = V(x, type === 'drone' ? 1.5 : 0, z); this.vel = V(); this.push = V(); this.yaw = Math.atan2(-x, -z); this.hp = this.maxHp = this.T.hp * hpMul;
    Object.assign(this, { dead: false, flash: 0, cd: rand(0.6, 1.8), act: null, t: 0, age: 0, strafe: Math.random() < 0.5 ? -1 : 1, strafeT: rand(1, 3), sees: false, seeT: rand(0.2), phase: 1, burst: 0, stuck: 0, summon: 9, orbit: rand(6), grounded: true, zs: 1, jamT: 0, sideT: 0, side: V(), anchor: V(1e9) }); this.sq = new Spring(1, 17, 0.38);
    this.speed = this.T.speed * rand(0.92, 1.1); g.scene.add(this.m.root); this.m.root.scale.setScalar(0.01); this.sync();
  }
  sync() { this.m.root.position.copy(this.pos); this.m.root.rotation.y = this.yaw; }
  dispose() { this.g.scene.remove(this.m.root); this.m.mats.forEach((x) => (x.emissiveIntensity = 0)); pools[this.type].push(this.m); }
  eye(out = V()) { return out.set(this.pos.x, this.pos.y + (this.type === 'drone' ? 0 : this.T.h * 0.78), this.pos.z); }
  center(out = V()) { return out.set(this.pos.x, this.pos.y + (this.type === 'drone' ? 0 : this.T.h * 0.55), this.pos.z); }

  /** Nur bilan kesishish: {t, crit} */
  ray(o, d, max) {
    let best = null;
    for (const [y, r, c] of this.T.hits) {
      _c.set(this.pos.x - o.x, this.pos.y + y - o.y, this.pos.z - o.z); const b = _c.dot(d), q = _c.lengthSq() - b * b; if (q > r * r) continue;
      const t = b - Math.sqrt(r * r - q); if (t > 0 && t < max && (!best || t < best.t || (c && t < best.t + 0.35))) best = { t, crit: !!c };
    }
    if (this.type === 'boss') {        // ko'krakdagi yadro ham zaif nuqta
      _c.set(this.pos.x + Math.sin(this.yaw) * 0.95 - o.x, this.pos.y + 2.58 - o.y, this.pos.z + Math.cos(this.yaw) * 0.95 - o.z); const b = _c.dot(d), q = _c.lengthSq() - b * b;
      if (q < 0.2) { const t = b - Math.sqrt(0.2 - q); if (t > 0 && t < max && (!best || t < best.t + 0.3)) best = { t: Math.min(t, best?.t ?? t), crit: true }; }
    }
    return best;
  }

  update(dt) {
    const g = this.g, P = g.player; this.age += dt; this.cd -= dt; this.t += dt;
    this.flash = damp(this.flash, 0, 14, dt); this.m.mats.forEach((x) => (x.emissiveIntensity = this.flash * 0.38)); this.sqT = 1; this.zT = 1;
    this.seeT -= dt; if (this.seeT <= 0) { this.seeT = 0.18; this.sees = g.world.los(this.eye(_e), P.center(_f)); }
    _d.subVectors(P.pos, this.pos); this.dy = _d.y; _d.y = 0; this.dist = _d.length(); this.toP = Math.atan2(_d.x, _d.z);
    this['_' + this.type](dt, g, P);
    const k = smooth(this.age / 0.5) || 0.01, y = clamp(this.sq.step(this.sqT, dt), 0.7, 1.28), w = 1 / Math.sqrt(y); this.zs = damp(this.zs, this.zT, 22, dt); this.m.root.scale.set(k * w, k * y, k * w * this.zs);
    this.sync();
  }
  steer(dt, dir, speed, turn = 9, face = null) {
    const k = this.type === 'boss' ? 4 : 8; this.vel.x = damp(this.vel.x, dir.x * speed, k, dt); this.vel.z = damp(this.vel.z, dir.z * speed, k, dt);
    if (face !== null) this.yaw = dampAngle(this.yaw, face, turn, dt); else if (dir.lengthSq() > 0.01) this.yaw = dampAngle(this.yaw, Math.atan2(dir.x, dir.z), turn, dt);
  }
  /** Fizika: siljish, to'qnashuv, tortishish */
  move(dt) {
    const w = this.g.world, p = this.pos, ox = p.x, oz = p.z; this.push.multiplyScalar(Math.exp(-7 * dt));
    p.x += (this.vel.x + this.push.x) * dt; p.z += (this.vel.z + this.push.z) * dt; const hit = w.resolve(p, this.T.r, this.T.h);
    this.vel.y -= 22 * dt; p.y += this.vel.y * dt; const gy = w.ground(p.x, p.z, this.T.r, p.y); if (p.y <= gy + (this.grounded && this.vel.y <= 0 ? 0.42 : 0) && this.vel.y <= 0) { p.y = damp(p.y, gy, 25, dt); if (p.y < gy) p.y = gy; this.vel.y = 0; this.grounded = true; } else this.grounded = false;
    const T = Math.max(dt, 1e-4), vx = (p.x - ox) / T, vz = (p.z - oz) / T, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.moved = Math.hypot(vx, vz); const k = this.moved > 13 ? 13 / this.moved : 1; this.lx = (vx * c - vz * s) * k; this.lz = (vx * s + vz * c) * k; return hit;
  }
  /** O'yinchiga yo'l: ochiq bo'lsa to'g'ri, aks holda oqim xaritasi */
  path(out) {
    const w = this.g.world, P = this.g.player; if (!this.T.big && this.dist < 14 && Math.abs(this.dy) < 0.6 && w.walkClear(this.pos, P.pos)) return out.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize();
    return w.flowDir(this.pos, this.T.big, out);
  }

  /** Yurmoqchi-yu joyidan siljimasa (tor joyda ikki robot to'qnashsa), biri chetga chiqib yo'l beradi */
  unjam(dt, dir) {
    if (this.sideT > 0) { this.sideT -= dt; dir.copy(this.side); return; }
    if (dir.lengthSq() < 0.01 || Math.hypot(this.pos.x - this.anchor.x, this.pos.z - this.anchor.z) > 0.45) { this.anchor.copy(this.pos); this.jamT = 0; return; }
    if ((this.jamT += dt) < 0.6) return; this.jamT = 0;
    let o = null, bd = 2; for (const e of this.g.enemies) { if (e === this || e.type === 'drone') continue; const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z); if (d < bd) { bd = d; o = e; } }
    if (o && o.sideT > 0) return;                      // yonidagisi allaqachon yo'l beryapti
    const a0 = o ? Math.atan2(this.pos.x - o.pos.x, this.pos.z - o.pos.z) : rand(-Math.PI, Math.PI), f = Math.random() < 0.5 ? 1 : -1;
    for (const k of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 3.1]) { const a = a0 + k * f; this.side.set(Math.sin(a), 0, Math.cos(a)); if (this.g.world.walkClear(this.pos, _f.copy(this.pos).addScaledVector(this.side, 1.5))) break; }
    this.sideT = rand(0.5, 0.9); dir.copy(this.side);
  }

  /** Oyoq yerga tekkanda metall qadam ovozi */
  #step(v) { if (this.m.stepped && this.dist < 16) this.g.audio.noise({ dur: 0.05, f: 900, f2: 260, type: 'bandpass', q: 2, v, pos: this.pos }); }

  _runner(dt, g, P) {
    const dir = _e;
    if (this.act === 'wind') { this.steer(dt, dir.set(0, 0, 0), 0, 14, this.toP); this.sqT = 0.8; if (this.t > 0.32) { g.fx.slash(V(this.pos.x, this.pos.y + 0.75, this.pos.z), this.yaw); g.audio.noise({ dur: 0.14, f: 1400, f2: 4200, type: 'bandpass', q: 1.5, v: 0.28, pos: this.pos }); this.act = 'slash'; this.t = 0; this.hitDone = false; this.push.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(9); } }
    else if (this.act === 'slash') { this.zT = 1.28; this.sqT = 0.97; this.steer(dt, dir.set(0, 0, 0), 0, 0, this.yaw); if (!this.hitDone && this.dist < 1.7 && Math.abs(this.dy) < 1.4) { this.hitDone = true; P.hurt(12, this.pos); } if (this.t > 0.3) { this.act = null; this.cd = rand(0.5, 0.9); } }
    else {
      this.path(dir); if (this.dist < 1.2) dir.set(0, 0, 0); else this.unjam(dt, dir); this.steer(dt, dir, this.speed);
      if (this.dist < 1.9 && Math.abs(this.dy) < 1.3 && this.cd <= 0 && !P.dead) { this.act = 'wind'; this.t = 0; }
      // Balandda turgan o'yinchiga sakraydi
      if (this.dy > 0.7 && this.dist < 4.5 && this.grounded && this.cd <= 0 && !this.g.world.walkClear(this.pos, P.pos)) { this.vel.y = Math.min(14.5, Math.sqrt(44 * (this.dy + 0.7))); this.grounded = false; this.push.set(Math.sin(this.toP), 0, Math.cos(this.toP)).multiplyScalar(this.dist * 3.4); this.yaw = this.toP; this.cd = 1.6; this.sq.v += 4; g.audio.jump(); }
    }
    const air = !this.grounded; if (air) this.sqT = 1.1; this.move(dt); if (air && this.grounded) this.sq.v -= 4; this.m.walk(dt, this.lx, this.lz, { lean: 0.42, grounded: this.grounded }); this.#step(0.05);
    const a = this.act === 'wind' ? -smooth(this.t / 0.3) * 1.9 : this.act === 'slash' ? lerp(-1.9, 0.9, smooth(this.t / 0.14)) : Math.cos(this.m.ph) * (0.2 + 0.45 * this.m.g) * this.m.run;
    this.m.arms[0].rotation.x = damp(this.m.arms[0].rotation.x, a, 30, dt); this.m.arms[1].rotation.x = damp(this.m.arms[1].rotation.x, this.act ? a : -a, 30, dt);
  }

  _shooter(dt, g, P) {
    const dir = _e.set(0, 0, 0); this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = rand(1.2, 3); this.strafe *= -1; }
    let sp = this.speed;
    if (this.act === 'aim') { sp = 0; if (this.t > 0.55) { this.act = 'fire'; this.burst = 3; this.t = 0.2; } }
    else if (this.act === 'fire') { sp = 0; if (this.t > 0.16) { this.t = 0; this.burst--; this.sq.v -= 0.7; this.#shoot(this.burst % 2, 18, 6, 0.05); if (this.burst <= 0) { this.act = null; this.cd = rand(1.5, 2.6); } } }
    else if (!this.sees || this.dist > 17) { this.path(dir); this.unjam(dt, dir); }
    else { const c = Math.cos(this.toP), s = Math.sin(this.toP), away = this.dist < 7 ? -1 : 0; dir.set(c * this.strafe + s * away, 0, -s * this.strafe + c * away).normalize(); sp *= 0.7; if (this.cd <= 0 && this.age > 1 && !P.dead) { this.act = 'aim'; this.t = 0; g.audio.charge(this.pos); } }
    this.steer(dt, dir, sp, 7, this.sees ? this.toP : null); if (this.move(dt)) this.strafeT -= dt * 4;
    this.m.walk(dt, this.lx, this.lz, { lean: 0.07, grounded: this.grounded }); this.#step(0.13);
    const pitch = this.sees ? -Math.atan2(this.dy + 0.95 - 1.25, Math.max(1, this.dist)) : 0.5, rec = this.act === 'fire' ? Math.max(0, 0.1 - this.t) * 2.5 : 0;
    this.m.arms.forEach((a, i) => { a.rotation.x = damp(a.rotation.x, this.act ? pitch : this.sees ? pitch + 0.25 : 0.7, 14, dt); a.position.z = 0.02 - (this.burst % 2 === i ? rec : 0); }); this.m.head.rotation.x = pitch * 0.6;
  }
  #shoot(side, speed, dmg, err) {
    const g = this.g, s = side ? 1 : -1, o = V(s * 0.43, 1.2, 0.72).applyAxisAngle(V(0, 1, 0), this.yaw).add(this.pos), P = g.player, tgt = P.center(V()); const l = o.distanceTo(tgt) / speed * 0.55; tgt.x += P.vel.x * l; tgt.z += P.vel.z * l;
    const v = tgt.sub(o).normalize(); v.x += rand(-err, err); v.y += rand(-err, err); v.z += rand(-err, err); g.enemyShot(o, v.multiplyScalar(speed), dmg, 0.1); g.fx.flash(o, 0.9, 'red', 0.08); g.audio.laser(o);
  }

  _drone(dt, g, P) {
    this.orbit += dt * 0.55 * this.strafe; this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = rand(2, 5); this.strafe *= -1; }
    const R = 8.5, tx = clamp(P.pos.x + Math.sin(this.orbit) * R, -28.5, 28.5), tz = clamp(P.pos.z + Math.cos(this.orbit) * R, -28.5, 28.5); _e.set(tx - this.pos.x, 0, tz - this.pos.z); const l = _e.length(); if (l > 1) _e.divideScalar(l);
    this.vel.x = damp(this.vel.x, _e.x * this.speed, 2.6, dt); this.vel.z = damp(this.vel.z, _e.z * this.speed, 2.6, dt); this.push.multiplyScalar(Math.exp(-5 * dt));
    this.pos.x += (this.vel.x + this.push.x) * dt; this.pos.z += (this.vel.z + this.push.z) * dt; const w = g.world;
    const hh = Math.max(w.ground(this.pos.x, this.pos.z, 1.1, 90), w.ground(this.pos.x + this.vel.x * 0.5, this.pos.z + this.vel.z * 0.5, 1.1, 90)), floor = hh > 7 ? 0 : hh;
    this.pos.y = damp(this.pos.y, Math.max(floor + 1.5, P.pos.y + 3) + Math.sin(this.age * 2.2 + this.orbit) * 0.3, 2.4, dt); const q = _f.set(this.pos.x, this.pos.y - 0.4, this.pos.z); w.resolve(q, 0.6, 0.8); this.pos.x = q.x; this.pos.z = q.z;
    this.yaw = dampAngle(this.yaw, this.toP, 6, dt);
    if (this.cd <= 0 && this.sees && this.dist < 19 && this.age > 1.2 && !P.dead) {
      this.cd = rand(1.9, 2.9); const o = V(0, -0.2, 0.4).applyAxisAngle(V(0, 1, 0), this.yaw).add(this.pos), v = P.center(V()).sub(o).normalize(); v.x += rand(-0.05, 0.05); v.z += rand(-0.05, 0.05); g.enemyShot(o, v.multiplyScalar(14), 9, 0.14); g.fx.flash(o, 0.9, 'red', 0.08); g.audio.laser(o);
    }
    const m = this.m, f = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw), r = this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw); m.body.rotation.set(f * 0.05 + 0.1, 0, -r * 0.06); m.rot.forEach((x, i) => (x.rotation.y += dt * (i % 2 ? 40 : -40)));
  }

  _boss(dt, g, P) {
    const dir = _e.set(0, 0, 0), m = this.m, p2 = this.phase === 2; let sp = this.speed * (p2 ? 1.45 : 1), armL = 0, armR = -0.15, bodyX = 0;
    if (!p2 && this.hp < this.maxHp * 0.5) { this.phase = 2; this.act = 'roar'; this.t = 0; g.audio.roar(this.pos); g.fx.addShake(0.7); g.fx.ring(this.pos.clone().setY(0.1), 14, 'red', 0.8); g.ui.toast('BOSS G\u2018AZABLANDI', '2-bosqich: ehtiyot bo\u2018ling'); }
    if (this.age < 1.6 && !this.act) { this.act = 'roar'; this.t = 0; g.audio.roar(this.pos); g.fx.addShake(0.5); }
    switch (this.act) {
      case 'roar': sp = 0; armL = armR = -0.9; bodyX = -0.25; if (this.t > 1.4) { this.act = null; this.cd = 0.5; } break;
      case 'slam': sp = 0; this.sqT = this.t < 0.7 ? 0.93 : this.t < 0.95 ? 1.08 : 1; armR = this.t < 0.85 ? -2.6 * smooth(this.t / 0.7) : lerp(-2.6, 0.5, smooth((this.t - 0.85) / 0.12)); bodyX = this.t < 0.85 ? -0.15 : 0.35;
        if (this.t > 0.95 && !this.hitDone) { this.hitDone = true; this.sq.v -= 2.6; const c = V(Math.sin(this.yaw) * 1.6, 0, Math.cos(this.yaw) * 1.6).add(this.pos); g.shockwave(c, p2 ? 14 : 11, 24); g.fx.explosion(c.setY(0.4), 2.2); g.fx.addShake(0.8); g.audio.explode(c, 1.3); }
        if (this.t > 1.7) { this.act = null; this.cd = p2 ? 0.7 : 1.3; } break;
      case 'volley': sp = 0; armL = -1.45; if (this.t > 0.6 && this.t > 0.6 + (this.fired + 1) * (p2 ? 0.28 : 0.42) - 0.28) { this.#volley(this.fired); this.fired++; } if (this.fired >= (p2 ? 5 : 3)) { this.act = null; this.cd = p2 ? 0.8 : 1.5; } break;
      case 'rockets': sp = 0; bodyX = 0.3; if (this.t > 0.5 && this.fired < 6 && this.t > 0.5 + this.fired * 0.16) { this.fired++; const o = V((this.fired % 2 ? 1 : -1) * 0.5, 3.9, -0.7).applyAxisAngle(V(0, 1, 0), this.yaw).add(this.pos); g.fx.flash(o, 2, 'fire', 0.12); g.audio.spear(); for (let i = 0; i < 14; i++) g.fx.emit(o, _f.set(rand(-0.6, 0.6), 14 + i * 1.4, rand(-0.6, 0.6)), 0.6, 0.4, 'fire'); const s = this.fired === 1 ? 0 : 4.2; g.strike(V(P.pos.x + P.vel.x * 0.5 + rand(-s, s), P.pos.y, P.pos.z + P.vel.z * 0.5 + rand(-s, s)), 2.5, 1.35, 20); } if (this.t > 1.9) { this.act = null; this.cd = 0.8; } break;
      case 'charge': if (this.t < 0.7) { sp = 0; bodyX = -0.3; this.sqT = 0.88; this.cdir = this.toP; armL = armR = 0.6; } else { sp = 0; bodyX = 0.45; armL = armR = -1; this.vel.x = Math.sin(this.cdir) * 12; this.vel.z = Math.cos(this.cdir) * 12; this.yaw = this.cdir; if (!this.hitDone && this.dist < 2.3 && Math.abs(this.dy) < 2) { this.hitDone = true; P.hurt(26, this.pos); P.vel.x += Math.sin(this.cdir) * 14; P.vel.z += Math.cos(this.cdir) * 14; P.vel.y = 5; } } if (this.t > 1.55) { this.act = null; this.cd = 1; } break;
      default:
        if (this.dist > 6 || !this.sees) this.path(dir);
        if (this.cd <= 0 && !P.dead) {
          this.t = 0; this.fired = 0; this.hitDone = false; const r = Math.random();
          if (this.dist < 6.5 && r < 0.75) this.act = 'slam'; else if (p2 && r < 0.36) this.act = 'rockets'; else if (p2 && this.sees && this.dy < 1 && r < 0.6) this.act = 'charge'; else if (this.sees) this.act = 'volley'; else if (p2) this.act = 'rockets'; else this.cd = 0.4;
          if (this.act) g.audio.charge(this.pos);
        }
    }
    if (p2 && (this.summon -= dt) < 0) { this.summon = 15; if (g.enemies.length < 7) { g.spawn('runner'); g.spawn('runner'); } }
    if (!(this.act === 'charge' && this.t > 0.7)) this.steer(dt, dir, sp, 4, this.sees || this.act ? this.toP : null);
    const hit = this.move(dt); if (hit && this.act === 'charge' && this.t > 0.8) { this.act = null; this.cd = 1.4; g.fx.addShake(0.6); g.audio.explode(this.pos, 0.7); }
    m.walk(dt, this.lx, this.lz, { lean: 0.1, sway: 1.3 }); if (m.stepped) { g.fx.burst(_f.set(this.pos.x, this.pos.y + 0.15, this.pos.z), 7, 2.4, 'dust', { jit: 0.5, life: 0.7, size: 0.6, grav: -0.3 }); g.audio.noise({ dur: 0.2, f: 240, f2: 50, v: 0.7, pos: this.pos }); g.fx.addShake(clamp(0.16 - this.dist * 0.008, 0, 0.16)); }
    this.bx = damp(this.bx || 0, bodyX, 8, dt); m.body.rotation.x += this.bx; const kk = this.act === 'slam' ? 40 : 9; m.arms[0].rotation.x = damp(m.arms[0].rotation.x, armL + Math.cos(m.ph) * 0.22 * m.run, 9, dt); m.arms[1].rotation.x = damp(m.arms[1].rotation.x, armR - Math.cos(m.ph) * 0.22 * m.run, kk, dt); m.head.rotation.y = clamp(wrapAngle(this.toP - this.yaw), -0.7, 0.7);
  }
  #volley(n) {
    const g = this.g, P = g.player, o = V(-1.35, 2.5, 1.6).applyAxisAngle(V(0, 1, 0), this.yaw).add(this.pos), base = P.center(V()).sub(o).normalize(), cnt = this.phase === 2 ? 7 : 5;
    for (let i = 0; i < cnt; i++) { const a = (i - (cnt - 1) / 2) * 0.13 + (n % 2 ? 0.065 : 0); g.enemyShot(o.clone(), base.clone().applyAxisAngle(V(0, 1, 0), a).multiplyScalar(15), 9, 0.17); } g.fx.flash(o, 2, 'red', 0.1); g.audio.laser(o); g.audio.laser(o);
  }
}
