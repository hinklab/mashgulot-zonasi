import { tr } from './i18n.js';
import { crowd } from './quality.js';
import { V, damp, dampAngle, clamp, rand, wrapAngle, smooth, lerp, Spring } from './util.js';
import { buildVisual, restore, setLook } from './robots.js';

export const TYPES = {
  runner: { hp: 46, r: 0.42, h: 1.3, speed: 5.1, score: 100, hits: [[0.72, 0.42, 0], [1.12, 0.3, 1]] },
  shooter: { hp: 78, r: 0.48, h: 1.9, speed: 2.9, score: 150, hits: [[0.75, 0.42, 0], [1.2, 0.46, 0], [1.75, 0.27, 1]] },
  drone: { hp: 40, r: 0.5, h: 0.8, speed: 5.2, score: 130, hits: [[0, 0.58, 0]] },
  boss: { hp: 2700, r: 1.25, h: 4.6, speed: 2.3, score: 2500, hits: [[1.2, 0.9, 0], [2.5, 1.25, 0], [3.9, 0.6, 1]], big: true },
  guard: { hp: 105, r: 0.52, h: 1.95, speed: 1.9, score: 220, hits: [[0.75, 0.46, 0], [1.22, 0.5, 0], [1.76, 0.27, 1]] },
  bomber: { hp: 34, r: 0.4, h: 1.2, speed: 5.7, score: 120, hits: [[0.45, 0.36, 0], [0.92, 0.38, 1]] },
};

/** Harakat davomiyligi: tarmoqdagi robot shu vaqtdan oshmaydi, keyingi harakatni host boshlaydi */
const LIMIT = { wind: 0.34, slash: 0.3, crouch: 0.5, land: 0.5, stun: 0.5, aim: 0.6, fire: 0.16, roar: 1.4, slam: 1.7, volley: 0.6, jump: 1.64, rockets: 0.5, charge: 1.55, brace: 0.55, bash: 0.35, open: 1.1, fuse: 0.75 };
/** Qalqonning gavdadan oldinga masofasi, yarim eni va pasti-tepasi */
const SH = { z: 0.62, w: 0.52, y0: 0.1, y1: 1.94 };
const pools = { runner: [], shooter: [], drone: [], boss: [], guard: [], bomber: [] };
let low = false;
export function prewarm(scene, isLow) { low = isLow; const list = Object.entries({ runner: 9, shooter: 6, drone: 5, boss: 1, guard: 3, bomber: 5 }).flatMap(([t, n]) => Array.from({ length: n }, () => { const v = buildVisual(t, low); pools[t].push(v); scene.add(v.root); return v; })); list.forEach((v, i) => v.lod?.(i % 2 === 1)); return () => list.forEach((v) => scene.remove(v.root)); }

/* ---------- Parchalanish: yiqilgan robot bo'laklari sochiladi, keyin erib yo'qoladi ---------- */
const _q = V(), GONE = { boss: [3.4, 1.2] };
class Wreck {
  constructor(g, e, dir, power) {
    this.g = g; this.m = e.m; this.type = e.type; this.t = 0; this.boom = 0; const m = e.m; if (m.outline) m.outline.visible = false; const big = e.type === 'boss', k = big ? 2.4 : 1, c = Math.cos(e.yaw), s = Math.sin(e.yaw), sc = m.root.scale.x; [this.hold, this.fade] = GONE[e.type] || [0.75, 0.55]; m.root.scale.setScalar(clamp(sc, 0.9, 1.1)); m.root.updateMatrixWorld(true);
    const lx = dir.x * c - dir.z * s, lz = dir.x * s + dir.z * c, list = m.legs ? [m.body, m.head, ...m.arms, ...(m.shield ? [m.shield] : []), ...m.legs.flatMap((l) => [l.upper, l.lower, l.end])] : [m.body, ...m.rot];
    this.parts = list.map((o, i) => {
      if (o !== m.body) m.root.attach(o); const leg = m.legs && i > m.arms.length + (m.shield ? 2 : 1), main = o === m.body, f = (leg ? 0.35 : main ? 0.6 : 1) * power * (big ? 0.5 : 1);
      return { o, main, r: (main ? 0.24 : leg ? 0.08 : 0.13) * k, v: V((lx + rand(-0.7, 0.7)) * f, (leg ? rand(0.4, 1.6) : rand(1.6, 3.6)) * (big ? 0.8 : 1), (lz + rand(-0.7, 0.7)) * f), a: V(-lz + rand(-0.4, 0.4), rand(-0.5, 0.5), lx + rand(-0.4, 0.4)).multiplyScalar(-1).normalize(), w: (main ? 3 : leg ? 2.5 : rand(5, 11)) * (big ? 0.45 : 1) };
    });
    this.floor = g.world.ground(e.pos.x, e.pos.z, 0.3, e.pos.y + 0.2) - m.root.position.y; m.eye0 = 1;
  }
  update(dt) {
    this.t += dt; const g = this.g, root = this.m.root;
    for (const p of this.parts) {
      p.v.y -= 19 * dt; p.o.position.addScaledVector(p.v, dt); _q.copy(p.a); p.o.rotateOnWorldAxis(_q, p.w * dt); const y = this.floor + p.r;
      if (p.o.position.y < y) { p.o.position.y = y; if (p.v.y < -2.4 && p.main) { root.localToWorld(_q.copy(p.o.position)); g.fx.burst(_q, 6, 3, 'spark', { life: 0.35, size: 0.06 }); g.audio.noise({ dur: 0.12, f: 500, f2: 120, v: this.type === 'boss' ? 0.8 : 0.22, pos: _q }); if (this.type === 'boss') g.fx.addShake(0.4); } p.v.y = Math.abs(p.v.y) * 0.26; const k = Math.exp(-7 * dt); p.v.x *= 0.72 * k; p.v.z *= 0.72 * k; p.w *= 0.62; }
    }
    if (this.type === 'boss' && this.t < 2.6 && (this.boom -= dt) < 0) { this.boom = 0.24; const p = this.parts[Math.floor(rand(this.parts.length))].o; root.localToWorld(_q.copy(p.position)); g.fx.explosion(_q.clone(), rand(1.1, 2)); g.audio.explode(_q, 0.6); g.fx.addShake(0.2); }
    const d = clamp((this.t - this.hold) / this.fade, 0, 1); setLook(this.m, d, Math.max(0, 0.5 - this.t * 0.8), Math.max(0.04, 0.9 - this.t * 2.2) * (Math.sin(this.t * 60) > -0.2 ? 1 : 0.2)); this.m.M.CORE.color.copy(this.m.core).multiplyScalar(Math.max(0.05, 1 - this.t * 0.5)); return d < 1;
  }
  dispose() { this.g.scene.remove(this.m.root); restore(this.m); this.m.M.CORE.color.copy(this.m.core); pools[this.type].push(this.m); }
}
/** Bo'laklar ro'yxatini yuritadi; ko'payib ketsa eng eskisi o'chadi */
export function updateWrecks(g, dt) { const L = g.wrecks; while (L.length > (g.low ? crowd.wrecks : 8)) L.shift().dispose(); for (let i = L.length - 1; i >= 0; i--) if (!L[i].update(dt)) L.splice(i, 1)[0].dispose(); }

