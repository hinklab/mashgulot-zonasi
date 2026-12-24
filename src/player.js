import * as THREE from 'three';
import { Character } from './character.js';
import { Ghosts } from './ghosts.js';
import { WEAPONS } from './weapons.js';
import { findVault } from './moves.js';
import { V, clamp, damp, dampAngle, wrapAngle, rand, lerp, smooth } from './util.js';

const R = 0.42, H = 1.75, GRAV = 22, JUMP = 8.2;
const _d = V(), _a = V(), _b = V(), _c = V();

export class Player {
  constructor(game) {
    this.g = game; this.char = new Character(); game.scene.add(this.char.root); this.ghosts = new Ghosts(game.scene, this.char.root, this.char.body);
    this.pos = V(); this.vel = V(); this.cam = V(0, 3, 16); this.aimPoint = V();
    this.flying = [];     // uchayotgan nayzalar
    this.reset();
  }
  reset() {
    this.pos.set(0, 0, 13); this.vel.set(0, 0, 0);
    Object.assign(this, {
      yaw: Math.PI, pitch: -0.05, facing: Math.PI, hp: 100, maxHp: 100, dead: false, grounded: true, visY: 0,
      wi: 0, owned: 1, dmgK: 1, magK: 1, reloadK: 1, critK: 2, chain: 0, charge: 0, leech: 0, boom: 0, spearMax: 2, spearTime: 9, rollTime: 0.95, rollSafe: 0.42,
      reserve: 150, fireT: 0, combatT: 0, reloadT: -1, bloom: 0, recoilP: 0,
      rollT: -1, rollCd: 0, spears: 2, spearCd: 0, zoom: 0, hurtT: 0, lowT: 0, skidT: 0, flipT: -1, slideT: -1, vault: null, vaultN: 0, flow: 0, camTilt: 0, camLow: 0, burstT: 0, ghostT: 0, wasSprint: false, camRoll: 0, rush: 0, lvx: 0, lvz: 0, turn: 0, invuln: 0, coyote: 0, jumpBuf: 0, shotsFired: 0, shotsHit: 0, camDist: 4.3,
    });
    this.mags = WEAPONS.map((w) => w.mag); this.char.setGun(0);
    for (const s of this.flying) this.g.scene.remove(s.mesh); this.flying = [];
    this.char.dead = 0; this.char.spears.forEach((s) => (s.visible = true));
  }
  get W() { return WEAPONS[this.wi]; }
  get mag() { return this.mags[this.wi]; } set mag(v) { this.mags[this.wi] = v; }
  get magSize() { return Math.round(this.W.mag * this.magK); }
  get reloadTime() { return this.W.reload * this.reloadK; }
  /** Otib bo'lmaydigan harakat: dumalash, sirpanish yoki to'siqdan oshish */
  get act() { return this.rollT >= 0 || this.slideT >= 0 || !!this.vault; }
  get low() { return this.rollT >= 0 || this.slideT >= 0; }
  /** Zaxira shu qurolning nechta o'qiga yetadi */
  get spare() { return Math.floor(this.reserve / this.W.cost); }
  select(i) {
    if (i === this.wi || i < 0 || i >= this.owned || this.dead) return;
    this.wi = i; this.reloadT = -1; this.fireT = Math.max(this.fireT, 0.28); this.bloom = 0; this.char.setGun(i); this.g.audio.swap();
  }
  forward(out = V()) { const c = Math.cos(this.pitch); return out.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c); }
  center(out = V()) { return out.set(this.pos.x, this.pos.y + (this.low ? 0.6 : 0.95), this.pos.z); }

  hurt(dmg, from) {
    if (this.dead || this.invuln > 0) return false;
    this.hp -= dmg; this.hurtT = 1; this.char.hurt = 1; this.g.audio.hurt(); this.g.fx.addShake(0.12 + dmg * 0.012); this.g.ui.damage(from ? this.dirAngle(from) : null, dmg);
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.reloadT = -1; this.g.onPlayerDead(); }
    return true;
  }
  /** Kameraga nisbatan yo'nalish burchagi (0 = old, musbat = o'ng) */
  dirAngle(p) { return -wrapAngle(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw); }

  update(dt, inp) {
    const g = this.g, w = g.world, p = this.pos, v = this.vel;
    const sens = g.settings.sens * 0.0022 * (inp.aim ? 0.6 * Math.min(1, this.W.zoom / 48) : 1);
    if (inp.gx || inp.gy) { inp.dx -= inp.gx / sens; inp.dy -= inp.gy / sens; }        // giroskop
    if (!this.dead) {
      this.yaw = wrapAngle(this.yaw - inp.dx * sens); this.pitch = clamp(this.pitch - inp.dy * sens, -1.0, 1.05);
      const rec = this.recoilP * (1 - Math.exp(-9 * dt)); this.recoilP -= rec; this.pitch -= rec * 0.55;
      if (g.touch.on && g.settings.assist) this.#assist(dt, inp);
    }
    for (const k of ['fireT', 'combatT', 'rollCd', 'invuln', 'coyote', 'jumpBuf']) this[k] = Math.max(0, this[k] - dt);
    if (inp.weapon >= 0) this.select(inp.weapon); if (inp.cycle) this.select((this.wi + inp.cycle + this.owned) % this.owned);
    this.hurtT = damp(this.hurtT, 0, 4, dt); this.bloom = damp(this.bloom, 0, 7, dt);

    // Harakat
    const f = this.dead ? 0 : inp.fwd - inp.back, r = this.dead ? 0 : inp.right - inp.left;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    _d.set(sy * f - cy * r, 0, cy * f + sy * r); const moving = _d.lengthSq() > 0.01; if (moving) _d.normalize();
    const shooting = (inp.fire || inp.firePressed) && !this.dead; if (shooting || inp.aim) this.combatT = 1.1;
    this.aiming = inp.aim && !this.dead && !this.act;
    this.flipT = this.flipT >= 0 && this.flipT < 1 ? this.flipT + dt / 0.56 : -1;
    // Tez yugurishdan keskin to'xtash yoki orqaga burilish: tormozlanib sirg'alish
    const hv = Math.hypot(v.x, v.z), against = moving && (v.x * _d.x + v.z * _d.z) < -0.3 * hv;
    if (this.wasSprint && this.grounded && !this.act && hv > 6.2 && (!moving || against)) { this.skidT = 0.16; g.audio.skid(); }
    this.skidT = !this.grounded || this.act || (moving && !against && hv > 1) || shooting || inp.aim ? 0 : Math.max(0, this.skidT - dt);
    const sprint = inp.sprint && this.skidT <= 0 && moving && f > 0 && !inp.aim && !shooting && this.reloadT < 0;
    this.sprinting = sprint;
    if (sprint && !this.wasSprint && this.grounded && !this.act) { this.burstT = 0.32; this.char.squash(-2.2); g.audio.dash(); g.fx.burst(_a.set(p.x, p.y + 0.12, p.z), 12, 3.2, 'dust', { jit: 0.16, life: 0.5, size: 0.5, grav: -0.3 }); }
    this.wasSprint = sprint; if (sprint) this.combatT = 0;
    // Ketma-ket harakatlar tezlikni oshirib boradi
    this.flow = clamp(this.flow - dt * (sprint || this.act ? 0.22 : 1.6), 0, 1);

    if (inp.jumpPressed) this.jumpBuf = 0.14;
    if (!this.act && !this.dead && (this.jumpBuf > 0 || (sprint && this.grounded && hv > 5))) this.#startVault(moving ? _d : _a.set(sy, 0, cy), hv);
    if (inp.rollPressed && !this.dead && !this.act && this.rollCd <= 0 && sprint && this.grounded && hv > 5.5) {
      this.slideT = 0; this.rollCd = this.rollTime + 0.25; this.invuln = this.rollSafe; this.rollDir = _d.clone(); this.facing = Math.atan2(_d.x, _d.z); this.flow = Math.min(1, this.flow + 0.35); g.audio.dash(); g.audio.skid(); this.char.squash(-2.5);
    } else if (inp.rollPressed && !this.dead && !this.act && this.rollCd <= 0) {
      this.rollT = 0; this.rollCd = this.rollTime; this.invuln = this.rollSafe; g.audio.dash();
      this.rollDir = moving ? _d.clone() : V(sy, 0, cy); this.facing = Math.atan2(this.rollDir.x, this.rollDir.z);
      if (this.reloadT >= 0) this.reloadT = -1;
    }
    if (this.slideT >= 0) {
      this.slideT += dt / 0.86; const s = lerp(11, 6.4, smooth(this.slideT)); if (moving) { const a = dampAngle(Math.atan2(this.rollDir.x, this.rollDir.z), Math.atan2(_d.x, _d.z), 1.6, dt); this.rollDir.set(Math.sin(a), 0, Math.cos(a)); this.facing = a; }
      v.x = this.rollDir.x * s; v.z = this.rollDir.z * s;
      if (Math.random() < dt * 45) g.fx.burst(_a.set(p.x, p.y + 0.08, p.z).addScaledVector(this.rollDir, 0.4), 1, 1.8, 'dust', { jit: 0.2, life: 0.4, size: 0.32, grav: -0.3 });
      if (this.slideT >= 1 || this.dead || (this.slideT > 0.3 && (shooting || inp.aim || this.jumpBuf > 0))) this.slideT = -1;
    } else if (this.rollT >= 0) {
      this.rollT += dt / 0.52; const s = lerp(12, 5, this.rollT); v.x = this.rollDir.x * s; v.z = this.rollDir.z * s;
      if (this.rollT >= 1) this.rollT = -1;
    } else {
      const sp = this.dead ? 0 : this.aiming ? 2.7 : sprint ? 8.3 + this.flow * 1.1 : 4.7 * (inp.amp ?? 1), k = this.skidT > 0 ? 14 : this.grounded ? (moving ? 11 : 15) : 4, go = moving && this.skidT <= 0 ? 1 : 0;
      v.x = damp(v.x, _d.x * sp * go, k, dt); v.z = damp(v.z, _d.z * sp * go, k, dt);
    }
    if (this.jumpBuf > 0 && this.coyote > 0 && !this.dead && !this.act) { v.y = JUMP; this.grounded = false; this.coyote = this.jumpBuf = 0; g.audio.jump(); this.char.squash(4.2); g.fx.burst(p, 10, 2.8, 'dust', { jit: 0.16, life: 0.5, size: 0.45, grav: -0.2 }); if (sprint) { this.flipT = 0; g.audio.dash(); } }
    const px = p.x, pz = p.z;
    if (this.vault) this.#vaultStep(dt); else {
    v.y -= GRAV * dt; p.x += v.x * dt; p.z += v.z * dt; w.resolve(p, R, H);
    const oldY = p.y; p.y += v.y * dt;
    const gy = w.ground(p.x, p.z, R, Math.max(oldY, p.y));
    if (p.y <= gy + (this.grounded && v.y <= 0 ? 0.42 : 0) && v.y <= 0) {
      if (!this.grounded && v.y < -5) { g.audio.land(); this.char.squash(clamp(v.y * 0.42, -6, -2.4)); g.fx.addShake(0.08); if (v.y < -9) g.fx.ring(p.clone().setY(gy + 0.06), 1.7, 'haze', 0.35); g.fx.burst(p, 8, 2, 'dust', { jit: 0.16, life: 0.5, size: 0.4, grav: 0 }); }
      p.y = gy; v.y = 0; this.grounded = true; this.coyote = 0.1;
    } else this.grounded = false;
    }
    this.visY = this.grounded ? damp(this.visY, p.y, 18, dt) : damp(this.visY, p.y, 45, dt);
    const speed = Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 1e-4), V1 = this.vault;
    if (this.slideT > 0.12 && speed < 2.5) this.slideT = -1;        // devorga tiraldi

    // Yuz yo'nalishi
    const combat = this.combatT > 0 || this.reloadT >= 0, prev = this.facing;
    if (!this.act && !this.dead && this.skidT <= 0) {
      if (combat) this.facing = dampAngle(this.facing, this.yaw, 22, dt);
      else if (moving) this.facing = dampAngle(this.facing, Math.atan2(_d.x, _d.z), 11, dt);
    }
    this.turn = damp(this.turn, wrapAngle(this.facing - prev) / Math.max(dt, 1e-3) * 0.12, 8, dt);

    this.#weapon(dt, inp, shooting);
    this.#spears(dt, inp);

    // Animatsiya
    const iT = 1 / Math.max(dt, 1e-3), wx = clamp((v.x - this.lvx) * iT, -45, 45), wz = clamp((v.z - this.lvz) * iT, -45, 45); this.lvx = v.x; this.lvz = v.z;
    const root = this.char.root, sf = Math.sin(this.facing), cf = Math.cos(this.facing);
    root.position.set(p.x, this.visY, p.z); root.rotation.y = this.facing;
    this.char.update(dt, {
      mx: v.x * cf - v.z * sf, mz: v.x * sf + v.z * cf, speed: this.rollT >= 0 ? 0 : Math.min(speed, 10), grounded: this.grounded || !!V1, sprint: sprint && this.slideT < 0, act: this.#actPose(),
      aiming: (this.combatT > 0) && !this.act && !this.dead, pitch: this.combatT > 0 ? this.pitch : 0, reload: this.reloadT, roll: this.rollT, dead: this.dead,
      turn: combat ? 0 : clamp(wrapAngle(this.yaw - this.facing) * (moving ? 0.25 : 0.4), -0.6, 0.6), ax: wx * cf - wz * sf, az: wx * sf + wz * cf, vy: this.grounded ? 0 : v.y, skid: this.skidT > 0 ? 1 : 0, flip: this.flipT, weak: this.hp / this.maxHp < 0.3 && !this.dead ? 1 : 0,
    });
    // Soya izlari: dumalash, salto va yugurish boshlanishida
    this.burstT = Math.max(0, this.burstT - dt); this.rush = damp(this.rush, this.rollT >= 0 ? 1 : this.act ? 0.7 : this.burstT > 0 ? 0.75 : sprint ? 0.42 : 0, this.rollT >= 0 ? 24 : 7, dt);
    if (this.act || this.flipT >= 0 || this.burstT > 0) { if ((this.ghostT -= dt) <= 0) { this.ghostT = 0.085; this.ghosts.snap(this.rollT >= 0 ? 1 : this.act ? 0.3 : 0.6); } } else this.ghostT = 0;
    this.ghosts.update(dt);
    if (this.skidT > 0 && Math.random() < dt * 30) g.fx.burst(_a.set(p.x + v.x * 0.05, p.y + 0.08, p.z + v.z * 0.05), 1, 2.2, 'dust', { jit: 0.16, life: 0.4, size: 0.3, grav: -0.3 });
    // Oyoq yerga tekkan paytda ovoz va chang
    if (this.char.stepped && !this.act) { g.audio.step(sprint); this.stepKick = 1; if (sprint) g.fx.burst(_a.set(p.x, p.y + 0.08, p.z), 4, 1.3, 'dust', { jit: 0.16, life: 0.45, size: 0.3, grav: -0.4 }); }
    this.stepKick = damp(this.stepKick || 0, 0, 11, dt);
    const k = this.mag / this.magSize, rl = this.reloadT >= 0; this.char.display(rl ? Math.round(this.reloadT * 100) + '%' : String(this.mag), rl ? this.reloadT : k, rl ? '#ffc04a' : k <= 0.34 ? '#ff4a30' : '#7cc4ff');
    if (this.hp / this.maxHp < 0.3 && !this.dead && (this.lowT -= dt) <= 0) { this.lowT = 0.95; g.audio.heart(); }
  }

  #startVault(dir, hv) {
    const J = this.jumpBuf > 0, fast = this.sprinting, vt = findVault(this.g.world, this.pos, dir, fast ? 1.15 : 1.35, R, H); if (!vt || (!this.grounded && this.pos.y < this.g.world.ground(this.pos.x, this.pos.z, R, this.pos.y) - 0.1)) return;
    // Yugurib kelganda uch usul navbatlashadi, sekin kelganda qo'lga tayanib oshadi
    vt.kind = fast ? this.vaultN++ % 3 : 1; vt.speed = Math.max(6.6, hv); vt.T = clamp(vt.len / vt.speed, 0.46, 0.8); vt.t = 0; vt.side = V(dir.z, 0, -dir.x);
    this.vault = vt; this.jumpBuf = this.coyote = 0; this.flipT = -1; this.facing = Math.atan2(dir.x, dir.z); this.vel.y = 0; if (this.reloadT >= 0) this.reloadT = -1; if (J || fast) this.combatT = 0;
    this.flow = Math.min(1, this.flow + 0.35); this.char.squash(3); this.g.audio.jump();
  }
  #vaultStep(dt) {
    const v = this.vault, p = this.pos, g = this.g, was = v.t; v.t = Math.min(1, v.t + dt / v.T); const q = v.t;
    p.x = v.from.x + v.dir.x * v.len * q; p.z = v.from.z + v.dir.z * v.len * q;
    const peak = v.top - 0.42 - v.from.y, up = smooth(q / (v.a + 0.1)), dn = smooth((q - v.b + 0.14) / (1.12 - v.b));
    p.y = lerp(v.from.y + Math.max(0.2, peak) * up, v.end, dn); this.vel.set(v.dir.x * v.speed, 0, v.dir.z * v.speed); this.grounded = false;
    const m = (v.a + v.b) / 2; if (was < m && q >= m) { g.audio.land(); g.fx.burst(_a.set(p.x, v.top + 0.05, p.z), 6, 1.8, 'dust', { jit: 0.2, life: 0.45, size: 0.35, grav: -0.2 }); }
    if (q >= 1 || this.dead) { this.vault = null; p.y = Math.max(p.y, v.end); g.world.resolve(p, R, H); this.grounded = !this.dead; this.coyote = 0.1; g.audio.land(); this.char.squash(-3.4); this.stepKick = 1; g.fx.burst(p, 8, 2.2, 'dust', { jit: 0.16, life: 0.5, size: 0.4, grav: 0 }); }
  }
  /** Personajga hozirgi parkur pozasini beradi: vaqt to'siq o'rtasiga moslanadi, qo'llar aniq to'siq ustiga qo'yiladi */
  #actPose() {
    const v = this.vault, p = this.pos, A = this.actP || (this.actP = { hands: [V(), V()] });
    if (this.slideT >= 0) { const s = Math.sin(this.facing), c = Math.cos(this.facing); A.slide = true; A.t = Math.min(1, this.slideT); A.hold = smooth((A.t - 0.12) / 0.1) * (1 - smooth((A.t - 0.84) / 0.12)); A.hands[1].set(p.x + c * 0.44 - s * 0.3, this.visY, p.z - s * 0.44 - c * 0.3); return A; }
    if (!v) return null; const q = v.t, m = (v.a + v.b) / 2, lead = [0.34, 0, 0][v.kind], at = Math.min(v.near + 0.45, (v.near + v.far) / 2 + 0.2), d = v.len * q + lead - at;
    A.slide = false; A.kind = v.kind; A.t = q < m ? q / m * 0.42 : 0.42 + (q - m) / (1 - m) * 0.58; A.hold = smooth((0.75 - Math.abs(d)) / 0.4);
    const w = [0.2, 0.46, 0.46][v.kind]; for (const i of [0, 1]) A.hands[i].copy(v.from).addScaledVector(v.dir, at).addScaledVector(v.side, i ? w : -w).setY(v.top); return A;
  }
  /** Telefonda otish yoki nishonga olish paytida nishon yaqindagi robotga ohista tortiladi */
  #assist(dt, inp) {
    if (!inp.fire && !inp.aim) return; let best = null, bs = 1;
    for (const e of this.g.enemies) {
      if (e.dead || !e.sees) continue; const c = e.center(_a).sub(this.cam), h = Math.hypot(c.x, c.z), d = Math.hypot(h, c.y); if (d < 1.5 || d > 45) continue;
      const y = wrapAngle(Math.atan2(c.x, c.z) - this.yaw), p = Math.atan2(c.y, h) - this.pitch, s = Math.hypot(y, p) / (0.1 + 0.9 / d); if (s < bs) { bs = s; best = { y, p }; }
    }
    if (!best) return; const k = (1 - Math.exp(-(inp.aim ? 6 : 4) * dt)) * (1 - bs * 0.5);
    // O'yinchi nishondan uzoqqa surayotgan bo'lsa, qarshilik qilmaymiz
    if (inp.dx * -best.y >= -2 * Math.abs(best.y)) this.yaw = wrapAngle(this.yaw + best.y * k); this.pitch = clamp(this.pitch + best.p * k, -1.0, 1.05);
  }
  #weapon(dt, inp, shooting) {
    const g = this.g;
    if (this.reloadT >= 0) {
      this.reloadT += dt / this.reloadTime;
      if (this.reloadT >= 1) { const n = Math.max(0, Math.min(this.magSize - this.mag, this.spare)); this.mag += n; this.reserve -= n * this.W.cost; this.reloadT = -1; g.audio.ready(); g.ui.reloaded(); }
    } else if (!this.dead && !this.act && ((inp.reloadPressed && this.mag < this.magSize) || (this.mag === 0 && shooting)) && this.spare > 0) { this.reloadT = 0; g.audio.reload(); g.fx.debris(_a.set(this.pos.x, this.visY + 1, this.pos.z), 1, 2.5, 0.2); }
    if (shooting && this.fireT <= 0 && this.reloadT < 0 && !this.act) {
      if (this.mag <= 0) { this.fireT = 0.25; g.audio.dry(); const o = this.mags.findIndex((n, i) => i < this.owned && i !== this.wi && (n > 0 || this.reserve >= WEAPONS[i].cost)); if (o >= 0) this.select(o); return; }
      this.fireT += this.W.rate; this.mag--; this.#fire(); if (this.mag <= this.magSize * 0.34) g.audio.lowAmmo(1 - this.mag / (this.magSize * 0.34));
    }
  }
  #aimRay(spread) {
    const d = this.forward(_d); d.x += rand(-1, 1) * spread; d.y += rand(-1, 1) * spread; d.z += rand(-1, 1) * spread; d.normalize();
    // Kamera bilan o'yinchi orasidagi narsalarni hisobga olmaymiz
    const skip = Math.max(0, _a.set(this.pos.x, this.visY + 1.4, this.pos.z).sub(this.cam).dot(d));
    const o = _b.copy(this.cam).addScaledVector(d, skip), hit = this.g.trace(o, d, 90);
    return o.addScaledVector(d, hit ? hit.t : 90);
  }
  #fire() {
    const g = this.g, W = this.W, spr = (this.aiming ? W.ads : W.hip) + this.bloom * (this.aiming ? 0.008 : 0.024), one = W.pellets === 1;
    this.shotsFired++; this.char.update(0, { aiming: true, pitch: this.pitch }); this.char.root.updateMatrixWorld(true);
    const m = this.char.muzzle.getWorldPosition(V()), origin = _c.set(this.pos.x, this.visY + 1.25, this.pos.z), hurt = new Map();
    for (let i = 0; i < W.pellets; i++) {
      const dir = this.#aimRay(spr).clone().sub(origin).normalize(), seen = []; let end, hit;
      // Uzoq otar bir necha robotni teshib o'tadi
      do {
        hit = g.trace(origin, dir, 95, seen); end = origin.clone().addScaledVector(dir, hit ? hit.t : 90); if (!hit?.enemy) break;
        const fall = W.fall ? lerp(1, 0.3, clamp((hit.t - W.fall[0]) / (W.fall[1] - W.fall[0]), 0, 1)) : 1, h = hurt.get(hit.enemy) || { dmg: 0, crit: false, dir };
        h.dmg += W.dmg * this.dmgK * fall * (hit.crit ? this.critK : 1); h.crit ||= hit.crit; hurt.set(hit.enemy, h); seen.push(hit.enemy);
        g.fx.burst(end, one ? 7 : 3, 6, hit.crit ? 'red' : 'spark', { life: 0.25, size: 0.09, dir: dir.clone().negate(), spread: 0.8 });
      } while (seen.length < (W.pierce || 1));
      g.fx.tracer(m, end, W.id === 'sniper' ? 'blue' : null, W.id === 'sniper' ? 0.2 : 0.07);
      if (hit && !hit.enemy) {
        g.fx.burst(end, one ? 6 : 2, 5, 'spark', { life: 0.25, size: 0.07, dir: hit.normal, spread: 0.7 }); if (one || i % 3 === 0) { g.fx.burst(end, 2, 1, 'haze', { life: 0.6, size: 0.35, grav: -0.5 }); g.audio.impact(end); }
        if (hit.col?.barrel) g.damageBarrel(hit.col.barrel, W.dmg * this.dmgK); else g.fx.hole(end, hit.normal);
      }
    }
    g.fx.muzzle(m); g.audio[W.id === 'rifle' ? 'shot' : W.id](); this.char.kick(one && W.id === 'rifle' ? 1 : 2.2);
    this.bloom = Math.min(1, this.bloom + 0.16); const k = W.kick * (this.aiming ? 0.7 : 1); this.pitch = Math.min(1.05, this.pitch + k); this.recoilP += k; this.yaw += rand(-0.3, 0.3) * W.kick; g.fx.addShake(W.shake);
    if (!hurt.size) return; this.shotsHit++;
    const first = hurt.keys().next().value; for (const [e, h] of hurt) g.damageEnemy(e, h.dmg, h.crit, h.dir, W.push);
    if (this.chain && (this.charge += W.charge) >= 6) { this.charge = 0; g.chain(first, this.chain, 28 * this.dmgK); }
  }
  #spears(dt, inp) {
    const g = this.g;
    if (this.spears < this.spearMax) { this.spearCd += dt / this.spearTime; if (this.spearCd >= 1) { this.spearCd = 0; this.spears++; } } else this.spearCd = 0;
    this.char.spears.forEach((s, i) => (s.visible = i < this.spears));
    if (inp.spearPressed && !this.dead && this.spears > 0) {
      this.combatT = 1.1; const target = this.#aimRay(0).clone(); this.spears--;
      const o = V(this.pos.x, this.visY + 1.7, this.pos.z), mesh = this.char.spearProto.clone(); mesh.scale.setScalar(1.7); g.scene.add(mesh);
      const dir = target.sub(o), dist = dir.length(); dir.normalize(); const v = dir.multiplyScalar(36); v.y += Math.min(1.6, dist / 36 * 4);     // og'irlik kuchi kompensatsiyasi
      this.flying.push({ p: o, v, mesh, l: 3 }); g.audio.spear(); g.fx.addShake(0.08);
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const s = this.flying[i]; s.l -= dt; s.v.y -= 8 * dt; const len = s.v.length() * dt, d = _d.copy(s.v).normalize(), hit = g.trace(s.p, d, len + 0.2);
      s.p.addScaledVector(d, hit ? Math.max(0, hit.t - 0.1) : len); s.mesh.position.copy(s.p); s.mesh.quaternion.setFromUnitVectors(_a.set(0, 1, 0), d); g.fx.emit(s.p, _b.set(0, 0, 0), 0.3, 0.3, 'blue');
      if (hit || s.l <= 0) { g.scene.remove(s.mesh); this.flying.splice(i, 1); g.explode(s.p.clone(), 4.6, 120, 'player', 'blue'); }
    }
  }

  updateCamera(dt, camera) {
    const w = this.g.world; this.zoom = damp(this.zoom, this.aiming ? 1 : 0, 13, dt);
    const calm = this.g.settings.motion ? 1 : 0, d = this.forward(_d), z = this.zoom, side = lerp(0.62, 0.68, z), dist = lerp(4.3 + this.rush * 0.55 * calm, this.W.near || 2.1, z), up = lerp(1.78 - this.rush * 0.16, 1.62, z) - this.camLow * 0.72;
    // Sirpanishda kamera pastga tushib qiyshayadi, yonlab oshganda harakat tomonga og'adi
    const sl = this.slideT >= 0 && this.slideT < 0.8 ? 1 : 0; this.camLow = damp(this.camLow, sl || (this.vault ? -0.7 : 0), sl ? 9 : this.vault ? 7 : this.camLow < 0 ? 2.2 : 6, dt); this.camTilt = damp(this.camTilt, sl ? -0.17 : this.vault ? [0, 0.06, -0.06][this.vault.kind] : 0, sl ? 8 : 6, dt);
    const pivot = _a.set(this.pos.x, this.visY + up - (this.dead ? 0.9 : 0), this.pos.z), right = _b.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    let h = w.raycast(pivot, right, side, 0.2); pivot.addScaledVector(right, h ? Math.max(0, h.t - 0.02) : side);
    const back = _c.copy(d).negate(); h = w.raycast(pivot, back, dist, 0.2); const want = h ? Math.max(0.25, h.t - 0.02) : dist;
    this.camDist = want < this.camDist ? want : damp(this.camDist, want, 9, dt);
    this.cam.copy(pivot).addScaledVector(back, this.camDist); this.cam.y = Math.max(0.2, this.cam.y - (this.stepKick || 0) * (this.sprinting ? 0.035 : 0.01));
    camera.position.copy(this.cam); const s = this.g.fx.shake * calm; const t = performance.now() / 1000;
    camera.rotation.set(this.pitch + Math.sin(t * 47) * s * 0.035, this.yaw + Math.PI + Math.sin(t * 39 + 2) * s * 0.035, Math.sin(t * 31) * s * 0.03 + (this.camRoll + this.camTilt) * calm, 'YXZ');
    const lat = this.vel.x * -Math.cos(this.yaw) + this.vel.z * Math.sin(this.yaw); this.camRoll = damp(this.camRoll, clamp(-lat * 0.0032 - (this.sprinting ? clamp(this.turn, -1, 1) * 0.05 : 0), -0.05, 0.05) * (1 - z), 6, dt);
    const fov = lerp(64 + this.rush * 14 * calm, this.W.zoom, z); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 10, dt); camera.updateProjectionMatrix(); }
    this.char.root.visible = this.camDist > 0.95;
  }
}
