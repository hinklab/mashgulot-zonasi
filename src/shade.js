import * as THREE from 'three';
import { clamp, smooth, seeded } from './util.js';

/** Choksiz takrorlanadigan shovqin (0..1), size x size */
export function fbm(size, seed, cells = 8, oct = 4) {
  const out = new Float32Array(size * size); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++, cells *= 2, amp *= 0.5) {
    const rnd = seeded(seed + o * 131), G = Float32Array.from({ length: cells * cells }, rnd); sum += amp;
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * cells, y0 = Math.floor(fy), ty = smooth(fy - y0), a = (y0 % cells) * cells, b = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells, x0 = Math.floor(fx), tx = smooth(fx - x0), c = x0 % cells, d = (x0 + 1) % cells;
        const p = G[a + c] + (G[a + d] - G[a + c]) * tx, q = G[b + c] + (G[b + d] - G[b + c]) * tx; out[y * size + x] += (p + (q - p) * ty) * amp;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = clamp((out[i] / sum - 0.5) * 1.7 + 0.5, 0, 1);
  return out;
}
export function dataTex(size, f, repeat = true, rows = size) {
  const n = size * rows, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const c = f(i, i % size, (i / size) | 0); for (let k = 0; k < 4; k++) d[i * 4 + k] = clamp(c[k] ?? 1, 0, 1) * 255; }
  const t = new THREE.DataTexture(d, size, rows); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
/** Rasm bilan birga chizilgan balandlikdan normal xarita */
function normalFrom(H, s, k) {
  const c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), im = g.createImageData(s, s), d = im.data, w = s - 1;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (H[y * s + ((x + 1) & w)] - H[y * s + ((x - 1) & w)]) * k, dy = (H[((y + 1) & w) * s + x] - H[((y - 1) & w) * s + x]) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * s + x) * 4;
    d[i] = (-dx * l * 0.5 + 0.5) * 255; d[i + 1] = (dy * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}
/**
 * draw(g, h, s): g - rang, h - balandlik (kulrang, 128 = tekis). grain - mayda g'adir-budurlik kuchi.
 * Qaytaradi: { map, normalMap }
 */
export function surface(size, draw, { k = 5, grain = 0.05, tone = 0.12, seed = 3 } = {}, lite = false) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; }, a = mk(), b = mk(), g = a.getContext('2d'), h = b.getContext('2d', { willReadFrequently: true });
  h.fillStyle = '#808080'; h.fillRect(0, 0, size, size); draw(g, h, size);
  const N = fbm(size, seed, 16, 5), I = g.getImageData(0, 0, size, size), D = I.data, Q = h.getImageData(0, 0, size, size).data, H = new Float32Array(size * size);
  for (let i = 0; i < H.length; i++) { const n = N[i] - 0.5, m = 1 + n * tone * 2; D[i * 4] *= m; D[i * 4 + 1] *= m; D[i * 4 + 2] *= m; H[i] = Q[i * 4] / 255 + n * grain; }
  // Telefonda alohida normal xarita yo'q: bo'rtma yorug'i rasmning o'ziga tushiriladi
  if (lite) for (let y = 0, w = size - 1; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, v = clamp(1 + ((H[y * size + ((x + 1) & w)] - H[y * size + ((x - 1) & w)]) * 0.5 + (H[((y + 1) & w) * size + x] - H[((y - 1) & w) * size + x]) * 0.8) * k * 0.4, 0.45, 1.7); D[i * 4] *= v; D[i * 4 + 1] *= v; D[i * 4 + 2] *= v; }
  g.putImageData(I, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = lite ? 2 : 8; return t; }; if (lite) return { map: tex(a, true) };
  return { map: tex(a, true), normalMap: tex(normalFrom(H, size, k), false) };
}

let _noise;
/** R - yirik dog', G - mayda dog', B - erish naqshi */
export function noiseTex() {
  if (_noise) return _noise; const s = 256, a = fbm(s, 11, 6, 5), b = fbm(s, 23, 32, 3), c = fbm(s, 47, 12, 4);
  return (_noise = dataTex(s, (i) => [a[i], b[i], c[i], 1]));
}

const V_IN = 'varying vec3 vOP;varying vec3 vON;varying vec3 vMR;\n', V_SET = '#include <begin_vertex>\nvOP=position;';
/**
 * Robot materiali: qirralari yeyilgan, dog'li metall, chetida yumshoq nur va erib paydo bo'lish.
 * userData.u: uDis 0..1 (1 = ko'rinmaydi), uHeat 0..1 (qizish), uRim (chet nuri rangi)
 */
