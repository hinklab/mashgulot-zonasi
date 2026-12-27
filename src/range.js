import { tr } from './i18n.js';
import * as THREE from 'three';
import { V, clamp, damp, rand, smooth, canvasTex, wrapAngle, Builder, rbox, cyl } from './util.js';

/**
 * Shug'ullanish zonasi: robot yo'q, faqat nishonlar. Bir qismi konteyner va qutilar ortidan ko'tariladi yoki yonidan chiqadi,
 * bir qismi relsda o'ngga-chapga yuradi. Otilsa sinadi, 30 soniyadan keyin qaytadi.
 */
const BACK = 30, R = 0.5, N = 10, _c = V(), _n = V();
/** Relslar: [x0, z0, x1, z1, tezlik] */
const RAILS = [[-6, 6.6, 5.5, 6.6, 2.4], [-5, -6.6, 8, -6.6, 3.2], [-6, -17.5, 3, -17.5, 3.6], [23, -9, 23, -2, 2.6], [-23.5, -5.5, -23.5, 6, 2.2], [-8, 20, 2.5, 20, 2.8]];
/** Zonalar: [radius ulushi, ochko, yozuv] */
const RINGS = [[0.27, 100, tr('Markaz!')], [0.62, 60, tr('Yaxshi')], [1.01, 30, '']];

let kit;
function assets(mats) {
  if (kit) return kit;
  const map = canvasTex(256, (g, s) => { g.fillStyle = '#e9e4da'; g.fillRect(0, 0, s, s); for (const [r, c] of [[0.5, '#d8412c'], [0.4, '#f2ede3'], [0.31, '#d8412c'], [0.22, '#f2ede3'], [0.135, '#ffc24a']]) { g.fillStyle = c; g.beginPath(); g.arc(s / 2, s / 2, r * s, 0, 7); g.fill(); } }, { repeat: false });
  const face = new THREE.MeshBasicMaterial({ map, color: 0xc9c9c9, side: THREE.DoubleSide }), post = new THREE.MeshBasicMaterial({ color: 0x3a4256 });
  // Disk N bo'lakdan yig'ilgan: butun holatda bitta to'r, singanda bo'laklar alohida uchadi
  const wedge = (i) => { const g = new THREE.CircleGeometry(R, 3, (i / N) * Math.PI * 2, (Math.PI * 2) / N); return g; };
  const stand = new Builder(); stand.add(post, cyl(0.035, 0.035, 1, 8), { p: [0, -0.5 - R * 0.9, 0] }); stand.add(post, rbox(0.34, 0.08, 0.06, 0.02), { p: [0, -R * 0.95, 0] });
  const back = new THREE.CircleGeometry(R + 0.03, 28); return (kit = { face, post, disc: new THREE.CircleGeometry(R, 36), wedges: Array.from({ length: N }, (_, i) => wedge(i)), stand, back, dark: mats.dark });
}

