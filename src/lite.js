import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MOON } from './sky.js';
import { MAP as U, LAMP, DARK } from './shade.js';
import { clamp } from './util.js';

/**
 * Telefon uchun yengil chizish usuli.
 * - xarita chiroqlari oldindan hisoblanib, kichik rasmga yozib qo'yiladi (har pikselda 5 ta chiroq hisoblanmaydi);
 * - har personaj va robot bitta chizish buyrug'i bilan chiqadi (qismlar holati matritsalar ro'yxatida);
 * - soya xaritasi faqat qimirlamaydigan narsalar uchun, bir marta chiziladi; qahramonlar tagida yumshoq dog'.
 */
const K = 8;

/** lights: [{ x, y, z, c: Color, i, cut, decay }], area - rasm qoplaydigan joy. Qaytadi: lamp - devor va qahramonlar uchun, floor - yer uchun */
export function bakeLamps(lights, area) {
  const bake = (n, h, floor) => {
    const S = Math.round(area.w * n), D = Math.round(area.h * n), d = new Uint8Array(S * D * 4);
    for (let j = 0; j < D; j++) for (let i = 0; i < S; i++) {
      const X = (i + 0.5) / n + area.x0, Z = (j + 0.5) / n + area.z0, e = [0, 0, 0];
      for (const l of lights) { if (Math.abs(Z - l.z) > l.cut) continue; const dy = l.y - h, r = Math.hypot(X - l.x, dy, Z - l.z), w = clamp(1 - (r / l.cut) ** 4, 0, 1), k = l.i * Math.pow(Math.max(r, 1), -l.decay) * w * w * (floor ? dy / r : 0.85); e[0] += l.c.r * k; e[1] += l.c.g * k; e[2] += l.c.b * k; }
      for (let q = 0; q < 3; q++) d[(j * S + i) * 4 + q] = Math.sqrt(clamp(e[q] / K, 0, 1)) * 255; d[(j * S + i) * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(d, S, D); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  };
  return { lamp: bake(1, 1.3, false), floor: bake(2, 0, true) };
}

/** Bitta apparat namunasi yetarli: chetlari baribir yumshoq */
export function cheapShadows() {
  const C = THREE.ShaderChunk, s = C.shadowmap_pars_fragment, a = s.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;'), b = s.indexOf(') * 0.2;', a);
  if (a > 0 && b > 0) C.shadowmap_pars_fragment = s.slice(0, a) + 'shadow=texture(shadowMap,shadowCoord.xyz);' + s.slice(b + 8);
}

const W_IN = 'varying vec3 vWP;varying vec3 vWN;\n', W_SET = '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;vWN=mat3(modelMatrix)*normal;';
/** Xarita: rasm, yerga yaqin joyda qorayish va tayyor chiroq nuri */
export function liteWorld(o) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = W_IN + s.vertexShader.replace('#include <begin_vertex>', W_SET);
    s.fragmentShader = W_IN + LAMP + s.fragmentShader
      .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\nvec3 wn=normalize(vWN);float up=smoothstep(.5,.8,wn.y);diffuseColor.rgb*=mix(mix(.5,1.,smoothstep(-.1,1.1,vWP.y)),1.,up);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {vec3 a=lampAt(vWP.xz+wn.xz*1.4),b=lampAt(vWP.xz-wn.xz*1.4);float la=a.r+a.b,lb=b.r+b.b;float f=mix(clamp(.42+2.4*(la-lb)/(la+lb+.02),.05,1.),.8,up);reflectedLight.directDiffuse+=BRDF_Lambert(diffuseColor.rgb)*a*f;}`).replace('#include <opaque_fragment>', DARK);
  };
  m.customProgramCacheKey = () => 'liteW'; return m;
}
export function liteGround(map, ground) {
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uGround: { value: ground } }); s.vertexShader = W_IN + s.vertexShader.replace('#include <begin_vertex>', W_SET);
    s.fragmentShader = W_IN + LAMP + 'uniform sampler2D uGround;\n' + s.fragmentShader
      .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\nvec2 gu=(vWP.xz-uMap.xy)*uMap.zw;vec4 gr=texture2D(uGround,gu);float wet=smoothstep(.635,.69,gr.g);diffuseColor.rgb*=gr.r*mix(1.,.5,wet);vec3 le=texture2D(uFloorLamp,gu).rgb;le*=le*8.*litAt(vWP.z);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse+=BRDF_Lambert(diffuseColor.rgb)*le;
        {vec3 v=normalize(vViewPosition);float fr=pow(1.-clamp(dot(normal,v),0.,1.),4.);float g=pow(max(dot(normal,normalize(v+directionalLights[0].direction)),0.),70.);
        totalEmissiveRadiance+=vec3(.3,.026,.012)*gr.b*gr.b*(.4+.6*wet)+wet*(vec3(.05,.085,.17)*(.12+fr)+le*(.012+.1*fr)+vec3(.5,.6,.8)*g);}`).replace('#include <opaque_fragment>', DARK);
  };
  m.customProgramCacheKey = () => 'liteG'; return m;
}

