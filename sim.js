// Sinov boti: brauzerda import('/sim.js') orqali ishlaydi, o'yinga kirmaydi
import * as THREE from 'three';
/** guns: false - faqat miltiq (solishtirish uchun) */
export function makeBot(g, skill = 0.035, guns = true) {
  let sw = 0, t = 0, sx = 1, wob = 0; const w = g.world, a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  return (I, dt) => {
    const P = g.player; t += dt; if (t > 1.1) { t = 0; sx = Math.random() < .5 ? -1 : 1; }
    a.set(P.pos.x, P.pos.y + 1.4, P.pos.z); let best = null, bd = 1e9;
    for (const e of g.enemies) { const q = e.center(b), dd = q.distanceTo(a) + (w.los(a, q) ? 0 : 60); if (dd < bd) { bd = dd; best = e; } }
    I.fwd = I.back = I.left = I.right = 0; I.fire = false; I.aim = false;
    const go = (x, z) => { const f = Math.atan2(x - P.pos.x, z - P.pos.z) - P.yaw; I.fwd = Math.cos(f) > .3 ? 1 : 0; I.back = Math.cos(f) < -.3 ? 1 : 0; I.left = Math.sin(f) > .3 ? 1 : 0; I.right = Math.sin(f) < -.3 ? 1 : 0; };
    const need = P.hp < 60 ? 'hp' : P.reserve < 60 ? 'ammo' : null, pk = need && g.pickups.filter(q => q.on && q.kind === need).sort((m, n) => Math.hypot(m.x - P.pos.x, m.z - P.pos.z) - Math.hypot(n.x - P.pos.x, n.z - P.pos.z))[0];
    if (best) { const c = best.center(b); d.subVectors(c, P.cam); wob += dt; const yaw = Math.atan2(d.x, d.z) + Math.sin(wob * 3.1) * skill, pit = Math.atan2(d.y, Math.hypot(d.x, d.z)) + Math.sin(wob * 2.3) * skill * .6;
      const dy = Math.atan2(Math.sin(yaw - P.yaw), Math.cos(yaw - P.yaw)); P.yaw += Math.max(-5 * dt, Math.min(5 * dt, dy)); P.pitch += (pit - P.pitch) * Math.min(1, dt * 9);
      if (bd < 45 && Math.abs(dy) < .14) I.fire = true;
      if (bd < 7) I.back = 1; else if (bd > 16) I.fwd = 1; if (sx > 0) I.left = 1; else I.right = 1; if (bd < 2.6 && Math.random() < dt * 3) I.rollPressed = true;
      for (const v of g.waves) if (Math.abs(Math.hypot(P.pos.x - v.p.x, P.pos.z - v.p.z) - v.r) < 2.6) I.jumpPressed = true; for (const s of g.strikes) if (Math.hypot(P.pos.x - s.p.x, P.pos.z - s.p.z) < s.r) I.rollPressed = true; if (bd > 6 && bd < 25 && Math.random() < dt * .25) I.spearPressed = true; }
    if (guns && best && (sw -= dt) <= 0 && P.reloadT < 0) { const k = bd < 8 ? 1 : bd > 24 && bd < 60 ? 2 : 0, w = k < P.owned && P.mags[k] + P.spare > 0 ? k : 0; if (w !== P.wi) { I.weapon = w; sw = 1.5; } } if (pk) go(pk.x, pk.z); if (Math.random() < dt * .25) I.jumpPressed = true;
  };
}
export function run(g, max = 700, skill, guns) {
  g.renderer.setAnimationLoop(null); g.start(); g.bot = makeBot(g, skill, guns); const log = []; let t = 0, wave = 0, t0 = 0, bad = 0, oob = 0, stuck = {}; const cam = g.camera;
  while (t < max && g.state !== 'end') {
    if (g.state === 'upgrade') { document.querySelectorAll('.card')[log.length % 3].click(); continue; } if (g.state !== 'play') g.state = 'play';
    g.step(1 / 60 * g.slow); g.player.updateCamera(1 / 60, cam); t += 1 / 60; if (g.wave !== wave) { wave = g.wave; t0 = t; } if (g.between && log.length < wave) log.push({ wave, sec: Math.round(t - t0), hp: Math.round(g.player.hp), res: g.player.reserve });
    const p = g.player.pos; if (![p.x, p.y, p.z, cam.position.x].every(Number.isFinite)) bad++; if (Math.abs(p.x) > 30 || Math.abs(p.z) > 30 || p.y < -.01) oob++; for (const e of g.enemies) { if (Math.abs(e.pos.x) > 30.5 || Math.abs(e.pos.z) > 30.5 || !Number.isFinite(e.pos.y)) oob++; if (e.age > 60) stuck[e.type] = Math.round(e.age); }
  }
  g.bot = null; const P = g.player; return { result: g.ended, total: Math.round(t), wave: g.wave, bossHp: Math.round(g.enemies.find(e => e.type == 'boss')?.hp || 0), kills: g.kills, score: g.score, acc: Math.round(P.shotsHit / P.shotsFired * 100), log, bad, oob, stuck };
}
