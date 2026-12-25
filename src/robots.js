import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, Limb, V, cyl, sph, tube, seg, detail, damp, clamp, rand, smooth, lerp } from './util.js';
import { batch, shape, hull } from './lite.js';
import { robotMat } from './shade.js';

const PI = Math.PI, X = [PI / 2, 0, 0], RED = [3.6, 0.42, 0.12], BLUE = [0.16, 0.85, 2.9];

/* ---------- Materiallar: har robotga o'z nusxasi (qizish va erish alohida boshqariladi) ---------- */
const TINT = { runner: [0x6d5a60, 0xc8693a], shooter: [0x5a7190, 0xc08850], drone: [0x8591a5, 0xc87f45], boss: [0x4a5264, 0xc08a50], guard: [0x55624f, 0xc99a3c], bomber: [0x7a4a34, 0xd0a040] };
/** Qattiq qismlar bitta materialda: [rang, g'adir-budurlik, metall, yeyilish] har nuqtada saqlanadi, shuning uchun har bo'lak bitta chizishda chiqadi */
const solid = (type) => ({ HULL: [TINT[type][0], 0.42, 0.72, 1], TRIM: [TINT[type][1], 0.34, 0.88, 1], DARK: [0x272b35, 0.55, 0.55, 0.55], BLADE: [0xc3ccd8, 0.2, 0.96, 0.4], BONE: [0xd9d3c4, 0.46, 0.08, 0] });
const stub = (name) => ({ name, color: new THREE.Color() });
const materials = (low) => low ? { ARMOR: stub('ARMOR'), EYE: stub('EYE'), CORE: stub('CORE') } : ({ ARMOR: robotMat({ vertexColors: true, roughness: 1, metalness: 1 }), EYE: robotMat({ color: new THREE.Color(...RED) }, { basic: true }), CORE: robotMat({ color: new THREE.Color(...BLUE) }, { basic: true }) });
const [HULL, TRIM, DARK, BLADE, BONE, EYE, CORE] = ['HULL', 'TRIM', 'DARK', 'BLADE', 'BONE', 'EYE', 'CORE'];
const cache = new Map(), _c = new THREE.Color();
/** key bo'yicha bir marta yig'iladigan qism (geometriyani shu turdagi hamma robot bo'lishadi) */
function part(M, key, fn) {
  if (detail.k < 0.4) key += ':far';
  if (!cache.has(key)) {
    const b = new Builder(), S = solid({ r: 'runner', s: 'shooter', d: 'drone', b: 'boss', g: 'guard', m: 'bomber' }[key[0]]), out = []; fn(b); const armor = [];
    for (const [mat, geos] of b.map) {
      if (!S[mat]) { out.push([mat, mergeGeometries(geos)]); continue; } const [hex, ...q] = S[mat]; _c.set(hex);
      for (const g of geos) { if (detail.k < 0.4 && armor.length) { g.computeBoundingSphere(); if (g.boundingSphere.radius < (key[0] === 'b' ? 0.13 : 0.075)) continue; } const n = g.attributes.position.count, col = new Float32Array(n * 3), mr = new Float32Array(n * 3); for (let i = 0; i < n; i++) { _c.toArray(col, i * 3); mr.set(q, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('mr', new THREE.BufferAttribute(mr, 3)); armor.push(g); }
    }
    if (armor.length) out.push(['ARMOR', mergeGeometries(armor)]); cache.set(key, out);
  }
  const g = new THREE.Group(); for (const [mat, geo] of cache.get(key)) { const m = new THREE.Mesh(geo, M[mat]); m.castShadow = m.receiveShadow = mat === 'ARMOR'; g.add(m); } return g;
}

/* ---------- Shakl yordamchilari ---------- */
/** Mayda qismlar kamroq uchburchakdan: ko'zga bilinmaydi, telefonga yengil */
const rbox = (w, h, d, r = 0.02) => detail.k < 1 && Math.max(w, h, d) < (detail.k < 0.4 ? 9 : 0.16) ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, Math.max(w, h, d) > 0.6 && detail.k === 1 ? 2 : 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const torus = (r, t, arc = PI * 2, n = 28) => new THREE.TorusGeometry(r, t, seg(6, 4), seg(Math.min(n, r < 0.05 ? 12 : r < 0.13 ? 18 : r < 0.3 ? 24 : 32), 8), arc);
/** Yuqori/pastga torayadigan quti: kx, kz - tepadagi kenglik nisbati */
function taper(g, kx, kz = kx) {
  g.computeBoundingBox(); const { min, max } = g.boundingBox, H = max.y - min.y, P = g.attributes.position, N = g.attributes.normal, n = V();
  for (let i = 0; i < P.count; i++) {
    const t = (P.getY(i) - min.y) / H, f = lerp(1, kx, t), q = lerp(1, kz, t), x = P.getX(i), z = P.getZ(i);
    n.set(N.getX(i) / f, N.getY(i) - ((kx - 1) / H) * x * N.getX(i) / f - ((kz - 1) / H) * z * N.getZ(i) / q, N.getZ(i) / q).normalize(); N.setXYZ(i, n.x, n.y, n.z); P.setXYZ(i, x * f, P.getY(i), z * q);
  }
  return g;
}
/** Tekis shakldan qirrasi yo'nilgan plastina (qalinligi Z bo'ylab) */
function plate(pts, d, bev = 0.012) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.002, d - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1 }); g.translate(0, 0, -d / 2 + bev); return g;
}
const lathe = (pts, n = 24) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg(n, 10));
const curve = (pts, r, n = 18, rad = 8) => tube(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))).getPoints(seg(n, 8)), typeof r === 'number' ? () => r : r, rad);
const horn = (pts, r) => curve(pts, (t) => r * Math.pow(1 - t, 0.75) + 0.004, 26, 12);
/** O'roqsimon tig': uzunligi +Z bo'ylab, uchi pastga egilgan */
function scythe(L, w, d) {
  const s = new THREE.Shape(); s.moveTo(0, w * 0.55); s.quadraticCurveTo(L * 0.6, w * 0.95, L, -w * 1.5); s.quadraticCurveTo(L * 0.52, -w * 0.25, 0, -w * 0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: d * 0.2, bevelEnabled: true, bevelThickness: d * 0.4, bevelSize: w * 0.16, bevelSegments: 1, curveSegments: seg(14, 6) }); g.translate(0, 0, -d * 0.1); g.rotateY(-PI / 2); return g;
}
const edge = (L, w, r) => curve([[0, -w * 0.62, 0.02], [0, -w * 0.42, L * 0.42], [0, -w * 0.82, L * 0.75], [0, -w * 1.6, L]], r, 16, 6);

