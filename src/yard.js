import * as THREE from 'three';
import { cyl, sph, torus, rbox, tube, V, seeded } from './util.js';
import { noiseTex } from './shade.js';
import { MOON } from './sky.js';
import { bakeLamps, buildHalos, single } from './lite.js';
import { makeKit, wbox, lightCone, pack, floorMesh } from './kit.js';

/** Zavod hovlisi: markazda reaktor, to'rt tomonda darvoza. To'lqinlar, shug'ullanish va janglar shu yerda */
export function buildYard({ mats: M, low }) {
  const root = new THREE.Group(), colliders = [], K = makeKit(M, colliders), { solid, box, deco, mark, flat, rim, container, crate, barrier } = K;
  const gates = [
    { x: 0, z: -28, dx: 0, dz: 1 }, { x: 0, z: 28, dx: 0, dz: -1 },
    { x: -28, z: 0, dx: 1, dz: 0 }, { x: 28, z: 0, dx: -1, dz: 0 },
  ];

  // Zamin
  const fg = new THREE.PlaneGeometry(64, 64); fg.rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) fg.attributes.uv.setXY(i, fg.attributes.uv.getX(i) * 8, fg.attributes.uv.getY(i) * 8);

  // Tashqi devorlar va darvozalar
  solid(-32, -32, 32, -30, 0, 14); solid(-32, 30, 32, 32, 0, 14);
  solid(-32, -32, -30, 32, 0, 14); solid(30, -32, 32, 32, 0, 14);
  for (let s = 0; s < 4; s++) {
    const rot = (s * Math.PI) / 2, c = Math.cos(rot), sn = Math.sin(rot);
    const at = (x, y, z) => ({ p: [x * c + z * sn, y, -x * sn + z * c], r: [0, rot, 0] });
    for (const sx of [-1, 1]) {
      deco(M.wall, wbox(28, 5, 1), at(sx * 17.5, 2.5, -30.5));
      deco(M.bronze, wbox(28, 0.25, 1.3), at(sx * 17.5, 5.1, -30.5));
      deco(M.hazard, wbox(28, 0.3, 0.1, 1), at(sx * 17.5, 0.15, -29.96));
      for (let x = 6; x < 30; x += 6) {
        deco(M.steel, wbox(0.7, 5.6, 0.5), at(sx * x, 2.8, -29.9));
        deco(M.blue, new THREE.BoxGeometry(0.1, 1.2, 0.06), at(sx * x, 3.4, -29.63));
      }
      deco(M.bronze, wbox(0.9, 6.4, 1.6), at(sx * 3.5, 3.2, -30.1));
      deco(M.red, new THREE.BoxGeometry(0.16, 3.6, 0.08), at(sx * 3.5, 2.6, -29.27));
    }
    deco(M.bronze, wbox(8, 1.4, 1.6), at(0, 5.7, -30.1));
    deco(M.red, new THREE.BoxGeometry(4, 0.16, 0.08), at(0, 5.6, -29.27));
    deco(M.dark, wbox(6.2, 5.2, 0.3), at(0, 2.6, -30.5));
    for (let k = 0; k < 6; k++) deco(M.steel, wbox(6.1, 0.12, 0.2), at(0, 0.5 + k * 0.85, -30.3));
    deco(M.hazard, wbox(6, 0.02, 1.2, 1), at(0, 0.012, -28.9));
    const L = 'ABDE'[s], fr = (x, z, a = 0) => flat(x * c + z * sn, -x * sn + z * c, rot + a); mark(M.white, L, 2.6, 2.6, fr(0, -25.6)); for (const sx of [-1, 1]) mark(M.yellow, '>', 1.5, 1.5, fr(sx * 2.4, -25.6, Math.PI));
    mark(M.white, L, 1, 1, at(0, 5.75, -29.27 + 0.01)); mark(M.yellow, '!', 0.8, 0.8, at(-2.6, 5.75, -29.26)); mark(M.yellow, '!', 0.8, 0.8, at(2.6, 5.75, -29.26)); for (const sx of [-1, 1]) { mark(M.white, sx < 0 ? 'MZ' : 'OMBOR', 2.4, 2.4, at(sx * 14.9, 3, -29.98)); mark(M.yellow, 'XAVF', 1.7, 1.7, at(sx * 8.9, 2.7, -29.98)); deco(M.dark, rbox(0.9, 0.5, 0.3, 0.05), at(sx * 5, 4.2, -29.85)); deco(M.warm, new THREE.BoxGeometry(0.66, 0.06, 0.16), at(sx * 5, 3.93, -29.78)); }
    for (const x of [-20.8, -9, 9, 20.8]) deco(M.bronze, cyl(0.09, 0.09, 4.8, 10), at(x, 2.4, -29.86)); deco(M.dark, cyl(0.07, 0.07, 24, 8), { ...at(17.5, 4.55, -29.82), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, Math.PI / 2, 'YXZ')) });
  }

  // Markaziy reaktor
  box(-4, -4, 4, 4, 0.4, M.concrete);
  deco(M.hazard, wbox(8.04, 0.12, 8.04, 1), { p: [0, 0.35, 0] });
  solid(-2, -2, 2, 2, 0.4, 8);
  deco(M.dark, cyl(2, 2.25, 0.9, 24), { p: [0, 0.85, 0] });
  deco(M.bronze, cyl(1.9, 1.9, 0.35, 24), { p: [0, 1.45, 0] });
  deco(M.bronze, cyl(1.9, 1.9, 0.35, 24), { p: [0, 6.1, 0] });
  deco(M.dark, cyl(1.1, 2, 1.4, 24), { p: [0, 6.95, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    deco(M.steel, wbox(0.28, 4.6, 0.28), { p: [Math.cos(a) * 1.75, 3.8, Math.sin(a) * 1.75], r: [0, -a, 0] });
  }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; deco(M.steel, wbox(0.16, 0.5, 0.1), { p: [Math.cos(a) * 2.14, 0.85, Math.sin(a) * 2.14], r: [0, Math.PI / 2 - a, 0] }); if (i % 3 === 1) deco(M.blue, new THREE.BoxGeometry(0.34, 0.07, 0.05), { p: [Math.cos(a) * 1.92, 1.46, Math.sin(a) * 1.92], r: [0, Math.PI / 2 - a, 0] }); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), q = Math.sin(a); deco(M.dark, tube(new THREE.CatmullRomCurve3([V(c * 1.95, 1.1, q * 1.95), V(c * 2.5, 1.0, q * 2.5), V(c * 2.7, 0.55, q * 2.7), V(c * 3.6, 0.46, q * 3.6)]).getPoints(16), () => 0.1, 10)); deco(M.bronze, rbox(0.5, 0.18, 0.5, 0.04), { p: [c * 3.6, 0.47, q * 3.6], r: [0, -a, 0] }); deco(M.bronze, cyl(0.16, 0.2, 0.7, 14), { p: [c * 0.75, 7.8, q * 0.75] }); }
  deco(M.red, sph(0.12, 12, 8), { p: [0, 8.6, 0] }); deco(M.dark, cyl(0.03, 0.05, 1, 8), { p: [0, 8.1, 0] }); for (let i = 0; i < 4; i++) mark(M.white, 'REAKTOR', 2, 2, flat([0, 3.2, 0, -3.2][i], [3.2, 0, -3.2, 0][i], (i * Math.PI) / 2, 0.415));
  const E = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, n: { value: noiseTex() } }, vertexShader: 'varying vec2 u;varying float f;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}',
    fragmentShader: 'varying vec2 u;varying float f;uniform float t;uniform sampler2D n;void main(){float a=texture2D(n,vec2(u.x*2.,u.y*.9-t*.16)).r,b=texture2D(n,vec2(u.x*3.+a*.35,u.y*1.7-t*.34)).g;float v=smoothstep(.3,.8,a*.6+b*.5);vec3 c=mix(vec3(.015,.12,.42),vec3(.22,1.05,2.5),v)+vec3(1.4,2.2,3.)*pow(v,4.)*.75;c*=.3+.9*pow(clamp(f,0.,1.),1.3);c*=.75+.25*smoothstep(0.,.12,u.y)*smoothstep(1.,.88,u.y);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 4.6, 32, 1, true), E); core.position.y = 3.8; root.add(core);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 4.5, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x9cc8ff, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.2, depthWrite: false })); glass.position.y = 3.8; if (!low) root.add(glass);
  const rings = [2.6, 3.8, 5].map((y) => {
    const r = new THREE.Mesh(torus(1.36, 0.075), M.bronze); if (low) single(r); r.rotation.x = Math.PI / 2; r.position.y = y; root.add(r); return r;
  });

  // Baland platformalar + zinalar
  const stairs = (n, f) => { for (let i = 0; i < n; i++) { const [x0, z0, x1, z1] = f(i); box(x0, z0, x1, z1, 0.4 * (i + 1), M.steel); } };
  box(14, -26, 26, -16, 2.4, M.concrete); rim(14, -26, 26, -16, 2.4);
  stairs(6, (i) => [8 + i, -23, 9 + i, -19]); stairs(6, (i) => [18, -11 - i, 22, -10 - i]);
  box(-26, 14, -16, 24, 2, M.concrete); rim(-26, 14, -16, 24, 2);
  stairs(5, (i) => [-12 - i, 17, -11 - i, 21]); stairs(5, (i) => [-23, 9 + i, -19, 10 + i]);

  // Konteynerlar
  container(-24, -22, -18, -19, M.cBlue); container(-23, -22, -17, -19, M.cRust, 2.8);
  container(-16, -27, -13, -21, M.cGray); container(-12, -14, -6, -11, M.cRust); container(-25, -13, -22, -7, M.cTeal);
  container(18, 18, 24, 21, M.cTeal); container(18, 18, 24, 21, M.cBlue, 2.8);
  container(12, 21, 15, 27, M.cRust); container(8, 11, 14, 14, M.cBlue); container(22, 8, 25, 14, M.cGray);

  // Qutilar
  [[-14, -11], [4, -16], [11, -6], [-15, -3], [12, 3], [-9, 9], [4, 18], [-6, 22], [7, 25], [-28, 3], [27, 15], [-6, -22], [15, 12], [6, 14]].forEach(([x, z], i) => crate(x, z, 0, i % 3 ? M.crateB : M.crateS));
  crate(23, -25, 2.4); crate(15, -18, 2.4, M.crateS); crate(-25, 22, 2); crate(-18, 14, 2, M.crateS);

  // Beton to'siqlar
  [[6, -9, 9, -8], [-9, -7, -6, -6], [7, 5, 8, 8], [-8, 3, -7, 6], [1, 8, 4, 9], [-20, -4, -17, -3], [17, -5, 20, -4], [18, 3, 19, 6], [-2, -12, 1, -11], [-14, 24, -13, 27], [-3, 15, 0, 16], [-17, 5, -14, 6], [11, -13, 12, -10]].forEach((a) => barrier(...a));

  // Sisternalar va quvurlar
  for (const [x, z] of [[-26.5, -26.5], [26.5, 26.5]]) {
    solid(x - 1.5, z - 1.5, x + 1.5, z + 1.5, 0, 5);
    deco(M.steel, cyl(1.45, 1.45, 4.4, 24), { p: [x, 2.2, z] });
    deco(M.steel, sph(1.45), { p: [x, 4.4, z], s: [1, 0.5, 1] });
    for (const y of [0.5, 2.2, 3.9]) deco(M.bronze, torus(1.47, 0.07), { p: [x, y, z], r: [Math.PI / 2, 0, 0] });
  }
  const pipe = (pts, r = 0.16) => deco(M.bronze, tube(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1).getPoints(30), () => r, 10));
  pipe([V(-26.5, 3.4, -25), V(-29.4, 3.4, -24), V(-29.4, 3.4, -6)]); pipe([V(-26.5, 1.8, -25), V(-29.3, 1.8, -23), V(-29.3, 1.8, -6)], 0.24);
  pipe([V(26.5, 3.4, 25), V(29.4, 3.4, 24), V(29.4, 3.4, 6)]); pipe([V(26.5, 1.8, 25), V(29.3, 1.8, 23), V(29.3, 1.8, 6)], 0.24);

  // Chiroq ustunlari
  const lamps = [[-12.5, -8.5], [15.5, -8.5], [-11.5, 13.5], [16.5, 9.5]];
  for (const [x, z] of lamps) {
    solid(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0, 5);
    deco(M.dark, cyl(0.08, 0.14, 5, 10), { p: [x, 2.5, z] });
    deco(M.dark, rbox(1, 0.16, 0.4, 0.05), { p: [x, 5.05, z] }); deco(M.warm, new THREE.BoxGeometry(0.85, 0.05, 0.3), { p: [x, 4.95, z] });
  }

  // Zavod silueti
  const rnd = seeded(5);
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rnd() * 0.1, d = 78 + rnd() * 34, h = 8 + rnd() * 13;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (i % 4 === 0) { deco(M.sil, cyl(1.3, 2, h + 14, 10), { p: [x, h / 2 + 6, z] }); deco(M.red, sph(0.35, 8, 6), { p: [x, h + 13.4, z] }); }
    else { const w = 8 + rnd() * 10, D = 8 + rnd() * 8, r = [0, rnd(), 0]; deco(M.city, wbox(w, h, D, 13), { p: [x, h / 2, z], r }); deco(M.sil, new THREE.BoxGeometry(w + 0.6, 0.7, D + 0.6), { p: [x, h, z], r }); if (i % 3 === 0) deco(M.sil, new THREE.BoxGeometry(w * 0.4, 3, D * 0.4), { p: [x, h + 1.5, z], r }); }
  }
  for (const [x, z, r] of [[-58, -40, 0.6], [62, 30, 2.4]]) { const c = Math.cos(r), q = Math.sin(r), o = (u, y, w, hh, d) => deco(M.sil, new THREE.BoxGeometry(w, hh, d), { p: [x + u * c, y, z - u * q], r: [0, r, 0] }); o(0, 13, 1.5, 26, 1.5); o(6, 26, 34, 1.1, 1.1); o(-9, 24.6, 3, 2.6, 2); o(0, 29, 0.8, 6, 0.8); o(17, 20, 0.16, 12, 0.16); deco(M.red, sph(0.3, 8, 6), { p: [x, 32.3, z] }); }          // kranlar
  for (const [x, z] of lamps) root.add(lightCone(x, z));
  const map = {
    root, colliders, gates, b: { x0: -30, x1: 30, z0: -30, z1: 30 }, area: { x0: -32, z0: -32, w: 64, h: 64 }, static: pack(K.b, M, low), sky: true, fog: [0x26334f, 0.0125], env: 0.75, bg: null,
    pickupSpots: [[0, -21, 'shield'], [-21, 1.5, 'shield'], [20, -21, 'hp'], [-21, 19, 'hp'], [-10, -24, 'ammo'], [10, 18, 'ammo'], [-26, -4, 'ammo'], [26, 5, 'hp']],
    barrelSpots: [[-5.5, -9.5], [9.5, -4.5], [-10.5, 1.5], [10.5, 8.5], [-4.5, 11.5], [2.5, -19.5], [-19.5, -15.5], [16.5, 16.5], [-16.5, -17.5], [24.5, -8.5], [-24.5, 7.5], [2.5, 24.5], [20.5, -1.5]],
    hemi: low ? [0x9fb2e0, 0x443c40, 1.05] : [0x93b0ee, 0x3c3230, 1.05], sun: low ? [0xc3d4fb, 4.4] : [0xbdd2ff, 2.5], sunDir: MOON, box: [-44, 44, -34, 34],
    /** Kompyuter: nuqtali chiroqlar, oxirgisi reaktor */
    points: [...lamps.map(([x, z]) => [x, 4.6, z, 0xff9a4e, 62, 19, 1.7]), [0, 7.6, 0, 0x3f9dff, 90, 26, 1.6]],
    tick(w, dt, t) {
      E.uniforms.t.value = t; if (!low) w.points[4].intensity = 88 + Math.sin(t * 2.4) * 16;
      core.scale.x = core.scale.z = 1 + Math.sin(t * 2.4) * 0.03; rings.forEach((r, i) => { r.position.y = 3.8 + Math.sin(t * 0.9 + i * 2.1) * 1.7; });
    },
  };
  root.add(map.static, floorMesh(M, low, fg, colliders, gates, map.area));
  if (low) {
    const warm = new THREE.Color(0xff9a4e), blue = new THREE.Color(0x3f9dff); map.baked = bakeLamps([...lamps.map(([x, z]) => ({ x, y: 4.6, z, c: warm, i: 62, cut: 19, decay: 1.7 })), { x: 0, y: 7.6, z: 0, c: blue, i: 90, cut: 26, decay: 1.6 }], map.area);
    const H = [[0, 3.8, 0, 9, 0.02, 0.12, 0.34]]; for (const [x, z] of lamps) H.push([x, 4.9, z, 3.4, 0.62, 0.3, 0.1]);
    for (let q = 0; q < 4; q++) { const c = Math.cos((q * Math.PI) / 2), n = Math.sin((q * Math.PI) / 2), at = (x, y, z, s, ...k) => H.push([x * c + z * n, y, -x * n + z * c, s, ...k]); for (const x of [-3.5, 3.5]) at(x, 2.6, -29.1, 4.6, 0.3, 0.03, 0.012); at(0, 5.6, -29.1, 4, 0.22, 0.022, 0.01); for (let x = 6; x < 30; x += 6) for (const k of [-1, 1]) at(k * x, 3.4, -29.4, 1.7, 0.012, 0.08, 0.24); }
    map.halos = buildHalos(root, H);
  }
  return map;
}