export function robotMat(o, { rim = 0x35589c, power = 0.42, basic = false } = {}) {
  const m = basic ? new THREE.MeshBasicMaterial(o) : new THREE.MeshStandardMaterial(o);
  const u = (m.userData.u = { uDis: { value: 0 }, uHeat: { value: 0 }, uRim: { value: new THREE.Color(rim).multiplyScalar(power) }, uNoise: { value: noiseTex() } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = V_IN + (basic ? '' : 'attribute vec3 mr;\n') + s.vertexShader.replace('#include <begin_vertex>', V_SET + (basic ? 'vON=vec3(0.,1.,0.);vMR=vON;' : 'vON=normal;vMR=mr;'));
    let f = V_IN + 'uniform float uDis,uHeat;uniform vec3 uRim;uniform sampler2D uNoise;float dEdge;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      dEdge=0.;if(uDis>0.001){float q=texture2D(uNoise,vOP.xy*.9+vOP.zy*.55).b-uDis*1.12+.06;if(q<0.)discard;dEdge=smoothstep(.09,0.,q);}`);
    if (basic) f = f.replace('#include <opaque_fragment>', 'outgoingLight+=vec3(.6,1.5,3.6)*dEdge;\n#include <opaque_fragment>');
    else f = f.replace('#include <roughnessmap_fragment>', `
      vec3 aN=abs(vON);vec2 sq=aN.y>max(aN.x,aN.z)?vOP.xz:(aN.x>aN.z?vOP.zy:vOP.xy);vec4 nz=texture2D(uNoise,sq*.8);float fine=texture2D(uNoise,sq*3.1).g;
      float crv=length(fwidth(vON))/max(length(fwidth(vOP)),1e-5);float edge=smoothstep(16.,50.,crv)*smoothstep(.25,.6,fine+nz.r*.35)*vMR.z;
      diffuseColor.rgb*=.75+.55*nz.r;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.48,.46),edge*.5);
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(vMR.x+(fine-.5)*.35+(nz.r-.5)*.2-edge*.12,.08,1.);`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=vMR.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.2);totalEmissiveRadiance+=uRim*fr;
      totalEmissiveRadiance+=vec3(1.5,.2,.03)*uHeat*(.05+.22*smoothstep(.45,.8,nz.r)+edge*.35+fr*.9);totalEmissiveRadiance+=vec3(.6,1.5,3.6)*dEdge;}`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (basic ? 'robotB' : 'robot'); return m;
}
/** Tayyor materialga yumshoq chet nuri qo'shadi (personaj qorong'ida ham ajralib turadi) */
export function addRim(m, color, power = 1) {
  const u = { uRim: { value: new THREE.Color(color).multiplyScalar(power) } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.fragmentShader = 'uniform vec3 uRim;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uRim*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.)*(.35+.65*clamp(normal.y+.4,0.,1.));'); };
  m.customProgramCacheKey = () => 'rim'; return m;
}
/**
 * Xaritaga bog'liq umumiy qiymatlar (world.use() qo'yadi): uMap - yer rasmi joyi, uLamp va uFloorLamp - oldindan hisoblangan chiroq nuri,
 * uTorch - qo'l fonari: joyi (x, z) va yo'nalishi, uzunligi - kuchi (0 - o'chiq);
 * uLit - shu z dan narida chiroqlar hali yonmagan, uFar - (o'yinchi z, 1): kompyuterda uzoqdagi chiroqlar tayyor rasmdan olinadi
 */
export const MAP = { uMap: { value: new THREE.Vector4(-32, -32, 1 / 64, 1 / 64) }, uLit: { value: -1e4 }, uFar: { value: new THREE.Vector2() }, uLamp: { value: null }, uFloorLamp: { value: null }, uTorch: { value: new THREE.Vector4() } };
export const LAMP = 'uniform sampler2D uLamp,uFloorLamp;uniform vec4 uMap;uniform float uLit;float litAt(float z){return smoothstep(uLit-5.,uLit,z);}vec3 lampAt(vec2 p){vec3 e=texture2D(uLamp,(p-uMap.xy)*uMap.zw).rgb;return e*e*8.*litAt(p.y);}\nuniform vec4 uTorch;vec3 torchAt(vec3 p,vec3 n){float k=length(uTorch.zw);if(k<.01)return vec3(0.);vec2 d=p.xz-uTorch.xy;float l=length(d)+.001;d/=l;float c=smoothstep(.7,.97,dot(d,uTorch.zw/k))*smoothstep(26.,3.,l)*smoothstep(.2,2.,l)+.32*smoothstep(5.,.5,l);return vec3(.86,.94,1.)*(k*c*(.25+.75*mix(max(0.,-dot(n.xz,d)),.62,smoothstep(.5,.8,n.y)))*smoothstep(6.5,1.,p.y)*(1.-litAt(p.z)));}\n';
/** Chirog'i yonmagan joy qorong'i turadi */
export const DARK = 'outgoingLight*=mix(.2,1.,litAt(vWP.z));outgoingLight+=diffuseColor.rgb*torchAt(vWP,normalize(vWN));\n#include <opaque_fragment>';
const FAR = 'uniform vec2 uFar;\n';
const W_IN = 'varying vec3 vWP;varying vec3 vWN;\n', W_SET = '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;vWN=mat3(modelMatrix)*normal;';
/** Xarita materiali: yerga yaqin joyi qorayadi, yirik dog'lar takrorlanishni yashiradi */
export function worldMat(o) {
  const m = new THREE.MeshStandardMaterial(o), u = { uNoise: { value: noiseTex() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = W_IN + s.vertexShader.replace('#include <begin_vertex>', W_SET);
    Object.assign(s.uniforms, MAP); s.fragmentShader = W_IN + LAMP + FAR + 'uniform sampler2D uNoise;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', `
      float up=smoothstep(.5,.8,vWN.y);vec2 wq=up>.5?vWP.xz:vec2(vWP.x+vWP.z,vWP.y);float big=texture2D(uNoise,wq*.07).r,mid=texture2D(uNoise,wq*.31).r;
      diffuseColor.rgb*=.66+.62*big;float ao=mix(mix(.5,1.,smoothstep(-.1,1.1,vWP.y)),1.,up);diffuseColor.rgb*=ao;
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+(mid-.5)*.45,.12,1.);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if(uFar.y>0.){float k=smoothstep(9.,17.,abs(vWP.z-uFar.x));if(k>0.){vec3 a=lampAt(vWP.xz+vWN.xz*1.4),b=lampAt(vWP.xz-vWN.xz*1.4);float la=a.r+a.b,lb=b.r+b.b;float f=mix(clamp(.42+2.4*(la-lb)/(la+lb+.02),.05,1.),.8,up);reflectedLight.directDiffuse+=BRDF_Lambert(diffuseColor.rgb)*a*f*k;}}`)
      .replace('#include <opaque_fragment>', DARK);
  };
  m.customProgramCacheKey = () => 'world'; return m;
}
/** Zamin: uGround.r - to'siqlar atrofidagi soya, .g - nam joylar, .b - darvoza chirog'i shu'lasi */
export function groundMat(o, ground) {
  const m = new THREE.MeshStandardMaterial(o), u = { uNoise: { value: noiseTex() }, uGround: { value: ground } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = W_IN + s.vertexShader.replace('#include <begin_vertex>', W_SET);
    Object.assign(s.uniforms, MAP); s.fragmentShader = W_IN + LAMP + FAR + 'uniform sampler2D uNoise,uGround;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', `
      vec4 gr=texture2D(uGround,(vWP.xz-uMap.xy)*uMap.zw);float big=texture2D(uNoise,vWP.xz*.043).r,mid=texture2D(uNoise,vWP.xz*.37).r;
      float wet=smoothstep(.635,.69,gr.g+(mid-.5)*.14);diffuseColor.rgb*=(.58+.75*big)*gr.r;diffuseColor.rgb*=mix(1.,.5,wet);
      #include <roughnessmap_fragment>
      roughnessFactor=mix(clamp(roughnessFactor+(mid-.5)*.3,.3,1.),.13,wet);`)
      .replace('#include <normal_fragment_maps>', 'vec3 flatN=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,flatN,wet*.94));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.3,.026,.012)*gr.b*gr.b*(.4+.6*wet);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if(uFar.y>0.){vec3 le=texture2D(uFloorLamp,(vWP.xz-uMap.xy)*uMap.zw).rgb;reflectedLight.directDiffuse+=BRDF_Lambert(diffuseColor.rgb)*le*le*8.*litAt(vWP.z)*smoothstep(9.,17.,abs(vWP.z-uFar.x));}`)
      .replace('#include <opaque_fragment>', DARK);
  };
  m.customProgramCacheKey = () => 'ground'; return m;
}
