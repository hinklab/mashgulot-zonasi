import * as THREE from 'three';
import { V, damp, clamp, smooth } from './util.js';

const HITS = 4;
/** O'yinchi atrofidagi qalqon pufagi: cheti yonadi, o'q tekkan joydan to'lqin tarqaladi */
export class Bubble {
  constructor(scene) {
    this.hits = Array.from({ length: HITS }, () => new THREE.Vector4(0, 1, 0, 9)); this.i = 0; this.k = 0;
    this.m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 }, h: { value: this.hits } },
      vertexShader: 'varying vec3 n,o,v;void main(){o=position;vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader: `uniform float k,t;uniform vec4 h[${HITS}];varying vec3 n,o,v;void main(){vec3 p=normalize(o);float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.4);
        float a=atan(p.x,p.z)*4.,b=p.y*7.,g=smoothstep(.9,1.,max(abs(sin(b*1.6+t)),abs(sin(a+floor(b*.51)*.8))))*.10;
        float r=0.;for(int i=0;i<${HITS};i++){float d=acos(clamp(dot(p,h[i].xyz),-1.,1.)),w=h[i].w*3.4;r+=smoothstep(.34,0.,abs(d-w))*max(0.,1.-h[i].w*1.7)*1.5+smoothstep(.5,0.,d)*max(0.,1.-h[i].w*4.);}
        gl_FragColor=vec4(vec3(.62,.3,1.)*(f*1.15+g*(.35+f)+.03)*k+vec3(.85,.62,1.)*r*k,1.);}`,
    })); this.m.visible = false; this.m.frustumCulled = false; scene.add(this.m);
  }
  /** Zarba kelgan tomonda to'lqin */
  hit(from, c) { const h = this.hits[this.i++ % HITS]; if (from) _d.subVectors(from, c).normalize(); else _d.set(0, 1, 0); h.set(_d.x, _d.y, _d.z, 0); }
  /** left - qolgan soniya, low - o'tirgan holat (pufak kichrayadi) */
  update(dt, left, x, y, z, low) {
    this.k = damp(this.k, left > 0 ? 1 : 0, left > 0 ? 10 : 14, dt); this.m.visible = this.k > 0.02; if (!this.m.visible) return; const u = this.m.material.uniforms; u.t.value += dt;
    for (const h of this.hits) h.w += dt; u.k.value = this.k * (left > 0 && left < 1.8 ? 0.55 + 0.45 * Math.sin(left * 14) : 1);
    this.h = damp(this.h ?? 1, low ? 0.72 : 1, 10, dt); const s = smooth(clamp(this.k * 1.1, 0, 1)); this.m.position.set(x, y + 1.05 * this.h, z); this.m.scale.set(1.12 * s, 1.3 * s * this.h, 1.12 * s);
  }
}
const _d = V();
