import * as THREE from 'three';
import { Character } from './character.js';
import { Ghosts } from './ghosts.js';
import { WEAPONS, STATS } from './weapons.js';
import { findVault, findClimb, kh } from './moves.js';
import { Cover, findCover } from './cover.js';
import { Bubble } from './shield.js';
import { V, clamp, damp, dampAngle, wrapAngle, rand, lerp, smooth } from './util.js';

const R = 0.42, H = 1.75, GRAV = 22, JUMP = 8.2, LEAP = 8.4;
const _d = V(), _a = V(), _b = V(), _c = V(), _y = [0];

export class Player {
  constructor(game) {
    this.g = game; this.char = new Character(); game.scene.add(this.char.root); this.ghosts = new Ghosts(game.scene, this.char.root, this.char.body);
    this.pos = V(); this.vel = V(); this.cam = V(0, 3, 16); this.aimPoint = V();
    this.bubble = new Bubble(game.scene);
    this.flying = [];     // uchayotgan nayzalar
    this.pose = { act: null, cov: null, grounded: true, pitch: 0, reload: -1, roll: -1, flip: -1, turn: 0, vy: 0 };
    this.reset();
  }
  reset() {
    this.pos.set(this.g.net.on ? [0, 1.6, -1.6, 3.2][this.g.net.slot] : 0, 0, 13); this.vel.set(0, 0, 0); this.dk = 0;
    Object.assign(this, {
      yaw: Math.PI, pitch: -0.05, facing: Math.PI, headT: 0, ...STATS, hp: STATS.maxHp, dead: false, grounded: true, visY: 0,
      wi: 0, owned: 1, charge: 0,
      reserve: 150, fireT: 0, combatT: 0, reloadT: -1, bloom: 0, recoilP: 0,
      rollT: -1, rollCd: 0, spears: 2, spearCd: 0, zoom: 0, hurtT: 0, lowT: 0, skidT: 0, flipT: -1, flipK: 0, slideT: -1, vault: null, vaultN: 0, flow: 0, camTilt: 0, camLow: 0, burstT: 0, ghostT: 0, wasSprint: false, camRoll: 0, rush: 0, lvx: 0, lvz: 0, turn: 0, invuln: 0, relCam: 0, coyote: 0, jumpBuf: 0, crouch: false, duck: 0, cover: null, near: null, up: false, nearT: 0, shoulder: 1, deadT: 0, shieldT: 0, shieldMax: 7, shotsFired: 0, shotsHit: 0, shotsCrit: 0, camDist: 4.3,
    });
    this.mags = WEAPONS.map((w) => w.mag); this.char.setGun(0);
    for (const s of this.flying) this.g.scene.remove(s.mesh); this.flying = [];
    this.char.revive(); this.bubble.k = 0; this.bubble.m.visible = false; this.char.spears.forEach((s) => (s.visible = true));
  }
  get W() { return WEAPONS[this.wi]; }
  get mag() { return this.mags[this.wi]; } set mag(v) { this.mags[this.wi] = v; }
  get magSize() { return Math.round(this.W.mag * this.magK); }
  get reloadTime() { return this.W.reload * this.reloadK; }
  /** Otib bo'lmaydigan harakat: dumalash, sirpanish, to'siqdan oshish yoki tirmashish */
  get act() { return this.rollT >= 0 || this.slideT >= 0 || !!this.vault; }
  /** Past holat: dumalash, sirpanish, o'tirish yoki past pana ortida */
  get low() { return this.rollT >= 0 || this.slideT >= 0 || this.duck > 0.5; }
  /** Pana ortidan chiqmaguncha otib bo'lmaydi */
  get hidden() { return !!this.cover && !this.cover.out; }
  get firing() { return this.g.inp.fire && !this.dead; }
  /** Zaxira shu qurolning nechta o'qiga yetadi */
  get spare() { return Math.floor(this.reserve / this.W.cost); }
  select(i) {
    if (i === this.wi || i < 0 || i >= this.owned || this.dead) return;
    this.wi = i; this.reloadT = -1; this.fireT = Math.max(this.fireT, 0.28); this.bloom = 0; this.char.setGun(i); this.g.audio.swap();
  }
  forward(out = V()) { const c = Math.cos(this.pitch); return out.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c); }
  /** Tinglovchi joyi: ovoz yo'nalishi shunga nisbatan hisoblanadi */
  get ear() { return this.g.watch?.pos || this.pos; }
  center(out = V()) { return out.set(this.pos.x, this.pos.y + (this.low ? 0.6 : 0.95), this.pos.z); }

  hurt(dmg, from) {
    if (this.dead || this.invuln > 0 || (this.g.duel && this.g.duel.phase !== 'fight')) return false;
    if (this.shieldT > 0) { this.bubble.hit(from, this.center(_c)); this.g.audio.shield(from); this.g.fx.addShake(0.05); return false; }
    if (this.g.camp?.ease < 1) dmg = Math.max(1, Math.round(dmg * this.g.camp.ease));
    this.hp -= dmg; this.hurtT = 1; this.char.hurt = 1; this.g.audio.hurt(from && _b.set(from.x - this.pos.x, 0, from.z - this.pos.z).normalize().multiplyScalar(1.5).add(this.pos).clone()); this.g.fx.addShake(0.12 + dmg * 0.012); this.g.ui.damage(from ? this.dirAngle(from) : null, dmg);
    if (this.hp <= 0) this.#die(from);
    return true;
  }
  /** Qalqon: bir necha soniya hech qanday zarar o'tmaydi */
  shieldOn() { this.shieldT = this.shieldMax; this.g.audio.shieldOn(); this.bubble.hit(null); this.char.squash(1.4); }
  /** O'lim: gavda zarba yo'nalishida yiqiladi */
  #die(from) {
    this.hp = 0; this.dead = true; this.reloadT = this.rollT = this.slideT = this.flipT = -1; this.vault = this.cover = null; this.crouch = false; this.deadT = 0;
    const d = from ? _a.set(this.pos.x - from.x, 0, this.pos.z - from.z) : _a.copy(this.vel).setY(0); if (d.lengthSq() < 0.01) d.set(-Math.sin(this.facing), 0, -Math.cos(this.facing)); d.normalize();
    const c = Math.cos(this.facing), s = Math.sin(this.facing); const dx = d.x * c - d.z * s, dz = d.x * s + d.z * c; this.char.die(dx, dz); this.vel.addScaledVector(d, 2.2); this.g.onPlayerDead(dx, dz);
  }
  /** Sheriklar rejimi: yiqilgan o'yinchi k ulush jon bilan qayta turadi */
  /** Level bo'limi boshidan davom etish: jon, o'q va nayza to'la, kuchaytirishlar qoladi */
  respawn(x, z, yaw) {
    const o = this.shotsFired, h = this.shotsHit; this.dead = false; this.pos.set(x, this.g.world.ground(x, z, R, 1), z); this.visY = this.pos.y; this.vel.set(0, 0, 0); this.vault = this.cover = null; this.char.revive(); this.char.setGun(this.wi);
    Object.assign(this, { yaw, facing: yaw, pitch: -0.05, hp: this.maxHp, invuln: 1.5, grounded: true, crouch: false, duck: 0, dk: 0, deadT: 0, rollT: -1, slideT: -1, flipT: -1, skidT: 0, flow: 0, rush: 0, reloadT: -1, shieldT: 0, spears: this.spearMax, spearCd: 0, combatT: 0, hurtT: 0, reserve: Math.max(this.reserve, 150), camDist: 4.3, shotsFired: o, shotsHit: h });
    this.mags = WEAPONS.map((w) => Math.round(w.mag * this.magK));
  }
  /** Boshqa joyga o'tkazish: jon va o'q o'zgarmaydi */
  warp(x, z) { this.vault = this.cover = null; this.rollT = this.slideT = this.flipT = -1; this.crouch = false; this.pos.set(x, this.g.world.ground(x, z, R, 1), z); this.visY = this.pos.y; this.vel.set(0, 0, 0); this.grounded = true; this.invuln = Math.max(this.invuln, 1); }
  revive(k) {
    if (!this.dead) return; this.dead = false; this.hp = Math.round(this.maxHp * k); this.invuln = 2; this.combatT = this.deadT = 0; this.mag = Math.max(this.mag, Math.min(this.magSize, this.W.cost > 1 ? 2 : 10)); this.char.revive(); this.char.setGun(this.wi); this.char.duck = 0.9; this.char.squash(2.4);
    this.g.audio.shieldOn(); this.g.ui.healed(Math.round(this.hp)); this.g.fx.burst(this.center(V()), 16, 3, 'green', { life: 0.5, size: 0.12, grav: -2 });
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
      if (g.touch.on && g.settings.assist && !this.hidden) this.#assist(dt, inp);
    }
    for (const k of ['fireT', 'combatT', 'rollCd', 'invuln', 'coyote', 'jumpBuf']) this[k] = Math.max(0, this[k] - dt);
    if (inp.weapon >= 0) this.select(inp.weapon); if (inp.cycle) this.select((this.wi + inp.cycle + this.owned) % this.owned);
    this.hurtT = damp(this.hurtT, 0, 4, dt); this.bloom = damp(this.bloom, 0, 7, dt);

    // Harakat
    const f = this.dead ? 0 : inp.fwd - inp.back, r = this.dead ? 0 : inp.right - inp.left;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    _d.set(sy * f - cy * r, 0, cy * f + sy * r); const moving = _d.lengthSq() > 0.01; if (moving) _d.normalize();
    this.#duckInput(dt, inp, moving, sy, cy); const cv = this.cover;
    if (cv) { if (inp.firePressed) cv.buf = cv.hold = 0.6; else if (inp.fire) cv.hold = Math.max(cv.hold, 0.45); }
    const shooting = (inp.fire || inp.firePressed || cv?.buf > 0) && !this.dead; if (cv ? cv.peek > 0.4 : shooting || inp.aim) this.combatT = cv ? 0.12 : 1.1; else if (cv) this.combatT = 0;
    this.aiming = inp.aim && !this.dead && !this.act && !(cv && cv.peek < 0.3);
    // Tez yugurishdan keskin to'xtash yoki orqaga burilish: tormozlanib sirg'alish
    const hv = Math.hypot(v.x, v.z), against = moving && (v.x * _d.x + v.z * _d.z) < -0.3 * hv;
    if (this.wasSprint && this.grounded && !this.act && hv > 6.2 && (!moving || against)) { this.skidT = 0.16; g.audio.skid(); }
    this.skidT = !this.grounded || this.act || (moving && !against && hv > 1) || shooting || inp.aim ? 0 : Math.max(0, this.skidT - dt);
    const sprint = inp.sprint && !cv && this.skidT <= 0 && moving && f > 0 && !inp.aim && !shooting && this.reloadT < 0;
    this.sprinting = sprint;
    if (sprint && !this.wasSprint && this.grounded && !this.act) { this.burstT = 0.32; this.char.squash(-2.2); g.audio.dash(); g.fx.burst(_a.set(p.x, p.y + 0.12, p.z), 12, 3.2, 'dust', { jit: 0.16, life: 0.5, size: 0.5, grav: -0.3 }); }
    this.wasSprint = sprint; if (sprint) { this.combatT = 0; this.crouch = false; }
    // Ketma-ket harakatlar tezlikni oshirib boradi
    this.flow = clamp(this.flow - dt * (sprint || this.act ? 0.22 : 1.6), 0, 1);

    if (inp.jumpPressed) this.jumpBuf = 0.14;
    if (this.cover && (inp.jumpPressed || inp.rollPressed)) {        // past to'siqdan oshib chiqish yoki dumalab ochiqqa chiqish
      const n = this.cover.n; if (inp.jumpPressed) { _b.copy(n).negate(); if (this.cover.low) this.#startVault(_b, 0); else this.#startClimb(_b, 1.1); } else if (inp.rollPressed && (!moving || _d.dot(n) < -0.3)) { _d.copy(n); this.rollOut = true; } this.cover = null;
    }
    if (!this.act && !this.dead && (this.jumpBuf > 0 || (sprint && this.grounded && hv > 5))) this.#startVault(moving ? _d : _a.set(sy, 0, cy), hv);
    // Baland devor: sakrash bosilsa tirmashadi, havoda devorga qarab uchsa chetidan ushlab oladi
    if (!this.act && !this.dead) { if (this.jumpBuf > 0) this.#startClimb(moving ? _d : _a.set(sy, 0, cy), sprint ? 1.4 : 1.05); else if (!this.grounded && this.coyote <= 0 && moving && v.y < 5.5) this.#startClimb(_d, 0.72); }
    if (inp.rollPressed && !this.dead && !this.act && this.rollCd <= 0 && sprint && this.grounded && hv > 5.5) {
      this.slideT = 0; this.rollCd = this.rollTime + 0.25; this.invuln = this.rollSafe; this.rollDir = _d.clone(); this.facing = Math.atan2(_d.x, _d.z); this.flow = Math.min(1, this.flow + 0.35); g.audio.dash(); g.audio.skid(); this.char.squash(-2.5);
    } else if (inp.rollPressed && !this.dead && !this.act && this.rollCd <= 0) {
      this.rollT = 0; this.rollCd = this.rollTime; this.invuln = this.rollSafe; g.audio.dash();
      this.rollDir = moving || this.rollOut ? _d.clone() : V(sy, 0, cy); this.rollOut = false; this.facing = Math.atan2(this.rollDir.x, this.rollDir.z);
      if (this.reloadT >= 0) this.reloadT = -1;
    }
    if (this.cover) this.#coverMove(dt, inp, moving); else if (this.slideT >= 0) {
      this.slideT += dt / 0.86; const s = lerp(11, 6.4, smooth(this.slideT)); if (moving) { const a = dampAngle(Math.atan2(this.rollDir.x, this.rollDir.z), Math.atan2(_d.x, _d.z), 1.6, dt); this.rollDir.set(Math.sin(a), 0, Math.cos(a)); this.facing = a; }
      v.x = this.rollDir.x * s; v.z = this.rollDir.z * s;
      if (Math.random() < dt * 45) g.fx.burst(_a.set(p.x, p.y + 0.08, p.z).addScaledVector(this.rollDir, 0.4), 1, 1.8, 'dust', { jit: 0.2, life: 0.4, size: 0.32, grav: -0.3 });
      if (this.slideT >= 1 || this.dead || (this.slideT > 0.3 && (shooting || inp.aim || this.jumpBuf > 0))) this.slideT = -1;
    } else if (this.rollT >= 0) {
      this.rollT += dt / 0.52; const s = lerp(12, 5, this.rollT); v.x = this.rollDir.x * s; v.z = this.rollDir.z * s;
      if (this.rollT >= 1) this.rollT = -1;
    } else {
      const sp = this.dead ? 0 : this.crouch ? (this.aiming ? 1.8 : 2.6 * (inp.amp ?? 1)) : this.aiming ? 2.7 : sprint ? 8.3 + this.flow * 1.1 + (this.flipT >= 0 ? 1.2 : 0) : 4.7 * (inp.amp ?? 1), k = this.skidT > 0 ? 14 : this.grounded ? (moving ? 11 : 15) : 4, go = moving && this.skidT <= 0 ? 1 : 0;
      v.x = damp(v.x, _d.x * sp * go, k, dt); v.z = damp(v.z, _d.z * sp * go, k, dt);
    }
    if (this.jumpBuf > 0 && this.coyote > 0 && !this.dead && !this.act) { v.y = JUMP; this.crouch = false; this.grounded = false; this.coyote = this.jumpBuf = 0; g.audio.jump(); this.char.squash(4.2); g.fx.burst(p, 10, 2.8, 'dust', { jit: 0.16, life: 0.5, size: 0.45, grav: -0.2 }); if (sprint) this.#leap(hv); }
    const px = p.x, pz = p.z;
    if (this.vault?.climb) this.#climbStep(dt, moving); else if (this.vault) this.#vaultStep(dt); else {
    v.y -= (this.flipT < 0 ? GRAV : Math.abs(v.y) < 2.2 ? 16.5 : v.y > 0 ? 23 : 26) * dt; p.x += v.x * dt; p.z += v.z * dt; w.resolve(p, R, H); const hd = w.hold; if (hd && p.z < hd[0]) { p.z = hd[0]; v.z = Math.max(0, v.z); } else if (hd && p.z > hd[1]) { p.z = hd[1]; v.z = Math.min(0, v.z); }
    const oldY = p.y; p.y += v.y * dt; if (v.y > 0) { const c = w.ceil(p.x, p.z, R, oldY + H); if (p.y + H > c) { p.y = c - H; v.y = 0; } }
    const gy = w.ground(p.x, p.z, R, Math.max(oldY, p.y));
    if (p.y <= gy + (this.grounded && v.y <= 0 ? 0.42 : 0) && v.y <= 0) {
      if (!this.grounded && v.y < -5) { g.audio.land(); this.char.squash(clamp(v.y * 0.42, -6, -2.4)); g.fx.addShake(0.08); if (v.y < -9) g.fx.ring(p.clone().setY(gy + 0.06), 1.7, 'haze', 0.35); g.fx.burst(p, 8, 2, 'dust', { jit: 0.16, life: 0.5, size: 0.4, grav: 0 }); }
      p.y = gy; v.y = 0; this.grounded = true; this.coyote = 0.1;
    } else this.grounded = false;
    }
    if (this.flipT >= 0) {        // poza parvozga bog'langan: tepada sekinlashadi, tushishda yerga tayyorlanadi
      if (this.grounded || this.vault || this.dead) { if (this.grounded && !this.dead && !this.vault) { this.flow = Math.min(1, this.flow + 0.3); this.camLow = Math.max(this.camLow, 0.42); this.stepKick = 1; g.fx.burst(_a.set(p.x, p.y + 0.08, p.z), 8, 3, 'dust', { jit: 0.2, life: 0.45, size: 0.4, grav: -0.2 }); } this.flipT = -1; }
      else this.flipT = Math.max(this.flipT, v.y > 0 ? 0.5 - (0.5 * v.y) / LEAP : Math.min(1, 0.5 - (0.5 * v.y) / LEAP));
    }
    this.visY = this.grounded ? damp(this.visY, p.y, 18, dt) : damp(this.visY, p.y, 45, dt);
    const speed = Math.hypot(p.x - px, p.z - pz) / Math.max(dt, 1e-4), V1 = this.vault;
    if (this.slideT > 0.12 && speed < 2.5) this.slideT = -1;        // devorga tiraldi

    // Yuz yo'nalishi
    const combat = this.combatT > 0 || this.reloadT >= 0, prev = this.facing;
    if (!this.act && !this.dead && this.skidT <= 0) {
      if (this.cover) this.facing = dampAngle(this.facing, this.cover.facing(this.yaw), 30, dt);
      else if (combat) this.facing = dampAngle(this.facing, this.yaw, 22, dt);
      else if (moving) this.facing = dampAngle(this.facing, Math.atan2(_d.x, _d.z), 11, dt);
    }
    this.turn = damp(this.turn, wrapAngle(this.facing - prev) / Math.max(dt, 1e-3) * 0.12, 8, dt);

    this.#weapon(dt, inp, shooting);
    this.#spears(dt, inp);

    if (this.dead) { this.deadT += dt; const c = this.char; if (c.thud) { g.audio.fall(c.thud); g.fx.addShake(c.thud * 0.14); if (c.thud > 0.7) g.fx.burst(_a.set(p.x, p.y + 0.1, p.z), 12, 2.4, 'dust', { jit: 0.4, life: 0.7, size: 0.45, grav: -0.2 }); c.thud = 0; } }
    // Animatsiya
    this.duck = damp(this.duck, this.cover ? (this.cover.low ? 1 - smooth(this.cover.peek * 1.3) : 0) : this.crouch && !this.act && this.grounded ? 1 : 0, 13, dt);
    const iT = 1 / Math.max(dt, 1e-3), wx = clamp((v.x - this.lvx) * iT, -45, 45), wz = clamp((v.z - this.lvz) * iT, -45, 45); this.lvx = v.x; this.lvz = v.z;
    const root = this.char.root, sf = Math.sin(this.facing), cf = Math.cos(this.facing);
    root.position.set(p.x, this.visY, p.z); root.rotation.y = this.facing;
    this.char.update(dt, this.pose = {
      mx: v.x * cf - v.z * sf, mz: v.x * sf + v.z * cf, speed: this.rollT >= 0 ? 0 : Math.min(speed, 10), grounded: this.grounded || !!V1, sprint: sprint && this.slideT < 0, act: this.#actPose(),
      aiming: (this.combatT > 0) && !this.act && !this.dead, pitch: this.combatT > 0 ? this.pitch : 0, reload: this.reloadT, roll: this.rollT, dead: this.dead,
      duck: this.duck, cov: this.cover ? this.#covPose() : null,
      turn: this.#gaze(dt, combat, moving), ax: wx * cf - wz * sf, az: wx * sf + wz * cf, vy: this.grounded ? 0 : v.y, skid: this.skidT > 0 ? 1 : 0, flip: this.flipT, flipK: this.flipK, weak: this.hp / this.maxHp < 0.3 && !this.dead ? 1 : 0,
    });
    if (this.shieldT > 0 && (this.shieldT -= dt) <= 0) { this.shieldT = 0; g.audio.shieldOff(); }
    this.bubble.update(dt, this.dead ? 0 : this.shieldT, p.x, this.visY, p.z, this.low);
    // Soya izlari: dumalash, sakrash va yugurish boshlanishida
    this.burstT = Math.max(0, this.burstT - dt); this.rush = damp(this.rush, this.rollT >= 0 ? 1 : V1?.climb ? 0 : this.act ? 0.7 : this.flipT >= 0 ? 0.85 : this.burstT > 0 ? 0.75 : sprint ? 0.42 : 0, this.rollT >= 0 ? 24 : 7, dt);
    if ((this.act && !V1?.climb) || this.flipT >= 0 || this.burstT > 0) { if ((this.ghostT -= dt) <= 0) { this.ghostT = 0.085; this.ghosts.snap(this.rollT >= 0 ? 1 : this.act || this.flipT >= 0 ? 0.3 : 0.6); } } else this.ghostT = 0;
    this.ghosts.update(dt);
    if (this.skidT > 0 && Math.random() < dt * 30) g.fx.burst(_a.set(p.x + v.x * 0.05, p.y + 0.08, p.z + v.z * 0.05), 1, 2.2, 'dust', { jit: 0.16, life: 0.4, size: 0.3, grav: -0.3 });
    // Oyoq yerga tekkan paytda ovoz va chang
    if (this.char.stepped && !this.act) { g.audio.step(sprint); this.stepKick = 1; if (sprint) g.fx.burst(_a.set(p.x, p.y + 0.08, p.z), 4, 1.3, 'dust', { jit: 0.16, life: 0.45, size: 0.3, grav: -0.4 }); }
    this.stepKick = damp(this.stepKick || 0, 0, 11, dt);
    const k = this.mag / this.magSize, rl = this.reloadT >= 0; this.char.display(rl ? Math.round(this.reloadT * 100) + '%' : String(this.mag), rl ? this.reloadT : k, rl ? '#ffc04a' : k <= 0.34 ? '#ff4a30' : '#7cc4ff');
    if (this.hp / this.maxHp < 0.3 && !this.dead && (this.lowT -= dt) <= 0) { this.lowT = 0.95; g.audio.heart(); }
  }

  /** Yugurib sakrash: oldinga kuchli depsinish. Ketma-ket harakatda (oshib o'tish, sirpanish, sakrash) burama bilan almashadi */
  #leap(hv) {
    const g = this.g, p = this.pos, s = Math.max(hv, 9.6 + this.flow); this.flipK = this.flow > 0.12 && !this.flipK ? 1 : 0; this.flipT = 0; this.vel.y = LEAP; this.vel.x = _d.x * s; this.vel.z = _d.z * s; g.audio.dash();
    for (let i = 0; i < 5; i++) g.fx.emit(_a.set(p.x, p.y + 0.12, p.z), _b.set(-_d.x * (1 + i * 0.7) + (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.6, -_d.z * (1 + i * 0.7) + (Math.random() - 0.5) * 1.4), 0.45, 0.4, 'dust');
  }
  #startVault(dir, hv) {
    const J = this.jumpBuf > 0, fast = this.sprinting, vt = findVault(this.g.world, this.pos, dir, fast ? 1.15 : 1.35, R, H); if (!vt || (!this.grounded && this.pos.y < this.g.world.ground(this.pos.x, this.pos.z, R, this.pos.y) - 0.1)) return;
    // Yugurib kelganda uch usul navbatlashadi, sekin kelganda qo'lga tayanib oshadi
    vt.kind = fast ? this.vaultN++ % 3 : 1; vt.speed = Math.max(6.6, hv); vt.T = clamp(vt.len / vt.speed, 0.46, 0.8); vt.t = 0; vt.side = V(dir.z, 0, -dir.x);
    this.vault = vt; this.jumpBuf = this.coyote = 0; this.flipT = -1; this.facing = Math.atan2(dir.x, dir.z); this.vel.y = 0; if (this.reloadT >= 0) this.reloadT = -1; if (J || fast) this.combatT = 0;
    this.flow = Math.min(1, this.flow + 0.35); this.char.squash(3); this.g.audio.jump();
  }
  #startClimb(dir, reach) {
    const air = !this.grounded && this.coyote <= 0, c = findClimb(this.g.world, this.pos, dir, reach, R, H, air); if (!c) return;
    const y = this.pos.y, h = c.top - y, at = (k) => Math.max(y, c.top - k); c.T = (0.6 + 0.16 * h) * (this.sprinting ? 0.85 : 1); c.t = air ? 0.2 : 0; c.side = V(c.dir.z, 0, -c.dir.x);
    // Balandlik: osilish -> devorga tepinib ko'tarilish -> tizza bilan tepaga chiqish
    c.Y = [[0, y], [0.08, y], [0.24, at(1.72)], [0.36, at(1.5)], [0.6, at(0.55)], [0.8, c.top - 0.06], [1, c.top]]; if (air) c.Y = [[0.2, y], [0.34, at(1.5)], [0.6, at(0.55)], [0.8, c.top - 0.06], [1, c.top]];
    this.vault = c; this.jumpBuf = this.coyote = this.combatT = 0; this.flipT = this.reloadT = -1; this.cover = null; this.crouch = this.grounded = false; this.facing = Math.atan2(c.dir.x, c.dir.z); this.vel.set(0, 0, 0); this.char.squash(air ? -2 : 3.6); if (!air) this.g.audio.jump();
  }
  #climbStep(dt, moving) {
    const v = this.vault, p = this.pos, g = this.g, was = v.t, q = (v.t = Math.min(1, v.t + dt / v.T)), on = (k) => was < k && q >= k;
    if (v.seam && q >= 0.56) {        // tirqishdan ushlab turib yana sakraydi: yuqorigi konteyner chetigacha
      const y = p.y, top = v.seam.y; v.low = v.edge; v.edge = v.seam; v.seam = null; v.top = top; v.from.copy(p); v.wait = 0.13; v.t = 0.16; v.T = 0.6 + 0.16 * (top - y); v.Y = [[0.16, y], [0.3, top - 1.72], [0.4, top - 1.45], [0.6, top - 0.55], [0.8, top - 0.06], [1, top]]; this.char.squash(-1.6); return;
    }
    if (v.wait > 0) { v.wait -= dt; v.t = 0.16; if (v.wait <= 0) { g.audio.jump(); this.char.squash(3); } return; }
    const a = smooth((q - (v.Y[0][0])) / 0.2), b = smooth((q - 0.56) / 0.36); p.x = lerp(lerp(v.from.x, v.wall.x, a), v.to.x, b); p.z = lerp(lerp(v.from.z, v.wall.z, a), v.to.z, b); p.y = Math.max(v.Y[0][1], kh(q, v.Y, _y)[0]); this.vel.set(0, 0, 0); this.grounded = false;
    if (on(0.23)) { g.audio.cover(); this.char.squash(-1.8); g.fx.burst(v.edge, 6, 1.6, 'dust', { jit: 0.3, life: 0.4, size: 0.3, grav: -0.2 }); }
    if (on(0.38) || on(0.54)) { g.audio.step(false); g.fx.burst(_a.copy(p).addScaledVector(v.dir, 0.38).setY(p.y + 0.25), 3, 1.2, 'dust', { jit: 0.1, life: 0.35, size: 0.26, grav: 0.4 }); }
    if (q >= 1) { this.vault = null; p.y = v.top; this.grounded = true; this.coyote = 0.1; if (moving) this.vel.set(_d.x * 3, 0, _d.z * 3); this.flow = Math.min(1, this.flow + 0.2); g.audio.land(); this.char.squash(-2); this.stepKick = 1; g.fx.burst(p, 6, 1.8, 'dust', { jit: 0.16, life: 0.45, size: 0.34, grav: 0 }); }
  }
  #vaultStep(dt) {
    const v = this.vault, p = this.pos, g = this.g, was = v.t; v.t = Math.min(1, v.t + dt / v.T); const q = v.t;
    p.x = v.from.x + v.dir.x * v.len * q; p.z = v.from.z + v.dir.z * v.len * q;
    const peak = v.top - 0.42 - v.from.y, up = smooth(q / (v.a + 0.1)), dn = smooth((q - v.b + 0.14) / (1.12 - v.b));
    p.y = lerp(v.from.y + Math.max(0.2, peak) * up, v.end, dn); this.vel.set(v.dir.x * v.speed, 0, v.dir.z * v.speed); this.grounded = false;
    const m = (v.a + v.b) / 2; if (was < m && q >= m) { g.audio.land(); g.fx.burst(_a.set(p.x, v.top + 0.05, p.z), 6, 1.8, 'dust', { jit: 0.2, life: 0.45, size: 0.35, grav: -0.2 }); }
    if (q >= 1 || this.dead) { this.vault = null; p.y = Math.max(p.y, v.end); g.world.resolve(p, R, H); this.grounded = !this.dead; this.coyote = 0.1; g.audio.land(); this.char.squash(-3.4); this.stepKick = 1; g.fx.burst(p, 8, 2.2, 'dust', { jit: 0.16, life: 0.5, size: 0.4, grav: 0 }); }
  }
  /** Ctrl yoki telefondagi tugma: panaga berkinish, pana bo'lmasa o'tirish */
  #duckInput(dt, inp, moving, sy, cy) {
    const g = this.g, w = g.world, ok = this.grounded && !this.act && !this.dead;
    if ((this.nearT -= dt) <= 0) { this.nearT = 0.12; this.near = ok && !this.cover ? findCover(w, this.pos, R, H, sy, cy) : null; const n = this.cover?.n; this.up = ok && !this.crouch && !!findClimb(w, this.pos, n ? _b.copy(n).negate() : _b.set(sy, 0, cy), 1.05, R, H); }
    if (!inp.coverPressed || !ok) return;
    if (this.cover) { this.cover = null; this.crouch = false; return; }
    const f = this.crouch ? null : findCover(w, this.pos, R, H, sy, cy, this.sprinting ? 1.3 : 0.8);
    if (f) { this.cover = new Cover(w, f, R, H); this.near = null; this.flow = 0; g.audio.cover(); this.char.squash(-1.6); g.fx.burst(_a.set(this.pos.x, this.pos.y + 0.1, this.pos.z), 5, 1.6, 'dust', { jit: 0.2, life: 0.4, size: 0.32, grav: -0.2 }); }
    else { this.crouch = !this.crouch; g.audio.crouch(this.crouch); }
  }
  /** Pana ortidagi harakat. Devordan uzoqqa yurilsa yoki devor yo'qolsa, panadan chiqadi */
  #coverMove(dt, inp, moving) {
    const c = this.cover, v = this.vel, out = moving ? _d.x * c.n.x + _d.z * c.n.z : 0, lat = moving ? _d.x * c.t.x + _d.z * c.t.z : 0; c.awayT = out > 0.7 ? c.awayT + dt : 0;
    const want = (inp.aim || c.hold > 0) && this.reloadT < 0, y = this.pos.y;
    if (this.dead || !this.grounded || c.awayT > 0.2 || !c.step(dt, want, Math.abs(lat) > 0.3 ? lat : 0, this.yaw, y, want)) { this.cover = null; return; }
    c.spot(_c); const dx = _c.x - this.pos.x, dz = _c.z - this.pos.z, l = Math.hypot(dx, dz), s = Math.min(l / Math.max(dt, 1e-3), 8.5); c.off = l > 0.5 && c.age > 0.5 ? c.off + dt : 0; if (c.off > 0.4) { this.cover = null; return; }
    v.x = l > 1e-4 ? (dx / l) * s : 0; v.z = l > 1e-4 ? (dz / l) * s : 0;
  }
  #covPose() { const c = this.cover, A = this.covP || (this.covP = {}); A.low = c.low; A.side = c.mode ? c.side : c.look; A.still = c.still > 0.12 && c.age > 0.2; A.hug = 1 - c.peek; return A; }
  /** Personajga hozirgi parkur pozasini beradi: vaqt to'siq o'rtasiga moslanadi, qo'llar aniq to'siq ustiga qo'yiladi */
  #actPose() {
    const v = this.vault, p = this.pos, A = this.actP || (this.actP = { hands: [V(), V()] });
    if (this.slideT >= 0) { const s = Math.sin(this.facing), c = Math.cos(this.facing); A.slide = true; A.t = Math.min(1, this.slideT); A.hold = smooth((A.t - 0.12) / 0.1) * (1 - smooth((A.t - 0.84) / 0.12)); A.hands[1].set(p.x + c * 0.44 - s * 0.3, this.visY, p.z - s * 0.44 - c * 0.3); return A; }
    if (v?.climb) { const q = v.t, k = v.low ? smooth((q - 0.16) / 0.12) : 1; A.slide = false; A.kind = 3; A.t = v.wait > 0 ? 0.16 + v.wait / 0.13 * 0.4 : q; A.hold = (v.low ? 1 : smooth((q - 0.12) / 0.11)) * (1 - smooth((q - 0.72) / 0.14)); for (const i of [0, 1]) A.hands[i].copy(v.edge).addScaledVector(v.side, i ? 0.27 : -0.27).setY(v.low ? lerp(v.low.y, v.edge.y, k) : v.edge.y); return A; }
    if (!v) return null; const q = v.t, m = (v.a + v.b) / 2, lead = [0.34, 0, 0][v.kind], at = Math.min(v.near + 0.45, (v.near + v.far) / 2 + 0.2), d = v.len * q + lead - at;
    A.slide = false; A.kind = v.kind; A.t = q < m ? q / m * 0.42 : 0.42 + (q - m) / (1 - m) * 0.58; A.hold = smooth((0.75 - Math.abs(d)) / 0.4);
    const w = [0.2, 0.46, 0.46][v.kind]; for (const i of [0, 1]) A.hands[i].copy(v.from).addScaledVector(v.dir, at).addScaledVector(v.side, i ? w : -w).setY(v.top); return A;
  }
  /** Telefonda otish yoki nishonga olish paytida nishon yaqindagi robotga ohista tortiladi */
  #assist(dt, inp) {
    if (!inp.fire && !inp.aim) return; let best = null, bs = 1;
    for (const e of this.g.foes) {
      if (e.dead || !(e.vis ?? e.sees)) continue; const c = e.center(_a).sub(this.cam), h = Math.hypot(c.x, c.z), d = Math.hypot(h, c.y); if (d < 1.5 || d > 45) continue;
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
      const was = this.rlWas || 0; this.rlWas = this.reloadT; if (was < 0.17 && this.reloadT >= 0.17) g.fx.debris(this.char.mag.getWorldPosition(_a), 1, 1.6, 0.1); if (was < 0.56 && this.reloadT >= 0.56) this.char.squash(-0.9);
      if (this.reloadT >= 1) { const n = Math.max(0, Math.min(this.magSize - this.mag, this.spare)); this.mag += n; this.reserve -= n * this.W.cost; this.reloadT = -1; g.audio.ready(); g.ui.reloaded(); }
    } else if (!this.dead && !this.act && ((inp.reloadPressed && this.mag < this.magSize) || (this.mag === 0 && shooting)) && this.spare > 0) { this.reloadT = this.rlWas = 0; g.audio.reload(this.reloadTime); }
    if (shooting && this.fireT <= 0 && this.reloadT < 0 && !this.act && !this.hidden) {
      if (this.cover) this.cover.buf = 0;
      if (this.mag <= 0) { this.fireT = 0.25; g.audio.dry(); const o = this.mags.findIndex((n, i) => i < this.owned && i !== this.wi && (n > 0 || this.reserve >= WEAPONS[i].cost)); if (o >= 0) this.select(o); return; }
      this.fireT += this.W.rate; this.mag--; this.#fire(); if (this.mag <= this.magSize * 0.34) g.audio.lowAmmo(1 - this.mag / (this.magSize * 0.34));
    }
  }
  /** Sochilish ulushi: o'tirganda 0,45, pana ortidan 0,6, tik turganda 1 */
  get steady() { return this.cover ? 0.6 : this.crouch && this.grounded ? 0.45 : 1; }
  /** O'q chiqadigan balandlik. O'tirgan paytda oldidagi past to'siq xalaqit bersa, qurol uning ustiga ko'tariladi */
  #gunY() {
    if (this.cover) return this.cover.low && this.cover.mode === 'over' ? Math.max(1.25, this.cover.top + 0.22) : 1.25; if (this.duck < 0.5) return 1.25;
    const d = this.forward(_b).setY(0).normalize(); return this.g.world.raycast(_a.set(this.pos.x, this.pos.y + 0.88, this.pos.z), d, 1.4) ? 1.3 : 0.88;
  }
  #aimRay(spread) {
    const d = this.forward(_d); d.x += rand(-1, 1) * spread; d.y += rand(-1, 1) * spread; d.z += rand(-1, 1) * spread; d.normalize();
    // Kamera bilan o'yinchi orasidagi narsalarni hisobga olmaymiz
    const skip = Math.max(0, _a.set(this.pos.x, this.visY + 1.4, this.pos.z).sub(this.cam).dot(d));
    const o = _b.copy(this.cam).addScaledVector(d, skip), hit = this.g.trace(o, d, 90);
    return o.addScaledVector(d, hit ? hit.t : 90);
  }
  #fire() {
    // O'tirganda yoki pana ortidan otganda qo'l qimirlamaydi: o'q kamroq sochiladi, turtki ham kamayadi
    const g = this.g, W = this.W, firm = this.steady, spr = ((this.aiming ? W.ads : W.hip) + this.bloom * (this.aiming ? 0.008 : 0.024)) * firm, one = W.pellets === 1;
    this.shotsFired++; this.char.update(0, { aiming: true, pitch: this.pitch }); this.char.root.updateMatrixWorld(true);
    const m = this.char.muzzle.getWorldPosition(V()), origin = _c.set(this.pos.x, this.visY + this.#gunY(), this.pos.z), hurt = new Map(), ends = [];
    for (let i = 0; i < W.pellets; i++) {
      const dir = this.#aimRay(spr).clone().sub(origin).normalize(), seen = []; let end, hit;
      // Uzoq otar bir necha robotni teshib o'tadi
      do {
        hit = g.trace(origin, dir, 95, seen); end = origin.clone().addScaledVector(dir, hit ? hit.t : 90); if (!hit?.enemy) break; if (hit.block) { if (!i || !one) g.fx.burst(end, one ? 8 : 3, 6, 'spark', { life: 0.3, size: 0.08, dir: dir.clone().negate(), spread: 0.9 }); hit.enemy.clang(); if (!i) { g.audio.clang(end); g.blocked(hit.enemy); } break; }
        const fall = W.fall ? lerp(1, 0.3, clamp((hit.t - W.fall[0]) / (W.fall[1] - W.fall[0]), 0, 1)) : 1, h = hurt.get(hit.enemy) || { dmg: 0, crit: false, dir };
        h.dmg += W.dmg * this.dmgK * fall * (hit.crit ? this.critK : 1); h.crit ||= hit.crit; hurt.set(hit.enemy, h); seen.push(hit.enemy);
        g.fx.burst(end, one ? 7 : 3, 6, hit.crit ? 'red' : 'spark', { life: 0.25, size: 0.09, dir: dir.clone().negate(), spread: 0.8 });
      } while (seen.length < (W.pierce || 1));
      g.fx.tracer(m, end, W.id === 'sniper' ? 'blue' : null, W.id === 'sniper' ? 0.2 : 0.07); if (i % 3 === 0) ends.push(end.x, end.y, end.z);
      if (hit && !hit.enemy) {
        g.fx.burst(end, one ? 6 : 2, 5, 'spark', { life: 0.25, size: 0.07, dir: hit.normal, spread: 0.7 }); if (one || i % 3 === 0) { g.fx.burst(end, 2, 1, 'haze', { life: 0.6, size: 0.35, grav: -0.5 }); g.audio.impact(end); }
        if (hit.col?.barrel) g.damageBarrel(hit.col.barrel, W.dmg * this.dmgK); else g.fx.hole(end, hit.normal);
      }
    }
    g.net.say('f', this.wi, ...ends); g.fx.muzzle(m); g.audio[W.id === 'rifle' ? 'shot' : W.id](); this.char.kick(one && W.id === 'rifle' ? 1 : 2.2);
    this.bloom = Math.min(1, this.bloom + 0.16); const k = W.kick * (this.aiming ? 0.7 : 1) * (firm < 1 ? 0.7 : 1); this.pitch = Math.min(1.05, this.pitch + k); this.recoilP += k; this.yaw += rand(-0.3, 0.3) * W.kick; g.fx.addShake(W.shake);
    if (!hurt.size) return; this.shotsHit++; for (const h of hurt.values()) if (h.crit) { this.shotsCrit++; break; }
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
      this.flying.push({ p: o, v, mesh, l: 3 }); g.net.say('q', o.x, o.y, o.z, v.x, v.y, v.z); g.audio.spear(); g.fx.addShake(0.08);
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const s = this.flying[i]; s.l -= dt; s.v.y -= 8 * dt; const len = s.v.length() * dt, d = _d.copy(s.v).normalize(), hit = g.trace(s.p, d, len + 0.2);
      s.p.addScaledVector(d, hit ? Math.max(0, hit.t - 0.1) : len); s.mesh.position.copy(s.p); s.mesh.quaternion.setFromUnitVectors(_a.set(0, 1, 0), d); g.fx.emit(s.p, _b.set(0, 0, 0), 0.3, 0.3, 'blue');
      if (hit || s.l <= 0) { g.scene.remove(s.mesh); this.flying.splice(i, 1); g.explode(s.p.clone(), 4.6, 120, 'player', 'blue'); }
    }
  }

  /** Yiqilgandan keyin tirik sherikning yelkasi ortidan kuzatish */
  #follow(m, dt, camera) {
    const w = this.g.world, E = this.eyeCam, k = !E || E.m !== m ? 1 : Math.min(1, dt * 9), e = (this.eyeCam = k === 1 ? { m, yaw: m.yaw, pitch: m.pitch } : E); e.yaw += wrapAngle(m.yaw - e.yaw) * k; e.pitch += (m.pitch - e.pitch) * k; this.yaw = e.yaw;
    const cp = Math.cos(e.pitch), d = _d.set(Math.sin(e.yaw) * cp, Math.sin(e.pitch), Math.cos(e.yaw) * cp), p = _a.set(m.pos.x - Math.cos(e.yaw) * 0.6, m.pos.y + (m.low ? 1.25 : 1.75), m.pos.z + Math.sin(e.yaw) * 0.6), back = _c.copy(d).negate(), h = w.raycast(p, back, 4.4, 0.2);
    camera.position.copy(p).addScaledVector(back, h ? Math.max(0.25, h.t - 0.02) : 4.4); camera.rotation.set(e.pitch, e.yaw + Math.PI, 0, 'YXZ'); if (Math.abs(camera.fov - 64) > 0.05) { camera.fov = 64; camera.updateProjectionMatrix(); } this.char.root.visible = true;
  }
  /**
   * Bosh kamera qaragan tomonga buriladi. Kamera yuz tomonga o'tgan sari bosh sekin to'g'rilanadi (to'g'ridan qaralsa, kameraga qaraydi) va narigi
   * tomonga ham sekin o'tadi: burchak hech qayerda birdan almashmaydi.
   */
  #gaze(dt, combat, moving) {
    if (this.cover) return (this.headT = damp(this.headT, this.cover.look * 0.9 * (1 - this.cover.peek), 18, dt)); if (combat) return (this.headT = damp(this.headT, 0, 18, dt));
    const a = wrapAngle(this.yaw - this.facing), to = clamp(a * (moving ? 0.25 : 0.4), -0.6, 0.6) * (1 - smooth((Math.abs(a) - 1.7) / (Math.PI - 1.7))), v = 1.6 * dt;
    return (this.headT += clamp((to - this.headT) * (1 - Math.exp(-7 * dt)), -v, v));
  }
  updateCamera(dt, camera) {
    const m = this.g.watch; if (m) { this.#follow(m, dt, camera); return; } this.eyeCam = null;
    const w = this.g.world; this.zoom = damp(this.zoom, this.aiming ? 1 : 0, 13, dt);
    const calm = this.g.settings.motion ? 1 : 0, z = this.zoom, cv = this.cover, dk = this.dk = this.dead ? smooth(this.deadT / 1.6) : damp(this.dk, 0, 5, dt);
    // O'limda kamera gavda atrofida sekin aylanib, yuqoridan qaraydi. Panada chap burchakdan qaralganda kamera chap yelkaga o'tadi
    const yaw = this.yaw + dk * 0.75, pit = lerp(this.pitch, -0.5, dk), cp = Math.cos(pit), d = _d.set(Math.sin(yaw) * cp, Math.sin(pit), Math.cos(yaw) * cp);
    this.relCam = damp(this.relCam, this.reloadT >= 0 && this.reloadT < 0.86 ? 1 : 0, 5, dt);        // o'qlashda kamera biroz yaqinlashadi
    this.shoulder = damp(this.shoulder, cv && !cv.low && (cv.mode === 'side' ? cv.side : cv.look) < 0 && -(d.x * cv.n.x + d.z * cv.n.z) > 0 ? -1 : 1, 6, dt);
    const side = lerp(0.62, 0.68, z) * this.shoulder * (1 - dk), dist = lerp(4.3 - this.relCam * 0.9 + this.rush * 0.55 * calm - dk * 0.8, this.W.near || 2.1, z), up = lerp(1.78 - this.rush * 0.16, 1.62, z) - this.camLow * 0.72 - this.duck * (cv ? 0.3 : 0.42) + (cv && z > 0 ? Math.max(0, this.#gunY() - 1.3) * z : 0);
    // Sirpanishda kamera pastga tushib qiyshayadi, yonlab oshganda harakat tomonga og'adi
    const sl = this.slideT >= 0 && this.slideT < 0.8 ? 1 : 0; this.camLow = damp(this.camLow, sl || (this.vault ? -0.7 : this.flipT >= 0 ? -0.3 : 0), sl ? 9 : this.vault ? 7 : this.camLow < 0 ? 2.2 : 6, dt); this.camTilt = damp(this.camTilt, sl ? -0.17 : this.vault ? [0, 0.06, -0.06, 0][this.vault.kind] : this.flipT >= 0 ? (this.flipK ? 0.05 : -0.035) : 0, sl ? 8 : 6, dt);
    const pivot = _a.set(this.pos.x, this.visY + up - dk * 1.3, this.pos.z), sg = Math.sign(side) || 1, sd = Math.abs(side), right = _b.set(-Math.cos(yaw) * sg, 0, Math.sin(yaw) * sg);
    let h = w.raycast(pivot, right, sd, 0.2); pivot.addScaledVector(right, h ? Math.max(0, h.t - 0.02) : sd);
    const back = _c.copy(d).negate(); h = w.raycast(pivot, back, dist, 0.2); const want = h ? Math.max(0.25, h.t - 0.02) : dist;
    this.camDist = want < this.camDist ? want : damp(this.camDist, want, 9, dt);
    this.cam.copy(pivot).addScaledVector(back, this.camDist); this.cam.y = Math.max(0.2, this.cam.y - (this.stepKick || 0) * (this.sprinting ? 0.035 : 0.01));
    camera.position.copy(this.cam); const s = this.g.fx.shake * calm; const t = performance.now() / 1000;
    camera.rotation.set(pit + Math.sin(t * 47) * s * 0.035, yaw + Math.PI + Math.sin(t * 39 + 2) * s * 0.035, Math.sin(t * 31) * s * 0.03 + (this.camRoll + this.camTilt) * calm, 'YXZ');
    const lat = this.vel.x * -Math.cos(this.yaw) + this.vel.z * Math.sin(this.yaw); this.camRoll = damp(this.camRoll, clamp(-lat * 0.0032 - (this.sprinting ? clamp(this.turn, -1, 1) * 0.05 : 0), -0.05, 0.05) * (1 - z), 6, dt);
    const fov = lerp(64 + this.rush * 14 * calm, this.W.zoom, z); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 10, dt); camera.updateProjectionMatrix(); }
    this.char.root.visible = this.camDist > 0.95; if (this.camDist < 1.6) this.bubble.m.visible = false;
  }
}