/* ---------- Oyoqlar ---------- */
function leg(M, key, k, foot) {
  return [
    part(M, key + 'u', (b) => {
      b.add(DARK, cyl(0.06 * k, 0.05 * k, 0.34 * k, 12), { p: [0, -0.17 * k, 0] }); b.add(TRIM, cyl(0.085 * k, 0.085 * k, 0.17 * k, 18), { r: [0, 0, PI / 2] }); b.add(DARK, cyl(0.045 * k, 0.045 * k, 0.185 * k, 14), { r: [0, 0, PI / 2] });
      b.add(HULL, taper(rbox(0.13 * k, 0.24 * k, 0.15 * k, 0.03 * k), 1.35, 1.3), { p: [0, -0.15 * k, 0.012 * k] }); b.add(TRIM, rbox(0.06 * k, 0.15 * k, 0.03 * k, 0.012 * k), { p: [0, -0.14 * k, 0.098 * k], r: [-0.08, 0, 0] });
      b.add(BLADE, cyl(0.014 * k, 0.014 * k, 0.26 * k, 8), { p: [0, -0.18 * k, -0.075 * k] });
    }),
    part(M, key + 'l', (b) => {
      b.add(DARK, cyl(0.06 * k, 0.06 * k, 0.15 * k, 16), { r: [0, 0, PI / 2] }); b.add(TRIM, taper(rbox(0.13 * k, 0.15 * k, 0.07 * k, 0.026 * k), 0.75), { p: [0, 0.01 * k, 0.062 * k] });
      b.add(DARK, cyl(0.042 * k, 0.036 * k, 0.32 * k, 12), { p: [0, -0.17 * k, 0] }); b.add(HULL, taper(rbox(0.09 * k, 0.24 * k, 0.11 * k, 0.026 * k), 1.45, 1.35), { p: [0, -0.18 * k, 0.012 * k] });
      b.add(TRIM, plate([[-0.03 * k, -0.1 * k], [0.03 * k, -0.1 * k], [0.045 * k, 0.09 * k], [-0.045 * k, 0.09 * k]], 0.03 * k, 0.007 * k), { p: [0, -0.18 * k, 0.082 * k], r: [-0.06, 0, 0] }); b.add(BLADE, cyl(0.013 * k, 0.013 * k, 0.24 * k, 8), { p: [0, -0.2 * k, -0.062 * k] });
    }),
    part(M, key + 'f', (b) => {
      const f = foot; b.add(DARK, sph(0.055 * k, 14, 10)); b.add(HULL, taper(rbox(0.17 * k * f, 0.075 * k, 0.26 * k * f, 0.024 * k), 0.68, 0.72), { p: [0, -0.028 * k, 0.025 * k] });
      for (const s of [-1, 1]) b.add(TRIM, taper(rbox(0.066 * k * f, 0.052 * k, 0.15 * k * f, 0.016 * k), 0.8, 0.6), { p: [s * 0.045 * k * f, -0.042 * k, 0.17 * k * f], r: [0.06, s * 0.13, 0] }); b.add(DARK, rbox(0.08 * k * f, 0.045 * k, 0.09 * k, 0.012 * k), { p: [0, -0.045 * k, -0.12 * k * f] });
    }),
  ];
}
const _S = V(), _T = V(), _P = V();
export class Biped {
  constructor(M, key, k, hip, width, foot = 1) {
    this.root = new THREE.Group(); this.k = k; this.hip = hip; this.w = width; this.cyc = rand(1); this.ph = 0; Object.assign(this, { spd: 0, g: 0, mx: 0, mz: 1, yaw: 0, dir: 1, air: 0, run: 0, stepped: false });
    this.body = new THREE.Group(); this.body.position.y = hip; this.root.add(this.body);
    this.legs = [0, 1].map(() => new Limb(this.root, 0.35 * k, 0.35 * k, ...leg(M, key, k, foot)));
  }
  /**
   * Qadam tizimi personajniki bilan bir xil: qadam uzunligi = 2A / duty, shuning uchun tayanch oyoq sirpanmaydi.
   * mx, mz - robotga nisbatan haqiqiy tezlik (m/s); o: {lean, sway, grounded, low}
   */
  walk(dt, mx, mz, { lean = 0.1, sway = 1, grounded = true, low = 0 } = {}) {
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
    const drop = (lerp(0.035, 0.075, g) * move + low) * k, bob = -Math.cos((v2 - lerp(0.1, duty, g)) * TAU) * lerp(0.028, 0.06, g) * k * move;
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

/* ---------- Modellar ---------- */
const eyeSlit = (b, x, y, z, w, h, a, yaw = 0) => { for (const s of [-1, 1]) b.add(EYE, rbox(w, h, 0.03, h * 0.45), { p: [s * x, y, z], r: [0, s * yaw, s * a] }); };
const MODELS = {
  /** Yuguruvchi: egilgan, suyakdor yirtqich; tig'lari cho'g'lanadi */
  runner(M) {
    const m = new Biped(M, 'r', 0.85, 0.52, 0.16);
    m.body.add(part(M, 'rb', (b) => {
      b.add(DARK, cyl(0.12, 0.15, 0.1, 18), { p: [0, -0.01, 0] }); b.add(TRIM, torus(0.145, 0.022), { p: [0, 0.03, 0], r: X }); for (let i = 0; i < 3; i++) b.add(DARK, torus(0.1 + i * 0.012, 0.024, PI * 2, 20), { p: [0, 0.06 + i * 0.035, 0.005 * i], r: X });
      b.add(HULL, taper(rbox(0.32, 0.32, 0.32, 0.075), 1.42, 1.18), { p: [0, 0.28, 0.01], r: [0.12, 0, 0] });
      for (const s of [-1, 1]) {
        b.add(TRIM, plate([[0.02, -0.12], [0.1, -0.06], [0.19, 0.12], [0.02, 0.09]].map(([x, y]) => [s * x, y]), 0.045), { p: [0, 0.3, 0.2], r: [0.05, s * 0.12, 0] });
        for (let i = 0; i < 3; i++) b.add(EYE, rbox(0.012, 0.022, 0.11, 0.005), { p: [s * (0.186 + i * 0.011), 0.21 + i * 0.05, 0.03], r: [0.12, 0, -s * 0.2] });
        b.add(BLADE, cyl(0.013, 0.013, 0.2, 8), { p: [s * 0.1, 0.09, 0.1], r: [0.5, 0, s * 0.2] });
      }
      for (let i = 0; i < 4; i++) b.add(i % 2 ? TRIM : BLADE, plate([[0, -0.045], [0.14 - i * 0.018, 0.05], [0, 0.055]], 0.022, 0.006), { p: [0, 0.14 + i * 0.09, -0.16 - i * 0.008], r: [0, PI / 2, 0] });
      b.add(DARK, cyl(0.06, 0.09, 0.16, 14), { p: [0, 0.46, 0.05], r: [0.45, 0, 0] }); b.add(TRIM, torus(0.1, 0.02, PI * 2, 22), { p: [0, 0.43, 0.03], r: [PI / 2 + 0.45, 0, 0] });
    }));
    m.head = new THREE.Group(); m.head.position.set(0, 0.52, 0.09); m.body.add(m.head);
    m.head.add(part(M, 'rh', (b) => {
      b.add(HULL, taper(rbox(0.27, 0.33, 0.2, 0.06), 0.6, 0.62), { p: [0, 0.055, 0.12], r: [PI / 2 - 0.16, 0, 0] }); b.add(DARK, taper(rbox(0.2, 0.24, 0.09, 0.03), 0.6), { p: [0, -0.045, 0.13], r: [PI / 2 + 0.06, 0, 0] });
      b.add(TRIM, plate([[-0.05, 0.13], [0.05, 0.13], [0.115, -0.1], [0, -0.05], [-0.115, -0.1]], 0.035, 0.01), { p: [0, 0.155, 0.12], r: [-PI / 2 + 0.24, 0, PI] }); eyeSlit(b, 0.083, 0.065, 0.236, 0.105, 0.036, 0.42, 0.5);
      for (const s of [-1, 1]) { b.add(DARK, horn([[s * 0.1, 0.1, 0.02], [s * 0.17, 0.2, -0.04], [s * 0.19, 0.32, -0.16], [s * 0.15, 0.39, -0.31]], 0.042)); b.add(TRIM, torus(0.042, 0.011, PI * 2, 16), { p: [s * 0.118, 0.125, 0.008], r: [1.1, s * 0.5, 0] }); for (let i = 0; i < 3; i++) b.add(BLADE, cyl(0.011, 0, 0.045, 6), { p: [s * (0.03 + i * 0.03), -0.012, 0.262 - i * 0.045] }); }
    }));
    m.arms = [-1, 1].map((s) => {
      const g = part(M, 'ra' + s, (b) => {
        b.add(DARK, sph(0.085, 16, 12)); b.add(HULL, taper(rbox(0.17, 0.13, 0.2, 0.045), 0.7), { p: [s * 0.035, 0.05, 0], r: [0, 0, -s * 0.3] }); b.add(TRIM, rbox(0.17, 0.03, 0.21, 0.012), { p: [s * 0.055, -0.005, 0], r: [0, 0, -s * 0.3] }); b.add(BLADE, cyl(0, 0.026, 0.13, 10), { p: [s * 0.1, 0.13, -0.02], r: [-0.3, 0, -s * 0.7] });
        b.add(DARK, cyl(0.04, 0.034, 0.26, 12), { p: [0, -0.09, 0.1], r: [-0.85, 0, 0] }); b.add(TRIM, cyl(0.052, 0.052, 0.1, 16), { p: [0, -0.18, 0.2], r: [0, 0, PI / 2] }); b.add(HULL, taper(rbox(0.095, 0.24, 0.12, 0.028), 0.72), { p: [0, -0.19, 0.32], r: X });
        b.add(BLADE, scythe(0.66, 0.1, 0.034), { p: [0, -0.18, 0.4] }); b.add(EYE, edge(0.66, 0.1, 0.0085), { p: [0, -0.18, 0.41] });
      }); g.position.set(s * 0.3, 0.36, 0.02); m.body.add(g); return g;
    });
    return m;
  },
  /** Otuvchi: og'ir askar, yelkasida zirh, qo'llari to'p */
  shooter(M) {
    const m = new Biped(M, 's', 1.15, 0.76, 0.2);
    m.body.add(part(M, 'sb', (b) => {
      b.add(DARK, lathe([[0, -0.08], [0.17, -0.06], [0.2, 0.02], [0.15, 0.08], [0.17, 0.12], [0.13, 0.16], [0.15, 0.2], [0, 0.22]])); b.add(TRIM, torus(0.195, 0.026), { p: [0, 0.01, 0], r: X }); b.add(HULL, taper(rbox(0.17, 0.2, 0.06, 0.025), 1.5, 1), { p: [0, -0.06, 0.17], r: [-0.14, 0, 0] });
      b.add(HULL, taper(rbox(0.44, 0.46, 0.34, 0.085), 1.48, 1.25), { p: [0, 0.43, 0] });
      for (const s of [-1, 1]) {
        b.add(TRIM, plate([[0.09, 0.15], [0.27, 0.15], [0.25, -0.02], [0.14, -0.12], [0.1, -0.02]].map(([x, y]) => [s * x, y]), 0.05), { p: [0, 0.46, 0.2], r: [-0.06, s * 0.16, 0] }); b.add(HULL, plate([[0.03, 0], [0.17, 0.02], [0.14, -0.09], [0.03, -0.12]].map(([x, y]) => [s * x, y]), 0.04), { p: [0, 0.29, 0.185], r: [0.12, s * 0.1, 0] });
        b.add(DARK, curve([[s * 0.17, 0.02, 0.05], [s * 0.27, 0.12, 0.1], [s * 0.25, 0.26, 0.09]], 0.024)); for (let i = 0; i < 3; i++) b.add(EYE, rbox(0.012, 0.018, 0.12, 0.005), { p: [s * 0.296, 0.38 + i * 0.045, 0.02], r: [0, 0, -s * 0.22] });
        b.add(DARK, cyl(0.075, 0.075, 0.34, 18), { p: [s * 0.12, 0.46, -0.3] }); b.add(EYE, cyl(0.077, 0.077, 0.05, 18), { p: [s * 0.12, 0.46, -0.3] }); for (const y of [0.31, 0.4, 0.52, 0.61]) b.add(TRIM, cyl(0.083, 0.083, 0.022, 18), { p: [s * 0.12, y, -0.3] }); b.add(DARK, cyl(0.03, 0.038, 0.2, 12), { p: [s * 0.12, 0.72, -0.32], r: [-0.15, 0, 0] }); b.add(TRIM, torus(0.034, 0.01, PI * 2, 16), { p: [s * 0.12, 0.81, -0.334], r: X });
      }
      b.add(DARK, cyl(0.085, 0.1, 0.05, 20), { p: [0, 0.43, 0.205], r: X }); b.add(TRIM, torus(0.075, 0.018, PI * 2, 22), { p: [0, 0.43, 0.235] }); b.add(EYE, sph(0.056, 16, 10), { p: [0, 0.43, 0.225], s: [1, 1, 0.5] }); b.add(DARK, rbox(0.32, 0.36, 0.14, 0.04), { p: [0, 0.44, -0.23] });
      b.add(DARK, cyl(0.08, 0.12, 0.18, 16), { p: [0, 0.73, 0.01] }); b.add(TRIM, torus(0.135, 0.03), { p: [0, 0.68, 0.01], r: X, s: [1, 0.95, 1] });
    }));
    m.head = new THREE.Group(); m.head.position.set(0, 0.8, 0.02); m.body.add(m.head);
    m.head.add(part(M, 'sh', (b) => {
      b.add(HULL, taper(rbox(0.32, 0.3, 0.34, 0.085), 0.76, 0.8), { p: [0, 0.14, 0] }); b.add(DARK, rbox(0.29, 0.09, 0.08, 0.02), { p: [0, 0.15, 0.142] }); b.add(EYE, rbox(0.23, 0.034, 0.03, 0.012), { p: [0, 0.152, 0.176] }); b.add(TRIM, taper(rbox(0.34, 0.05, 0.13, 0.02), 0.9, 0.5), { p: [0, 0.215, 0.115], r: [0.16, 0, 0] });
      b.add(TRIM, plate([[-0.07, 0.05], [0.07, 0.05], [0.05, -0.07], [-0.05, -0.07]], 0.06), { p: [0, 0.05, 0.17], r: [0.12, 0, 0] }); for (let i = 0; i < 3; i++) b.add(DARK, rbox(0.08, 0.012, 0.02, 0.004), { p: [0, 0.075 - i * 0.026, 0.203 - i * 0.003] });
      b.add(TRIM, plate([[0.12, 0], [-0.15, 0], [-0.19, 0.07], [0.02, 0.1]], 0.028, 0.008), { p: [0, 0.27, 0], r: [0, -PI / 2, 0] }); for (const s of [-1, 1]) { b.add(DARK, cyl(0.06, 0.06, 0.05, 18), { p: [s * 0.155, 0.13, -0.01], r: [0, 0, PI / 2] }); b.add(TRIM, torus(0.045, 0.01, PI * 2, 18), { p: [s * 0.182, 0.13, -0.01], r: [0, PI / 2, 0] }); } b.add(DARK, cyl(0.006, 0.011, 0.26, 6), { p: [0.17, 0.3, -0.05], r: [-0.2, 0, -0.06] }); b.add(EYE, sph(0.013, 8, 6), { p: [0.178, 0.43, -0.076] });
    }));
    m.arms = [-1, 1].map((s) => {
      const g = part(M, 'sa' + s, (b) => {
        b.add(DARK, sph(0.11, 18, 12)); b.add(HULL, taper(rbox(0.28, 0.19, 0.32, 0.06), 0.66, 0.74), { p: [s * 0.055, 0.09, 0], r: [0, 0, -s * 0.24] }); b.add(TRIM, rbox(0.29, 0.034, 0.33, 0.014), { p: [s * 0.075, 0.0, 0], r: [0, 0, -s * 0.24] }); b.add(HULL, taper(rbox(0.05, 0.13, 0.26, 0.02), 1, 1.1), { p: [s * 0.185, -0.07, 0], r: [0, 0, s * 0.12] });
        b.add(DARK, cyl(0.055, 0.055, 0.24, 12), { p: [0, -0.06, 0.1], r: [-1.1, 0, 0] }); b.add(HULL, taper(rbox(0.19, 0.3, 0.2, 0.045), 0.8), { p: [0, -0.06, 0.28], r: X }); b.add(TRIM, rbox(0.06, 0.05, 0.22, 0.016), { p: [0, 0.05, 0.28] });
        b.add(DARK, cyl(0.062, 0.075, 0.3, 18), { p: [0, -0.06, 0.52], r: X }); for (let i = 0; i < 3; i++) b.add(TRIM, torus(0.072, 0.013, PI * 2, 20), { p: [0, -0.06, 0.46 + i * 0.05] }); b.add(TRIM, lathe([[0.05, 0], [0.085, 0], [0.095, 0.05], [0.078, 0.075], [0.052, 0.07]], 20), { p: [0, -0.06, 0.615], r: X }); b.add(EYE, cyl(0.05, 0.05, 0.012, 18), { p: [0, -0.06, 0.655], r: X });
        b.add(DARK, curve([[0, 0.02, 0.2], [s * 0.1, 0.02, 0.12], [s * 0.09, -0.12, -0.02], [0, -0.09, -0.1]], 0.02));
      }); g.position.set(s * 0.43, 0.54, 0.02); m.body.add(g); return g;
    });
    return m;
  },
  /** Qalqonli: og'ir gavda, chap qo'lida bo'yidek zirh. m.shield alohida guruh: qo'l bilan birga siljiydi */
  guard(M) {
    const m = new Biped(M, 'g', 1.15, 0.76, 0.23, 1.2);
    m.body.add(part(M, 'gb', (b) => {
      b.add(DARK, cyl(0.19, 0.22, 0.2, 20), { p: [0, 0.04, 0] }); b.add(TRIM, torus(0.215, 0.03), { p: [0, 0.02, 0], r: X }); b.add(HULL, taper(rbox(0.24, 0.24, 0.08, 0.03), 1.3, 1), { p: [0, -0.07, 0.18], r: [-0.14, 0, 0] });
      b.add(HULL, taper(rbox(0.52, 0.5, 0.42, 0.1), 1.42, 1.2), { p: [0, 0.42, 0] }); b.add(TRIM, plate([[-0.2, 0.12], [0.2, 0.12], [0.13, -0.14], [0, -0.2], [-0.13, -0.14]], 0.05), { p: [0, 0.46, 0.24], r: [-0.06, 0, 0] });
      b.add(DARK, rbox(0.5, 0.42, 0.18, 0.05), { p: [0, 0.44, -0.28] }); for (const s of [-1, 1]) { b.add(TRIM, cyl(0.07, 0.07, 0.4, 14), { p: [s * 0.14, 0.46, -0.38] }); b.add(EYE, cyl(0.073, 0.073, 0.05, 14), { p: [s * 0.14, 0.56, -0.38] }); b.add(DARK, cyl(0.03, 0.04, 0.2, 10), { p: [s * 0.14, 0.74, -0.38] }); for (let i = 0; i < 3; i++) b.add(BLADE, rbox(0.02, 0.05, 0.24, 0.006), { p: [s * 0.335, 0.32 + i * 0.09, 0], r: [0, 0, -s * 0.2] }); }
      b.add(DARK, cyl(0.1, 0.15, 0.14, 16), { p: [0, 0.71, 0.01] });
    }));
    m.head = new THREE.Group(); m.head.position.set(0, 0.76, 0.03); m.body.add(m.head);
    m.head.add(part(M, 'gh', (b) => {
      b.add(HULL, taper(rbox(0.34, 0.26, 0.34, 0.08), 0.8, 0.8), { p: [0, 0.13, 0] }); b.add(TRIM, taper(rbox(0.37, 0.09, 0.2, 0.025), 0.85, 0.6), { p: [0, 0.2, 0.1], r: [0.2, 0, 0] }); b.add(DARK, rbox(0.3, 0.08, 0.06, 0.02), { p: [0, 0.12, 0.155] }); b.add(EYE, rbox(0.24, 0.028, 0.03, 0.01), { p: [0, 0.12, 0.185] });
      for (const s of [-1, 1]) b.add(BLADE, horn([[s * 0.15, 0.2, -0.02], [s * 0.25, 0.28, 0], [s * 0.29, 0.4, 0.04]], 0.045));
    }));
    m.arms = [-1, 1].map((s) => {
      const g = part(M, 'ga' + s, (b) => {
        b.add(DARK, sph(0.12, 16, 12)); b.add(HULL, taper(rbox(0.32, 0.22, 0.36, 0.07), 0.7, 0.74), { p: [s * 0.06, 0.09, 0], r: [0, 0, -s * 0.24] }); b.add(TRIM, rbox(0.33, 0.04, 0.37, 0.014), { p: [s * 0.08, 0, 0], r: [0, 0, -s * 0.24] });
        b.add(DARK, cyl(0.06, 0.06, 0.26, 12), { p: [0, -0.1, 0.09], r: [-0.9, 0, 0] }); b.add(HULL, taper(rbox(0.19, 0.28, 0.2, 0.045), 0.85), { p: [0, -0.14, 0.26], r: X }); b.add(DARK, rbox(0.17, 0.17, 0.17, 0.04), { p: [0, -0.14, 0.44] }); if (s > 0) for (const x of [-0.05, 0.05]) b.add(BLADE, cyl(0, 0.03, 0.13, 8), { p: [x, -0.14, 0.58], r: X });
      }); g.position.set(s * 0.46, 0.52, 0.02); m.body.add(g); return g;
    });
    m.shield = new THREE.Group(); m.shield.position.set(0, 0.99, 0.62); m.root.add(m.shield);
    m.shield.add(part(M, 'gs', (b) => {
      for (const s of [-1, 1]) { b.add(HULL, plate([[0, -0.8], [0.36, -0.72], [0.5, -0.45], [0.5, 0.6], [0.36, 0.9], [0, 0.94]].map(([x, y]) => [s * x, y]), 0.07), { p: [0, 0, 0], r: [0, s * 0.2, 0] }); b.add(TRIM, rbox(0.07, 1.1, 0.1, 0.02), { p: [s * 0.47, 0.07, -0.08], r: [0, s * 0.2, 0] }); b.add(DARK, rbox(0.26, 0.42, 0.05, 0.02), { p: [s * 0.26, -0.24, -0.005], r: [0, s * 0.2, 0] }); b.add(EYE, rbox(0.2, 0.035, 0.04, 0.01), { p: [s * 0.19, 0.66, 0.005], r: [0, s * 0.2, 0] }); for (const y of [-0.55, 0.45, 0.8]) b.add(BLADE, sph(0.03, 8, 6), { p: [s * 0.3, y, -0.01] }); }
      b.add(TRIM, rbox(0.13, 1.72, 0.12, 0.03), { p: [0, 0.07, 0.01] }); b.add(TRIM, torus(0.17, 0.035, PI * 2, 24), { p: [0, 0.22, 0.07] }); b.add(DARK, cyl(0.16, 0.16, 0.05, 20), { p: [0, 0.22, 0.06], r: X }); b.add(BLADE, cyl(0, 0.09, 0.16, 12), { p: [0, 0.22, 0.14], r: X });
    }));
    return m;
  },
  /** Portlovchi: orqasida katta zaryad ko'targan pakana robot; zaryadi tobora tez miltillaydi */
  bomber(M) {
    const m = new Biped(M, 'm', 0.72, 0.44, 0.15, 1.15);
    m.body.add(part(M, 'mb', (b) => {
      b.add(DARK, cyl(0.12, 0.14, 0.12, 16), { p: [0, 0, 0] }); b.add(HULL, taper(rbox(0.34, 0.2, 0.3, 0.06), 1.15, 1.1), { p: [0, 0.13, 0.03] });
      b.add(DARK, sph(0.29, 24, 16), { p: [0, 0.47, -0.08] }); b.add(EYE, cyl(0.293, 0.293, 0.075, 28), { p: [0, 0.47, -0.08] }); for (const y of [0.3, 0.64]) b.add(TRIM, torus(y > 0.4 ? 0.235 : 0.25, 0.035, PI * 2, 24), { p: [0, y, -0.08], r: X });
      for (const a of [0.5, 1.5, 2.5, 3.5].map((k) => k * PI / 2)) b.add(TRIM, curve([[0.24, 0.3, 0], [0.325, 0.47, 0], [0.235, 0.64, 0]].map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r - 0.08]), 0.026, 10, 6)); b.add(DARK, cyl(0.07, 0.1, 0.1, 14), { p: [0, 0.78, -0.08] }); b.add(BLADE, cyl(0.012, 0.012, 0.22, 6), { p: [0, 0.92, -0.08] }); b.add(EYE, sph(0.038, 10, 8), { p: [0, 1.04, -0.08] });
    }));
    m.head = new THREE.Group(); m.head.position.set(0, 0.26, 0.24); m.body.add(m.head);
    m.head.add(part(M, 'mh', (b) => { b.add(HULL, taper(rbox(0.26, 0.2, 0.2, 0.055), 0.8, 0.8), { p: [0, 0.03, 0.05] }); b.add(DARK, cyl(0.07, 0.08, 0.06, 18), { p: [0, 0.03, 0.15], r: X }); b.add(EYE, sph(0.055, 14, 10), { p: [0, 0.03, 0.17], s: [1, 1, 0.6] }); b.add(TRIM, torus(0.075, 0.014, PI * 2, 18), { p: [0, 0.03, 0.175] }); }));
    m.arms = [-1, 1].map((s) => { const g = part(M, 'ma' + s, (b) => { b.add(DARK, sph(0.06, 12, 10)); b.add(DARK, cyl(0.03, 0.03, 0.2, 10), { p: [0, -0.07, 0.07], r: [-0.8, 0, 0] }); b.add(HULL, taper(rbox(0.09, 0.2, 0.1, 0.025), 0.75), { p: [0, -0.13, 0.22], r: X }); for (const x of [-0.03, 0.03]) b.add(BLADE, cyl(0, 0.018, 0.1, 6), { p: [x, -0.13, 0.36], r: X }); }); g.position.set(s * 0.25, 0.2, 0.08); m.body.add(g); return g; });
    return m;
  },
  /** Dron: katta linzali ko'z, to'rtta himoyalangan parrak */
  drone(M) {
    const root = new THREE.Group(), body = new THREE.Group(), rot = []; root.add(body);
    body.add(part(M, 'd', (b) => {
      b.add(HULL, lathe([[0, 0.23], [0.1, 0.225], [0.22, 0.17], [0.31, 0.06], [0.33, 0]], 36)); b.add(DARK, lathe([[0.32, 0], [0.29, -0.08], [0.18, -0.19], [0, -0.23]], 32)); b.add(TRIM, torus(0.325, 0.026, PI * 2, 40), { r: X }); b.add(HULL, taper(rbox(0.16, 0.07, 0.3, 0.025), 0.6), { p: [0, 0.22, -0.06], r: [-0.12, 0, 0] });
      b.add(DARK, cyl(0.165, 0.185, 0.14, 28), { p: [0, -0.01, 0.25], r: X }); b.add(TRIM, torus(0.16, 0.022, PI * 2, 30), { p: [0, -0.01, 0.32] }); b.add(DARK, torus(0.115, 0.018, PI * 2, 26), { p: [0, -0.01, 0.335] }); b.add(EYE, sph(0.1, 22, 14), { p: [0, -0.01, 0.29], s: [1, 1, 0.62] }); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; b.add(TRIM, rbox(0.03, 0.055, 0.03, 0.008), { p: [Math.cos(a) * 0.17, -0.01 + Math.sin(a) * 0.17, 0.31], r: [0, 0, a - PI / 2] }); }
      b.add(DARK, rbox(0.1, 0.09, 0.22, 0.025), { p: [0, -0.22, 0.12] }); for (const s of [-1, 1]) { b.add(DARK, cyl(0.02, 0.024, 0.26, 12), { p: [s * 0.032, -0.23, 0.3], r: X }); b.add(TRIM, torus(0.024, 0.008, PI * 2, 14), { p: [s * 0.032, -0.23, 0.42] }); b.add(TRIM, plate([[0, 0], [0.2, 0.17], [0.12, 0], [0.02, -0.02]], 0.02, 0.006), { p: [s * 0.13, 0.08, -0.24], r: [0, PI / 2, s * 0.35] }); b.add(EYE, sph(0.018, 10, 8), { p: [s * 0.17, 0.27, -0.42] }); }
      for (let i = 0; i < 4; i++) {
        const a = PI / 4 + (i * PI) / 2, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62; b.add(HULL, taper(rbox(0.06, 0.34, 0.09, 0.02), 0.6), { p: [x * 0.68, 0.02, z * 0.68], r: [0, -a, -PI / 2] }); b.add(TRIM, cyl(0.014, 0.014, 0.3, 8), { p: [x * 0.68, 0.06, z * 0.68], r: [0, -a, -PI / 2] });
        b.add(HULL, lathe([[0.19, -0.04], [0.222, -0.035], [0.226, 0.03], [0.205, 0.05], [0.188, 0.035], [0.19, -0.04]], 30), { p: [x, 0.05, z] }); b.add(TRIM, torus(0.207, 0.011, PI * 2, 30), { p: [x, 0.1, z], r: X }); b.add(DARK, cyl(0.03, 0.036, 0.09, 14), { p: [x, 0.045, z] }); b.add(DARK, rbox(0.38, 0.016, 0.02, 0.005), { p: [x, 0.01, z], r: [0, -a, 0] }); b.add(EYE, sph(0.013, 8, 6), { p: [x * 1.36, 0.05, z * 1.36] });
      }
    }));
    for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2, g = part(M, 'dr', (b) => { for (let j = 0; j < 3; j++) b.add(BLADE, plate([[0.02, -0.014], [0.17, -0.03], [0.178, 0.012], [0.02, 0.014]], 0.008, 0.002), { r: [-PI / 2 + 0.25, 0, (j / 3) * PI * 2] }); }); g.position.set(Math.cos(a) * 0.62, 0.075, Math.sin(a) * 0.62); body.add(g); rot.push(g); }
    return { root, body, rot, arms: [] };
  },
  /** Boss: temirchi-devona; ko'krakda ko'k yadro, chap qo'lda aylanma to'p, o'ngida bolg'a */
  boss(M) {
    const m = new Biped(M, 'b', 2.5, 1.6, 0.55, 1.35);
    m.body.add(part(M, 'bb', (b) => {
      b.add(DARK, lathe([[0, -0.2], [0.5, -0.16], [0.6, 0.02], [0.46, 0.14], [0.52, 0.22], [0.42, 0.32], [0.48, 0.4], [0, 0.46]], 28)); b.add(TRIM, torus(0.58, 0.07), { p: [0, 0.02, 0], r: X }); for (const s of [-1, 0, 1]) b.add(HULL, taper(rbox(0.42, 0.55, 0.12, 0.05), 1.25, 1), { p: [s * 0.4, -0.18, 0.5 - Math.abs(s) * 0.12], r: [-0.18, s * 0.5, 0] });
      b.add(HULL, taper(rbox(1.35, 1.25, 1.02, 0.24), 1.55, 1.22), { p: [0, 0.98, -0.02] }); b.add(DARK, cyl(0.5, 0.56, 0.2, 32), { p: [0, 0.98, 0.56], r: X }); b.add(CORE, sph(0.36, 28, 18), { p: [0, 0.98, 0.6] }); b.add(TRIM, torus(0.44, 0.075, PI * 2, 40), { p: [0, 0.98, 0.7] });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + PI / 6; b.add(DARK, taper(rbox(0.17, 0.34, 0.16, 0.04), 0.55), { p: [Math.cos(a) * 0.45, 0.98 + Math.sin(a) * 0.45, 0.76], r: [0, 0, a + PI / 2] }); b.add(BLADE, sph(0.035, 10, 8), { p: [Math.cos(a) * 0.54, 0.98 + Math.sin(a) * 0.54, 0.84] }); }
      for (const s of [-1, 1]) {
        b.add(TRIM, plate([[0.42, 0.52], [0.92, 0.5], [0.95, 0.12], [0.66, -0.16], [0.6, 0.16]].map(([x, y]) => [s * x, y]), 0.12, 0.03), { p: [0, 1.0, 0.6], r: [-0.04, s * 0.2, 0] }); for (let i = 0; i < 3; i++) b.add(DARK, plate([[0.5, 0.05], [0.8, 0.14], [0.78, 0.04], [0.48, -0.06]].map(([x, y]) => [s * x, y]), 0.1, 0.02), { p: [0, 0.68 - i * 0.14, 0.53 - i * 0.03], r: [0.12, s * 0.26, 0] });
        for (let i = 0; i < 4; i++) b.add(EYE, rbox(0.03, 0.05, 0.42, 0.015), { p: [s * (0.83 + i * 0.045), 0.68 + i * 0.13, -0.05], r: [0, 0, -s * 0.28] }); b.add(DARK, curve([[s * 0.5, 0.05, 0.2], [s * 0.78, 0.25, 0.3], [s * 0.72, 0.6, 0.3]], 0.065, 18, 10));
        b.add(DARK, cyl(0.17, 0.21, 1.05, 18), { p: [s * 0.45, 1.78, -0.66], r: [-0.25, 0, 0] }); for (let i = 0; i < 3; i++) b.add(TRIM, torus(0.2, 0.035, PI * 2, 24), { p: [s * 0.45, 1.5 + i * 0.3, -0.59 - i * 0.077], r: [PI / 2 - 0.25, 0, 0] }); b.add(EYE, cyl(0.13, 0.13, 0.03, 18), { p: [s * 0.45, 2.28, -0.79], r: [-0.25, 0, 0] });
      }
      b.add(DARK, cyl(0.36, 0.36, 1.3, 26), { p: [0, 1.0, -0.72], r: [0, 0, PI / 2] }); for (const x of [-0.55, -0.2, 0.2, 0.55]) b.add(TRIM, torus(0.37, 0.035, PI * 2, 32), { p: [x, 1.0, -0.72], r: [0, PI / 2, 0] }); for (let i = 0; i < 4; i++) b.add(EYE, rbox(0.8, 0.035, 0.03, 0.012), { p: [0, 0.82 + i * 0.11, -1.06 - (i % 3 ? 0.015 : 0)] });
      b.add(TRIM, torus(0.42, 0.1, PI * 2, 32), { p: [0, 1.66, 0.12], r: [PI / 2 + 0.12, 0, 0] });
    }));
    m.head = new THREE.Group(); m.head.position.set(0, 1.8, 0.28); m.body.add(m.head);
    m.head.add(part(M, 'bh', (b) => {
      b.add(DARK, cyl(0.2, 0.28, 0.24, 20), { p: [0, 0.02, -0.06] }); b.add(HULL, taper(rbox(0.7, 0.62, 0.72, 0.17), 0.8, 0.84), { p: [0, 0.36, -0.03] });
      b.add(BONE, plate([[-0.25, 0.26], [0, 0.32], [0.25, 0.26], [0.29, 0.02], [0.17, -0.13], [0.13, -0.3], [-0.13, -0.3], [-0.17, -0.13], [-0.29, 0.02]], 0.12, 0.035), { p: [0, 0.36, 0.33], r: [-0.05, 0, 0] });
      for (const s of [-1, 1]) {
        b.add(DARK, sph(1, 18, 12), { p: [s * 0.135, 0.37, 0.385], s: [0.105, 0.08, 0.05], r: [0, 0, s * 0.3] }); b.add(EYE, sph(1, 16, 10), { p: [s * 0.13, 0.365, 0.41], s: [0.068, 0.036, 0.04], r: [0, 0, s * 0.35] }); b.add(TRIM, plate([[0.02, 0], [0.3, 0.1], [0.3, 0.17], [0.02, 0.07]].map(([x, y]) => [s * x, y]), 0.09, 0.02), { p: [0, 0.42, 0.42] });
        b.add(DARK, horn([[s * 0.28, 0.55, 0.05], [s * 0.58, 0.68, 0.08], [s * 0.74, 0.98, 0.18], [s * 0.62, 1.32, 0.36]], 0.13)); b.add(TRIM, torus(0.13, 0.032, PI * 2, 22), { p: [s * 0.34, 0.57, 0.055], r: [0, PI / 2 - s * 0.1, s * 0.35] }); b.add(BONE, horn([[s * 0.17, 0.12, 0.34], [s * 0.24, 0.02, 0.44], [s * 0.22, 0.12, 0.56]], 0.04));
      }
      b.add(DARK, plate([[-0.03, 0.05], [0.03, 0.05], [0.045, -0.04], [-0.045, -0.04]], 0.03, 0.006), { p: [0, 0.25, 0.395] }); for (let i = -2; i < 3; i++) b.add(DARK, rbox(0.014, 0.1, 0.03, 0.005), { p: [i * 0.046, 0.12, 0.392] }); b.add(TRIM, plate([[0.3, 0], [-0.3, 0], [-0.4, 0.2], [0, 0.17]], 0.07, 0.02), { p: [0, 0.64, 0], r: [0, -PI / 2, 0] });
    }));
    m.arms = [-1, 1].map((s) => {
      const g = part(M, 'ba' + s, (b) => {
        b.add(DARK, sph(0.38, 22, 16)); b.add(HULL, taper(rbox(0.95, 0.6, 1.02, 0.2), 0.62, 0.7), { p: [s * 0.13, 0.27, 0], r: [0, 0, -s * 0.26] }); b.add(TRIM, rbox(0.99, 0.11, 1.06, 0.045), { p: [s * 0.18, -0.01, 0], r: [0, 0, -s * 0.26] }); b.add(HULL, taper(rbox(0.13, 0.46, 0.8, 0.05), 1, 1.15), { p: [s * 0.52, -0.3, 0], r: [0, 0, s * 0.1] });
        for (let i = -1; i < 2; i++) b.add(BLADE, cyl(0, 0.085, 0.42, 12), { p: [s * 0.32, 0.64 - Math.abs(i) * 0.05, i * 0.27], r: [i * 0.3, 0, -s * 0.5] });
        b.add(DARK, cyl(0.2, 0.18, 0.8, 18), { p: [0, -0.5, 0.05] }); b.add(HULL, taper(rbox(0.42, 0.55, 0.46, 0.1), 0.85), { p: [0, -0.52, 0.06] }); b.add(TRIM, cyl(0.25, 0.25, 0.5, 24), { p: [0, -0.95, 0.08], r: [0, 0, PI / 2] }); b.add(DARK, cyl(0.13, 0.13, 0.54, 18), { p: [0, -0.95, 0.08], r: [0, 0, PI / 2] });
        if (s < 0) { b.add(HULL, taper(rbox(0.68, 0.72, 0.66, 0.15), 0.9), { p: [0, -1.0, 0.45], r: X }); b.add(TRIM, torus(0.35, 0.05, PI * 2, 32), { p: [0, -1.0, 0.84] }); b.add(EYE, rbox(0.7, 0.05, 0.34, 0.015), { p: [0, -0.86, 0.45] }); b.add(DARK, curve([[0.1, -0.7, 0.3], [0.3, -0.4, 0.1], [0.24, -0.1, -0.35]], 0.075, 18, 10)); }
        else { b.add(HULL, taper(rbox(0.5, 0.62, 0.52, 0.1), 0.8), { p: [0, -1.24, 0.12] }); b.add(TRIM, taper(rbox(0.86, 0.72, 0.92, 0.13), 1.12), { p: [0, -1.75, 0.18] }); for (const y of [-1.92, -1.6]) b.add(DARK, rbox(0.98, 0.13, 1.04, 0.045), { p: [0, y, 0.18] }); b.add(EYE, rbox(0.92, 0.05, 0.97, 0.015), { p: [0, -1.76, 0.18] }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(BLADE, cyl(0.075, 0, 0.17, 10), { p: [x * 0.25, -2.16, 0.18 + z * 0.27] }); for (const x of [-1, 1]) b.add(BLADE, cyl(0.045, 0.045, 0.7, 12), { p: [x * 0.29, -1.2, -0.05] }); }
      });
      if (s < 0) { m.gat = part(M, 'bg', (b) => { b.add(DARK, cyl(0.1, 0.1, 0.62, 14), { p: [0, 0, 0.3], r: X }); for (let i = 0; i < 6; i++) { const q = (i / 6) * PI * 2, x = Math.cos(q) * 0.2, y = Math.sin(q) * 0.2; b.add(DARK, cyl(0.066, 0.07, 0.64, 14), { p: [x, y, 0.32], r: X }); b.add(BLADE, torus(0.062, 0.016, PI * 2, 16), { p: [x, y, 0.64] }); b.add(EYE, cyl(0.042, 0.042, 0.02, 12), { p: [x, y, 0.636], r: X }); } for (const z of [0.18, 0.5]) b.add(TRIM, cyl(0.29, 0.29, 0.06, 28), { p: [0, 0, z], r: X }); }); m.gat.position.set(0, -1.0, 0.82); g.add(m.gat); }
      g.position.set(s * 1.3, 1.3, 0); m.body.add(g); return g;
    });
    return m;
  },
};

