// Sinov boti: brauzerda import('/sim.js') orqali ishlaydi, o'yinga kirmaydi
import * as THREE from 'three';
/** guns: false - faqat miltiq (solishtirish uchun) */
export function makeBot(g, skill = 0.035, guns = true) {
  let sw = 0, t = 0, sx = 1, wob = 0; const w = g.world, a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  return (I, dt) => {
    const P = g.player; t += dt; if (t > 1.1) { t = 0; sx = Math.random() < .5 ? -1 : 1; }
    a.set(P.pos.x, P.pos.y + 1.4, P.pos.z); let best = null, bd = 1e9;
    for (const e of g.foes) { const q = e.center(b), dd = q.distanceTo(a) + (w.los(a, q) ? 0 : 60) + (e.type === 'guard' ? 9 : e.type === 'bomber' ? -4 : 0); if (dd < bd) { bd = dd; best = e; } }
    I.fwd = I.back = I.left = I.right = 0; I.fire = false; I.aim = false;
    const go = (x, z) => { const f = Math.atan2(x - P.pos.x, z - P.pos.z) - P.yaw; I.fwd = Math.cos(f) > .3 ? 1 : 0; I.back = Math.cos(f) < -.3 ? 1 : 0; I.left = Math.sin(f) > .3 ? 1 : 0; I.right = Math.sin(f) < -.3 ? 1 : 0; };
    const need = P.hp < 60 ? 'hp' : P.reserve < 60 ? 'ammo' : null, pk = need && g.pickups.filter(q => q.on && q.kind === need).sort((m, n) => Math.hypot(m.x - P.pos.x, m.z - P.pos.z) - Math.hypot(n.x - P.pos.x, n.z - P.pos.z))[0];
    if (best) { const c = best.center(b); d.subVectors(c, P.cam); wob += dt; const yaw = Math.atan2(d.x, d.z) + Math.sin(wob * 3.1) * skill, pit = Math.atan2(d.y, Math.hypot(d.x, d.z)) + Math.sin(wob * 2.3) * skill * .6;
      const dy = Math.atan2(Math.sin(yaw - P.yaw), Math.cos(yaw - P.yaw)); P.yaw += Math.max(-5 * dt, Math.min(5 * dt, dy)); P.pitch += (pit - P.pitch) * Math.min(1, dt * 9);
      if (bd < 45 && Math.abs(dy) < .14) I.fire = true;
      if (bd < 7) I.back = 1; else if (bd > 16) I.fwd = 1; if (sx > 0) I.left = 1; else I.right = 1; if (bd < 2.6 && Math.random() < dt * 3) I.rollPressed = true;
      if (best.type === 'guard' && best.act !== 'open') { if (P.spears > 0 && bd < 28 && Math.random() < dt * 3) I.spearPressed = true; I.back = 0; I.fwd = bd > 14.5 ? 1 : 0; t = 0; if (bd - 9 < 3 && best.act === 'brace') { I.back = 1; if (Math.random() < dt * 5) I.rollPressed = true; } } if (best.act === 'fuse' || (best.type === 'bomber' && bd < 0)) { I.back = 1; if (Math.random() < dt * 6) I.rollPressed = true; }
      for (const v of g.waves) if (Math.abs(Math.hypot(P.pos.x - v.p.x, P.pos.z - v.p.z) - v.r) < 2.6) I.jumpPressed = true; for (const s of g.strikes) if (Math.hypot(P.pos.x - s.p.x, P.pos.z - s.p.z) < s.r) I.rollPressed = true; if (bd > 6 && bd < 25 && Math.random() < dt * .25) I.spearPressed = true; }
    if (guns && best && (sw -= dt) <= 0 && P.reloadT < 0) { const k = bd < 8 ? 1 : bd > 24 && bd < 60 ? 2 : 0, w = k < P.owned && P.mags[k] + P.spare > 0 ? k : 0; if (w !== P.wi) { I.weapon = w; sw = 1.5; } } if (pk) go(pk.x, pk.z); if (Math.random() < dt * .25) I.jumpPressed = true;
  };
}
export function run(g, max = 700, skill, guns) {
  g.renderer.setAnimationLoop(null); g.start(); g.bot = makeBot(g, skill, guns); const log = []; let t = 0, wave = 0, t0 = 0, bad = 0, oob = 0, stuck = {}; const cam = g.camera;
  while (t < max && g.state !== 'end') {
    if (g.state === 'upgrade') { document.querySelectorAll('.card')[log.length % 3].click(); continue; } if (g.state !== 'play') g.state = 'play';
    g.time += 1 / 60; g.step(1 / 60 * g.slow); g.player.updateCamera(1 / 60, cam); t += 1 / 60; if (g.wave !== wave) { wave = g.wave; t0 = t; } if (g.between && log.length < wave) log.push({ wave, sec: Math.round(t - t0), hp: Math.round(g.player.hp), res: g.player.reserve });
    const p = g.player.pos; if (![p.x, p.y, p.z, cam.position.x].every(Number.isFinite)) bad++; if (Math.abs(p.x) > 30 || Math.abs(p.z) > 30 || p.y < -.01) oob++; for (const e of g.enemies) { if (Math.abs(e.pos.x) > 30.5 || Math.abs(e.pos.z) > 30.5 || !Number.isFinite(e.pos.y)) oob++; if (e.age > 60) stuck[e.type] = Math.round(e.age); }
  }
  g.bot = null; const P = g.player; return { result: g.ended, total: Math.round(t), wave: g.wave, bossHp: Math.round(g.enemies.find(e => e.type == 'boss')?.hp || 0), kills: g.kills, score: g.score, acc: Math.round(P.shotsHit / P.shotsFired * 100), log, bad, oob, stuck };
}
/** Manzilgacha qisqa yo'l: katak -> keyingi katak */
function route(w, gx, gz) {
  const N = w.nx, M = w.nz, d = new Int16Array(N * M).fill(-1), q = [w.cell(gx, gz)]; d[q[0]] = 0; for (let h = 0; h < q.length; h++) { const k = q[h], i = k % N, j = (k / N) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, z = j + b, m = x + z * N; if (x < 0 || z < 0 || x >= N || z >= M || d[m] >= 0 || w.heights[m] > 0.5) continue; d[m] = d[k] + 1; q.push(m); } }
  return (p) => { const k = w.cell(p.x, p.z), i = k % N, j = (k / N) | 0; let b = 1e9, bx = 0, bz = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const x = i + u, z = j + v; if (x < 0 || z < 0 || x >= N || z >= M || d[x + z * N] < 0 || (u && v && (d[x + j * N] < 0 || d[i + z * N] < 0))) continue; const s = d[x + z * N] + (u && v ? 0.4 : 0); if (s < b) { b = s; bx = x; bz = z; } } return b === 1e9 ? null : [w.b.x0 + bx + 0.5, w.b.z0 + bz + 0.5]; };
}
/** Levelda yuradigan bot: jang qiladi, generatorga boradi, yo'l ochilganda darvozaga yuradi, poyezddan qochadi, yiqilgan sherigini turg'azadi */
export function levelBot(g, skill = 0.045) {
  const c = g.camp, w = g.world, bot = makeBot(g, skill); let key = '', go = null, still = 0, lx = 0, lz = 0, genGo = null, resc = null, rt = 0;
  const lane = (I, dt) => {
    bot(I, dt); const P = g.player, fight = g.enemies.some((e) => e.dist < 26 && e.sees), q = c.phase === 'clear' || c.phase === 'exit', K = c.part + c.phase; if (key !== K) { key = K; go = null; }
    const down = [...g.net.mates.values()].find((m) => m.live && m.dead && !m.away); if (down && !P.dead) { if ((rt -= dt) <= 0) { rt = 1; resc = route(w, down.pos.x, down.pos.z); } const n = Math.hypot(P.pos.x - down.pos.x, P.pos.z - down.pos.z) > 1.4 ? resc(P.pos) || [down.pos.x, down.pos.z] : null; I.fwd = I.back = I.left = I.right = 0; if (n) { const f = Math.atan2(n[0] - P.pos.x, n[1] - P.pos.z) - P.yaw, C = Math.cos(f), Q = Math.sin(f); I.fwd = C > 0.4 ? 1 : 0; I.back = C < -0.4 ? 1 : 0; I.left = Q > 0.4 ? 1 : 0; I.right = Q < -0.4 ? 1 : 0; } return; }
    const mid = w.map.Z[c.part] - 11, gen = !q && c.phase === 'fight' && c.gen; if (gen) { const G = [gen.x - Math.sign(gen.x) * 1.7, gen.z]; if (Math.hypot(P.pos.x - G[0], P.pos.z - G[1]) > 1) { genGo = genGo?.q === gen ? genGo : { q: gen, f: route(w, ...G) }; const n = genGo.f(P.pos); if (n) { const f = Math.atan2(n[0] - P.pos.x, n[1] - P.pos.z) - P.yaw, C = Math.cos(f), Q = Math.sin(f); I.fwd = C > 0.4 ? 1 : 0; I.back = C < -0.4 ? 1 : 0; I.left = Q > 0.4 ? 1 : 0; I.right = Q < -0.4 ? 1 : 0; } else I.fwd = 1; } else if (!fight) I.fwd = I.back = I.left = I.right = 0; } else if (q || (!fight && P.pos.z > mid + 2)) { go ||= route(w, 0, q ? c.front - 7 : mid); const n = go(P.pos); if (n) { const f = Math.atan2(n[0] - P.pos.x, n[1] - P.pos.z), a = Math.atan2(Math.sin(f - P.yaw), Math.cos(f - P.yaw)); if (!fight) P.yaw += Math.max(-6 * dt, Math.min(6 * dt, a)); I.fwd = Math.cos(a) > 0.4 ? 1 : 0; I.left = Math.sin(a) > 0.4 ? 1 : 0; I.right = Math.sin(a) < -0.4 ? 1 : 0; I.back = Math.cos(a) < -0.4 ? 1 : 0; I.sprint = !fight; I.fire = I.fire && fight; still = Math.hypot(P.pos.x - lx, P.pos.z - lz) < 0.02 ? still + dt : 0; lx = P.pos.x; lz = P.pos.z; if (still > 1) I.jumpPressed = true; } else if (!fight) I.fwd = 1; }
  };
  return (I, dt) => { lane(I, dt); const T = c.train, P = g.player; if (!T?.on) return; const L = Math.abs(P.pos.x); if (L > 2.5 && L < 4) { I.fwd = I.back = I.left = I.right = 0; return; } if (L > 2.5) return; if (T.phase === 'warn' && T.t < 0.6) return; const s = P.pos.x < 0 ? -1 : 1, safe = (q) => w.heights[w.cell(q * 3, P.pos.z)] < 0.5, k = safe(s) ? s : safe(-s) ? -s : 0, f = (k ? Math.atan2(k, 0) : 0) - P.yaw; I.fwd = Math.cos(f) > 0.4 ? 1 : 0; I.back = Math.cos(f) < -0.4 ? 1 : 0; I.left = Math.sin(f) > 0.4 ? 1 : 0; I.right = Math.sin(f) < -0.4 ? 1 : 0; };
}
/** Levelni boshidan oxirigacha o'ynaydi */
export function runLevel(g, lv, skill = 0.045, max = 900) {
  g.renderer.setAnimationLoop(null); g.start('level', lv); const c = g.camp, w = g.world, log = [], olds = []; g.trainHits = 0; g.bossT = 0; let t = 0, bad = 0, oob = 0, stuck = 0, part = -1, far = 0, near = 99, most = 0, t0 = 0, minCam = 9; const seen = new Set();
  g.bot = levelBot(g, skill);
  while (t < max && g.state !== 'end') {
    g.step(1 / 60 * g.slow); g.time += 1 / 60; w.update(1 / 60, g.time, g.player.pos); g.player.updateCamera(1 / 60, g.camera); t += 1 / 60; if (g.enemies.some((e) => e.type === 'boss')) g.bossT = Math.round((g.bossT + 1 / 60) * 100) / 100; if (c.train?.hit && !g.wasHit) g.trainHits++; g.wasHit = !!c.train?.hit; if (c.part !== part) { if (part >= 0) log.push([part + 1, Math.round(t - t0), Math.round(g.player.hp), g.player.reserve, c.falls].join('/')); part = c.part; t0 = t; }
    const p = g.player.pos; if (![p.x, p.y, p.z, g.camera.position.x].every(Number.isFinite)) bad++; if (!w.inside(p.x, p.z, 0.3) || p.y < -0.01 || p.z < w.hold[0] - 0.06) { oob++; olds.push(['OOB', c.phase, c.part, p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(2), w.hold[0].toFixed(2), g.player.act].join(' ')); } most = Math.max(most, g.enemies.length); minCam = Math.min(minCam, g.player.camDist);
    for (const e of g.enemies) { if (!w.inside(e.pos.x, e.pos.z) || !Number.isFinite(e.pos.y)) { oob++; olds.push(["EOOB", e.type, e.act, e.pos.x.toFixed(2), e.pos.z.toFixed(2)].join(" ")); } if (e.age > 45 && e.type !== 'boss' && !seen.has(e.id)) { seen.add(e.id); stuck++; olds.push([e.type, Math.round(e.pos.x), Math.round(e.pos.y), Math.round(e.pos.z), e.post ? 'P' : '', c.part + 1].join(' ')); } if (e.age < 0.02) { const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); far = Math.max(far, d); near = Math.min(near, d); } }
  }
  g.bot = null; const P = g.player, r = c.result(); return { end: g.ended, t: Math.round(t), play: Math.round(g.playT), stars: r.stars, falls: c.falls, kills: g.kills, acc: r.acc, log: log.join(' '), bad, oob, stuck, olds: olds.slice(0, 8), power: c.power.filter(Boolean).length, hit: g.trainHits || 0, boss: g.bossT || 0, spawn: [Math.round(near), Math.round(far)].join('-'), most, minCam: +minCam.toFixed(2) };
}
