import { Character } from './character.js';
import { Bubble } from './shield.js';
import { WEAPONS } from './weapons.js';
import { V, clamp, damp, lerp, wrapAngle } from './util.js';

/** Har o'yinchining rangi: ism yorlig'i, radar va kiyimidagi tus. Jangda sheriklar sovuq rangda, raqiblarning hammasi qizg'ish */
export const COLORS = ['#6cb8ff', '#ffb45e', '#7fe3a1', '#d79bff'], FOE = '#ff7a5c'; const ALLY = ['#6cb8ff', '#7fe3a1', '#b3a5ff', '#74e4ea'];
export const ally = (slot) => ALLY[(slot >> 1) % 4];
const r = (x) => Math.round(x * 100) / 100, _a = V(), _b = V(), _h = V();
/** Tegish nuqtalari: [oyoqdan boshgacha ulush, radius, boshmi] */
const HITS = [[1, 0.36, true], [0.66, 0.34, false], [0.4, 0.3, false], [0.15, 0.24, false]];
const F = { ground: 1, sprint: 2, aim: 4, dead: 8, cover: 16, covLow: 32, covStill: 64, skid: 128, hidden: 256, fire: 512, low: 1024, weak: 2048, twist: 4096 };

/** O'yinchi holati tarmoq uchun. Tartib Mate.update bilan bir xil bo'lishi shart */
export function pack(P, rev, upN) {
  const s = P.pose, c = s.cov, A = s.act, f = (k, v) => (v ? F[k] : 0);
  const flags = f('ground', s.grounded) | f('sprint', s.sprint) | f('aim', s.aiming) | f('dead', P.dead) | f('cover', c) | f('covLow', c?.low) | f('covStill', c?.still) | f('skid', s.skid) | f('hidden', P.hidden) | f('fire', P.firing) | f('low', P.low) | f('weak', s.weak) | f('twist', s.flipK);
  const o = [r(P.pos.x), r(P.visY), r(P.pos.z), r(P.facing), r(P.yaw), r(s.pitch), r(P.vel.x), r(P.vel.z), r(s.vy), flags, r(s.reload), r(s.roll), r(s.flip), r(P.duck), r(c ? c.hug : 0), r(c ? c.side : 1), r(s.turn), P.wi, Math.ceil(P.hp), P.maxHp, r(P.shieldT), r(rev), upN];
  if (A) o.push([A.slide ? -1 : A.kind, r(A.t), r(A.hold), ...A.hands.flatMap((h) => [r(h.x), r(h.y), r(h.z)])]); return o;
}

const free = {};        // bo'sh turgan modellar, rangi bo'yicha: qayta o'ynaganda qaytadan qurilmaydi
/** Sherik: boshqa qurilmadagi o'yinchi. Holati tarmoqdan keladi, oradagi kadrlar silliq to'ldiriladi */
export class Mate {
  /** side - jangdagi jamoasi (robotlarga qarshi o'yinda yo'q), foe - raqibmi */
  constructor(g, slot, name, side) {
    const foe = side !== undefined && side !== g.net.side; Object.assign(this, { g, slot, name, side, foe, at: performance.now() }); this.color = foe ? FOE : side === undefined ? COLORS[slot] : ally(slot); this.char = free[this.color]?.pop() || new Character(this.color, foe); this.char.revive(); this.char.setGun(0); g.scene.add(this.char.root); this.char.root.visible = false; this.bubble = new Bubble(g.scene);
    Object.assign(this, { pos: V(0, 0, 13), vel: V(), yaw: Math.PI, pitch: 0, hp: 100, maxHp: 100, dead: false, hidden: false, cover: false, low: false, firing: false, away: false, live: false, wi: 0, shieldT: 0, rev: 0, upN: 0, sees: false, seeT: 0, loud: 0, lvx: 0, lvz: 0, fall: null });
    this.flying = []; this.act = { hands: [V(), V()] }; this.cov = {}; this.clear();
  }
  /** Eski xabarlarni unutadi (aloqa tiklanganda) */
  clear() { this.frames = []; this.off = null; this.jit = 40; this.delay = 120; this.R = -1e15; }
  dispose() { (free[this.color] ||= []).push(this.char); this.g.scene.remove(this.char.root, this.bubble.m); for (const s of this.flying) this.g.scene.remove(s.mesh); this.flying.length = 0; }
  center(out = V()) { return out.set(this.pos.x, this.pos.y + (this.low ? 0.6 : 0.95), this.pos.z); }
  hurt() { return false; }        // sherik zararni o'z qurilmasida hisoblaydi
  /** Aloqada emas: oynasini yopgan yoki anchadan beri xabar kelmayapti */
  get gone() { return this.away || performance.now() - this.at > (this.live ? 5000 : 12000); }
  /** Jang: raqibga nur tegdimi. Nuqtalar modelning hozirgi holatidan olinadi, shuning uchun o'tirganda ham, dumalaganda ham mos keladi */
  ray(o, d, max) {
    if (!this.live || this.dead) return null; const h = this.char.head.getWorldPosition(_h), p = this.pos; let best = null;
    for (const [k, r, crit] of HITS) { _a.set(lerp(p.x, h.x, k) - o.x, lerp(p.y, h.y, k) - o.y, lerp(p.z, h.z, k) - o.z); const b = _a.dot(d), q = _a.lengthSq() - b * b; if (q > r * r) continue; const t = b - Math.sqrt(r * r - q); if (t > 0 && t < max && (!best || t < best.t)) best = { t, crit }; }
    return best;
  }
  /** Jang: ko'rinib turibdimi (ism yorlig'i, radar va nishonga yordam uchun) */
  look(dt) { if ((this.seeT -= dt) > 0) return; this.seeT = 0.1; const w = this.g.world, c = this.g.camera.position; this.sees = this.live && !this.dead && (w.los(c, this.char.head.getWorldPosition(_h)) || w.los(c, this.center(_b))); }
  /** Radarda ko'rinadimi: ko'z oldida yoki yaqinda otgan */
  get spotted() { return this.sees || this.loud > this.g.time; }