/* ---------- Qahramonlar: bitta material, rangi har nuqtada ---------- */
/** sp: x - yaltirashi, y - o'zi yonadigan qism (1 ko'z, 2 yadro, 3 doimiy) */
export function actorMat({ bones = 0, rim = 0x35589c, power = 0.4, robot = false } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }), u = (m.userData.u = { uRim: { value: new THREE.Color(rim).multiplyScalar(power) }, uDis: { value: 0 }, uHeat: { value: 0 }, uCut: { value: new THREE.Vector2(0, 3) }, uEye: { value: new THREE.Color() }, uCore: { value: new THREE.Color() } });
  if (bones) u.uB = { value: new Float32Array(bones * 16) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, u);
    let v = 'attribute vec2 sp;varying vec4 vEm;varying vec3 vLamp;varying vec2 vSp;varying float vAl;uniform vec3 uEye,uCore;' + (robot ? 'uniform float uDis;uniform vec2 uCut;' : '') + (bones ? `attribute float bi;uniform mat4 uB[${bones}];` : '') + LAMP + s.vertexShader;
    if (bones) v = v.replace('#include <beginnormal_vertex>', 'mat4 B=uB[int(bi+.5)];vec3 objectNormal=mat3(B)*normal;').replace('#include <begin_vertex>', 'vec3 transformed=(B*vec4(position,1.)).xyz;');
    s.vertexShader = v.replace('#include <project_vertex>', `
      vSp=vec2(sp.x,0.);vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz,wn=normalize(mat3(modelMatrix)*objectNormal);
      ${robot ? 'if(uDis>.001){float top=uCut.x+uCut.y*(1.-uDis);vSp.y=smoothstep(.4,0.,top-wp.y);transformed.y+=min(0.,top-wp.y);}' : ''}
      vAl=1.-.5*min(sp.x,1.);vEm=sp.y<.5?vec4(0.):vec4(sp.y<1.5?uEye:sp.y<2.5?uCore:color,1.);
      vLamp=lampAt(wp.xz+wn.xz*1.2)*(.5+.35*wn.y)+torchAt(wp,wn)*2.2;
      #include <project_vertex>`);
    s.fragmentShader = 'varying float vAl;varying vec4 vEm;varying vec3 vLamp;varying vec2 vSp;uniform vec3 uRim;uniform float uHeat;\n' + s.fragmentShader
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse=(reflectedLight.directDiffuse+BRDF_Lambert(diffuseColor.rgb)*vLamp)*vAl;reflectedLight.indirectDiffuse*=vAl;
        {vec3 v=normalize(vViewPosition);float nv=clamp(dot(normal,v),0.,1.),fr=1.-nv;fr*=fr*fr;vec3 r=reflect(-v,normal);float ry=dot(r,viewMatrix[1].xyz);
        float g=max(dot(normal,normalize(v+directionalLights[0].direction)),0.);g*=g;g*=g;g*=g;g*=g;g*=g;
        totalEmissiveRadiance+=uRim*fr+vSp.x*((diffuseColor.rgb+.03)*(mix(vec3(.02,.02,.03),vec3(.3,.44,.78),smoothstep(.0,.8,ry)*(.45+.55*smoothstep(-.2,.6,r.x)))+vLamp*.09)+vec3(.55,.66,.85)*g*(.25+diffuseColor.rgb))${robot ? '+vec3(1.1,.09,.04)*.7*smoothstep(7.,20.,length(vViewPosition))*(1.-nv)+vec3(1.5,.2,.03)*uHeat*(.045+fr*.5)+vec3(.35,.9,2.2)*vSp.y' : ''};}`)
      .replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,vEm.rgb,vEm.a);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'liteA' + bones + robot; return m;
}

/**
 * Uzoqdagi raqib atrofidagi qizil chiziq. Model ekranda bir tekis kengaytirilib, faqat orqa tomoni chiziladi;
 * biroz orqaga surilgani uchun ichki chiziqlar chiqmaydi. Qalinligi masofaga bog'liq emas, shuning uchun kichkina robot ham fondan ajraladi.
 */
function outlineMat(bones, u) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uB: u.uB, uDis: u.uDis, uW: { value: 1 } },
    vertexShader: `attribute float bi;uniform mat4 uB[${bones}];uniform float uDis,uW;void main(){mat4 B=uB[int(bi+.5)];vec4 p=viewMatrix*B*vec4(position,1.);vec3 n=normalize(mat3(viewMatrix)*mat3(B)*normal);
      p.xyz*=1.+.45/max(.5,-p.z);vec4 c=projectionMatrix*p;float a=projectionMatrix[0][0]/projectionMatrix[1][1],l=length(n.xy);if(l>.001)c.xy+=n.xy/l*vec2(a,1.)*uW*(.0042+.0028*smoothstep(8.,24.,-p.z))*c.w;gl_Position=uDis>.02?vec4(2.,2.,2.,1.):c;}`,
    fragmentShader: 'void main(){gl_FragColor=vec4(.93,.17,.12,1.);}',
  });
}

/** Bir xil nuqtalarni birlashtiradi: videokarta har nuqtani bir marta hisoblaydi */
function weld(g) {
  const names = Object.keys(g.attributes), A = names.map((n) => g.attributes[n]), n = A[0].count, src = g.index, total = src ? src.count : n, Q = { position: 2e4, normal: 60, color: 500, uv: 4000 };
  const w = A.reduce((s, a) => s + a.itemSize, 0), key = new Int32Array(n * w); let o = 0;
  A.forEach((a, k) => { const q = Q[names[k]] || 100; for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) key[i * w + o + c] = Math.round(a.array[i * a.itemSize + c] * q); o += a.itemSize; });
  let cap = 16; while (cap < n * 2) cap *= 2; const tab = new Int32Array(cap).fill(-1), map = new Int32Array(n), keep = [];
  for (let i = 0; i < n; i++) {
    let h = 2166136261; for (let c = 0; c < w; c++) h = Math.imul(h ^ key[i * w + c], 16777619); h = (h ^ (h >>> 15)) & (cap - 1);
    for (;;) { const t = tab[h]; if (t < 0) { tab[h] = i; map[i] = keep.length; keep.push(i); break; } let same = true; for (let c = 0; c < w; c++) if (key[t * w + c] !== key[i * w + c]) { same = false; break; } if (same) { map[i] = map[t]; break; } h = (h + 1) & (cap - 1); }
  }
  const out = new THREE.BufferGeometry(); A.forEach((a, k) => { const s = a.itemSize, d = new Float32Array(keep.length * s); for (let i = 0; i < keep.length; i++) for (let c = 0; c < s; c++) d[i * s + c] = a.array[keep[i] * s + c]; out.setAttribute(names[k], new THREE.BufferAttribute(d, s)); });
  const idx = []; for (let i = 0; i + 2 < total; i += 3) { const a = map[src ? src.array[i] : i], b = map[src ? src.array[i + 1] : i + 1], c = map[src ? src.array[i + 2] : i + 2]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  out.setIndex(keep.length > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1)); return out;
}
/** Materialning nuqtaga yoziladigan rangi */
const hue = (m) => { const c = m.color ? m.color.clone() : new THREE.Color(1, 1, 1); if (m.emissive && m.emissiveIntensity) c.add(m.emissive.clone().multiplyScalar(m.emissiveIntensity * 0.6)); return c; };
const fill = (n, v) => { const a = new Float32Array(n * v.length); for (let i = 0; i < n; i++) a.set(v, i * v.length); return new THREE.BufferAttribute(a, v.length); };
/** Materialni nuqta rangiga aylantiradi */
export function paint(g, m) {
  const n = g.attributes.position.count, em = { EYE: 1, CORE: 2 }[m.name] || (m.isMeshBasicMaterial ? 3 : 0);
  if (g.attributes.mr) { const a = g.attributes.mr.array, sp = new Float32Array(n * 2); for (let i = 0; i < n; i++) sp[i * 2] = a[i * 3 + 1] * (1.15 - a[i * 3]); g.setAttribute('sp', new THREE.BufferAttribute(sp, 2)); g.deleteAttribute('mr'); return g; }
  const c = hue(m);
  g.setAttribute('sp', fill(n, [em ? 0 : (m.metalness ?? 0) * (1.1 - (m.roughness ?? 1) * 0.7) + (m.roughness < 0.35 ? 0.15 : 0), em])); g.setAttribute('color', fill(n, c.toArray()));
  if (m.userData?.stripe) { const uv = g.attributes.uv, C = g.attributes.color; for (let i = 0; i + 2 < n; i += 3) { const u = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3; const q = Math.floor(u * 14) % 2 ? [0.012, 0.013, 0.016] : [0.6, 0.31, 0.045]; for (let k = 0; k < 3; k++) C.setXYZ(i + k, ...q); } }
  return g;
}
const flat = (o, bone) => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); if (o.matrixAutoUpdate) o.updateMatrix(); g.applyMatrix4(o.matrix); paint(g, o.material); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'sp'].includes(k)) g.deleteAttribute(k); if (bone >= 0) g.setAttribute('bi', fill(g.attributes.position.count, [bone])); return g; };
let shared; const sharedMat = () => (shared ||= actorMat({ power: 0.25 }));
/** Mayda narsa (bochka, quti, nayza): hamma qismi bitta to'rda */
export function solo(group, mat = sharedMat()) { const L = []; group.traverse((o) => { if (o.isMesh) L.push(flat(o, -1)); }); const m = new THREE.Mesh(weld(mergeGeometries(L)), mat); m.receiveShadow = true; return m; }
export function single(mesh, mat = sharedMat()) { paint(mesh.geometry, mesh.material); mesh.material = mat; return mesh; }

const geos = new Map(), ZERO = new Float32Array(16);
/** Tayyor shaklning rangi boshqa nusxasi: qolgan hamma ma'lumot videokartada umumiy qoladi. swap: eski material -> yangisi */
function dye(g, swap) {
  const id = (r, q, b) => (Math.round(r * 500) * 1024 + Math.round(q * 500)) * 1024 + Math.round(b * 500), to = new Map(), a = new Float32Array(g.attributes.color.array); for (const [m, n] of swap) { const c = hue(m); to.set(id(c.r, c.g, c.b), hue(n)); }
  for (let i = 0; i < a.length; i += 3) { const c = to.get(id(a[i], a[i + 1], a[i + 2])); if (c) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } }
  const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.attributes[k]); o.setAttribute('color', new THREE.BufferAttribute(a, 3)); o.setIndex(g.index); return o;
}
/**
 * root ichidagi hamma to'rni bittaga yig'adi. Har qism o'z guruhi bilan qimirlashda davom etadi.
 * skip - alohida qoladigan to'rlar; key - bir xil modellar geometriyani bo'lishadi; base va swap - shu shaklning rangi boshqa nusxasi; r, cy - ko'rinish chegarasi.
 */
const gather = (root, skip) => { const bones = [], L = []; root.traverse((o) => { if (!o.isMesh || skip.includes(o)) return; let i = bones.indexOf(o.parent); if (i < 0) i = bones.push(o.parent) - 1; L.push([o, i]); }); return [bones, L]; };
/** Uzoqdagi sodda shakl: qismlar tartibi batch() bilan bir xil, shuning uchun o'sha suyaklar bilan yuradi */
export function shape(root) { const [bones, L] = gather(root, []), g = weld(mergeGeometries(L.map(([o, i]) => flat(o, i)))); g.userData.bones = bones.length; return g; }
/** Qizil chet uchun qobiq: bir joydagi nuqtalar bitta bo'ladi, rangi yo'q. Nuqtalari uch baravar kam, cheti ham uzilmaydi */
export function hull(g) {
  const P = g.attributes.position, N = g.attributes.normal, B = g.attributes.bi, I = g.index, at = new Map(), p = [], n = [], b = [], to = new Uint16Array(P.count), idx = [];
  for (let i = 0; i < P.count; i++) {
    const k = [B.getX(i), ...[P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 250))].join(); let j = at.get(k);
    if (j === undefined) { at.set(k, (j = b.length)); p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(0, 0, 0); b.push(B.getX(i)); } to[i] = j; n[j * 3] += N.getX(i); n[j * 3 + 1] += N.getY(i); n[j * 3 + 2] += N.getZ(i);
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  for (let i = 0; i < I.count; i += 3) { const x = to[I.getX(i)], y = to[I.getX(i + 1)], z = to[I.getX(i + 2)]; if (x !== y && y !== z && z !== x) idx.push(x, y, z); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('bi', new THREE.Float32BufferAttribute(b, 1)); o.setIndex(idx); return o;
}
export function batch(root, { key, base, swap, skip = [], r = 1.8, cy = 1, ...opt } = {}) {
  const [bones, L] = gather(root, skip);
  let g = key && geos.get(key); if (!g && geos.has(base)) geos.set(key, (g = dye(geos.get(base), swap))); if (!g) { g = weld(mergeGeometries(L.map(([o, i]) => flat(o, i)))); if (key) geos.set(key, g); if (base) geos.set(base, g); } for (const [o] of L) o.removeFromParent();
  const mat = actorMat({ bones: bones.length, ...opt }), m = new THREE.Mesh(g, mat), B = mat.userData.u.uB.value; m.receiveShadow = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r); root.add(m);
  if (opt.robot) { const o = m.userData.outline = new THREE.Mesh(g, outlineMat(bones.length, mat.userData.u)); o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.boundingSphere = m.boundingSphere; o.renderOrder = 1; root.add(o); }
  // Ko'rinish chegarasi model bilan birga yuradi (to'rning o'zi doim noldagi koordinatada)
  const up = root.updateMatrixWorld; root.updateMatrixWorld = function (f) { up.call(this, f); const e = this.matrixWorld.elements; m.boundingSphere.center.set(e[12], e[13] + cy, e[14]); };
  m.userData.bones = bones; m.onBeforeRender = () => write(bones, root, B); return m;
}
export function write(bones, root, B) {
  for (let i = 0; i < bones.length; i++) { let o = bones[i], on = true; while (o && o !== root) { if (!o.visible) { on = false; break; } o = o.parent; } if (on) B.set(bones[i].matrixWorld.elements, i * 16); else B.set(ZERO, i * 16); }
}

/** Qimirlamaydigan dunyo: bir xil rasmli materiallar bitta to'rga yig'iladi */
export function mergeStatic(group) {
  const sets = new Map(), out = new THREE.Group();
  for (const o of group.children) {
    if (o.material.userData.keep) { o.geometry = weld(o.geometry); out.add(o.clone()); continue; } const m = o.material, k = [m.map?.uuid, m.isMeshBasicMaterial, m.transparent, m.fog].join(); if (!sets.has(k)) sets.set(k, { m, g: [], cast: o.castShadow });
    const g = o.geometry.clone(), n = g.attributes.position.count; g.setAttribute('color', fill(n, m.color.toArray())); if (!m.map) g.deleteAttribute('uv'); sets.get(k).g.push(g);
  }
  for (const { m, g, cast } of sets.values()) {
    const o = { map: m.map, transparent: m.transparent, depthWrite: m.depthWrite, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits };
    const q = new THREE.Mesh(weld(mergeGeometries(g)), m.isMeshBasicMaterial ? new THREE.MeshBasicMaterial({ ...o, vertexColors: true, fog: m.fog }) : liteWorld(o)); q.castShadow = cast; q.receiveShadow = true; q.matrixAutoUpdate = false; q.material.userData.own = []; out.add(q);
  }
  return out;
}

/** Chiroq atrofidagi yumshoq shu'la: [x, y, z, o'lcham, r, g, b]. Porlash (bloom) o'rnini bosadi, hammasi bitta chizishda */
export function buildHalos(scene, list) {
  const g = new THREE.BufferGeometry(), f = (i, n) => new THREE.BufferAttribute(Float32Array.from(list.flatMap((q) => q.slice(i, i + n))), n); g.setAttribute('position', f(0, 3)); g.setAttribute('size', f(3, 1)); g.setAttribute('tint', f(4, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 700 }, uLit: U.uLit },
    vertexShader: 'attribute float size;attribute vec3 tint;uniform float h,uLit;varying vec3 c;void main(){vec4 m=modelViewMatrix*vec4(position,1.);float d=length(m.xyz);c=tint*smoothstep(60.,20.,d)*step(uLit,position.z);m.xyz*=1.-min(.5,size*.3/d);gl_Position=projectionMatrix*m;gl_PointSize=min(size*h/d,240.);}',
    fragmentShader: 'varying vec3 c;void main(){float r=max(0.,1.-2.*length(gl_PointCoord-.5));gl_FragColor=vec4(c*r*r*r,1.);}',
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p); return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
/** Qahramonlar tagidagi soya: oyoq ostida dog' va oydan narigi tomonga cho'zilgan iz */
export class Blobs {
  constructor(scene, n = 32) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,6,.62)'); r.addColorStop(0.45, 'rgba(0,0,6,.4)'); r.addColorStop(1, 'rgba(0,0,6,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); this.m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), n * 2); this.m.frustumCulled = false; this.m.count = 0; this.m.renderOrder = -1; scene.add(this.m);
    this.n = n; this.i = 0; this.q = new THREE.Quaternion(); this.aim(MOON);
  }
  /** Yorug'lik qaysi tomondan tushayotgani: soya izi shunga qarab cho'ziladi */
  aim(s) { const l = Math.hypot(s.x, s.z); this.dx = -s.x / l; this.dz = -s.z / l; this.cot = l / s.y; this.q.setFromAxisAngle(Y, Math.atan2(this.dx, this.dz)); }
  begin() { this.i = 0; }
  /** y - zamin balandligi, up - zamindan ko'tarilgani, r - eni, h - bo'yi */
  add(x, y, z, up, r, h) {
    if (this.i >= this.n) return; const k = clamp(1 - up * 0.14, 0.35, 1), i = this.i++ * 2, L = h * this.cot * 0.5, o = up * this.cot + L * 0.9;
    this.m.setMatrixAt(i, _m.compose(_p.set(x + this.dx * up * this.cot, y + 0.02, z + this.dz * up * this.cot), _q.identity(), _s.set(r * 1.35 * k, 1, r * 1.35 * k)));
    this.m.setMatrixAt(i + 1, _m.compose(_p.set(x + this.dx * o, y + 0.025, z + this.dz * o), this.q, _s.set(r * 1.15 * k, 1, (L + r) * k)));
  }
  end() { this.m.count = this.i * 2; this.m.instanceMatrix.needsUpdate = true; }
}
