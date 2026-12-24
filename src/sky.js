import * as THREE from 'three';
import { noiseTex } from './shade.js';

export const MOON = new THREE.Vector3(26, 27, 15).normalize();
const HORIZON = 0x26334f;

/** Tungi osmon: hammasi shaderda, shuning uchun choki va kattalashgan piksellari yo'q */
export function buildSky(scene) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { n: { value: noiseTex() }, t: { value: 0 }, moon: { value: MOON } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform sampler2D n;uniform float t;uniform vec3 moon;
      float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);
        vec3 c=mix(vec3(.042,.075,.165),vec3(.0045,.009,.03),pow(y,.42));c+=vec3(.21,.085,.035)*exp(-y*13.)*(.65+.35*sin(atan(v.z,v.x)*2.+.8));c+=vec3(.012,.05,.075)*exp(-y*4.5);
        vec3 g=v*150.;vec3 id=floor(g);float r=h3(id);float star=smoothstep(.34,.0,length(fract(g)-.5))*step(.9955,r);star*=.5+.5*sin(t*(1.+r*3.)+r*900.);
        vec2 q=v.xz/(v.y+.22);float cl=texture2D(n,q*.09+t*.0009).r*.62+texture2D(n,q*.27-t*.0014).r*.38;cl=smoothstep(.46,.86,cl)*smoothstep(.02,.22,v.y);
        float mu=max(dot(v,moon),0.);float disk=smoothstep(.99885,.99905,mu);float cr=texture2D(n,(v.xy-moon.xy)*7.).r;
        c+=vec3(.95,1.1,1.5)*star*1.6*(1.-cl)*smoothstep(.0,.25,v.y)*(1.-disk);
        c=mix(c,vec3(.035,.05,.095)+vec3(.34,.42,.6)*pow(mu,14.)*.75,cl*.72);
        c+=vec3(.16,.24,.44)*pow(mu,60.)*.5+vec3(.05,.08,.17)*pow(mu,7.)*.5;c=mix(c,vec3(2.1,2.35,2.8)*(.6+.55*cr),disk*(1.-cl*.55));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(150, 40, 24), m); s.frustumCulled = false; scene.add(s); s.renderOrder = 5; m.userData.mesh = s; scene.fog = new THREE.FogExp2(HORIZON, 0.0125); return m;
}
/** Telefon: osmon bir marta kub rasmga chiziladi, keyin har pikselda bitta o'qish yetadi */
export function bakeSky(renderer, m) {
  const mesh = m.userData.mesh, end = m.fragmentShader.indexOf('gl_FragColor'), rt = new THREE.WebGLCubeRenderTarget(768, { generateMipmaps: false }), s = new THREE.Scene(), cam = new THREE.CubeCamera(0.1, 300, rt);
  const b = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: m.uniforms, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader.slice(0, end) + 'gl_FragColor=vec4(sqrt(clamp(c/4.,0.,1.)),1.);}' }); s.add(new THREE.Mesh(mesh.geometry, b)); cam.update(renderer, s); b.dispose();
  mesh.geometry = new THREE.SphereGeometry(150, 16, 10); mesh.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { c: { value: rt.texture } }, vertexShader: m.vertexShader, fragmentShader: 'varying vec3 d;uniform samplerCube c;void main(){vec3 q=textureCube(c,d).rgb;gl_FragColor=vec4(q*q*4.,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
}

/** Metall va nam zaminda aks etadigan muhit: oy, zavod chiroqlari, tun */
export function buildEnv(renderer) {
  const s = new THREE.Scene(), add = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  const g = new THREE.SphereGeometry(50, 32, 20), col = new Float32Array(g.attributes.position.count * 3), a = new THREE.Color(), top = new THREE.Color(0x24365f), hor = new THREE.Color(0x5a719f), low = new THREE.Color(0x1b1c24);
  for (let i = 0; i < col.length / 3; i++) { const y = g.attributes.position.getY(i) / 50; a.copy(hor).lerp(y > 0 ? top : low, Math.min(1, Math.abs(y) * (y > 0 ? 1.5 : 4))); a.toArray(col, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  add(0xcfe0ff, 15, 13, 13, 26, 27, 15); add(0x9fc0ff, 2.4, 40, 9, -20, 24, -25); add(0xff9a55, 7, 9, 4, -30, 5, -14); add(0xff9a55, 7, 9, 4, 30, 5, -12); add(0xff9a55, 5, 7, 4, -12, 5, 32); add(0x4aa8ff, 5, 4, 14, 14, 7, -32); add(0xff5a35, 3, 8, 3, 0, 4, 36);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.02).texture; p.dispose(); return t;
}

/** Havodagi mayda zarralar: kamera atrofida, juda xira */
export function buildMotes(scene, n) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), k = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random() * 30; p[i * 3 + 1] = Math.random() * 9; p[i * 3 + 2] = Math.random() * 30; k[i] = Math.random(); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, h: { value: 700 } },
    vertexShader: 'attribute float k;uniform float t,h;uniform vec3 c;varying float a;varying float w;void main(){vec3 p=position+vec3(sin(t*.3+k*40.)*.8+t*.22,sin(t*.22+k*70.)*.5+t*.06*k,cos(t*.26+k*50.)*.8);p.x=mod(p.x-c.x+15.,30.)-15.+c.x;p.z=mod(p.z-c.z+15.,30.)-15.+c.z;p.y=mod(p.y,9.);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(h*(.012+.018*k)/-m.z,7.);a=(.35+.65*sin(t*(.6+k)+k*90.))*smoothstep(1.2,3.5,-m.z)*smoothstep(17.,9.,-m.z);w=step(.8,k);}',
    fragmentShader: 'varying float a;varying float w;void main(){float r=smoothstep(.5,.1,length(gl_PointCoord-.5));gl_FragColor=vec4(mix(vec3(.10,.14,.22),vec3(.5,.2,.06),w)*r*max(a,0.),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; scene.add(o); return m;
}