  /** Yangi xabar keldi. Ikki qurilma soati farqi eng tez kelgan xabar bo'yicha topiladi */
  take(f, now) {
    this.at = now; const d = now - f.T; if (this.off === null || Math.abs(d - this.off) > 4000) { this.clear(); this.off = d; }
    if (d < this.off) this.off = d; else this.off += (d - this.off) * 0.002; this.jit = Math.max(d - this.off, this.jit * 0.985); const L = this.frames; if (L.length && f.T <= L[L.length - 1].T) return; L.push(f); if (L.length > 45) L.splice(0, L.length - 3);
  }
  /** Ko'rsatiladigan payt biroz ortda yuradi: shunda keyingi xabar ulguradi va harakat uzilmaydi */
  clock(now, dt) { this.delay = damp(this.delay, clamp(this.g.net.every * 1000 + 8 + this.jit, 90, 320), 1.5, dt); this.R = Math.max(this.R, now - (this.off ?? 0) - this.delay); return this.R; }

  update(dt) {
    const A = this.frames[0], B = this.frames[1], g = this.g, ch = this.char, root = ch.root; if (!A || A.T > this.R + 400) return; const a = A.ps, b = B?.ps, p = this.pos; let k = b ? clamp((this.R - A.T) / (B.T - A.T), 0, 1) : 0; if (b && Math.hypot(b[0] - a[0], b[2] - a[2]) > 4) k = 0;
    const mix = (i) => (b ? lerp(a[i], b[i], k) : a[i]), ang = (i) => (b ? a[i] + wrapAngle(b[i] - a[i]) * k : a[i]), prog = (i) => (a[i] < 0 ? -1 : b && b[i] > a[i] ? lerp(a[i], b[i], k) : a[i]), f = a[9], over = b || f & F.dead ? 0 : clamp((this.R - A.T) / 1000, 0, 0.2);
    p.set(mix(0) + a[6] * over, mix(1), mix(2) + a[7] * over); this.vel.set(mix(6), 0, mix(7)); const face = ang(3), v = this.vel; this.yaw = ang(4); this.pitch = mix(5);
    Object.assign(this, { hidden: !!(f & F.hidden), cover: !!(f & F.cover), low: !!(f & F.low), firing: !!(f & F.fire), hp: a[18], maxHp: a[19], shieldT: a[20], rev: a[21], upN: a[22], live: true }); root.visible = true;
    const dead = !!(f & F.dead); if (dead !== this.dead) { this.dead = dead; if (dead) { ch.die(...(this.fall || [0, -1])); this.fall = null; } else { ch.revive(); ch.setGun(this.wi); ch.duck = 0.9; } }
    if (a[17] !== this.wi) { this.wi = a[17]; ch.setGun(this.wi); }
    const iT = 1 / Math.max(dt, 1e-3), wx = clamp((v.x - this.lvx) * iT, -45, 45), wz = clamp((v.z - this.lvz) * iT, -45, 45), s = Math.sin(face), c = Math.cos(face); this.lvx = v.x; this.lvz = v.z; root.position.copy(p); root.rotation.y = face;
    let act = null; const q = a[23], n = b?.[23]; if (q) { act = this.act; act.slide = q[0] < 0; act.kind = Math.max(0, q[0]); const same = n && n[0] === q[0] && n[1] >= q[1], m = (i) => (same ? lerp(q[i], n[i], k) : q[i]); act.t = m(1); act.hold = m(2); act.hands[0].set(q[3], q[4], q[5]); act.hands[1].set(m(6), m(7), m(8)); }
    let cov = null; if (f & F.cover) { cov = this.cov; cov.low = !!(f & F.covLow); cov.still = !!(f & F.covStill); cov.hug = mix(14); cov.side = mix(15); }
    ch.update(dt, { mx: v.x * c - v.z * s, mz: v.x * s + v.z * c, speed: a[11] >= 0 || dead ? 0 : Math.min(10, Math.hypot(v.x, v.z)), grounded: !!(f & F.ground), sprint: !!(f & F.sprint), act, aiming: !!(f & F.aim), pitch: mix(5), reload: prog(10), roll: prog(11), flip: prog(12), flipK: f & F.twist ? 1 : 0, dead, duck: mix(13), cov, turn: mix(16), ax: wx * c - wz * s, az: wx * s + wz * c, vy: mix(8), skid: f & F.skid ? 1 : 0, weak: f & F.weak ? 1 : 0 });
    if (ch.stepped && !act) g.audio.noise({ dur: 0.06, f: 420, f2: 120, v: 0.16, pos: p }); if (ch.thud) { g.audio.from(p, () => g.audio.fall(ch.thud)); ch.thud = 0; }
    const C = g.camera.position, dy = C.y - p.y; if (Math.hypot(C.x - p.x, C.z - p.z) < 0.95 && dy > -0.4 && dy < (dead ? 1 : 2.5)) root.visible = false;   // kamera sherikning ichiga kirib qolsa, u ko'rinishni to'smaydi
    this.bubble.update(dt, dead ? 0 : this.shieldT, p.x, p.y, p.z, this.low); this.#spears(dt);
  }
  /** Otdi: chaqnash, iz va ovoz. Zararni otgan o'yinchining o'zi hisoblaydi */
  shot(wi, ends) {
    const g = this.g, W = WEAPONS[wi], m = (this.loud = g.time + 2.5, this.char.muzzle).getWorldPosition(V()); this.char.kick(wi ? 2.2 : 1); g.fx.flash(m, 0.55, 'spark', 0.05); g.audio.from(m, () => g.audio[W.id === 'rifle' ? 'shot' : W.id](), 0.6);
    for (let i = 0; i + 2 < ends.length; i += 3) { const e = V(ends[i], ends[i + 1], ends[i + 2]); g.fx.tracer(m, e, W.id === 'sniper' ? 'blue' : null, W.id === 'sniper' ? 0.2 : 0.07); g.fx.burst(e, 3, 4, 'spark', { life: 0.25, size: 0.07 }); }
  }
  spear(p, v) { const mesh = this.char.spearProto.clone(); mesh.scale.setScalar(1.7); this.g.scene.add(mesh); this.flying.push({ p, v, mesh, l: 3 }); this.g.audio.from(p, () => this.g.audio.spear(), 0.7); }
  #spears(dt) {
    const g = this.g; for (let i = this.flying.length - 1; i >= 0; i--) {
      const s = this.flying[i]; s.l -= dt; s.v.y -= 8 * dt; const len = s.v.length() * dt; _a.copy(s.v).normalize(); const hit = g.trace(s.p, _a, len + 0.2, [this]); s.p.addScaledVector(_a, len); s.mesh.position.copy(s.p); s.mesh.quaternion.setFromUnitVectors(_b.set(0, 1, 0), _a); g.fx.emit(s.p, _b.set(0, 0, 0), 0.3, 0.3, 'blue'); if (hit || s.l <= 0) { g.scene.remove(s.mesh); this.flying.splice(i, 1); }
    }
  }
}
