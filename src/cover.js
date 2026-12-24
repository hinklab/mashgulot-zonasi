import { V, clamp, lerp, smooth, wrapAngle } from './util.js';

const _p = V(), _o = V(), _f = V();
const STAND = 0.03, OUT = 0.42, IN = 0.3;        // devordan masofa; burchakdan qancha chiqish va qancha ichkarida turish

/** Shu joyda devor yonida turish mumkinmi (boshqa to'siq xalaqit bermaydi, zamin tekis) */
function free(w, x, z, y, R, H) { _p.set(x, y, z); w.resolve(_p, R, H); return Math.hypot(_p.x - x, _p.z - z) < 0.02 && Math.abs(w.ground(x, z, R, y) - y) < 0.3 && Math.abs(x) < 29.6 && Math.abs(z) < 29.6; }

/**
 * Yaqindagi pana: konteyner, quti yoki beton to'siqning o'yinchiga qaragan tomoni.
 * (hx, hz) - qarash yo'nalishi, oldindagi devor ustun turadi. Topilmasa null.
 */
export function findCover(w, p, R, H, hx, hz, reach = 0.8) {
  let best = null, bs = 1e9;
  for (const c of w.colliders) {
    const top = c.y1 - p.y; if (c.barrel || top < 0.95 || top > 9 || c.y0 > p.y + 0.5) continue;
    for (let i = 0; i < 4; i++) {
      const s = i & 1 ? 1 : -1, nx = i < 2 ? s : 0, nz = i < 2 ? 0 : s, plane = nx ? (s > 0 ? c.x1 : -c.x0) : (s > 0 ? c.z1 : -c.z0), dist = p.x * nx + p.z * nz - plane; if (dist < -0.05 || dist > R + reach) continue;
      // t - devorga qaragan odamning o'ng tomoni
      const tx = nz, tz = -nx, a = c.x0 * tx + c.z0 * tz, b = c.x1 * tx + c.z1 * tz, lo = Math.min(a, b), hi = Math.max(a, b), u = p.x * tx + p.z * tz, over = Math.max(lo - u, u - hi, 0); if (hi - lo < 0.95 || over > 0.4) continue;
      const score = dist + over * 1.5 + 0.45 * (nx * hx + nz * hz); if (score >= bs) continue;
      const q = clamp(u, lo + IN, hi - IN), d = plane + R + STAND; if (!free(w, tx * q + nx * d, tz * q + nz * d, p.y, R, H)) continue;
      bs = score; best = { c, n: V(nx, 0, nz), t: V(tx, 0, tz), lo, hi, d, s: q, low: top < 1.62, top };
    }
  }
  return best;
}

/** Panaga berkingan holat: devor bo'ylab yurish, otish uchun chiqib-kirish */
export class Cover {
  constructor(w, f, R, H) { Object.assign(this, f, { w, R, H, peek: 0, hold: 0, buf: 0, mode: null, awayT: 0, age: 0, still: 0, off: 0 }); this.ang = Math.atan2(this.n.x, this.n.z); this.look = this.s - this.lo < this.hi - this.s ? -1 : 1; this.side = this.look; }
  /** Burchakdan narigi tomon ochiqmi: chiqib turishga joy bor va oldi to'silmagan */
  open(k, y) {
    const e = k > 0 ? this.hi + OUT : this.lo - OUT, x = this.t.x * e + this.n.x * this.d, z = this.t.z * e + this.n.z * this.d;
    return free(this.w, x, z, y, this.R, this.H) && !this.w.raycast(_o.set(x, y + 1.25, z), _f.copy(this.n).negate(), 1.8, 0.05);
  }
  /** Otish uchun qayerdan chiqish: past to'siqda ustidan, balandida yaqin burchakdan */
  #choose(yaw, y) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw), face = -(sy * this.n.x + cy * this.n.z), lat = sy * this.t.x + cy * this.t.z;
    if (face < 0.15) { this.side = lat >= 0 ? 1 : -1; return 'free'; } if (this.low) { this.side = this.look; return 'over'; }
    let b = 0, bs = 1e9; for (const k of [-1, 1]) { const l = Math.abs((k > 0 ? this.hi : this.lo) - this.s), q = l - lat * k * 1.2; if (l < 5 && q < bs && this.open(k, y)) { bs = q; b = k; } }
    if (!b) return 'none'; this.side = this.look = b; return 'side';
  }
  /** want - otmoqchi yoki nishonga olmoqchi; lat - devor bo'ylab yurish (-1..1). false - pana tugadi */
  step(dt, want, lat, yaw, y, busy) {
    this.age += dt; this.hold = Math.max(0, this.hold - dt); this.buf = Math.max(0, this.buf - dt); if (this.age < 0.16) want = false;
    if (want && !this.mode) { this.mode = this.#choose(yaw, y); if (this.mode === 'none') return false; } else if (!want && this.peek <= 0) this.mode = null;
    let ready = true; const a = this.lo + IN, b = this.hi - IN;
    if (this.mode === 'side') { const e = this.side > 0 ? b : a; if (want || this.peek > 0) { const g = e - this.s, m = 6.5 * dt; this.s += clamp(g, -m, m); ready = Math.abs(e - this.s) < 0.1; lat = 0; } }
    if (lat && !(this.mode === 'free' && want)) { this.s = clamp(this.s + lat * (busy ? 1.5 : 2.7) * dt, a, b); this.look = Math.sign(lat); this.still = 0; } else this.still += dt;
    // Burchakka yetganda bosh o'sha tomonga qaraydi
    if (!this.mode && !this.low) { if (b - this.s < 0.25) this.look = 1; else if (this.s - a < 0.25) this.look = -1; }
    this.peek = clamp(this.peek + (want && ready ? dt / 0.19 : -dt / 0.25), 0, 1); return true;
  }
  /** Gavda turishi kerak bo'lgan nuqta */
  spot(out) { const q = this.s + (this.mode === 'side' ? this.side * (IN + OUT) * smooth(this.peek) : 0); return out.set(this.t.x * q + this.n.x * this.d, 0, this.t.z * q + this.n.z * this.d); }
  /** Yuz yo'nalishi: orqasi bilan suyangan holatdan chiqish tomoni orqali nishonga buriladi */
  facing(yaw) { let d = wrapAngle(yaw - this.ang); if (Math.abs(d) > 1.9 && Math.sign(d) !== this.side) d += this.side * Math.PI * 2; return wrapAngle(this.ang + d * smooth(this.peek)); }
  get out() { return this.peek > 0.85; }
}