class Target {
  constructor(g, o) {
    const A = assets(g.world.mats); Object.assign(this, { g, type: 'target', T: { r: 0.4, h: 1, score: 60, hits: [] }, pos: V(0, -5, 0), vel: V(), push: V(), yaw: 0, dead: false, hp: 1, maxHp: 1, sees: false, dist: 0, age: 9, up: 0, wait: rand(0.3, 3), out: false, gone: 0, t: rand(9), dir: 1, ...o });
    this.root = new THREE.Group(); const b = new THREE.Mesh(A.back, A.post); b.position.z = -0.012; b.rotation.y = Math.PI; this.root.add(new THREE.Mesh(A.disc, A.face), b, A.stand.build(false)); this.root.visible = false; g.scene.add(this.root);
  }
  center(out = V()) { return out.copy(this.pos); }
  /** Nur diskka tegsa: markazdan masofaga qarab ochko belgilanadi */
  ray(o, d, max) {
    if (!this.out && this.up < 0.25) return null; _n.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); const q = _n.dot(d); if (Math.abs(q) < 0.05) return null;
    const t = _c.subVectors(this.pos, o).dot(_n) / q; if (t <= 0 || t > max) return null; const r = _c.copy(o).addScaledVector(d, t).distanceTo(this.pos); if (r > R + 0.04) return null;
    this.zone = RINGS.find((x) => r <= x[0] * (R + 0.04)) || RINGS[2]; return { t, crit: this.zone === RINGS[0] };
  }
  hurt() { }
  /** Bo'laklarga sinadi */
  smash(dir) {
    const A = kit, S = new THREE.Group(); S.position.copy(this.pos); S.rotation.y = this.yaw; this.g.scene.add(S); const c = Math.cos(this.yaw), s = Math.sin(this.yaw), lx = dir.x * c - dir.z * s, lz = dir.x * s + dir.z * c;
    const parts = A.wedges.map((g, i) => { const m = new THREE.Mesh(g, A.face), a = ((i + 0.5) / N) * Math.PI * 2; S.add(m); return { m, v: V(Math.cos(a) * rand(1, 2.6) + lx * 1.6, Math.sin(a) * rand(1, 2.4) + 1.6, lz * rand(1.5, 4)), w: V(rand(-9, 9), rand(-9, 9), rand(-6, 6)) }; });
    this.g.range.shards.push({ S, parts, t: 0, floor: this.g.world.ground(this.pos.x, this.pos.z, 0.2, this.pos.y) - this.pos.y + 0.03 }); this.gone = BACK; this.out = false; this.up = 0; this.root.visible = false; this.wait = 0;
  }
  dispose() { this.g.scene.remove(this.root); }

  /** Konteynerning o'yinchidan narigi tomonini tanlaydi: ustidan ko'tariladi yoki burchakdan chiqadi */
  #place() {
    const P = this.g.player.pos, b = this.box, w = this.g.world, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, sides = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => ({ x, z, k: x * (cx - P.x) + z * (cz - P.z) + rand(-3, 3) })).sort((p, q) => q.k - p.k);
    for (const s of sides) {
      const hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2, off = (s.x ? hx : hz) + 0.5, L = s.x ? hz : hx, k = rand(-1, 1) * Math.max(0, L - 0.6), x = cx + s.x * off + s.z * k, z = cz + s.z * off + s.x * k; if (!w.inside(x, z, 1)) continue;
      _c.set(x, 0.1, z); w.resolve(_c, 0.3, 1); if (Math.hypot(_c.x - x, _c.z - z) > 0.05) continue;
      // Yonidan chiqish: burchakdan narigi joy ochiq bo'lsa
      if (Math.random() < 0.45) for (const e of Math.random() < 0.5 ? [1, -1] : [-1, 1]) { const ux = cx + s.x * off + s.z * e * (L + 0.75), uz = cz + s.z * off + s.x * e * (L + 0.75); _c.set(ux, 0.1, uz); w.resolve(_c, 0.4, 1.8); if (Math.hypot(_c.x - ux, _c.z - uz) > 0.02 || !w.inside(ux, uz, 1)) continue; const i = L - 0.6; this.a = V(cx + s.x * off + s.z * e * i, 1.35, cz + s.z * off + s.x * e * i); this.b = V(ux, 1.35, uz); return true; }
      this.a = V(x, b.y1 - 0.75, z); this.b = V(x, b.y1 + 0.62, z); return true;
    }
    return false;
  }
  update(dt) {
    const P = this.g.player; this.t += dt; if (this.gone > 0) { this.gone -= dt; if (this.gone <= 0) { this.dead = false; this.hp = 1; this.wait = rand(0, 1.2); } return; }
    if (this.rail) {
      const [x0, z0, x1, z1, v] = this.rail, L = Math.hypot(x1 - x0, z1 - z0); this.q = this.q ?? rand(L); this.q += this.dir * v * dt; if (this.q > L) { this.q = L; this.dir = -1; } else if (this.q < 0) { this.q = 0; this.dir = 1; }
      this.up = Math.min(1, this.up + dt * 2.2); this.out = this.up > 0.5; this.vel.set(((x1 - x0) / L) * v * this.dir, 0, ((z1 - z0) / L) * v * this.dir); this.pos.set(x0 + ((x1 - x0) * this.q) / L, 0.25 + 1.2 * smooth(this.up), z0 + ((z1 - z0) * this.q) / L);
    } else {
      if ((this.wait -= dt) <= 0) { if (this.up <= 0 && !this.out) { if (this.#place()) { this.out = true; this.wait = rand(5, 9); this.yaw = Math.atan2(P.pos.x - this.b.x, P.pos.z - this.b.z); this.g.audio.pop(this.b); } else this.wait = 1; } else { this.out = false; this.wait = rand(1.5, 4); } }
      this.up = clamp(this.up + (this.out ? dt * 3 : -dt * 3), 0, 1); if (this.a) this.pos.lerpVectors(this.a, this.b, smooth(this.up)); this.vel.set(0, 0, 0);
    }
    this.yaw += wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw) * (1 - Math.exp(-6 * dt)); if ((this.seeT = (this.seeT ?? 0) - dt) <= 0) { this.seeT = 0.2; this.sees = this.out && this.g.world.los(this.pos, P.center(_c).setY(P.pos.y + 1.3)); } this.dist = this.pos.distanceTo(P.pos);
    this.root.visible = this.up > 0.01; this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.children[2].scale.y = this.rail ? 1 : 1.6;
  }
}

export class Range {
  constructor(g) {
    this.g = g; this.shards = []; this.broken = 0; this.list = [];
    const w = g.world, boxes = w.colliders.filter((c) => !c.barrel && c.y0 < 0.1 && Math.abs(c.y1 - 2.8) < 0.05).concat(w.colliders.filter((c) => !c.barrel && c.y0 < 0.1 && Math.abs(c.y1 - 1.3) < 0.01).filter((_, i) => i % 3 === 0));
    for (const b of boxes) this.list.push(new Target(g, { box: b })); for (const r of RAILS) this.list.push(new Target(g, { rail: r }));
    // Relslar
    const b = new Builder(), A = kit; for (const [x0, z0, x1, z1] of RAILS) { const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0); for (const s of [-0.09, 0.09]) b.add(A.post, rbox(0.05, 0.05, L + 0.5, 0.01), { p: [(x0 + x1) / 2 + Math.cos(a) * s, 0.03, (z0 + z1) / 2 - Math.sin(a) * s], r: [0, a, 0] }); }
    this.rails = b.build(false); g.scene.add(this.rails); g.enemies.push(...this.list);
  }
  get up() { return this.list.filter((t) => t.out && t.gone <= 0).length; }
  /** Nishon sindi: ro'yxatdan chiqadi, 30 soniyadan keyin qaytadi */
  hit(t, dir) { t.dead = true; this.broken++; t.smash(dir); return t.zone || RINGS[2]; }
  update(dt) {
    const E = this.g.enemies; for (const t of this.list) { if (t.gone > 0) { t.update(dt); if (t.gone <= 0) E.push(t); } }
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]; s.t += dt; for (const p of s.parts) { p.v.y -= 12 * dt; p.m.position.addScaledVector(p.v, dt); if (p.m.position.y < s.floor) { p.m.position.y = s.floor; p.v.multiplyScalar(0.35); p.v.y = Math.abs(p.v.y); p.w.multiplyScalar(0.3); p.m.rotation.x = damp(p.m.rotation.x, Math.PI / 2, 20, dt); } else { p.m.rotation.x += p.w.x * dt; p.m.rotation.y += p.w.y * dt; p.m.rotation.z += p.w.z * dt; } p.m.scale.setScalar(clamp((2 - s.t) * 3, 0.001, 1)); }
      if (s.t > 2) { this.g.scene.remove(s.S); this.shards.splice(i, 1); }
    }
  }
  dispose() { for (const t of this.list) t.dispose(); for (const s of this.shards) this.g.scene.remove(s.S); this.g.scene.remove(this.rails); }
}
