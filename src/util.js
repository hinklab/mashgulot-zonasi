import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const dampAngle = (a, b, k, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
/** Prujina: nishondan biroz o'tib ketib, keyin tinchlanadi (anime inersiyasi) */
export class Spring {
  constructor(x = 0, freq = 14, damping = 0.45) { this.x = x; this.v = 0; this.f = freq; this.d = damping; }
  step(target, dt) { const n = Math.ceil(dt * 120), h = dt / (n || 1); for (let i = 0; i < n; i++) { this.v += (this.f * this.f * (target - this.x) - 2 * this.d * this.f * this.v) * h; this.x += this.v * h; } return this.x; }
}
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Modellar aniqligi: 1 - to'liq, telefonda kamroq uchburchak. O'yin boshida bir marta qo'yiladi */
export const detail = { k: 1 };
export const seg = (n, min = 6) => (detail.k === 1 || n <= min ? n : Math.max(min, Math.round(n * detail.k)));
const tiny = (w, h, d) => detail.k < 1 && Math.max(w, h, d) < 0.13;
export const rbox = (w, h, d, r = 0.02) => (tiny(w, h, d) ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, detail.k < 1 ? 1 : 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)));
export const cyl = (r0, r1, h, n = 16) => new THREE.CylinderGeometry(r0, r1, h, seg(n));
export const sph = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, seg(a, 8), seg(b, 6));
export const torus = (r, t, arc = Math.PI * 2, n = 28) => new THREE.TorusGeometry(r, t, seg(8, 4), seg(n, 10), arc);

/** Bir nechta geometriyani material bo'yicha birlashtiradi (draw call kamayadi). */
export class Builder {
  constructor() { this.map = new Map(); }
  add(mat, geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], q = null } = {}) {
    const quat = q || new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
    const sc = typeof s === 'number' ? [s, s, s] : s;
    const g = geo.index ? geo.toNonIndexed() : new THREE.BufferGeometry().copy(geo);        // clone() har safar o'sha shaklni boshidan yasab yuborardi
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), quat, new THREE.Vector3(...sc)));
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g);
    return this;
  }
  build(shadow = true) {
    const group = new THREE.Group();
    for (const [mat, geos] of this.map) {
      const m = new THREE.Mesh(mergeGeometries(geos), mat);
      m.castShadow = shadow; m.receiveShadow = true;
      group.add(m);
    }
    return group;
  }
}

/** Nuqtalar bo'ylab qalinligi o'zgaruvchan quvur (shox, dum). geo berilsa, joyida yangilanadi. */
const _t = V(), _n = V(), _b = V(), _q = new THREE.Quaternion(), _pt = V();
export function tube(pts, radius, radial = 10, geo = null) {
  radial = seg(radial, 5);
  const n = pts.length, vc = n * (radial + 1);
  if (!geo) {
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vc * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vc * 3), 3));
    const uv = new Float32Array(vc * 2), idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      uv[k * 2] = j / radial; uv[k * 2 + 1] = (i / (n - 1)) * 4;
      if (i < n - 1 && j < radial) { const c = k + radial + 1; idx.push(k, k + 1, c, k + 1, c + 1, c); }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
  }
  const P = geo.attributes.position, N = geo.attributes.normal;
  _n.set(1, 0, 0); _pt.set(0, 0, 0);
  for (let i = 0; i < n; i++) {
    _t.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    if (i === 0) { if (Math.abs(_t.x) > 0.9) _n.set(0, 1, 0); }
    else _n.applyQuaternion(_q.setFromUnitVectors(_pt, _t));
    _n.addScaledVector(_t, -_n.dot(_t)).normalize();
    _b.crossVectors(_t, _n);
    _pt.copy(_t);
    const r = radius(i / (n - 1));
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = i * (radial + 1) + j;
      const nx = _n.x * c + _b.x * s, ny = _n.y * c + _b.y * s, nz = _n.z * c + _b.z * s;
      N.setXYZ(k, nx, ny, nz);
      P.setXYZ(k, pts[i].x + nx * r, pts[i].y + ny * r, pts[i].z + nz * r);
    }
  }
  P.needsUpdate = N.needsUpdate = true;
  return geo;
}

/** Ikki bo'g'imli qo'l/oyoq (analitik IK). Qismlar -Y bo'ylab, +Z tirsak/tizza tomonga qaragan. */
const _d = V(), _p = V(), _e = V(), _y = V(), _z = V(), _x = V(), _m = new THREE.Matrix4();
export class Limb {
  constructor(parent, a, b, upper, lower, end) {
    Object.assign(this, { a, b, upper, lower, end });
    parent.add(upper, lower); if (end) parent.add(end);
  }
  solve(S, T, pole) {
    const { a, b } = this;
    _d.subVectors(T, S);
    const len = _d.length() || 1e-4, L = clamp(len, Math.abs(a - b) + 0.02, a + b - 0.002);
    _d.divideScalar(len);
    const c = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), s = Math.sqrt(1 - c * c);
    _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
    _e.copy(S).addScaledVector(_d, a * c).addScaledVector(_p, a * s);
    const hand = _x.copy(S).addScaledVector(_d, L);
    if (this.end) this.end.position.copy(hand);
    this.upper.position.copy(S); this.lower.position.copy(_e);
    const lowDir = hand.clone().sub(_e);
    this.#orient(this.upper, _y.subVectors(S, _e).normalize());
    this.#orient(this.lower, _y.copy(lowDir).negate().normalize());
  }
  #orient(obj, y) {
    _z.copy(_p).addScaledVector(y, -_p.dot(y)).normalize();
    _x.crossVectors(y, _z);
    obj.quaternion.setFromRotationMatrix(_m.makeBasis(_x, y, _z));
  }
}

/** Tasodifiy, lekin takrorlanadigan generator (tekstura va bezaklar uchun) */
export function seeded(s) { return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

export function canvasTex(size, draw, { srgb = true, repeat = true } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
