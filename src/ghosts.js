import * as THREE from 'three';
import { write } from './lite.js';

const N = 6, LIFE = 0.34, ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _c = new THREE.Color();
/** Anime uslubidagi soya izi: pozaning nusxasi ko'k kontur bo'lib qoladi va so'nadi (InstancedMesh, arzon). */
export class Ghosts {
  constructor(scene, root, body) {
    this.root = root; this.i = 0; this.life = new Float32Array(N); this.pow = new Float32Array(N); this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 c;varying vec3 n;varying vec3 v;void main(){c=instanceColor;vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
      fragmentShader: 'varying vec3 c;varying vec3 n;varying vec3 v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),1.6);gl_FragColor=vec4(c*(f*.85+.05),1.);}',
    });
    this.parts = []; root.updateMatrixWorld(true);
    if (body) {        // telefon: izning har nusxasi bitta chizish
      const n = body.userData.bones.length; this.lite = Array.from({ length: 3 }, () => {
        const u = { uB: { value: new Float32Array(n * 16) }, c: { value: new THREE.Color() } }, o = new THREE.Mesh(body.geometry, new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
          vertexShader: `attribute float bi;uniform mat4 uB[${n}];varying float f;void main(){mat4 B=uB[int(bi+.5)];vec4 m=viewMatrix*B*vec4(position,1.);f=1.-abs(dot(normalize(mat3(viewMatrix)*mat3(B)*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}`,
          fragmentShader: 'uniform vec3 c;varying float f;void main(){gl_FragColor=vec4(c*(pow(clamp(f,0.,1.),1.6)*.85+.05),1.);}',
        })); o.frustumCulled = false; o.visible = false; this.group.add(o); return { o, u, l: 0, p: 0 };
      }); this.bones = body.userData.bones; this.n = 0; return;
    }
    root.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.normal || o.geometry.attributes.position.count < 1600) return;      // mayda qismlar izda bilinmaydi
      const m = new THREE.InstancedMesh(o.geometry, mat, N); m.frustumCulled = false; for (let i = 0; i < N; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, _c.setRGB(0, 0, 0)); } this.group.add(m); this.parts.push([o, m]);
    });
  }
  snap(power) {
    if (this.lite) { const g = this.lite[this.n = (this.n + 1) % this.lite.length]; this.root.updateMatrixWorld(true); write(this.bones, this.root, g.u.uB.value); g.l = LIFE; g.p = power; g.o.visible = this.group.visible = true; return; }
    const i = this.i; this.i = (i + 1) % N; this.life[i] = LIFE; this.pow[i] = power; this.root.updateMatrixWorld(true);
    for (const [o, m] of this.parts) { m.setMatrixAt(i, o.parent.visible ? o.matrixWorld : ZERO); m.instanceMatrix.needsUpdate = true; } this.group.visible = true;
  }
  update(dt) {
    if (!this.group.visible) return; let any = false;
    if (this.lite) { for (const g of this.lite) if (g.l > 0) { g.l = Math.max(0, g.l - dt); const q = g.l / LIFE, k = Math.min(1, (1 - q) / 0.28) * q * g.p; g.u.c.value.setRGB(0.012 * k, 0.07 * k, 0.24 * k); g.o.visible = g.l > 0; any ||= g.o.visible; } this.group.visible = any; return; }
    for (let i = 0; i < N; i++) { const was = this.life[i] > 0; this.life[i] = Math.max(0, this.life[i] - dt); if (!was) continue; any = true; const q = this.life[i] / LIFE, k = Math.min(1, (1 - q) / 0.28) * q * this.pow[i];        // avval yo'q, orqada qolgach paydo bo'ladi
      _c.setRGB(0.012 * k, 0.07 * k, 0.24 * k); for (const [, m] of this.parts) { m.setColorAt(i, _c); m.instanceColor.needsUpdate = true; if (!this.life[i]) { m.setMatrixAt(i, ZERO); m.instanceMatrix.needsUpdate = true; } } }
    this.group.visible = any;
  }
}