/** Yangi robot ko'rinishi. mats - uDis/uHeat boshqaruvi uchun ro'yxat */
const fars = new Map();
/** Telefon: uzoqdagi robot va qizil chet uchun sodda shakl. Uzoqda farqi ko'rinmaydi, nuqtalari bir necha marta kam */
function farShape(type) { let g = fars.get(type); if (!g) { const k = detail.k; detail.k = 0.25; try { const s = shape(MODELS[type](materials(true)).root); g = [s, hull(s)]; } finally { detail.k = k; } fars.set(type, g); } return g; }
export function buildVisual(type, low) {
  const M = materials(low), m = MODELS[type](M); m.M = M; m.mats = Object.values(M); m.type = type;
  if (low) {        // telefonda butun robot bitta chizishda
    const big = type === 'boss', fly = type === 'drone', b = batch(m.root, { key: type, robot: true, r: big ? 4.6 : fly ? 1.3 : 1.7, cy: big ? 2.4 : fly ? 0 : 0.9 }), u = b.material.userData.u; m.mats = [b.material]; u.uCut.value.set(fly ? -0.6 : 0, big ? 5.8 : fly ? 1.3 : 2.4); m.cut = u.uCut.value; m.cut0 = m.cut.x; m.outline = b.userData.outline; const near = b.geometry, [far, rim] = farShape(type); m.outline.geometry = rim; m.lod = (on) => { b.geometry = on ? far : near; };
    M.EYE.color = u.uEye.value.setRGB(1.35, 0.05, 0.016); M.CORE.color = u.uCore.value.setRGB(0.03, 0.34, 1.7);
  }
  m.eye = M.EYE.color.clone(); m.core = M.CORE.color.clone();
  // Har qismning boshlang'ich holati: parchalangandan keyin qayta yig'ish uchun
  m.parts = [m.body, m.head, m.gat, m.shield, ...m.arms, ...(m.rot || []), ...(m.legs || []).flatMap((l) => [l.upper, l.lower, l.end])].filter(Boolean); m.base = m.parts.map((o) => [o, o.parent, o.position.clone(), o.quaternion.clone()]); return m;
}
export function restore(m) { if (m.outline) m.outline.visible = true; for (const [o, p, pos, q] of m.base) { p.add(o); o.position.copy(pos); o.quaternion.copy(q); o.visible = true; } m.root.scale.setScalar(1); m.root.rotation.set(0, 0, 0); setLook(m, 0, 0, 1); }
/** dis - erish (1 = ko'rinmaydi), heat - qizish, glow - ko'z yorqinligi */
export function setLook(m, dis, heat, glow) { if (m.cut) m.cut.x = m.root.position.y + m.cut0; for (const x of m.mats) { x.userData.u.uDis.value = dis; x.userData.u.uHeat.value = heat; } m.M.EYE.color.copy(m.eye).multiplyScalar(glow); }
