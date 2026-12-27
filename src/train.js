import { tr } from './i18n.js';
import * as THREE from 'three';
import { Builder, cyl, V, rand, damp, smooth } from './util.js';
import { wbox, pack } from './kit.js';

/** Poyezd: yarim eni, balandligi, uzunligi, tezligi (m/s), ogohlantirish va tezlanish vaqti (s), relsdagi xavfli yo'lakning yarim eni */
export const TW = 1.45, TH = 3.7, TL = 31, SPEED = 27, WARN = 3.6, RAMP = 0.5, LANE = 1.9;
const FROM = 7, DMG = 45;        // darvoza ortida qancha narida kutib turishi, zarbasi

/** Poyezd modeli va yerdagi xavf yo'lagi. Oldi +z tomonga qaragan, boshi z = 0 da */
export function buildTrain(K, M, low) {
  const root = new THREE.Group(), b = new Builder(), was = K.b, glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(...(low ? [1, 0.86, 0.6] : [4.2, 3.4, 2.1])) }), red = new THREE.MeshBasicMaterial({ color: new THREE.Color(...(low ? [1, 0.05, 0.02] : [3.6, 0.3, 0.1])) }); for (const m of [glow, red]) { m.userData.keep = m.userData.flat = true; m.userData.own = []; } K.b = b; const { deco, mark } = K, w = TW * 2;
  const wheels = (z) => { for (const s of [-1, 1]) { deco(M.steel, cyl(0.42, 0.42, 0.14, 18), { p: [s * 0.8, 0.42, z], r: [0, 0, Math.PI / 2] }); deco(M.bronze, cyl(0.15, 0.15, 0.2, 12), { p: [s * 0.8, 0.42, z], r: [0, 0, Math.PI / 2] }); } deco(M.dark, cyl(0.07, 0.07, 1.7, 8), { p: [0, 0.42, z], r: [0, 0, Math.PI / 2] }); };
  // Lokomotiv: zirhli tumshuq, pastida panshaxa
  deco(M.dark, wbox(w - 0.3, 0.5, 7.4), { p: [0, 0.78, -4.1] }); deco(M.cRust, wbox(w, 1.7, 6.8, 2.4), { p: [0, 1.88, -4.3] }); deco(M.dark, wbox(w - 0.4, 0.75, 4.6), { p: [0, 3.05, -5] }); deco(M.hazard, wbox(w + 0.05, 0.34, 6.85, 1), { p: [0, 1.15, -4.3] }); for (const z of [-1.6, -2.8, -5.6, -6.8]) wheels(z);
  for (const s of [-1, 1]) {
    deco(M.steel, wbox(1.62, 1.1, 0.22), { p: [s * 0.7, 0.72, -0.42], r: [0.32, s * 0.5, 0] }); deco(M.bronze, wbox(1.6, 0.14, 0.28), { p: [s * 0.7, 1.28, -0.56], r: [0.32, s * 0.5, 0] });
    deco(M.dark, cyl(0.31, 0.31, 0.3, 20), { p: [s * 0.92, 2.1, -0.84], r: [Math.PI / 2, 0, 0] }); deco(glow, cyl(0.24, 0.24, 0.1, 20), { p: [s * 0.92, 2.1, -0.68], r: [Math.PI / 2, 0, 0] }); deco(red, new THREE.BoxGeometry(0.34, 0.12, 0.08), { p: [s * 0.92, 1.62, -0.86] });
    for (let i = 0; i < 4; i++) deco(M.steel, wbox(0.06, 0.9, 0.5), { p: [s * (TW + 0.02), 2.05, -2.6 - i * 1.2] }); deco(M.bronze, cyl(0.12, 0.12, 5.6, 12), { p: [s * 1.2, 2.86, -4.6], r: [Math.PI / 2, 0, 0] });
    mark(M.white, 'MZ', 1.2, 1.2, { p: [s * (TW + 0.055), 1.95, -1.7], r: [0, s * Math.PI / 2, 0] });
  }
  deco(M.dark, wbox(1.5, 0.5, 0.1), { p: [0, 2.62, -0.88] }); deco(glow, cyl(0.2, 0.2, 0.1, 18), { p: [0, 3.12, -2.62], r: [Math.PI / 2, 0, 0] }); deco(M.steel, wbox(1.1, 0.9, 0.12), { p: [0, 1.75, -0.86] }); mark(M.yellow, '!', 0.8, 0.8, { p: [0, 1.75, -0.79] }); deco(M.dark, cyl(0.24, 0.3, 0.55, 14), { p: [0, 3.42, -3.6] });
  // Vagonlar: past platforma ustida konteyner
  [M.cTeal, M.cBlue, M.cGray].forEach((mat, i) => {
    const z = -11.9 - i * 7.7; deco(M.dark, wbox(w - 0.2, 0.34, 7.2), { p: [0, 0.92, z] }); deco(M.hazard, wbox(w - 0.12, 0.12, 7.24, 1), { p: [0, 0.82, z] }); for (const q of [-2.7, -1.6, 1.6, 2.7]) wheels(z + q); deco(M.dark, wbox(0.3, 0.2, 0.9), { p: [0, 0.8, z + 3.9] });
    deco(mat, wbox(w - 0.1, 2.5, 6.8, 2.4), { p: [0, 2.36, z] }); for (const s of [-1, 1]) { for (const q of [-1, 1]) deco(M.dark, wbox(0.16, 2.56, 0.16), { p: [s * (TW - 0.1), 2.36, z + q * 3.36] }); for (const y of [1.16, 3.56]) deco(M.dark, wbox(0.14, 0.16, 6.8), { p: [s * (TW - 0.07), y, z] }); mark(i % 2 ? M.yellow : M.white, i % 2 ? '!' : 'MZ', 1.5, 1.5, { p: [s * (TW - 0.02), 2.4, z + s * 1.8], r: [0, s * Math.PI / 2, 0] }); }
  });
  for (const s of [-1, 1]) deco(red, new THREE.BoxGeometry(0.2, 0.2, 0.06), { p: [s * 1.1, 1.5, -TL + 0.13] }); K.b = was;
  const body = pack(b, M, low); root.add(body);
  // Chiroqning yumshoq shu'lasi: uzoqdan ham poyezd kelayotgani ko'rinadi
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }, halo = new THREE.ShaderMaterial({ ...add, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 q;uniform float k;void main(){float r=max(0.,1.-length(q));gl_FragColor=vec4(vec3(${low ? '.9,.62,.3' : '1.5,1.05,.5'})*r*r*r*k,1.);}` });
  const flare = new THREE.Group(); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), halo); m.position.set(s * 0.92, 2.1, -0.4); flare.add(m); } root.add(flare); root.visible = false;
  // Yerdagi yo'lak: xavf paytida qizarib miltillaydi, chiziqlari poyezd kelayotgan tomondan yuguradi
  const lane = new THREE.ShaderMaterial({ ...add, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `varying vec3 p;uniform float k,t;void main(){float x=abs(p.x)/${LANE.toFixed(2)},e=smoothstep(.86,.95,x),a=fract((p.z+abs(p.x)*.8)*.25-t*1.6),c=smoothstep(.5,.62,a)*(1.-smoothstep(.88,1.,a));gl_FragColor=vec4(vec3(1.,.13,.04)*(.14+e*.95+c*.42)*k${low ? '*.7' : ''},1.);}` });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 2, 1).rotateX(-Math.PI / 2), lane); strip.position.y = 0.03; strip.visible = false; strip.renderOrder = 2;
  return { root, strip, halo, lane, light: 0, z: 0 };
}

/**
 * Poyezd qoidasi: jang paytida vaqti-vaqti bilan oldingi darvozadan chiqib, bo'lim o'rtasidan o'tib ketadi.
 * Avval signal va yerdagi yo'lak yonadi (WARN soniya), keyin relsda turgan hammani uradi: o'yinchini ham, robotlarni ham.
 */
export class Train {
  constructor(g, camp) { Object.assign(this, { g, camp, m: g.world.map.train, col: { x0: -TW, x1: TW, y0: 0, y1: TH, z0: 0, z1: 0, over: true, train: true } }); this.reset(); }
  /** Bo'lim boshi: poyezd kutish holatida */
  reset() { this.#out(); this.phase = 'idle'; this.t = 0; this.wait = rand(9, 12); this.bell = 0; this.hit = false; this.k = 0; this.m.root.visible = this.m.strip.visible = false; this.m.light = 0; }
  get on() { return this.phase !== 'idle'; }
  #out() { const L = this.g.world.colliders, i = L.indexOf(this.col); if (i >= 0) L.splice(i, 1); }
  /** O'yinchi hozir poyezd yo'lida turibdimi */
  danger(p) { return this.on && Math.abs(p.x) < LANE && p.y < TH && p.z < this.back + 1 && p.z < this.z + 60; }
  start(phase, t = 0) {
    const g = this.g, c = this.camp, m = this.m, Z = g.world.map.Z; this.phase = phase; this.t = t;
    if (phase === 'warn') { this.front = c.front; this.back = c.part ? Z[c.part] : g.world.b.z1; this.part = c.part; this.hit = false; this.bell = 0; this.doors = false; this.z = this.front - FROM; m.root.visible = m.strip.visible = true; m.strip.scale.z = this.back - this.front; m.strip.position.z = (this.back + this.front) / 2; g.audio.horn(V(0, 2, this.front)); if (!this.told) { this.told = true; g.ui.toast(tr('POYEZD'), tr('Relsdan chetga chiqing')); } }
    else if (phase === 'pass') { this.col.z1 = this.z; this.col.z0 = this.z - TL; if (!g.world.colliders.includes(this.col)) g.world.colliders.push(this.col); g.audio.train(V(0, 1.5, this.front)); }
    else { this.#out(); m.root.visible = m.strip.visible = false; this.wait = rand(17, 23); if (this.part === c.part) c.gates(); }
  }
  update(dt) {
    const g = this.g, c = this.camp, m = this.m; this.t += dt; const D = Math.abs(g.player.pos.z - this.z);
    if (this.phase === 'idle') { if (g.auth && c.phase === 'fight' && (this.wait -= dt) <= 0) this.start('warn'); }
    else if (this.phase === 'warn') {        // keyingi holatga faqat robotlarni hisoblayotgan qurilma o'tkazadi, qolganlar apply() orqali biladi
      if (g.auth && c.phase !== 'fight') { this.start('idle'); return; } if ((this.bell -= dt) <= 0) { this.bell = 0.45; g.audio.bell(V(3, 3.4, this.front)); }
      if (!this.doors && this.t > WARN - 0.9) { this.doors = true; const w = g.world, M = w.map; M.gate(w, this.part + 1, 'train'); M.gate(w, this.part, 'train'); } if (this.t >= WARN && g.auth) this.start('pass', this.t - WARN);
    } else {
      const t = this.t; this.z = this.front - FROM + (t < RAMP ? (SPEED * t * t) / (2 * RAMP) : SPEED * (t - RAMP / 2)); this.col.z1 = this.z; this.col.z0 = this.z - TL; if (D < 24 || (g.player.pos.z < this.z && g.player.pos.z > this.z - TL)) g.fx.addShake(dt * 1.5); this.#strike();
      for (const s of [-1, 1]) if (Math.random() < dt * 22) g.fx.burst(V(s * 0.85, 0.1, this.z - rand(1, TL)), 2, 4, 'spark', { life: 0.35, size: 0.06 }); if (this.z - TL > this.back + 3 && g.auth) this.start('idle');
    }
    const warn = this.phase === 'warn'; this.k = damp(this.k, this.on ? 1 : 0, 6, dt); m.lane.uniforms.k.value = this.k * (warn ? 0.55 + 0.45 * Math.cos(this.t * 9) ** 2 : 0.8); m.lane.uniforms.t.value = this.t; m.light = this.on ? smooth(warn ? this.t / 1.2 : 1) : 0; m.halo.uniforms.k.value = m.light * (0.25 + 0.75 * smooth((D - 5) / 22)); m.z = m.root.position.z = this.z;
  }
  /** Relsda turganlarni uradi */
  #strike() {
    const g = this.g, a = this.z - TL, b = this.z, P = g.player, p = P.pos;
    if (!P.dead && p.y < TH - 0.5 && Math.abs(p.x) < TW + 0.36 && p.z > a - 0.4 && p.z < b + 0.7) {
      const free = (s) => g.world.heights[g.world.cell(s * 2.4, p.z)] < 0.5, s0 = p.x < 0 ? -1 : 1, s = free(s0) ? s0 : -s0, edge = Math.abs(p.x) > TW - 0.15; if (edge) p.x = s0 * (TW + 0.37); else if (free(s)) p.x = s * (TW + 0.44); else p.z = Math.max(p.z, b + 0.6);
      if (!this.hit) { this.hit = true; if (P.hurt(edge ? 15 : DMG, V(p.x - s, p.y, p.z - 3))) { P.vel.set(edge ? s0 * 4 : s * 10, edge ? 2 : 6, 5); g.fx.addShake(0.6); g.audio.clang(p); } } else P.vel.x = (edge ? s0 : s) * Math.max(2, Math.abs(P.vel.x));
    }
    if (!g.auth) return; for (const e of [...g.enemies]) { const q = e.pos; if (e.dead || e.type === 'boss' || q.y > TH - 0.2 || Math.abs(q.x) > TW + e.T.r * 0.7 || q.z < a || q.z > b + 0.4) continue; g.burst(e, V(q.x < 0 ? -0.7 : 0.7, 0, 1).normalize(), 5); }
  }
  state() { return [this.phase === 'idle' ? 0 : this.phase === 'warn' ? 1 : 2, Math.round(this.t * 100) / 100]; }
  /** Boshqa qurilmadagi poyezd holati */
  apply([k, t]) { const p = ['idle', 'warn', 'pass'][k]; if (p === this.phase) { if (k && Math.abs(t - this.t) > 0.2) this.t = t; return; } if (p === 'pass' && this.phase === 'idle') this.start('warn', WARN); this.start(p, t); }
  dispose() { this.reset(); }
}