const _d = V(), _e = V(), _f = V(), _c = V();

export class Enemy {
  constructor(g, type, x, z, hpMul = 1) {
    this.g = g; this.type = type; this.T = TYPES[type]; this.m = pools[type].pop() || buildVisual(type, low);
    this.pos = V(x, type === 'drone' ? 1.5 : 0, z); this.vel = V(); this.push = V(); this.yaw = Math.atan2(-x, -z); this.hp = this.maxHp = this.T.hp * hpMul;
    Object.assign(this, { dead: false, flash: 0, cd: rand(0.6, 1.8), act: null, t: 0, age: 0, strafe: Math.random() < 0.5 ? -1 : 1, strafeT: rand(1, 3), sees: false, seeT: rand(0.2), phase: 1, burst: 0, stuck: 0, summon: 9, orbit: rand(6), grounded: true, zs: 1, jamT: 0, sideT: 0, side: V(), post: null, foot: null, postT: 0, hop: 0, anchor: V(1e9), heat: 0, glow: 1, dodgeCd: rand(1, 3), cov: null, covT: 0, flank: rand(-1, 1), stun: 0, stunT: 0.5, P: g.player, pickT: 0, net: false, N: null, vis: false, far: 0 }); this.sq = new Spring(1, 17, 0.38); this.kx = new Spring(0, 15, 0.4); this.kz = new Spring(0, 15, 0.4);
    this.speed = this.T.speed * rand(0.92, 1.1); g.scene.add(this.m.root); setLook(this.m, 1, 0, 1); this.sync();
  }
  sync() { this.m.root.position.copy(this.pos); this.m.root.rotation.y = this.yaw; }
  dispose() { this.g.scene.remove(this.m.root); restore(this.m); pools[this.type].push(this.m); }
  /** Yo'q qilindi: bo'laklarga ajraladi */
  wreck(dir, power) { this.g.wrecks.push(new Wreck(this.g, this, dir, power)); }
  /** Zarba: gavda o'q yo'nalishida siltanadi, kuchli zarba hujumni to'xtatadi */
  hurt(dir, dmg, crit) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = clamp(dmg / 14, 0.5, 3.2) * (this.type === 'boss' ? 0.22 : 1) * (crit ? 1.5 : 1); this.kx.v += (dir.x * s + dir.z * c) * k * 2.6; this.kz.v -= (dir.x * c - dir.z * s) * k * 2.2; this.flash = 1;
    if (this.net) return;        // hujumni to'xtatishni host hal qiladi
    if (this.type !== 'boss' && dmg >= 30 && this.act && this.act !== 'leap') { this.act = 'stun'; this.t = 0; this.stunT = 0.5; this.burst = 0; this.cd = Math.max(this.cd, 0.7); }
    if (this.type === 'shooter' && this.hp < this.maxHp * 0.5 && !this.cov && !this.act && !this.post) this.#cover();
    if (this.type === 'drone' && this.dodgeCd <= 0) { this.dodgeCd = rand(1.6, 3); this.roll = 1; const q = Math.random() < 0.5 ? -1 : 1; this.rollD = q; this.push.set(c * q, 0, -s * q).multiplyScalar(9); }
  }
  /** Panaga chekinish: o'yinchi ko'rmaydigan eng yaqin joy */
  #cover() {
    const w = this.g.world, P = this.P.center(_f); let bd = 1e9; this.cov = null;
    for (let i = 0; i < 12; i++) { const a = rand(6.28), r = rand(2.5, 7.5), x = this.pos.x + Math.sin(a) * r, z = this.pos.z + Math.cos(a) * r; if (!w.open(x, z, 2)) continue; const d = Math.hypot(x - P.x, z - P.z); if (d < 6 || d > 19) continue; _c.set(x, this.pos.y, z); if (!w.walkClear(this.pos, _c)) continue; _c.y += 1.3; if (w.los(_c, P)) continue; if (r < bd) { bd = r; this.cov = V(x, this.pos.y, z); } }
    this.covT = rand(1.6, 2.6);
  }
  /** O'yinchi shu robotni nishonga olib otyaptimi */
  #aimed() { const P = this.P; return P.firing && this.sees && Math.abs(wrapAngle(this.toP + Math.PI - P.yaw)) < 0.09; }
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
    if (this.type === 'guard' && this.act !== 'open' && this.act !== 'stun') {        // qalqon old tomondan kelgan o'qni to'sadi: yonidan, orqasidan va tepasidan o'tadi
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dn = d.x * s + d.z * c, gx = this.pos.x + s * SH.z - o.x, gz = this.pos.z + c * SH.z - o.z; if (dn < -0.05) { const t = (gx * s + gz * c) / dn, x = (d.x * t - gx) * c - (d.z * t - gz) * s, y = o.y + d.y * t - this.pos.y; if (t > 0 && t < max && Math.abs(x) < SH.w && y > SH.y0 && y < SH.y1 && (!best || t < best.t)) best = { t, crit: false, block: true }; }
    }
    return best;
  }
  /** O'q qalqonga tegdi: qalqon yarqiraydi va sal siltanadi, zarar o'tmaydi */
  clang() { this.shK = 1; this.kx.v -= 0.6; }

  update(dt) {
    if (this.g.net.on && !this.net) this.#pick(dt); const g = this.g; this.age += dt; this.cd -= dt; this.t += dt; if (this.net) this.#follow(dt); const P = this.P;
    this.flash = damp(this.flash, 0, 14, dt); this.dodgeCd -= dt; this.sqT = 1; this.zT = 1; this.heatT = 0; this.glowT = 1;
    this.seeT -= dt; if (this.seeT <= 0) { this.seeT = 0.18; if (!this.net) this.sees = g.world.los(this.eye(_e), P.center(_f)); this.vis = P === g.player && !this.net ? this.sees : g.world.los(this.eye(_e), g.player.center(_f)); }
    _d.subVectors(P.pos, this.pos); this.dy = _d.y; _d.y = 0; this.dist = _d.length(); this.toP = Math.atan2(_d.x, _d.z); this.far = P === g.player ? this.dist : Math.hypot(g.player.pos.x - this.pos.x, g.player.pos.z - this.pos.z);
    if (this.act === 'stun') this.#stun(dt); else this['_' + this.type](dt, g, P);
    const B = this.m.body.rotation; B.x += clamp(this.kx.step(0, dt), -0.7, 0.7); B.z += clamp(this.kz.step(0, dt), -0.6, 0.6);
    this.heat = damp(this.heat, this.heatT, 12, dt); this.glow = damp(this.glow, this.glowT, 16, dt); setLook(this.m, 1 - smooth(this.age / 0.7), this.heat + this.flash * 0.8, this.glow + this.flash * 0.6);
    const k = 0.86 + 0.14 * smooth(this.age / 0.5), y = clamp(this.sq.step(this.sqT, dt), 0.7, 1.28), w = 1 / Math.sqrt(y); this.zs = damp(this.zs, this.zT, 22, dt); this.m.root.scale.set(k * w, k * y, k * w * this.zs);
    if (this.m.outline) { this.m.outline.visible = this.far > 5; const n = crowd.near * Math.max(1, 64 / g.camera.fov) * (this.type === 'boss' ? 1.6 : 1);        // mo'ljalga olganda uzoqdagi ham yaqin ko'rinadi
      this.m.lod((this.lod = this.far > n + (this.lod ? -0.6 : 0.6))); } this.sync();
  }
  /** Eng yaqin tirik o'yinchi; sal yaqinroq bo'lgani uchun tez-tez almashtirmaydi */
  #pick(dt) {
    if ((this.pickT -= dt) > 0 && !this.P.dead && !this.P.away) return; this.pickT = 0.5; let bd = 1e9; const L = this.g.net.team(); if (!L.includes(this.P)) this.P = this.g.player;
    let best = this.P; for (const p of L) { if (p.dead) continue; const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) * (p === this.P ? 0.72 : 1); if (d < bd) { bd = d; best = p; } } this.P = best;
  }
  /** Boshqa qurilmada hisoblanayotgan robot: joyi va harakati tarmoqdan olinadi */
  #follow(dt) {
    const N = this.N; this.cd = 9; if (!N) { this.vel.set(0, 0, 0); return; } const p = this.pos, T = Math.max(dt, 1e-3), jump = Math.hypot(N.x - p.x, N.z - p.z) > 3;
    this.vel.x = jump ? 0 : damp(this.vel.x, (N.x - p.x) / T, 18, dt); this.vel.z = jump ? 0 : damp(this.vel.z, (N.z - p.z) / T, 18, dt); p.set(N.x, N.y, N.z); this.yaw = N.yaw; this.P = N.P; this.sees = N.sees; this.burst = N.burst; this.grounded = N.act !== 'leap' && N.ground;
    if (N.hp < this.hp && this.flash < 0.2) this.flash = 1; this.hp = N.hp; this.maxHp = N.max; if (N.roll && !this.rolled) { this.roll = 1; this.rollD = rand() < 0.5 ? -1 : 1; } this.rolled = N.roll;
    if (N.act !== this.act) { this.act = N.act; this.hitDone = N.act === 'slam' || N.act === 'jump'; this.#enter(); } this.t = Math.min(N.t, this.type === 'drone' && N.act === 'aim' ? 0.5 : LIMIT[N.act] ?? 9);
  }
  /** Harakat boshlangandagi ovoz va effekt (hostda ular harakat mantig'i ichida) */
  #enter() {
    const g = this.g, a = this.act, A = g.audio, at = this.pos;
    if (a === 'slash') { g.fx.slash(V(at.x, at.y + 0.75, at.z), this.yaw); A.noise({ dur: 0.14, f: 1400, f2: 4200, type: 'bandpass', q: 1.5, v: 0.28, pos: at }); } else if (a === 'leap') { this.sq.v += 4; A.from(at, () => A.jump()); } else if (a === 'land') g.fx.burst(at, 5, 2, 'dust', { life: 0.4, size: 0.4 });
    else if (a === 'roar') { if (this.age < 3) { A.roar(at); g.fx.addShake(0.5); } } else if (a && a !== 'wind' && a !== 'stun' && a !== 'fire' && a !== 'open' && this.type !== 'drone') A.charge(at);
  }
  /** Endi shu qurilma boshqaradi: chala qolgan harakat bekor qilinadi */
  wake() { this.net = false; this.N = null; this.act = null; this.t = 0; this.fly = false; this.cd = rand(0.6, 1.6); this.vel.set(0, 0, 0); this.push.set(0, 0, 0); if (this.type !== 'drone' && this.hp < this.maxHp * 0.5) this.phase = 2; this.pickT = 0; }
  steer(dt, dir, speed, turn = 9, face = null) {
    if (this.net) return;
    const k = this.type === 'boss' ? 4 : 8; this.vel.x = damp(this.vel.x, dir.x * speed, k, dt); this.vel.z = damp(this.vel.z, dir.z * speed, k, dt);
    if (face !== null) this.yaw = dampAngle(this.yaw, face, turn, dt); else if (dir.lengthSq() > 0.01) this.yaw = dampAngle(this.yaw, Math.atan2(dir.x, dir.z), turn, dt);
  }
  /** Fizika: siljish, to'qnashuv, tortishish */
  move(dt) {
    if (this.net) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), v = this.vel; this.moved = Math.hypot(v.x, v.z); this.lx = v.x * c - v.z * s; this.lz = v.x * s + v.z * c; return false; }
    const w = this.g.world, p = this.pos, ox = p.x, oz = p.z; this.push.multiplyScalar(Math.exp(-7 * dt));
    p.x += (this.vel.x + this.push.x) * dt; p.z += (this.vel.z + this.push.z) * dt; const hit = w.resolve(p, this.T.r, this.T.h);
    this.vel.y -= 22 * dt; p.y += this.vel.y * dt; const gy = w.ground(p.x, p.z, this.T.r, p.y); if (p.y <= gy + (this.grounded && this.vel.y <= 0 ? 0.42 : 0) && this.vel.y <= 0) { p.y = damp(p.y, gy, 25, dt); if (p.y < gy) p.y = gy; this.vel.y = 0; this.grounded = true; } else this.grounded = false;
    const T = Math.max(dt, 1e-4), vx = (p.x - ox) / T, vz = (p.z - oz) / T, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.moved = Math.hypot(vx, vz); const k = this.moved > 13 ? 13 / this.moved : 1; this.lx = (vx * c - vz * s) * k; this.lz = (vx * s + vz * c) * k; return hit;
  }
  /** O'yinchiga yo'l: ochiq bo'lsa to'g'ri, aks holda oqim xaritasi */
  path(out) {
    const w = this.g.world, P = this.P; if (!this.T.big && this.dist < 14 && Math.abs(this.dy) < 0.6 && w.walkClear(this.pos, P.pos)) return out.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize();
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

  /** Garangsish: hujum uziladi, robot chayqaladi */
  #stun(dt) {
    this.glowT = Math.sin(this.t * 50) > 0 ? 0.7 : 0.15; if (this.t > this.stunT) this.act = null; if (this.type === 'drone') { this._drone(dt, this.g, this.P); return; }
    this.steer(dt, _e.set(0, 0, 0), 0); this.move(dt); this.m.walk(dt, this.lx, this.lz, { grounded: this.grounded, low: 0.1 }); this.m.body.rotation.x += 0.35 * Math.sin(Math.min(1, this.t / this.stunT) * Math.PI); this.m.body.rotation.z += Math.sin(this.t * 22) * 0.08; this.m.arms.forEach((a) => (a.rotation.x = damp(a.rotation.x, 0.9, 10, dt)));
  }

  /** Oyoq yerga tekkanda metall qadam ovozi */
  #step(v) { if (this.m.stepped && this.far < 16) this.g.audio.tread(this.pos, v); }

  _runner(dt, g, P) {
    const dir = _e.set(0, 0, 0), m = this.m; let low = 0.02, lean = 0.42, bx = 0, armS = null;
    if (this.act === 'wind') { this.heatT = 0.75; this.glowT = 2.2; low = 0.14; bx = 0.18; this.steer(dt, dir, 0, 14, this.toP); this.sqT = 0.86; if (this.t > 0.34) { g.fx.slash(V(this.pos.x, this.pos.y + 0.75, this.pos.z), this.yaw); g.audio.noise({ dur: 0.14, f: 1400, f2: 4200, type: 'bandpass', q: 1.5, v: 0.28, pos: this.pos }); this.act = 'slash'; this.t = 0; this.hitDone = false; this.push.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(9); } }
    else if (this.act === 'slash') { this.heatT = 0.5; this.zT = 1.2; this.sqT = 0.97; bx = 0.3; this.steer(dt, dir, 0, 0, this.yaw); if (!this.hitDone && this.dist < 1.7 && Math.abs(this.dy) < 1.4) { this.hitDone = true; P.hurt(12, this.pos); } if (this.t > 0.3) { this.act = null; this.cd = rand(0.7, 1.2); } }
    else if (this.act === 'crouch') {          // sakrashdan oldin cho'kadi: o'yinchi qochishga ulguradi
      this.heatT = 0.9; this.glowT = 2.8; low = 0.2; bx = 0.35; this.sqT = 0.8; armS = 0.9; this.steer(dt, dir, 0, 12, this.toP);
      if (this.t > 0.5) { const T = 0.52, l = clamp(this.dist - 0.5, 2, 7.5); this.act = 'leap'; this.t = 0; this.hitDone = false; this.yaw = this.toP; this.vel.set(Math.sin(this.toP) * l / T, 22 * T * 0.5 + this.dy / T, Math.cos(this.toP) * l / T); this.grounded = false; this.sq.v += 4; g.audio.from(this.pos, () => g.audio.jump()); }
    }
    else if (this.act === 'leap') { this.heatT = 0.8; this.glowT = 2.4; this.zT = 1.16; bx = 0.55; armS = lerp(-2.3, 0.7, smooth((this.t - 0.26) / 0.18)); if (!this.hitDone && this.dist < 1.45 && Math.abs(this.dy) < 1.5) { this.hitDone = true; P.hurt(15, this.pos); } if (this.t > 0.2 && this.grounded) { this.act = 'land'; this.t = 0; g.fx.burst(this.pos, 5, 2, 'dust', { life: 0.4, size: 0.4 }); } }
    else if (this.act === 'land') { low = 0.22 * (1 - this.t / 0.5); bx = 0.3; armS = 0.6; this.steer(dt, dir, 0, 0, this.yaw); if (this.t > 0.5) { this.act = null; this.cd = rand(0.9, 1.5); } }
    else if (!this.net) {
      let busy = 0; for (const e of g.enemies) if (e !== this && e.type === 'runner' && e.act && e.act !== 'stun') busy++;
      this.path(dir); let sp = this.speed, face = null; const end = !dir.lengthSq(), wait = this.cd > 0 || busy >= 3;
      if (wait && this.dist < 3.6 && this.sees && Math.abs(this.dy) < 0.8) {          // navbat kutib atrofida aylanadi
        const c = Math.cos(this.toP), q = Math.sin(this.toP), k = clamp((this.dist - 2.9) * 1.2, -1, 1); dir.set(c * this.strafe + q * k, 0, -q * this.strafe + c * k).normalize(); sp *= 0.62; face = this.toP; lean = 0.15; low = 0.07; if ((this.strafeT -= dt) <= 0) { this.strafeT = rand(0.8, 2.2); this.strafe *= -1; }
      } else {
        if (this.dist < 1.2) dir.set(0, 0, 0);
        else if (this.dist > 4 && this.dist < 15 && this.sees) { const a = this.flank * 0.85 * clamp((this.dist - 4) / 6, 0, 1), c = Math.cos(a), q = Math.sin(a), x = dir.x * c + dir.z * q, z = dir.z * c - dir.x * q; if (g.world.walkClear(this.pos, _f.set(this.pos.x + x * 1.6, this.pos.y, this.pos.z + z * 1.6))) dir.set(x, 0, z); }          // yondan o'raydi
        this.unjam(dt, dir);
      }
      if (this.hop > 0) { this.hop -= dt; if (this.grounded) this.hop = 0; else { dir.set(Math.sin(this.toP), 0, Math.cos(this.toP)); sp = clamp((this.dist - 0.9) / Math.max(this.hop, 0.12), 0, 9); } }          // havoda: tepadagi o'yinchi yoniga tushadi
      this.steer(dt, dir, sp, 9, face); if (this.dist > 5 && this.dodgeCd <= 0 && this.#aimed()) { this.dodgeCd = rand(1.8, 3.4); const q = Math.random() < 0.5 ? -1 : 1; this.push.set(Math.cos(this.toP) * q, 0, -Math.sin(this.toP) * q).multiplyScalar(8.5); this.kz.v -= q * 5; }
      if (busy < 3 && this.cd <= 0 && !P.dead && this.age > 0.8) {
        if (this.dist < 1.9 && Math.abs(this.dy) < 1.3) { this.act = 'wind'; this.t = 0; }
        else if (this.dist > 3.6 && this.dist < 6.6 && Math.abs(this.dy) < 0.6 && this.sees && this.grounded && Math.random() < dt * 1.1 && g.world.walkClear(this.pos, P.pos)) { this.act = 'crouch'; this.t = 0; g.audio.charge(this.pos); }
      }
      // Balandda turgan o'yinchiga sakraydi
      if (!this.act && this.dy > 0.7 && this.dist < (end ? 7.5 : 4.5) && this.grounded && this.cd <= 0 && !g.world.walkClear(this.pos, P.pos)) { const vy = this.vel.y = Math.min(17.5, Math.sqrt(44 * (this.dy + 0.7))); this.hop = (vy + Math.sqrt(Math.max(0, vy * vy - 44 * this.dy))) / 22; this.grounded = false; this.yaw = this.toP; this.cd = 1.6; this.sq.v += 4; g.audio.from(this.pos, () => g.audio.jump()); }
    }
    const air = !this.grounded; if (air) this.sqT = 1.08; this.move(dt); if (air && this.grounded) this.sq.v -= 3; m.walk(dt, this.lx, this.lz, { lean, low: this.low = damp(this.low || 0, low, 14, dt), grounded: this.grounded }); this.#step(0.05);
    this.bx = damp(this.bx || 0, bx, 14, dt); m.body.rotation.x += this.bx; m.head.rotation.x = damp(m.head.rotation.x, -this.bx * 0.9 - clamp(this.dy * 0.12, -0.4, 0.4), 10, dt); m.head.rotation.y = damp(m.head.rotation.y, clamp(wrapAngle(this.toP - this.yaw), -1, 1) * 0.8, 10, dt);
    const a = armS ?? (this.act === 'wind' ? -smooth(this.t / 0.3) * 1.9 : this.act === 'slash' ? lerp(-1.9, 0.9, smooth(this.t / 0.14)) : Math.cos(m.ph) * (0.2 + 0.45 * m.g) * m.run), w = this.act === 'slash' || this.act === 'leap' ? 0.25 : this.act ? -0.35 : 0;
    m.arms.forEach((o, i) => { o.rotation.x = damp(o.rotation.x, this.act || !i ? a : -a, 30, dt); o.rotation.z = damp(o.rotation.z, (i ? -1 : 1) * w, 18, dt); });
  }

  _shooter(dt, g, P) {
    const dir = _e.set(0, 0, 0); this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = rand(1.2, 3); this.strafe *= -1; }
    let sp = this.speed; this.holdT ??= rand(5, 9); if (this.sees || !P.hidden) this.holdT = this.holdT > 0 && P.cover ? this.holdT : rand(5, 9); const hold = P.hidden && !this.sees && this.dist > 5 && this.dist < 17 && (this.holdT -= dt) > 0;
    if (this.act === 'aim') { sp = 0; const k = clamp(this.t / 0.6, 0, 1); this.heatT = k * 0.7; this.glowT = 1 + k * 2.4; if (this.sees) { this.#muzzle(this.burst % 2, _c); g.fx.sight(_c, P.center(_f), k); } if (this.t > 0.6) { this.act = 'fire'; this.burst = 3; this.t = 0.2; } }
    else if (this.act === 'fire') { sp = 0; this.heatT = 0.6; this.glowT = 2; if (this.t > 0.16) { this.t = 0; this.burst--; this.sq.v -= 0.7; this.#shoot(this.burst % 2, 18, 6, 0.05); if (this.burst <= 0) { this.act = null; this.cd = rand(1.5, 2.6); if (!this.post && Math.random() < 0.55) this.#cover(); } } }
    else if (this.post && !this.net) sp = this.#perch(dt, dir, sp);
    else if (this.foot && !this.net && !this.sees && this.pos.y > 1.5) { dir.set(this.foot.x - this.pos.x, 0, this.foot.z - this.pos.z).normalize(); }          // konteynerdan tushadi
    else if (this.cov && (this.covT -= dt) > 0) { dir.subVectors(this.cov, this.pos).setY(0); if (dir.length() < 0.5) dir.set(0, 0, 0); else { dir.normalize(); sp *= 1.25; this.unjam(dt, dir); } if (this.covT < 0.05 || (this.cd <= 0 && this.sees)) this.cov = null; }
    // O'yinchi pana ortida: darrov aylanib o'tmaydi, bir necha soniya joyida poylab turadi, keyin yaqinlashadi
    else if (hold) { dir.set(Math.cos(this.toP) * this.strafe, 0, -Math.sin(this.toP) * this.strafe); sp *= 0.35; }
    else if (this.net) dir.set(0, 0, 0);
    // Konteyner tepasidagi o'yinchi yaqindan ko'rinmaydi: orqaga chekinib, ko'rinadigan joy topadi
    else if (!this.sees && this.dy > 1.5 && this.dist < 12) { dir.set(-Math.sin(this.toP), 0, -Math.cos(this.toP)); this.unjam(dt, dir); }
    else if (!this.sees || this.dist > 17) { this.path(dir); this.unjam(dt, dir); }
    else { const c = Math.cos(this.toP), s = Math.sin(this.toP), away = this.dist < 7 ? -1 : 0; dir.set(c * this.strafe + s * away, 0, -s * this.strafe + c * away).normalize(); sp *= 0.7; if (this.cd <= 0 && this.age > 1 && !P.dead) { this.act = 'aim'; this.t = 0; g.audio.charge(this.pos); } }
    this.steer(dt, dir, sp, 7, this.sees || hold ? this.toP : null); if (this.move(dt)) this.strafeT -= dt * 4;
    this.m.walk(dt, this.lx, this.lz, { lean: 0.09, low: this.low = damp(this.low || 0, this.act ? 0.1 : this.cov && !dir.lengthSq() ? 0.16 : 0, 9, dt), grounded: this.grounded }); this.#step(0.13);
    const pitch = this.sees ? -Math.atan2(this.dy + 0.95 - 1.25, Math.max(1, this.dist)) : 0.5, rec = this.act === 'fire' ? Math.max(0, 0.1 - this.t) * 2.5 : 0; this.m.body.rotation.x -= rec * 0.5;
    this.m.arms.forEach((a, i) => { a.rotation.x = damp(a.rotation.x, this.act ? pitch : this.sees ? pitch + 0.25 : 0.7, 14, dt); a.position.z = 0.02 - (this.burst % 2 === i ? rec : 0); }); this.m.head.rotation.x = pitch * 0.6; this.m.head.rotation.y = damp(this.m.head.rotation.y, clamp(wrapAngle(this.toP - this.yaw), -0.9, 0.9), 9, dt);
  }
  /** Konteyner tepasidagi otuvchi: joyiga boradi, sakrab chiqadi va o'sha yerdan otadi. O'yinchini uzoq ko'rmasa, pastga tushib oddiy otuvchiga aylanadi */
  #perch(dt, dir, sp) {
    const p = this.pos, q = this.post, f = this.foot, w = this.g.world, ready = this.cd <= 0 && this.sees && this.age > 1 && !this.P.dead && this.grounded; this.hop -= dt;
    if (!this.grounded && this.hop > -0.3) { dir.set(q.x - p.x, 0, q.z - p.z); const l = dir.length(); if (l > 0.05) dir.divideScalar(l); return clamp(l / Math.max(this.hop, 0.12), 0, 7); }
    if (p.y > q.y - 0.6) {
      this.postT = this.sees ? 0 : this.postT + dt; if (this.postT > 8 || (this.dist < 2.6 && Math.abs(this.dy) < 1)) { this.post = null; this.postT = 0; }
      if (ready && this.dist < 27) { this.#aimAt(); return 0; } dir.set(q.x + this.strafe * 0.7 - p.x, 0, q.z - p.z); if (dir.length() < 0.25) dir.set(0, 0, 0); else dir.normalize(); return sp * 0.45;
    }
    if ((this.postT += dt) > 24) { this.post = null; this.postT = 0; } if (ready && this.dist < 13) { this.#aimAt(); return 0; }
    const dx = f.x - p.x, dz = f.z - p.z, l = Math.hypot(dx, dz); if (l < 0.5 && this.grounded) { const h = q.y - p.y, vy = (this.vel.y = Math.sqrt(44 * (h + 0.7))); this.hop = (vy + Math.sqrt(vy * vy - 44 * h)) / 22; this.grounded = false; this.sq.v += 4; this.postT = 0; this.g.audio.from(p, () => this.g.audio.jump()); return 0; }
    if (l < 1.6) dir.set(dx / l, 0, dz / l); else { w.flowDir(p, false, dir, f.flow); this.unjam(dt, dir); } return sp * 1.5;
  }
  #aimAt() { this.act = 'aim'; this.t = 0; this.g.audio.charge(this.pos); }
  #muzzle(side, out) { const s = side ? 0.43 : -0.43, c = Math.cos(this.yaw), q = Math.sin(this.yaw); return out.set(this.pos.x + s * c + 0.72 * q, this.pos.y + 1.2, this.pos.z - s * q + 0.72 * c); }
  #shoot(side, speed, dmg, err) {
    const g = this.g, o = this.#muzzle(side, V()), P = this.P, tgt = P.center(V()); const l = o.distanceTo(tgt) / speed * 0.55; tgt.x += P.vel.x * l; tgt.z += P.vel.z * l;
    const v = tgt.sub(o).normalize(); v.x += rand(-err, err); v.y += rand(-err, err); v.z += rand(-err, err); g.enemyShot(o, v.multiplyScalar(speed), dmg, 0.1, this); g.fx.flash(o, 0.9, 'red', 0.08); g.audio.laser(o);
  }

  /** Qalqonli: sekin keladi va sekin buriladi. Yaqinda qalqoni bilan urib yuboradi, shundan keyin bir oz ochilib qoladi */
  _guard(dt, g, P) {
    const dir = _e.set(0, 0, 0), m = this.m, S = m.shield; let sz = 0, sx = 0, ry = 0, bx = 0.05, low = 0.05, arm = -0.12;
    const turn = (v) => { if (!this.net) this.yaw += clamp(wrapAngle(this.toP - this.yaw), -v * dt, v * dt); };
    if (this.act === 'brace') { this.heatT = 0.7; this.glowT = 2.4; sz = -0.16; bx = -0.16; low = 0.12; this.sqT = 0.92; this.steer(dt, dir, 0, 0, this.yaw); turn(2.4); if (this.t > 0.55) { this.act = 'bash'; this.t = 0; this.hitDone = false; this.push.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(13); this.sq.v += 2; g.audio.from(this.pos, () => g.audio.dash()); } }
    else if (this.act === 'bash') { this.heatT = 0.5; sz = 0.3; bx = 0.34; this.steer(dt, dir, 0, 0, this.yaw); if (!this.hitDone && this.dist < 1.75 && Math.abs(this.dy) < 1.5 && Math.abs(wrapAngle(this.toP - this.yaw)) < 1) { this.hitDone = true; if (P.hurt(18, this.pos)) { P.vel.x += Math.sin(this.yaw) * 11; P.vel.z += Math.cos(this.yaw) * 11; P.vel.y = Math.max(P.vel.y, 3.5); g.audio.clang(this.pos); } } if (this.t > 0.35) { this.act = 'open'; this.t = 0; } }
    else if (this.act === 'open') { sx = -0.44; ry = -1; sz = -0.2; bx = 0.2; low = 0.14; arm = 0.6; this.glowT = 0.6; this.steer(dt, dir, 0, 0, this.yaw); if (this.t > 1.1) { this.act = null; this.cd = rand(1, 1.8); } }
    else if (!this.net) {
      this.path(dir); if (this.dist < 1.5 && Math.abs(this.dy) < 1) dir.set(0, 0, 0); this.unjam(dt, dir); const face = this.sees && this.dist < 24 ? this.toP : dir.lengthSq() ? Math.atan2(dir.x, dir.z) : this.yaw; this.steer(dt, dir, this.speed, 0, this.yaw); this.yaw += clamp(wrapAngle(face - this.yaw), -0.95 * dt, 0.95 * dt);
      if (this.cd <= 0 && this.dist < 2.6 && Math.abs(this.dy) < 1.2 && !P.dead && Math.abs(wrapAngle(this.toP - this.yaw)) < 0.6) { this.act = 'brace'; this.t = 0; g.audio.charge(this.pos); }
    }
    this.move(dt); m.walk(dt, this.lx, this.lz, { lean: 0.08, sway: 1.2, low: this.low = damp(this.low || 0, low, 9, dt), grounded: this.grounded }); this.#step(0.2);
    this.bx = damp(this.bx || 0, bx, 12, dt); m.body.rotation.x += this.bx; m.head.rotation.y = damp(m.head.rotation.y, clamp(wrapAngle(this.toP - this.yaw), -0.8, 0.8), 8, dt); m.arms.forEach((a, i) => { a.rotation.x = damp(a.rotation.x, i ? arm + Math.cos(m.ph) * 0.2 * m.run : -0.2, 12, dt); a.rotation.y = damp(a.rotation.y, i ? 0 : 0.6 + ry * 0.5, 12, dt); });
    this.shK = damp(this.shK || 0, 0, 11, dt); S.position.set(damp(S.position.x, sx, 11, dt), 0.99 + Math.cos(m.ph * 2) * 0.02 * m.run - this.low * 0.4, damp(S.position.z, SH.z + sz, 16, dt) - this.shK * 0.07); S.rotation.set(this.shK * -0.07 - this.bx * 0.2, damp(S.rotation.y, ry, 11, dt), 0); this.flash = Math.max(this.flash, this.shK * 0.35);
  }

  /** Portlovchi: yugurib keladi, yaqinda bir zum turib portlaydi. Uzoqdan otilsa, zaryadi yonidagi robotlarni ham olib ketadi */
  _bomber(dt, g, P) {
    const dir = _e.set(0, 0, 0), m = this.m; let sp = this.speed, lean = 0.3, sq = 1; const near = clamp(1 - (this.dist - 3) / 14, 0, 1);
    if (this.act === 'fuse') { const k = clamp(this.t / 0.75, 0, 1); this.heatT = 0.3 + k * 0.9; this.glowT = Math.sin(this.t * (26 + k * 50)) > 0 ? 3.4 : 0.8; sq = 1 + k * 0.16; sp *= 0.32 * (1 - k); if (!this.net) dir.set(Math.sin(this.toP), 0, Math.cos(this.toP)); if ((this.beepT -= dt) <= 0) { this.beepT = 0.14 - k * 0.08; g.audio.beep(this.pos, 1300 + k * 900); } if (this.t > 0.75 && g.auth && !this.net) { g.burst(this); return; } }
    else {
      this.glowT = Math.sin(this.age * (5 + near * 16)) > 0.1 ? 2.1 : 0.55; if ((this.beepT = (this.beepT ?? 0) - dt) <= 0) { this.beepT = 0.85 - near * 0.6; if (this.far < 24) g.audio.beep(this.pos, 1050); }
      if (!this.net) {
        this.path(dir); this.unjam(dt, dir); if (this.dist > 4 && this.dist < 16 && this.sees) { const a = Math.sin(this.age * 2.6 + this.orbit) * 0.5, c = Math.cos(a), q = Math.sin(a), x = dir.x * c + dir.z * q, z = dir.z * c - dir.x * q; if (g.world.walkClear(this.pos, _f.set(this.pos.x + x * 1.6, this.pos.y, this.pos.z + z * 1.6))) dir.set(x, 0, z); }
        const under = this.dy > 1 && this.dist < 1.6; if (!P.dead && this.age > 0.8 && this.grounded && (under || (this.dist < 2.5 && Math.abs(this.dy) < 1.4 && this.sees))) { this.act = 'fuse'; this.t = 0; this.beepT = 0; g.audio.charge(this.pos); }
      }
    }
    this.sqT = sq; this.steer(dt, dir, sp, 10); this.move(dt); m.walk(dt, this.lx, this.lz, { lean, sway: 1.5, grounded: this.grounded }); this.#step(0.05); m.head.rotation.x = damp(m.head.rotation.x, -0.25, 8, dt); m.arms.forEach((a, i) => { a.rotation.x = damp(a.rotation.x, this.act ? -1.2 : (i ? 1 : -1) * Math.cos(m.ph) * 0.7 * m.run, 18, dt); });
  }

  _drone(dt, g, P) {
    if (!this.net) {
    this.orbit += dt * 0.55 * this.strafe; this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = rand(2, 5); this.strafe *= -1; }
    const R = 8.5, q0 = g.world.pin(_e.set(P.pos.x + Math.sin(this.orbit) * R, 0, P.pos.z + Math.cos(this.orbit) * R), 1.5), gate = g.world.map.fly?.(this.pos, q0) || 0; _e.set(q0.x - this.pos.x, 0, q0.z - this.pos.z); const l = _e.length(); if (l > 1) _e.divideScalar(l);
    this.vel.x = damp(this.vel.x, _e.x * this.speed, 2.6, dt); this.vel.z = damp(this.vel.z, _e.z * this.speed, 2.6, dt); this.push.multiplyScalar(Math.exp(-5 * dt));
    this.pos.x += (this.vel.x + this.push.x) * dt; this.pos.z += (this.vel.z + this.push.z) * dt; const w = g.world;
    const hh = Math.max(w.ground(this.pos.x, this.pos.z, 1.1, w.map.top || 90), w.ground(this.pos.x + this.vel.x * 0.5, this.pos.z + this.vel.z * 0.5, 1.1, w.map.top || 90)), floor = hh > 7 ? 0 : hh;
    this.pos.y = damp(this.pos.y, (gate || Math.min(Math.max(floor + 1.5, P.pos.y + 3), w.map.top || 90)) + Math.sin(this.age * 2.2 + this.orbit) * 0.3, 2.4, dt); const q = _f.set(this.pos.x, this.pos.y - 0.4, this.pos.z); w.resolve(q, 0.6, 0.8); this.pos.x = q.x; this.pos.z = q.z;
    this.yaw = dampAngle(this.yaw, this.toP, 6, dt);
    }
    if (this.act === 'aim') {
      const k = clamp(this.t / 0.5, 0, 1); this.glowT = 1 + k * 3; this.heatT = k * 0.6;
      if (this.t > 0.5 + (2 - this.burst) * 0.15) { this.burst--; const o = V(0, -0.22, 0.45).applyAxisAngle(V(0, 1, 0), this.yaw).add(this.pos), v = P.center(V()).sub(o).normalize(); v.x += rand(-0.05, 0.05); v.z += rand(-0.05, 0.05); g.enemyShot(o, v.multiplyScalar(14), 5, 0.12, this); g.fx.flash(o, 0.8, 'red', 0.08); g.audio.laser(o); this.kx.v -= 1.6; if (this.burst <= 0) { this.act = null; this.cd = rand(1.7, 2.6); } }
    } else if (this.act !== 'stun' && this.cd <= 0 && this.sees && this.dist < 19 && this.age > 1.2 && !P.dead) { this.act = 'aim'; this.t = 0; this.burst = 2; }
    const m = this.m, f = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw), r = this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw); this.roll = Math.max(0, (this.roll || 0) - dt * 2.4); m.body.rotation.set(f * 0.05 + 0.1, 0, -r * 0.06 - (this.rollD || 0) * smooth(1 - this.roll) * Math.PI * 2 * (this.roll > 0 ? 1 : 0)); m.rot.forEach((x, i) => (x.rotation.y += dt * (i % 2 ? 40 : -40)));
  }

  _boss(dt, g, P) {
    const dir = _e.set(0, 0, 0), m = this.m, p2 = this.phase === 2; this.heatT = p2 ? 0.32 + 0.1 * Math.sin(this.age * 5) : 0; this.glowT = p2 ? 1.6 : 1; if (this.act && this.act !== 'roar') { this.heatT += 0.3 * clamp(this.t / 0.5, 0, 1); this.glowT += 1.4 * clamp(this.t / 0.5, 0, 1); } let sp = this.speed * (p2 ? 1.45 : 1), armL = 0, armR = -0.15, bodyX = 0;
    if (!p2 && this.hp < this.maxHp * 0.5) { this.phase = 2; this.act = 'roar'; this.t = 0; g.audio.roar(this.pos); g.fx.addShake(0.7); g.fx.ring(this.pos.clone().setY(0.1), 14, 'red', 0.8); g.ui.toast(tr('BOSS G\u2018AZABLANDI'), tr('2-bosqich: ehtiyot bo\u2018ling')); }
    if (this.age < 1.6 && !this.act && !this.net) { this.act = 'roar'; this.t = 0; g.audio.roar(this.pos); g.fx.addShake(0.5); }
    switch (this.act) {
      case 'roar': sp = 0; armL = armR = -0.9; bodyX = -0.25; if (this.t > 1.4) { this.act = null; this.cd = 0.5; } break;
      case 'slam': sp = 0; this.sqT = this.t < 0.7 ? 0.93 : this.t < 0.95 ? 1.08 : 1; armR = this.t < 0.85 ? -2.6 * smooth(this.t / 0.7) : lerp(-2.6, 0.5, smooth((this.t - 0.85) / 0.12)); bodyX = this.t < 0.85 ? -0.15 : 0.35;
        if (this.t > 0.95 && !this.hitDone) { this.hitDone = true; this.sq.v -= 2.6; const c = V(Math.sin(this.yaw) * 1.6, 0, Math.cos(this.yaw) * 1.6).add(this.pos); g.shockwave(c, p2 ? 14 : 11, 24); g.slam(c.setY(0.4), 2.2, 0.8, 1.3); }
        if (this.t > 1.7) { this.act = null; this.cd = p2 ? 0.7 : 1.3; } break;
      case 'volley': sp = 0; armL = -1.45; if (this.t > 0.6 && this.t > 0.6 + (this.fired + 1) * (p2 ? 0.28 : 0.42) - 0.28) { this.#volley(this.fired); this.fired++; } if (this.fired >= (p2 ? 5 : 3)) { this.act = null; this.cd = p2 ? 0.8 : 1.5; } break;
      case 'jump':           // uzoqdagi yoki balanddagi o'yinchiga sakrab tushadi; joyi oldindan belgilanadi
        sp = 0; if (this.t < 0.75) { this.sqT = 0.86; bodyX = 0.3; armL = armR = 0.7; if (!this.hitDone) { this.hitDone = true; this.j0 = this.pos.clone(); g.strike(this.j1.clone(), 3.4, 1.65, 0, true); } }
        else if (this.net) { armL = -1.2; armR = -2.6; bodyX = this.t > 1.3 ? 0.4 : -0.2; this.sqT = 1.08; this.fly = true; }
        else { const q = clamp((this.t - 0.75) / 0.9, 0, 1); armL = -1.2; armR = -2.6; bodyX = q > 0.6 ? 0.4 : -0.2; this.sqT = 1.08; this.pos.set(lerp(this.j0.x, this.j1.x, q), lerp(this.j0.y, this.j1.y, q) + Math.sin(q * Math.PI) * 5.5, lerp(this.j0.z, this.j1.z, q)); this.vel.set(0, 0, 0); this.fly = q < 1; if (q >= 1) { this.act = null; this.cd = p2 ? 0.9 : 1.5; this.sq.v -= 3; const c = this.pos.clone(); g.shockwave(c, 9, 20); g.slam(c.setY(c.y + 0.3), 2.4, 0.9, 1.4); if (this.dist < 3.2 && Math.abs(this.dy) < 2) P.hurt(24, this.pos); } } break;
      case 'rockets': sp = 0; bodyX = 0.3; if (this.t > 0.5 && this.fired < 6 && this.t > 0.5 + this.fired * 0.16) { this.fired++; const o = V((this.fired % 2 ? 1 : -1) * 0.5, 3.9, -0.7).applyAxisAngle(V(0, 1, 0), this.yaw).add(this.pos); g.launch(o); const s = this.fired === 1 ? 0 : 4.2; g.strike(V(P.pos.x + P.vel.x * 0.5 + rand(-s, s), P.pos.y, P.pos.z + P.vel.z * 0.5 + rand(-s, s)), 2.5, 1.35, 20); } if (this.t > 1.9) { this.act = null; this.cd = 0.8; } break;
      case 'charge': if (this.t < 0.7) { sp = 0; bodyX = -0.3; this.sqT = 0.88; this.cdir = this.toP; armL = armR = 0.6; } else { sp = 0; bodyX = 0.45; armL = armR = -1; this.vel.x = Math.sin(this.cdir) * 12; this.vel.z = Math.cos(this.cdir) * 12; this.yaw = this.cdir; if (!this.hitDone && this.dist < 2.3 && Math.abs(this.dy) < 2) { this.hitDone = true; P.hurt(26, this.pos); P.vel.x += Math.sin(this.cdir) * 14; P.vel.z += Math.cos(this.cdir) * 14; P.vel.y = 5; } } if (this.t > 1.55) { this.act = null; this.cd = 1; } break;
      default: if (this.net) break;
        if (this.dist > 6 || !this.sees) this.path(dir);
        if (this.cd <= 0 && !P.dead) {
          this.t = 0; this.fired = 0; this.hitDone = false; const r = Math.random(), up = this.dy > 1.5;        // tepadagi o'yinchiga yerga urish yetmaydi: raketa yog'diradi
          if (this.dist < 6.5 && !up && r < 0.75) this.act = 'slam'; else if (this.dist > 8 && r < (p2 ? 0.3 : 0.24) && this.#landing()) this.act = 'jump'; else if ((p2 && r < 0.36) || (up && r < 0.6)) this.act = 'rockets'; else if (p2 && this.sees && this.dy < 1 && r < 0.6) this.act = 'charge'; else if (this.sees) this.act = 'volley'; else if (p2 || up) this.act = 'rockets'; else this.cd = 0.4;
          if (this.act) g.audio.charge(this.pos);
        }
    }
    if (this.act !== 'jump') this.fly = false;
    if (p2 && !this.net && (this.summon -= dt) < 0) { this.summon = 15; if (g.enemies.length < 7) { g.spawn('runner'); g.spawn('runner'); } }
    if (!(this.act === 'charge' && this.t > 0.7)) this.steer(dt, dir, sp, 4, this.sees || this.act ? this.toP : null);
    if (this.fly) { this.moved = this.lx = this.lz = 0; } const hit = !this.fly && this.move(dt); if (hit && this.act === 'charge' && this.t > 0.8) { this.act = null; this.cd = 1.4; g.fx.addShake(0.6); g.audio.explode(this.pos, 0.7); }
    m.walk(dt, this.lx, this.lz, { lean: 0.1, sway: 1.3, grounded: !this.fly, low: this.low = damp(this.low || 0, this.act === 'jump' && this.t < 0.75 ? 0.16 : this.act === 'slam' && this.t > 0.85 ? 0.12 : 0, 10, dt) }); if (m.gat) m.gat.rotation.z += dt * (this.spin = damp(this.spin || 0, this.act === 'volley' ? 26 : 1.2, 5, dt)); const beat = 1 + 0.25 * Math.sin(this.age * (p2 ? 9 : 4)); m.M.CORE.color.copy(m.core).multiplyScalar(beat); if (m.stepped) { g.fx.burst(_f.set(this.pos.x, this.pos.y + 0.15, this.pos.z), 7, 2.4, 'dust', { jit: 0.5, life: 0.7, size: 0.6, grav: -0.3 }); g.audio.noise({ dur: 0.2, f: 240, f2: 50, v: 0.7, pos: this.pos }); g.fx.addShake(clamp(0.16 - this.far * 0.008, 0, 0.16)); }
    this.bx = damp(this.bx || 0, bodyX, 8, dt); m.body.rotation.x += this.bx; const kk = this.act === 'slam' ? 40 : 9; m.arms[0].rotation.x = damp(m.arms[0].rotation.x, armL + Math.cos(m.ph) * 0.22 * m.run, 9, dt); m.arms[1].rotation.x = damp(m.arms[1].rotation.x, armR - Math.cos(m.ph) * 0.22 * m.run, kk, dt); m.head.rotation.y = clamp(wrapAngle(this.toP - this.yaw), -0.7, 0.7);
  }
  /** O'yinchi yonidagi boss sig'adigan joy */
  #landing() {
    const w = this.g.world, P = this.P.pos; let bd = 1e9; this.j1 = null; for (let i = 0; i < 24; i++) { const a = (i / 8) * Math.PI * 2, r = [0, 2, 3.6][(i / 8) | 0], x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; if (!w.open(x, z, 3)) continue; const k = w.cell(x, z); if (!w.wide[k] || w.flowBig.dist[k] < 0 || r >= bd) continue; bd = r; this.j1 = V(Math.floor(x) + 0.5, 0, Math.floor(z) + 0.5); } return !!this.j1;
  }
  #volley(n) {
    const g = this.g, P = this.P, o = V(-1.35, 2.5, 1.6).applyAxisAngle(V(0, 1, 0), this.yaw).add(this.pos), base = P.center(V()).sub(o).normalize(), cnt = this.phase === 2 ? 7 : 5;
    for (let i = 0; i < cnt; i++) { const a = (i - (cnt - 1) / 2) * 0.13 + (n % 2 ? 0.065 : 0); g.enemyShot(o.clone(), base.clone().applyAxisAngle(V(0, 1, 0), a).multiplyScalar(15), 9, 0.17, this); } g.fx.flash(o, 2, 'red', 0.1); g.audio.laser(o); g.audio.laser(o);
  }
}
