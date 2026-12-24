import * as THREE from 'three';
import { V, rand, clamp, damp } from './util.js';

const MAXD = 90, MAXH = 70, MAXB = 90;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), _v = V(), _up = V(0, 1, 0), _z = V(0, 0, 1), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const COLORS = { fire: [2.6, 1.0, 0.25], spark: [2.6, 1.9, 0.9], blue: [0.4, 1.2, 2.8], red: [2.8, 0.4, 0.2], smoke: [0.09, 0.1, 0.13], haze: [0.026, 0.027, 0.032], dust: [0.0085, 0.0085, 0.0095], green: [0.4, 2.2, 0.8], violet: [1.3, 0.55, 2.8] };

const _j = new THREE.Vector3();
export class Effects {
  constructor(scene, renderer, low = false) {
    const MAXP = this.max = low ? 520 : 1400; this.few = low ? 0.45 : 0; this.scene = scene; this.renderer = renderer; this.shake = 0;
    const add = (o) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...o });
    const glow = this.glow = glowTex();
    // Zarrachalar
    this.p = Array.from({ length: MAXP }, () => ({ l: 0 })); this.pi = 0;
    const g = this.pg = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3)); g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(MAXP), 1));
    this.pm = new THREE.ShaderMaterial(add({
      uniforms: { map: { value: glow }, h: { value: 700 } },
      vertexShader: `attribute vec3 color;attribute float size;varying vec3 c;uniform float h;void main(){c=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(size*h/-m.z,${low ? '130' : '260'}.);}`,
      fragmentShader: 'uniform sampler2D map;varying vec3 c;void main(){gl_FragColor=vec4(c*texture2D(map,gl_PointCoord).a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    const pts = new THREE.Points(g, this.pm); pts.frustumCulled = false; scene.add(pts);
    // Parchalar
    this.d = Array.from({ length: MAXD }, () => ({ l: 0 })); this.di = 0;
    this.dm = this.#inst(new THREE.BoxGeometry(1, 0.6, 0.8), low ? new THREE.MeshLambertMaterial({ color: 0x5c4638 }) : new THREE.MeshStandardMaterial({ color: 0x5c4638, metalness: 0.7, roughness: 0.45 }), MAXD); this.dm.castShadow = !low;
    // O'q izlari (devordagi)
    const hc = document.createElement('canvas'); hc.width = hc.height = 64; const hg = hc.getContext('2d'); const gr = hg.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.3, 'rgba(8,8,10,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); hg.fillStyle = gr; hg.fillRect(0, 0, 64, 64);
    this.hm = this.#inst(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), MAXH); this.hi = 0;
    // Dushman o'qlari
    this.bm = this.#inst(new THREE.SphereGeometry(1, 14, 10), new THREE.ShaderMaterial({
      vertexShader: 'varying float f;void main(){vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);f=abs(dot(normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}',
      fragmentShader: 'varying float f;void main(){float k=clamp(f,0.,1.);gl_FragColor=vec4(mix(vec3(.9,.03,.01),vec3(4.2,1.5,.6),pow(k,3.5)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }), MAXB);
    // Tracer, chaqnash, halqa
    const tg = new THREE.CylinderGeometry(0.014, 0.014, 1, 5); tg.rotateX(Math.PI / 2); tg.translate(0, 0, 0.5);
    this.tr = Array.from({ length: 30 }, () => this.#mesh(tg, add({ color: new THREE.Color(2.6, 1.7, 0.7) }))); this.ti = 0;
    this.fl = Array.from({ length: 14 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial(add({ map: glow }))); s.visible = false; scene.add(s); s.userData.l = 0; return s; }); this.fi = 0;
    const rg = new THREE.RingGeometry(0.86, 1, 56); rg.rotateX(-Math.PI / 2);
    this.rg = Array.from({ length: 12 }, () => this.#mesh(rg, add({ side: THREE.DoubleSide, forceSinglePass: true }))); this.ri = 0;
    // Tig' izi: uchlari ingichkalashgan yoy
    const sg = new THREE.RingGeometry(0.8, 1.5, 28, 1, -1.25, 2.5), sp = sg.attributes.position; for (let i = 0; i <= 28; i++) { const k = Math.sin((i / 28) * Math.PI), a = -1.25 + (2.5 * i) / 28, r = 1.5 - 0.62 * k; sp.setXY(i, Math.cos(a) * r, Math.sin(a) * r); } sg.rotateX(-Math.PI / 2); sg.rotateY(-Math.PI / 2);
    this.sl = Array.from({ length: 6 }, () => this.#mesh(sg, add({ side: THREE.DoubleSide, forceSinglePass: true, color: new THREE.Color(2.2, 0.7, 0.35) }))); this.si = 0;
    // Zarba belgisi (boss raketalari)
    const mg = new THREE.CircleGeometry(1, 40); mg.rotateX(-Math.PI / 2);
    this.marks = Array.from({ length: 10 }, () => this.#mesh(mg, add({ color: 0xff2a10, opacity: 0.35 })));
    // Otuvchi robotning nishon chizig'i (otishdan oldin ogohlantiradi)
    this.st = Array.from({ length: 8 }, () => this.#mesh(tg, add({ color: new THREE.Color(2.4, 0.16, 0.05) }))); this.sn = 0;
    this.muzzleLight = new THREE.PointLight(0xffb45a, 0, 9, 1.8); this.boomLight = new THREE.PointLight(0xff8a3a, 0, 24, 1.6); if (!low) scene.add(this.muzzleLight, this.boomLight);
  }
  #inst(g, m, n) { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; for (let k = 0; k < n; k++) i.setMatrixAt(k, ZERO); this.scene.add(i); return i; }
  #mesh(g, o) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial(o)); m.visible = false; m.frustumCulled = false; m.userData.l = 0; this.scene.add(m); return m; }

  emit(pos, vel, life, size, col, grav = 0, grow = 0, drag = 1) {
    const p = this.p[this.pi]; this.pi = (this.pi + 1) % this.max;
    p.x = pos.x; p.y = pos.y; p.z = pos.z; p.vx = vel.x; p.vy = vel.y; p.vz = vel.z; p.l = p.L = life; p.s = size; p.c = COLORS[col]; p.g = grav; p.gr = grow; p.dr = drag;
  }
  burst(pos, n, speed, col, { life = 0.4, size = 0.1, grav = 9, dir = null, spread = 1, grow = 0, drag = 1, jit = 0 } = {}) {
    if (this.few) n = Math.ceil(n * this.few);        // telefonda zarralar kamroq
    const ox = pos.x, oy = pos.y, oz = pos.z;
    for (let i = 0; i < n; i++) {
      _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(spread); if (dir) _v.add(dir);
      _v.multiplyScalar(speed * rand(0.3, 1)); this.emit(jit ? _j.set(ox + rand(-jit, jit), oy, oz + rand(-jit, jit)) : pos, _v, life * rand(0.5, 1.2), size * rand(0.6, 1.3), col, grav, grow, drag);
    }
  }
  flash(pos, size, col, life = 0.07) {
    const s = this.fl[this.fi]; this.fi = (this.fi + 1) % this.fl.length;
    s.position.copy(pos); s.scale.setScalar(size); s.material.color.setRGB(...COLORS[col]); s.material.rotation = rand(6); s.visible = true; s.userData.l = s.userData.L = life;
  }
  tracer(a, b, col = null, life = 0.07) {
    const m = this.tr[this.ti]; this.ti = (this.ti + 1) % this.tr.length; m.position.copy(a); m.lookAt(b); m.scale.set(1, 1, Math.max(0.1, a.distanceTo(b))); m.visible = true; m.userData.l = m.userData.L = life; col ? m.material.color.setRGB(...COLORS[col]) : m.material.color.setRGB(2.6, 1.7, 0.7);
  }
  /** Shu kadrda ko'rinadigan nishon chizig'i, k = 0..1 kuchi */
  sight(a, b, k) { const m = this.st[this.sn]; if (!m) return; this.sn++; m.position.copy(a); m.lookAt(b); m.scale.set(0.45 + k * 0.5, 0.45 + k * 0.5, Math.max(0.1, a.distanceTo(b))); m.material.opacity = 0.1 + 0.45 * k * k; m.visible = true; }
  /** Siniq chaqmoq chizig'i */
  bolt(a, b) {
    let p = a; const w = Math.min(0.5, a.distanceTo(b) * 0.12);
    for (let i = 1; i <= 4; i++) { const q = i === 4 ? b : V().lerpVectors(a, b, i / 4).add(_v.set(rand(-w, w), rand(-w, w), rand(-w, w))); this.tracer(p, q, 'blue', 0.16); p = q; }
    this.flash(b, 0.9, 'blue', 0.12); this.burst(b, 8, 4, 'blue', { life: 0.3, size: 0.1 });
  }
  muzzle(pos) { this.flash(pos, 0.55, 'spark', 0.05); this.muzzleLight.position.copy(pos); this.muzzleLight.intensity = 8; }
  hole(pos, n) {
    _q.setFromUnitVectors(_z, n); _m.compose(_v.copy(pos).addScaledVector(n, 0.012), _q, _s.setScalar(rand(0.12, 0.2)));
    this.hm.setMatrixAt(this.hi, _m); this.hm.instanceMatrix.needsUpdate = true; this.hi = (this.hi + 1) % MAXH;
  }
  ring(pos, r, col, life = 0.45) {
    const m = this.rg[this.ri]; this.ri = (this.ri + 1) % this.rg.length; m.position.copy(pos); m.material.color.setRGB(...COLORS[col]); m.visible = true; m.userData.l = m.userData.L = life; m.userData.r = r; m.scale.setScalar(0.1);
  }
  slash(pos, yaw) { const m = this.sl[this.si]; this.si = (this.si + 1) % this.sl.length; m.position.copy(pos); m.rotation.set(rand(-0.25, 0.25), yaw, rand(-0.5, 0.5)); m.visible = true; m.userData.l = m.userData.L = 0.2; }
  debris(pos, n, speed, size = 0.16) {
    for (let i = 0; i < n; i++) {
      const d = this.d[this.di]; this.di = (this.di + 1) % MAXD;
      d.p = (d.p || V()).copy(pos); d.v = (d.v || V()).set(rand(-1, 1), rand(0.3, 1.4), rand(-1, 1)).multiplyScalar(speed * rand(0.4, 1)); d.r = rand(6); d.w = rand(-14, 14); d.s = size * rand(0.4, 1.2); d.l = rand(1.2, 2.4);
      d.a = (d.a || V()).set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
    }
  }
  explosion(pos, r, col = 'fire') {
    this.flash(pos, r * 2.6, col, 0.16); this.ring(_s.copy(pos).setY(Math.max(0.06, pos.y - 0.4)).clone(), r * 1.2, col);
    this.burst(pos, 34, r * 3.2, col, { life: 0.55, size: r * 0.2, grav: 2, drag: 3.5 }); this.burst(pos, 26, r * 5, 'spark', { life: 0.6, size: 0.09 });
    this.burst(pos, 14, r * 1.2, 'haze', { jit: r * 0.3, life: 1.5, size: r * 0.5, grav: -1.6, grow: 1.4, drag: 1.5 }); this.debris(pos, 9, 8);
    this.boomLight.position.copy(pos).y += 0.6; this.boomLight.intensity = 80;
  }
  addShake(v) { this.shake = Math.min(1, this.shake + v); }
  setBullets(list) {
    const n = this.bm.count = Math.min(MAXB, list.length); if (!n) return;
    for (let i = 0; i < n; i++) {
      const b = list[i]; { _q.setFromUnitVectors(_z, _v.copy(b.v).normalize()); _m.compose(b.p, _q, _s.set(b.r, b.r, b.r * 2.4)); this.bm.setMatrixAt(i, _m); }
    }
    this.bm.instanceMatrix.needsUpdate = true;
  }
  setMarks(list) {
    this.marks.forEach((m, i) => { const s = list[i]; m.visible = !!s; if (s) { m.position.copy(s.p).y += 0.05; m.scale.setScalar(s.r); m.material.opacity = 0.18 + 0.35 * (1 - s.t / s.T) + 0.1 * Math.sin(s.t * 30); } });
  }
  reset() { for (const p of this.p) p.l = 0; for (const d of this.d) d.l = 0; for (let i = 0; i < MAXH; i++) this.hm.setMatrixAt(i, ZERO); this.hm.instanceMatrix.needsUpdate = true; this.shake = 0; }

  update(dt) {
    for (let i = this.sn; i < this.st.length; i++) this.st[i].visible = false; this.sn = 0;
    this.shake = damp(this.shake, 0, 5, dt);
    this.muzzleLight.intensity = damp(this.muzzleLight.intensity, 0, 38, dt); this.boomLight.intensity = damp(this.boomLight.intensity, 0, 9, dt);
    const P = this.pg.attributes.position, C = this.pg.attributes.color, S = this.pg.attributes.size;
    for (let i = 0; i < this.max; i++) {
      const p = this.p[i]; if (p.l <= 0) { S.array[i] = 0; continue; }
      p.l -= dt; const k = clamp(p.l / p.L, 0, 1), dr = Math.exp(-p.dr * dt);
      p.vy -= p.g * dt; p.vx *= dr; p.vy *= dr; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.35; }
      P.setXYZ(i, p.x, p.y, p.z); C.setXYZ(i, p.c[0] * k, p.c[1] * k, p.c[2] * k); S.array[i] = p.s * (1 + p.gr * (1 - k));
    }
    P.needsUpdate = C.needsUpdate = S.needsUpdate = true; let any = false;
    for (let i = 0; i < MAXD; i++) {
      const d = this.d[i]; if (d.l > 0) any = true; if (d.l <= 0) { this.dm.setMatrixAt(i, ZERO); continue; }
      d.l -= dt; d.v.y -= 20 * dt; d.p.addScaledVector(d.v, dt); d.r += d.w * dt; if (d.p.y < 0.05) { d.p.y = 0.05; d.v.multiplyScalar(0.45); d.v.y = Math.abs(d.v.y); d.w *= 0.5; }
      this.dm.setMatrixAt(i, _m.compose(d.p, _q.setFromAxisAngle(d.a, d.r), _s.setScalar(d.s * Math.min(1, d.l * 2))));
    }
    this.dm.visible = any; if (any) this.dm.instanceMatrix.needsUpdate = true;
    for (const m of this.tr) if (m.visible) { m.userData.l -= dt; m.material.opacity = Math.max(0, m.userData.l / m.userData.L); m.visible = m.userData.l > 0; }
    for (const m of this.fl) if (m.visible) { m.userData.l -= dt; m.material.opacity = Math.max(0, m.userData.l / m.userData.L); m.visible = m.userData.l > 0; }
    for (const m of this.sl) if (m.visible) { m.userData.l -= dt; const k = Math.max(0, m.userData.l / m.userData.L); m.material.opacity = k * k; m.scale.setScalar(1.15 - k * 0.3); m.visible = k > 0; }
    for (const m of this.rg) if (m.visible) { m.userData.l -= dt; const k = m.userData.l / m.userData.L; m.material.opacity = Math.max(0, k); m.scale.setScalar(Math.max(0.01, m.userData.r * (1 - k * k))); m.visible = k > 0; }
  }
}
