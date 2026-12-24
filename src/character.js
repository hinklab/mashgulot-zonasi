import * as THREE from 'three';
import { Builder, detail, seg, Limb, V, rbox, cyl, sph, torus, tube, canvasTex, seeded, damp, lerp, clamp, smooth, Spring } from './util.js';
import { addRim } from './shade.js';
import { actorMat, batch, single, solo } from './lite.js';
import { VAULTS, LEAPS, SLIDE, kf, kh } from './moves.js';

// Model +Z tomonga qaragan; o'ng qo'l -X tomonda. Balandligi ~2 m (shoxlar bilan ~2.3 m).
const HIP = 0.8, PI = Math.PI;

function materials(tint, foe) {
  const rnd = seeded(31);
  const weave = canvasTex(128, (g, s) => {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) for (let x = 0; x < s; x += 4) {
      const v = ((x + y) / 4) % 2 ? 150 + rnd() * 50 : 215 + rnd() * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 3, 3);
    }
  });
  weave.repeat.set(5, 3);
  const std = (o) => addRim(new THREE.MeshStandardMaterial(o), 0x6f9ce8, 0.3);
  const M = {
    cloth: std({ map: weave, bumpMap: weave, bumpScale: 0.6, color: 0x3b4553, roughness: 0.92, emissive: 0x2a3648, emissiveIntensity: 0.4 }),
    tail: std({ color: 0x323d4c, roughness: 0.75, emissive: 0x2a3648, emissiveIntensity: 0.35 }),
    pants: std({ map: weave, color: 0x35363e, roughness: 0.9, emissive: 0x24262e, emissiveIntensity: 0.35 }),
    black: std({ color: 0x16181d, roughness: 0.6, metalness: 0.2 }),
    boot: std({ color: 0x26272c, roughness: 0.6, metalness: 0.1 }),
    steel: std({ color: 0x4a4d54, roughness: 0.42, metalness: 0.8 }),
    bronzeLite: std({ color: 0x94705a, roughness: 0.3, metalness: 0.9 }),
    skin: std({ color: 0x8a5a44, roughness: 0.7 }),
    void: new THREE.MeshBasicMaterial({ color: 0x030203 }),
    gem: std({ color: 0x0c3f94, roughness: 0.12, metalness: 0.3, emissive: 0x0a4fd0, emissiveIntensity: 0.55 }),
    horn: std({ color: 0x1b1d23, roughness: 0.32, metalness: 0.25 }),
    bronze: std({ color: 0x674c3f, roughness: 0.44, metalness: 0.82 }),
    leather: std({ color: 0x43302a, roughness: 0.7, metalness: 0.1 }),
    metal: std({ color: 0x666c78, roughness: 0.35, metalness: 0.9 }),
    mask: std({ color: 0xf3f5fa, roughness: 0.22, metalness: 0.02 }),
    inner: std({ color: 0x0b0d13, roughness: 1, side: THREE.DoubleSide }),
    red: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.72, 0.012, 0.006) }),
    blue: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.2, 1.5) }),
  };
  // Sherik: kiyimi o'z rangiga moyil, shunda uzoqdan ham ajraladi
  if (tint) { const c = new THREE.Color(tint); for (const [k, q] of foe ? [['cloth', 0.34], ['tail', 0.4], ['pants', 0.16]] : [['cloth', 0.13], ['tail', 0.13], ['pants', 0.05]]) { M[k].color.lerp(c, q); M[k].emissive.lerp(c, q * 0.5); } M.gem.color.copy(c).multiplyScalar(0.5); M.gem.emissive.copy(c); M.blue.color.copy(c).multiplyScalar(1.3); }
  return M;
}

export function buildSpear(M) {
  const b = new Builder();
  b.add(M.bronze, cyl(0.075, 0.06, 0.09, 16), { p: [0, 0.045, 0] }); b.add(M.black, cyl(0.05, 0.05, 0.05, 14), { p: [0, 0.11, 0] });
  b.add(M.bronze, cyl(0.062, 0.068, 0.05, 16), { p: [0, 0.155, 0] }); b.add(M.metal, cyl(0.026, 0.026, 0.3, 10), { p: [0, 0.3, 0] });
  for (let i = 0; i < 5; i++) b.add(M.metal, torus(0.034, 0.011, PI * 2, 14), { p: [0, 0.21 + i * 0.03, 0], r: [PI / 2, 0, 0] });
  b.add(M.metal, cyl(0.062, 0.036, 0.07, 8), { p: [0, 0.4, 0] }); b.add(M.metal, cyl(0, 0.062, 0.25, 8), { p: [0, 0.56, 0] });
  return b.build();
}

/** Kapyushon: old tomoni ochiq, tepa-orqa burchagi chiqib turadi, pasti bo'yinga torayadi */
function hoodGeo(r, open) {
  const g = new THREE.SphereGeometry(r, seg(56), seg(40), 0, PI * 2, open, PI - open); g.rotateX(PI / 2); g.rotateZ(PI / 2);   // choki pastda qoladi
  const P = g.attributes.position, c = V(0, 0.66, -0.75).normalize(), v = V(), n = V();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); n.copy(v).normalize(); n.x *= 0.55; n.normalize();
    v.addScaledVector(c, 0.125 * Math.pow(Math.max(0, n.dot(c)), 7));
    if (v.y < 0) { const k = -v.y / r; v.x *= 1 - 0.1 * k * k; if (v.z < 0) v.z *= 1 - 0.3 * k * k; v.y *= 1 + 0.07 * k; }
    P.setXYZ(i, v.x, v.y * 1.03, v.z);
  }
  g.computeVertexNormals(); return g;
}

function buildHead(M) {
  const b = new Builder(), open = 0.92, R0 = 0.47;
  b.add(M.cloth, hoodGeo(R0, open)); b.add(M.inner, hoodGeo(R0 - 0.014, open));
  // Ochilish cheti: kapyushon chetining aniq nuqtalari bo'ylab
  const rim = []; for (let i = 0; i <= 60; i++) { const a = (i / 60) * PI * 2, y = Math.sin(a) * Math.sin(open) * R0, k = Math.max(0, -y / R0); rim.push(V(Math.cos(a) * Math.sin(open) * R0 * (1 - 0.1 * k * k), y * (1 + 0.07 * k) * 1.03, Math.cos(open) * R0)); }
  b.add(M.cloth, tube(rim, () => 0.024, 10));
  // Orqadagi ikki vertikal chok
  for (const s of [-1, 1]) {
    const pts = []; const c = V(0, 0.66, -0.75).normalize();
    for (let i = 0; i <= 26; i++) {
      const a = lerp(0.95, PI + 0.75, i / 26), n = V(s * 0.36, Math.sin(a) * 0.93, Math.cos(a) * 0.93).normalize(), v = n.clone().multiplyScalar(R0 + 0.001), m = n.clone(); m.x *= 0.55; m.normalize();
      v.addScaledVector(c, 0.125 * Math.pow(Math.max(0, m.dot(c)), 7)); if (v.y < 0) { const k = -v.y / R0; v.x *= 1 - 0.1 * k * k; if (v.z < 0) v.z *= 1 - 0.3 * k * k; v.y *= 1 + 0.07 * k; } v.y *= 1.03; pts.push(v);
    }
    b.add(M.black, tube(pts, () => 0.004, 5));
  }

  // Niqob
  const R = [0.405, 0.43, 0.435], C = V(0, -0.02, 0.03);
  b.add(M.mask, sph(1, 44, 30), { p: C.toArray(), s: R });
  const on = (az, el, out = 0) => {
    const d = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const p = V(d.x * R[0], d.y * R[1], d.z * R[2]), n = V(d.x / R[0], d.y / R[1], d.z / R[2]).normalize();
    return { p: p.add(C).addScaledVector(n, out).toArray(), n };
  };
  const face = (n, roll) => new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), roll));
  // Bodomsimon shakl: ichki burchagi o'tkir, tashqi tomoni keng
  const almond = (s) => { const g = sph(1, 40, 24), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = -P.getX(i) * s; P.setY(i, P.getY(i) * (k > 0 ? 1 - 0.5 * k * k : 1 - 0.16 * k * k)); } return g; };
  for (const s of [-1, 1]) {
    // Ko'z: qora chuqurlik atrofida ingichka qizil hoshiya, ichida nuqta yo'q
    const e = on(s * 0.5, 0.015, -0.006), q = face(e.n, s * 0.55);
    b.add(M.black, almond(s), { p: e.p, q, s: [0.178, 0.127, 0.012] }); b.add(M.red, almond(s), { p: e.p, q, s: [0.165, 0.115, 0.018] });
    const e2 = on(s * 0.485, 0.03, 0.0); b.add(M.void, almond(s), { p: e2.p, q, s: [0.142, 0.092, 0.019] });
    const d = on(s * 0.42, 0.4, 0); b.add(M.black, sph(0.019, 12, 8), { p: d.p });
  }
  const gem = on(0, 0.4, 0.004), gq = face(gem.n, 0);
  b.add(M.bronze, torus(0.043, 0.014), { p: gem.p, q: gq }); b.add(M.gem, sph(0.038, 18, 12), { p: gem.p, q: gq, s: [1, 1, 0.55] });

  // Respirator: keng, markazida panjara, ikki yonda filtr
  const my = -0.24, mz = 0.4;
  b.add(M.bronze, sph(1, 28, 18), { p: [0, my, mz - 0.05], s: [0.235, 0.15, 0.14] }); b.add(M.bronze, rbox(0.17, 0.24, 0.1, 0.045), { p: [0, my + 0.02, mz + 0.045], r: [-0.12, 0, 0] });
  b.add(M.bronze, cyl(0.035, 0.085, 0.11, 6), { p: [0, my + 0.165, mz + 0.03], r: [-0.3, 0, 0], s: [1, 1, 0.5] });
  b.add(M.bronze, torus(0.03, 0.009, PI * 2, 18), { p: [0, my + 0.095, mz + 0.088], r: [-0.15, 0, 0] }); b.add(M.black, sph(0.022, 12, 8), { p: [0, my + 0.095, mz + 0.086] });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.add(M.inner, rbox(0.038, 0.013, 0.02, 0.004), { p: [s * 0.028, my + 0.035 - i * 0.031, mz + 0.096], r: [0, 0, s * 0.35] });
  for (const s of [-1, 1]) {
    const dir = V(s * 0.72, -0.12, 0.68).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), o = V(s * 0.17, my - 0.03, mz - 0.01), at = (k) => o.clone().addScaledVector(dir, k).toArray();
    b.add(M.bronze, cyl(0.07, 0.085, 0.07, 22), { p: at(0.0), q }); b.add(M.black, cyl(0.062, 0.062, 0.03, 22), { p: at(0.045), q }); b.add(M.bronze, cyl(0.074, 0.07, 0.04, 22), { p: at(0.075), q });
    b.add(M.metal, cyl(0.056, 0.056, 0.012, 20), { p: at(0.096), q }); b.add(M.black, cyl(0.04, 0.04, 0.01, 18), { p: at(0.101), q });
    b.add(M.bronze, rbox(0.12, 0.035, 0.03, 0.012), { p: [s * 0.2, my + 0.1, mz - 0.035], r: [0, s * 0.6, s * 0.35] });
  }

  // Quloqchin: ustida qora yumshoq tasma, yonlarida ingichka bronza tutqich, silliq bronza disk
  const arcPt = (a, r) => V(Math.cos(a) * r, Math.sin(a) * r * 1.03 + 0.0, 0);
  const arc = (a0, a1, r) => { const p = []; for (let i = 0; i <= 24; i++) p.push(arcPt(lerp(a0, a1, i / 24), r)); return p; };
  const pad = tube(arc(0.62, PI - 0.62, 0.5), () => 0.026, 12), wide = pad.clone(); b.add(M.black, wide, { s: [1, 1, 2.7] });
  for (const s of [-1, 1]) {
    const a = (x) => (s > 0 ? x : PI - x);
    for (const z of [-0.035, 0.035]) b.add(M.bronze, tube(arc(a(0.2), a(0.7), 0.515), () => 0.011, 8), { p: [0, 0, z] });
    const c1 = arcPt(a(0.62), 0.515), c2 = arcPt(a(0.3), 0.522);
    b.add(M.bronze, rbox(0.05, 0.075, 0.13, 0.014), { p: c1.toArray(), r: [0, 0, a(0.62) - (s > 0 ? 0 : PI)] }); b.add(M.bronze, rbox(0.045, 0.09, 0.11, 0.014), { p: c2.toArray(), r: [0, 0, a(0.3) - (s > 0 ? 0 : PI)] });
    const r = [0, 0, -s * PI / 2], y = -0.05;
    b.add(M.black, cyl(0.165, 0.18, 0.09, 32), { p: [s * 0.475, y, 0], r }); b.add(M.bronze, cyl(0.165, 0.175, 0.05, 32), { p: [s * 0.535, y, 0], r }); b.add(M.black, cyl(0.137, 0.137, 0.012, 32), { p: [s * 0.562, y, 0], r });
    b.add(M.bronzeLite, cyl(0.112, 0.122, 0.028, 32), { p: [s * 0.572, y, 0], r }); b.add(M.bronze, torus(0.085, 0.006), { p: [s * 0.587, y, 0], r: [0, PI / 2, 0] }); b.add(M.bronze, cyl(0.02, 0.024, 0.014, 16), { p: [s * 0.59, y, 0], r });
  }

  // Shoxlar: kapyushonning old-tepasidan deyarli tik chiqadi, uchi ichkariga
  for (const s of [-1, 1]) {
    const pts = new THREE.CatmullRomCurve3([V(s * 0.235, 0.33, 0.2), V(s * 0.315, 0.46, 0.24), V(s * 0.352, 0.63, 0.26), V(s * 0.315, 0.86, 0.23)]).getPoints(seg(60));
    b.add(M.horn, tube(pts, (t) => 0.094 * Math.pow(1 - t, 0.72) + 0.003 + (t < 0.88 ? 0.011 * (1 - t) * Math.pow(Math.abs(Math.sin(t * 30)), 0.6) : 0), 18));
    b.add(M.cloth, torus(0.098, 0.018, PI * 2, 24), { p: [s * 0.238, 0.338, 0.202], q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(s * 0.5, 0.85, 0.22).normalize()) });
  }
  return b.build();
}

function buildTorso(M) {
  const b = new Builder();
  // Kapyushonli kurtka
  b.add(M.cloth, new THREE.LatheGeometry([[0.0, -0.03], [0.2, -0.03], [0.222, 0.02], [0.226, 0.14], [0.232, 0.26], [0.222, 0.35], [0.17, 0.42], [0.1, 0.46], [0, 0.47]].map((p) => new THREE.Vector2(...p)), seg(36)), { s: [1, 1, 0.78] });
  b.add(M.black, cyl(0.11, 0.13, 0.12, 20), { p: [0, 0.45, 0.01] });
  // Yelkaga tushgan yoqa
  b.add(M.cloth, new THREE.LatheGeometry([[0.13, 0.5], [0.175, 0.47], [0.21, 0.42], [0.2, 0.385], [0.15, 0.37]].map((p) => new THREE.Vector2(...p)), seg(32)), { s: [1, 1, 0.9], r: [0.08, 0, 0] });
  b.add(M.black, rbox(0.022, 0.4, 0.016, 0.005), { p: [0, 0.17, 0.176] }); b.add(M.metal, rbox(0.009, 0.4, 0.02, 0.003), { p: [0, 0.17, 0.178] }); b.add(M.metal, rbox(0.018, 0.04, 0.014, 0.004), { p: [0, 0.35, 0.187] });
  for (const s of [-1, 1]) {
    b.add(M.black, tube([V(s * 0.05, 0.4, 0.175), V(s * 0.056, 0.33, 0.186), V(s * 0.052, 0.25, 0.19)], () => 0.006, 6)); b.add(M.metal, cyl(0.007, 0.007, 0.025, 8), { p: [s * 0.052, 0.24, 0.19] });
    b.add(M.black, rbox(0.17, 0.005, 0.012, 0.002), { p: [s * 0.1, 0.225, 0.176], r: [0, s * 0.3, -s * 0.12] });
    // Ryukzak tasmasi: yelkadan ko'krakka
    b.add(M.leather, tube([V(s * 0.135, 0.38, -0.16), V(s * 0.145, 0.445, -0.08), V(s * 0.15, 0.45, 0.02), V(s * 0.15, 0.4, 0.115), V(s * 0.15, 0.3, 0.165), V(s * 0.155, 0.19, 0.162)], () => 0.026, 8));
    b.add(M.leather, rbox(0.066, 0.07, 0.03, 0.01), { p: [s * 0.15, 0.32, 0.172], r: [-0.12, s * 0.35, 0] });
    b.add(M.black, rbox(0.032, 0.16, 0.02, 0.006), { p: [s * 0.125, 0.08, 0.172], r: [0, s * 0.35, 0] }); b.add(M.leather, rbox(0.062, 0.1, 0.035, 0.01), { p: [s * 0.125, 0.09, 0.176], r: [0, s * 0.35, 0] }); b.add(M.bronze, rbox(0.045, 0.03, 0.042, 0.006), { p: [s * 0.125, 0.115, 0.178], r: [0, s * 0.35, 0] });
  }
  // Ryukzak: trapetsiya shaklli metall korpus
  const body = rbox(0.36, 0.38, 0.17, 0.045), P = body.attributes.position; for (let i = 0; i < P.count; i++) { const k = P.getY(i) / 0.38; P.setX(i, P.getX(i) * (1 - k * 0.22)); } body.computeVertexNormals();
  b.add(M.steel, body, { p: [0, 0.24, -0.265] }); b.add(M.bronze, rbox(0.3, 0.05, 0.19, 0.02), { p: [0, 0.4, -0.265] }); b.add(M.bronze, rbox(0.2, 0.13, 0.03, 0.03), { p: [0, 0.29, -0.355] }); b.add(M.steel, rbox(0.12, 0.075, 0.03, 0.015), { p: [0, 0.3, -0.368] });
  for (const [x, y] of [[-0.055, 0.205], [0, 0.2], [0.055, 0.205]]) { b.add(M.bronze, cyl(0.015, 0.015, 0.02, 12), { p: [x, y, -0.36], r: [PI / 2, 0, 0] }); }
  b.add(M.leather, tube([V(-0.05, 0.42, -0.25), V(-0.045, 0.465, -0.25), V(0.045, 0.465, -0.25), V(0.05, 0.42, -0.25)], () => 0.011, 8));
  for (const s of [-1, 1]) {
    b.add(M.bronze, rbox(0.075, 0.24, 0.06, 0.022), { p: [s * 0.145, 0.2, -0.335], r: [0, 0, s * 0.1] }); b.add(M.black, cyl(0.022, 0.022, 0.014, 16), { p: [s * 0.142, 0.25, -0.368], r: [PI / 2, 0, 0] }); b.add(M.bronzeLite, torus(0.024, 0.006, PI * 2, 18), { p: [s * 0.142, 0.25, -0.372] });
    for (const x of [0.05, 0.12]) { b.add(M.bronze, cyl(0.03, 0.03, 0.1, 14), { p: [s * x, 0.075, -0.33] }); b.add(M.black, cyl(0.022, 0.018, 0.05, 12), { p: [s * x, 0.02, -0.33] }); b.add(M.bronze, sph(0.03, 14, 8), { p: [s * x, 0.125, -0.33] }); }
    b.add(M.black, tube(new THREE.CatmullRomCurve3([V(s * 0.18, 0.24, -0.29), V(s * 0.245, 0.17, -0.3), V(s * 0.24, 0.05, -0.3), V(s * 0.165, 0.045, -0.31)]).getPoints(seg(48)), (t) => 0.016 + 0.004 * Math.sin(t * 90), 10));
    // Nayza uyasi
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.62, 0, -s * 0.5)); b.add(M.black, cyl(0.058, 0.066, 0.1, 18), { p: [s * 0.115, 0.42, -0.285], q }); b.add(M.bronze, cyl(0.068, 0.068, 0.035, 18), { p: [s * 0.12, 0.44, -0.297], q });
  }
  return b.build();
}

function buildHips(M) {
  const b = new Builder();
  b.add(M.pants, sph(1, 24, 16), { p: [0, -0.02, 0], s: [0.212, 0.14, 0.168] });
  b.add(M.leather, cyl(0.232, 0.232, 0.1, 32), { p: [0, 0.075, 0], s: [1, 1, 0.8] });
  for (const y of [0.122, 0.028]) b.add(M.black, torus(0.232, 0.007, PI * 2, 36), { p: [0, y, 0], r: [PI / 2, 0, 0], s: [1, 0.8, 1] });
  b.add(M.bronze, rbox(0.1, 0.095, 0.03, 0.012), { p: [0, 0.075, 0.19] }); b.add(M.black, rbox(0.062, 0.055, 0.012, 0.006), { p: [0, 0.075, 0.206] }); b.add(M.bronze, rbox(0.012, 0.05, 0.016, 0.004), { p: [0, 0.075, 0.21] });
  for (const [a, w, h] of [[0.72, 0.08, 0.12], [-0.72, 0.08, 0.13], [1.3, 0.08, 0.13], [-1.3, 0.08, 0.13], [2.35, 0.1, 0.13], [-2.35, 0.1, 0.13]]) {
    const p = [Math.sin(a) * 0.25, 0.055, Math.cos(a) * 0.205];
    b.add(M.leather, rbox(w, h, 0.06, 0.014), { p, r: [0, a, 0] }); b.add(M.leather, rbox(w + 0.008, 0.045, 0.068, 0.012), { p: [p[0], 0.1, p[2]], r: [0, a, 0] }); b.add(M.bronze, rbox(w * 0.3, 0.022, 0.074, 0.005), { p: [p[0], 0.078, p[2]], r: [0, a, 0] });
  }
  return b.build();
}

function buildLeg(M, s) {
  const u = new Builder(), l = new Builder(), f = new Builder();
  u.add(M.pants, sph(0.118), { p: [0, 0, 0] }); u.add(M.pants, cyl(0.118, 0.098, 0.36, 20), { p: [0, -0.18, 0] });
  // Son tasmalari va g'ilof
  for (const y of [-0.15, -0.23]) { u.add(M.leather, cyl(0.119, 0.115, 0.036, 20), { p: [0, y, 0] }); u.add(M.bronze, rbox(0.045, 0.045, 0.02, 0.006), { p: [-s * 0.02, y, 0.115] }); }
  u.add(M.leather, rbox(0.065, 0.2, 0.12, 0.018), { p: [s * 0.135, -0.13, 0] }); u.add(M.leather, rbox(0.072, 0.055, 0.128, 0.014), { p: [s * 0.135, -0.05, 0] }); u.add(M.bronze, rbox(0.076, 0.025, 0.035, 0.005), { p: [s * 0.135, -0.09, 0.02] });
  if (s < 0) { u.add(M.black, rbox(0.03, 0.09, 0.04, 0.01), { p: [-0.135, 0.01, 0], r: [0.25, 0, 0] }); u.add(M.metal, cyl(0.006, 0.006, 0.09, 6), { p: [-0.135, 0.05, 0.03], r: [0.25, 0, 0.2] }); }
  else u.add(M.metal, cyl(0.018, 0.018, 0.09, 12), { p: [0.135, 0.0, 0.03] });
  // Boldir (+Z = tizza oldi)
  l.add(M.pants, sph(0.1), {}); l.add(M.pants, cyl(0.1, 0.09, 0.2, 18), { p: [0, -0.1, 0] });
  l.add(M.steel, sph(1, 22, 14), { p: [0, -0.01, 0.068], s: [0.08, 0.1, 0.055] }); l.add(M.bronze, torus(0.086, 0.018, PI * 2, 28), { p: [0, -0.01, 0.072], s: [1, 1.22, 1] }); l.add(M.bronze, rbox(0.09, 0.07, 0.03, 0.014), { p: [0, -0.125, 0.09], r: [0.1, 0, 0] });
  for (const x of [-1, 1]) for (const y of [-0.08, 0.06]) l.add(M.bronzeLite, sph(0.009, 8, 6), { p: [x * 0.068, y, 0.092] });
  l.add(M.leather, cyl(0.104, 0.1, 0.045, 20), { p: [0, -0.165, 0] }); l.add(M.bronze, rbox(0.05, 0.05, 0.02, 0.006), { p: [0, -0.165, 0.103] });
  l.add(M.boot, cyl(0.1, 0.092, 0.18, 20), { p: [0, -0.275, 0] }); l.add(M.black, torus(0.099, 0.01, PI * 2, 22), { p: [0, -0.2, 0], r: [PI / 2, 0, 0] });
  for (const y of [-0.255, -0.315]) l.add(M.leather, cyl(0.101, 0.099, 0.022, 20), { p: [0, y, 0] });
  // Etik: to'piq markazda, tagi -0.1 da
  f.add(M.boot, sph(0.1), { p: [0, 0.005, -0.012] }); f.add(M.boot, sph(1, 24, 16), { p: [0, -0.012, 0.09], s: [0.1, 0.075, 0.17] }); f.add(M.boot, cyl(0.088, 0.096, 0.06, 28), { p: [0, -0.035, 0.065], s: [1, 1, 1.75] });
  f.add(M.black, sph(1, 20, 12), { p: [0, -0.022, 0.185], s: [0.09, 0.055, 0.082] }); f.add(M.black, cyl(0.1, 0.104, 0.046, 32), { p: [0, -0.077, 0.07], s: [1, 1, 1.85] });
  f.add(M.leather, rbox(0.195, 0.026, 0.04, 0.008), { p: [0, 0.02, 0.09], r: [0.35, 0, 0] }); f.add(M.bronze, rbox(0.03, 0.035, 0.045, 0.006), { p: [s * 0.095, 0.015, 0.085] });
  return [u.build(), l.build(), f.build()];
}

/** s=-1 o'ng qo'l, s=+1 chap. Qo'l oldinga cho'zilganda tashqi tomon = -s * X */
function buildArm(M, s) {
  const u = new Builder(), l = new Builder(), h = new Builder(), o = -s;
  u.add(M.cloth, sph(0.094), {}); u.add(M.cloth, cyl(0.09, 0.074, 0.31, 18), { p: [0, -0.155, 0] });
  // Yelka zirhi: tashqi tomondagi egri plastina
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(o * 0.86, 0.42, 0.3).normalize());
  u.add(M.bronze, new THREE.SphereGeometry(0.125, seg(26), seg(12), 0, PI * 2, 0, 1.12), { p: [0, -0.035, 0], q, s: [1, 1, 1] }); u.add(M.black, torus(0.112, 0.009, PI * 2, 26), { p: V(o * 0.86, 0.42, 0.3).normalize().multiplyScalar(0.054).add(V(0, -0.035, 0)).toArray(), q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(o * 0.86, 0.42, 0.3).normalize()) });
  const c = V(o * 0.86, 0.42, 0.3).normalize().multiplyScalar(0.124).add(V(0, -0.035, 0)), qz = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(o * 0.86, 0.42, 0.3).normalize());
  u.add(M.bronzeLite, torus(0.034, 0.007, PI * 2, 20), { p: c.toArray(), q: qz }); u.add(M.black, sph(0.016, 12, 8), { p: c.toArray() });
  u.add(M.leather, cyl(0.093, 0.09, 0.034, 20), { p: [0, -0.15, 0] }); u.add(M.leather, cyl(0.087, 0.084, 0.024, 20), { p: [0, -0.205, 0] }); u.add(M.bronze, rbox(0.03, 0.04, 0.035, 0.006), { p: [o * 0.085, -0.15, 0] });
  // Bilak: +Z tirsak tomoni
  l.add(M.cloth, sph(0.076), {}); l.add(M.cloth, cyl(0.077, 0.066, 0.2, 18), { p: [0, -0.1, 0] });
  l.add(M.bronze, sph(1, 20, 12), { p: [0, 0.0, 0.05], s: [0.06, 0.072, 0.042] }); l.add(M.black, torus(0.056, 0.008, PI * 2, 22), { p: [0, 0, 0.062], s: [1, 1.2, 1] });
  l.add(M.leather, cyl(0.074, 0.07, 0.07, 18), { p: [0, -0.225, 0] }); l.add(M.bronze, cyl(0.077, 0.076, 0.02, 18), { p: [0, -0.2, 0] }); l.add(M.bronze, rbox(0.045, 0.05, 0.05, 0.01), { p: [o * 0.055, -0.23, 0] });
  // Barmoqsiz qo'lqop
  h.add(M.leather, rbox(0.095, 0.1, 0.11, 0.035), {}); h.add(M.bronze, rbox(0.02, 0.07, 0.07, 0.008), { p: [s * 0.045, 0.01, 0.005] });
  for (let i = 0; i < 4; i++) { h.add(M.leather, rbox(0.1, 0.022, 0.032, 0.01), { p: [0, -0.034 + i * 0.024, 0.045] }); h.add(M.skin, rbox(0.075, 0.02, 0.026, 0.009), { p: [-s * 0.012, -0.034 + i * 0.024, 0.066] }); }
  h.add(M.skin, rbox(0.024, 0.026, 0.075, 0.01), { p: [-s * 0.05, 0.045, 0.045] });
  return [u.build(), l.build(), h.build()];
}

function buildGun(M) {
  const b = new Builder(), mag = new Builder();
  b.add(M.black, rbox(0.055, 0.085, 0.3, 0.012), { p: [0, 0.045, 0.06] }); b.add(M.metal, rbox(0.058, 0.03, 0.12, 0.006), { p: [0, 0.06, 0.05] });
  b.add(M.black, rbox(0.045, 0.12, 0.055, 0.015), { p: [0, -0.045, -0.02], r: [0.35, 0, 0] });
  b.add(M.black, torus(0.03, 0.006, PI, 12), { p: [0, 0, 0.045], r: [PI, PI / 2, 0] });
  b.add(M.bronze, rbox(0.075, 0.085, 0.27, 0.02), { p: [0, 0.05, 0.34] });
  for (let i = 0; i < 4; i++) b.add(M.black, rbox(0.082, 0.03, 0.03, 0.008), { p: [0, 0.05, 0.25 + i * 0.06] });
  b.add(M.black, rbox(0.03, 0.016, 0.52, 0.003), { p: [0, 0.098, 0.2] });
  for (let i = 0; i < 13; i++) b.add(M.metal, new THREE.BoxGeometry(0.034, 0.008, 0.016), { p: [0, 0.108, -0.03 + i * 0.038] });
  b.add(M.metal, cyl(0.015, 0.015, 0.2, 12), { p: [0, 0.055, 0.56], r: [PI / 2, 0, 0] }); b.add(M.black, cyl(0.026, 0.024, 0.085, 12), { p: [0, 0.055, 0.67], r: [PI / 2, 0, 0] });
  b.add(M.bronze, rbox(0.014, 0.09, 0.03, 0.004), { p: [0, 0.12, 0.46], r: [-0.25, 0, 0] });
  b.add(M.bronze, cyl(0.026, 0.026, 0.2, 14), { p: [0, -0.012, 0.42], r: [PI / 2, 0, 0] }); b.add(M.blue, cyl(0.02, 0.02, 0.008, 12), { p: [0, -0.012, 0.523], r: [PI / 2, 0, 0] });
  // Optika
  b.add(M.bronze, cyl(0.036, 0.03, 0.17, 18), { p: [0, 0.155, 0.1], r: [PI / 2, 0, 0] }); b.add(M.black, rbox(0.035, 0.04, 0.08, 0.006), { p: [0, 0.12, 0.1] });
  b.add(M.bronze, cyl(0.045, 0.045, 0.04, 18), { p: [0, 0.155, 0.19], r: [PI / 2, 0, 0] }); b.add(M.red, cyl(0.036, 0.036, 0.008, 18), { p: [0, 0.155, 0.209], r: [PI / 2, 0, 0] });
  b.add(M.red, cyl(0.022, 0.022, 0.006, 14), { p: [0, 0.155, 0.014], r: [PI / 2, 0, 0] }); b.add(M.bronze, cyl(0.018, 0.018, 0.05, 12), { p: [0, 0.2, 0.11] });
  // Qo'ndoq
  b.add(M.metal, cyl(0.018, 0.018, 0.13, 10), { p: [0, 0.05, -0.14], r: [PI / 2, 0, 0] }); b.add(M.bronze, rbox(0.045, 0.1, 0.09, 0.015), { p: [0, 0.03, -0.2] });
  const mb = [[0, -0.05, 0.13, 0.08], [0, -0.115, 0.142, 0.18], [0, -0.175, 0.16, 0.3]];
  for (const [x, y, z, r] of mb) mag.add(M.bronze, rbox(0.042, 0.075, 0.078, 0.008), { p: [x, y, z], r: [-r, 0, 0] });
  mag.add(M.black, rbox(0.048, 0.02, 0.085, 0.006), { p: [0, -0.212, 0.172], r: [-0.3, 0, 0] });
  return finishGun(b, mag, 0.055, 0.73);
}

/** Pitra miltiq: qalin qo'sh stvol va dumaloq o'qdon */
function buildShotgun(M) {
  const b = new Builder(), mag = new Builder(), rz = [PI / 2, 0, 0];
  b.add(M.black, rbox(0.07, 0.1, 0.26, 0.015), { p: [0, 0.045, 0.05] }); b.add(M.bronze, rbox(0.076, 0.03, 0.2, 0.008), { p: [0, 0.075, 0.05] });
  b.add(M.black, rbox(0.045, 0.12, 0.055, 0.015), { p: [0, -0.045, -0.02], r: [0.35, 0, 0] }); b.add(M.black, torus(0.03, 0.006, PI, 12), { p: [0, 0, 0.045], r: [PI, PI / 2, 0] });
  for (const x of [-0.024, 0.024]) { b.add(M.metal, cyl(0.024, 0.024, 0.46, 14), { p: [x, 0.066, 0.4], r: rz }); b.add(M.black, cyl(0.031, 0.031, 0.05, 14), { p: [x, 0.066, 0.62], r: rz }); }
  b.add(M.leather, rbox(0.085, 0.06, 0.2, 0.02), { p: [0, 0.022, 0.32] }); for (let i = 0; i < 5; i++) b.add(M.black, rbox(0.09, 0.05, 0.012, 0.004), { p: [0, 0.018, 0.25 + i * 0.035] });
  for (const z of [0.2, 0.48]) b.add(M.bronze, rbox(0.112, 0.064, 0.026, 0.01), { p: [0, 0.066, z] }); b.add(M.red, cyl(0.009, 0.009, 0.02, 8), { p: [0, 0.105, 0.6] });
  b.add(M.leather, rbox(0.05, 0.09, 0.2, 0.02), { p: [0, 0.015, -0.17], r: [0.16, 0, 0] }); b.add(M.bronze, rbox(0.054, 0.11, 0.025, 0.01), { p: [0, 0, -0.27], r: [0.16, 0, 0] });
  mag.add(M.bronze, cyl(0.075, 0.075, 0.075, 22), { p: [0, -0.07, 0.135], r: [0, 0, PI / 2] }); mag.add(M.black, cyl(0.055, 0.055, 0.082, 18), { p: [0, -0.07, 0.135], r: [0, 0, PI / 2] }); mag.add(M.blue, cyl(0.016, 0.016, 0.088, 12), { p: [0, -0.07, 0.135], r: [0, 0, PI / 2] });
  return finishGun(b, mag, 0.066, 0.66);
}
/** Uzoq otar: uzun stvol, g'altaklar va katta optika */
function buildSniper(M) {
  const b = new Builder(), mag = new Builder(), rz = [PI / 2, 0, 0];
  b.add(M.black, rbox(0.052, 0.085, 0.34, 0.012), { p: [0, 0.045, 0.08] }); b.add(M.bronze, rbox(0.058, 0.03, 0.26, 0.008), { p: [0, 0.03, 0.1] });
  b.add(M.black, rbox(0.045, 0.12, 0.055, 0.015), { p: [0, -0.045, -0.02], r: [0.35, 0, 0] }); b.add(M.black, torus(0.03, 0.006, PI, 12), { p: [0, 0, 0.045], r: [PI, PI / 2, 0] });
  b.add(M.metal, cyl(0.015, 0.018, 0.78, 14), { p: [0, 0.055, 0.6], r: rz }); b.add(M.black, rbox(0.056, 0.05, 0.22, 0.014), { p: [0, 0.03, 0.34] });
  for (let i = 0; i < 5; i++) { b.add(M.bronze, cyl(0.031, 0.031, 0.022, 16), { p: [0, 0.055, 0.5 + i * 0.075], r: rz }); b.add(M.blue, cyl(0.024, 0.024, 0.014, 14), { p: [0, 0.055, 0.537 + i * 0.075], r: rz }); }
  b.add(M.black, rbox(0.05, 0.045, 0.09, 0.012), { p: [0, 0.055, 0.99] });
  b.add(M.black, cyl(0.03, 0.03, 0.26, 18), { p: [0, 0.158, 0.1], r: rz }); b.add(M.bronze, cyl(0.045, 0.036, 0.08, 20), { p: [0, 0.158, 0.25], r: rz }); b.add(M.bronze, cyl(0.036, 0.04, 0.05, 20), { p: [0, 0.158, -0.045], r: rz });
  b.add(M.blue, cyl(0.038, 0.038, 0.006, 18), { p: [0, 0.158, 0.292], r: rz }); b.add(M.blue, cyl(0.026, 0.026, 0.006, 14), { p: [0, 0.158, -0.071], r: rz }); for (const z of [0.03, 0.17]) b.add(M.black, rbox(0.03, 0.06, 0.03, 0.006), { p: [0, 0.112, z] });
  b.add(M.metal, cyl(0.014, 0.014, 0.16, 10), { p: [0, 0.055, -0.15], r: rz }); b.add(M.bronze, rbox(0.045, 0.12, 0.05, 0.015), { p: [0, 0.02, -0.24] }); b.add(M.leather, rbox(0.04, 0.035, 0.13, 0.014), { p: [0, 0.085, -0.15] });
  mag.add(M.bronze, rbox(0.044, 0.12, 0.1, 0.01), { p: [0, -0.05, 0.15] }); mag.add(M.blue, rbox(0.048, 0.07, 0.014, 0.004), { p: [0, -0.05, 0.15] });
  return finishGun(b, mag, 0.055, 1.05);
}
function finishGun(b, mag, y, z) { const g = b.build(), m = mag.build(), muzzle = new THREE.Object3D(); g.add(m); muzzle.position.set(0, y, z); g.add(muzzle); return { g, mag: m, muzzle }; }

const _s = V(), _t = V(), _pole = V(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

/** Chap qo'l o'qdonni ushlaydigan joy (qurolga nisbatan), har qurol uchun */
const MAGS = [[0.02, -0.19, 0.165], [0.02, -0.14, 0.135], [0.02, -0.12, 0.15]];
/** Yiqilgan holatlar: r* - gavda burilishi, y - yotgan balandlik, legs/hands - [tashqi, zarba tomondagi] oyoq va qo'l joyi (tosga va ko'krakka nisbatan) */
const FALL = {
  back: { rx: -1.42, ry: 0.25, rz: 0.12, y: 0.3, torso: [0.12, 0.12, 0.1], head: [0.3, 0.55, 0.15], legs: [[0.2, -0.63, -0.13], [0.25, -0.42, -0.15]], hands: [[0.62, 0.42, -0.16], [0.52, 0.02, -0.14]] },
  front: { rx: 1.44, ry: 0.3, rz: 0.1, y: 0.25, torso: [-0.05, 0.12, 0.08], head: [-0.25, 0.75, 0.1], legs: [[0.17, -0.65, 0.05], [0.33, -0.42, 0.08]], hands: [[0.5, 0.7, 0.12], [0.55, 0.1, 0.12]] },
  side: { rx: -0.35, ry: 0.35, rz: -1.42, y: 0.29, torso: [0.2, -0.25, 0.05], head: [0.12, 0.2, -0.25], legs: [[0.12, -0.6, 0.16], [0.14, -0.45, 0.3]], hands: [[0.3, 0.12, 0.42], [0.3, 0.66, 0.3]] },
};

/**
 * Model qismlari bir marta yasaladi, keyingi personajlar shu shakllarni bo'lishadi va faqat rangi (materiali) boshqa bo'ladi: 4x4 jangda 8 ta qahramon bir zumda chiqadi.
 * Telefonda boshqa o'yinchilar yengilroq shaklda: ular uzoqroqda turadi, uchburchaklar esa uchdan biriga kam.
 */
const kits = new Map(), moulds = {};
function kit(tint, foe) {
  const lod = tint && detail.k < 1 ? 'far' : 'near', key = `${lod}${tint || ''}${foe ? 1 : 0}`; let K = kits.get(key); if (K) return K; const M = materials(tint, foe); let P = moulds[lod];
  if (!P) { const k = detail.k; if (lod === 'far') detail.k = 0.34; P = moulds[lod] = { M, hips: buildHips(M), torso: buildTorso(M), head: buildHead(M), legs: [-1, 1].map((s) => buildLeg(M, s)), arms: [-1, 1].map((s) => buildArm(M, s)), guns: [buildGun(M), buildShotgun(M), buildSniper(M)], spear: buildSpear(M) }; detail.k = k; }
  const to = new Map(Object.keys(M).map((n) => [P.M[n], M[n]])), copy = (o) => { const c = o.clone(); c.traverse((x) => { if (x.material) x.material = to.get(x.material) || x.material; }); return c; };
  kits.set(key, (K = { P, M, to, key, lod, copy })); return K;
}

export class Character {
  /** tint - sherik rangi (o'zingizning personajingizda bo'sh) */
  constructor(tint, foe) {
    const K = kit(tint, foe), { M, P, copy } = K;
    this.root = new THREE.Group();
    this.tumble = new THREE.Group(); this.tumble.rotation.order = 'ZYX'; this.root.add(this.tumble);     // dumalash markazi
    this.hips = new THREE.Group(); this.tumble.add(this.hips);
    this.hips.add(copy(P.hips));
    this.torso = new THREE.Group(); this.torso.position.y = 0.1; this.hips.add(this.torso);
    this.torso.add(copy(P.torso));
    const dc = document.createElement('canvas'); dc.width = 160; dc.height = 96; this.disp = dc.getContext('2d'); this.dispTex = new THREE.CanvasTexture(dc); this.dispTex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.102), new THREE.MeshBasicMaterial({ map: this.dispTex, toneMapped: false })); screen.position.set(0, 0.305, -0.386); screen.rotation.y = PI; this.torso.add(screen);
    this.head = new THREE.Group(); this.head.position.set(0, 0.765, 0.01); this.head.scale.setScalar(0.71); this.torso.add(this.head);
    this.head.add(copy(P.head));
    this.legs = P.legs.map((L) => new Limb(this.hips, 0.345, 0.345, ...L.map(copy)));
    this.arms = P.arms.map((L) => new Limb(this.torso, 0.31, 0.31, ...L.map(copy)));
    this.guns = P.guns.map((q) => { const g = copy(q.g), at = (o) => g.children[q.g.children.indexOf(o)]; return { g, mag: at(q.mag), muzzle: at(q.muzzle) }; }); this.gun = new THREE.Group(); this.gun.add(...this.guns.map((x) => x.g)); this.torso.add(this.gun); this.swap = 0; this.setGun(0);
    this.spearProto = copy(P.spear);
    this.spears = [-1, 1].map((s) => {
      const m = this.spearProto.clone(); m.scale.setScalar(0.62); m.position.set(s * 0.13, 0.455, -0.308); m.rotation.set(-0.62, 0, -s * 0.5); this.torso.add(m); return m;
    });
    this.tailPts = Array.from({ length: 26 }, () => V());
    this.tail = new THREE.Mesh(tube(this.tailPts.map((p, i) => p.set(0, 0, -i * 0.05)), () => 0.05, 12), M.tail);
    this.tail.castShadow = true; this.tail.frustumCulled = false; this.hips.add(this.tail);
    if (detail.k < 1) {        // telefon: butun personaj ikki chizishda (gavda va dum)
      const rim = { rim: 0x6f9ce8, power: 0.3 }; single(this.tail, actorMat(rim)); this.tail.castShadow = false; this.body = batch(this.root, { key: 'hero' + K.key, base: 'hero' + K.lod, swap: K.to, skip: [this.tail, screen], r: 2.2, cy: 1, ...rim });
      this.spearProto = new THREE.Group().add((K.spear ||= solo(copy(P.spear))).clone());
    }
    Object.assign(this, { phase: 0, t: 0, run: 0, aim: 0, air: 0, sprint: 0, recoil: 0, hurt: 0, dead: 0, lean: 0, mx: 0, mz: 1, pitch: 0, tailYaw: 0, land: 0, spd: 0, gait: 0, accel: 0, lastSpeed: 0, hipYaw: 0, dir: 1, weak: 0, stepped: false, skid: 0, free: 0, duck: 0, sit: 0, hug: 0, covSide: 1, dying: null, thud: 0, leap: 0, leapT: 1, leapK: 0, inAir: false });
    this.sq = new Spring(1, 19, 0.36); this.tiltF = new Spring(0, 13, 0.42); this.tiltS = new Spring(0, 13, 0.42); this.headLag = new Spring(0, 15, 0.4); this.tailP = new Spring(0, 9, 0.32); this.tailY = new Spring(0, 8, 0.3);
    this.update(0.016, {});
  }
  kick(k = 1) { this.recoil = k; }
  /** O'lim: (x, z) - zarba yo'nalishi (modelga nisbatan). Orqaga, oldinga yoki yonboshga yiqiladi */
  die(x, z) {
    const kind = z < -0.55 ? 'back' : z > 0.55 ? 'front' : 'side', s = x < 0 ? -1 : 1; this.dying = { t: 0, kind, s, x, z, hit: 0, gun: null };
  }
  revive() { this.dying = null; this.thud = 0; this.dead = this.duck = this.sit = this.hug = 0; if (this.gun.parent !== this.torso) { this.torso.add(this.gun); this.gun.scale.setScalar(1); } }
  /** Yiqilish bosqichlari: zarbadan silkinish -> tizza bukilishi -> ag'darilish -> yerga urilib sakrash -> bo'shashish */
  #fall(dt) {
    const D = this.dying, t = (D.t += dt), q = clamp((t - 0.3) / 0.6, 0, 1), after = Math.max(0, t - 0.9);
    D.jolt = Math.sin(clamp(t / 0.34, 0, 1) * PI) * (1 - 0.4 * clamp(t / 0.34, 0, 1)); D.knee = smooth(t / 0.45); D.lie = q * q * (1.55 - 0.55 * q); D.lie -= Math.abs(Math.sin(after * 12)) * 0.055 * Math.exp(-after * 7);
    D.rest = smooth(after / 0.5 + (after > 0 ? 0.15 : 0)); if (t >= 0.9 && !D.hit) { D.hit = 1; this.thud = 1; } this.dead = smooth(t / 0.4);
    // Qurol qo'ldan chiqib, yerga alohida tushadi
    if (t > 0.24 && !D.gun) { this.root.updateMatrixWorld(true); this.root.attach(this.gun); D.gun = { v: V(D.x * 1.1 - 0.5 * D.s, 1.7, D.z * 1.1 + 0.4), w: 7 * D.s, q: new THREE.Quaternion().setFromEuler(_e.set(0, 0.9 * D.s, PI / 2, 'YXZ')) }; }
    const G = D.gun, p = this.gun.position; if (G && !G.done) {
      G.v.y -= 15 * dt; p.addScaledVector(G.v, dt); this.gun.rotateX(G.w * dt); const k = p.y < 0.5 ? 1 - Math.exp(-14 * dt) : 0; this.gun.quaternion.slerp(G.q, k);
      if (p.y < 0.07) { p.y = 0.07; if (G.v.y < -1.5 && !G.hit) { G.hit = 1; if (!this.thud) this.thud = 0.4; } G.v.y *= -0.28; G.v.x *= 0.5; G.v.z *= 0.5; G.w *= 0.4; if (Math.abs(G.v.y) < 0.25 && G.q.angleTo(this.gun.quaternion) < 0.03) G.done = true; }
    }
    return D;
  }
  /** Qo'ldagi qurolni almashtiradi: pastga tushib, yangisi ko'tariladi */
  setGun(i) { this.guns.forEach((x, j) => (x.g.visible = i === j)); this.mag = this.guns[i].mag; this.muzzle = this.guns[i].muzzle; this.gi = i; this.swap = 1; }
  /** Siqilish (manfiy) yoki cho'zilish (musbat) turtkisi */
  squash(v) { this.sq.v += v; }
  /** Ryukzak ekrani: magazindagi o'q (orqa kameradan doim ko'rinadi) */
  display(text, k, color) {
    const key = text + color + Math.round(k * 40); if (key === this.dispKey) return; this.dispKey = key;
    const c = this.disp; c.fillStyle = '#05080f'; c.fillRect(0, 0, 160, 96); c.fillStyle = color; c.font = 'bold 66px Bahnschrift, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 80, 40); c.globalAlpha = 0.25; c.fillRect(10, 76, 140, 12); c.globalAlpha = 1; c.fillRect(10, 76, 140 * clamp(k, 0, 1), 12); this.dispTex.needsUpdate = true;
  }

  /** s: {mx, mz, speed, grounded, sprint, aiming, pitch, reload(-1|0..1), roll(-1|0..1), dead, turn} */
  update(dt, s) {
    const { mx = 0, mz = 0, speed = 0, grounded = true, sprint = false, aiming = false, pitch = 0, reload = -1, roll = -1, dead = false, turn = 0, weak = 0, ax = 0, az = 0, vy = 0, skid = 0, flip = -1, flipK = 0, act = null, duck = 0, cov = null } = s;
    // act: { slide, kind, t, hands: [o'ng, chap] } - to'siqdan oshish yoki sirpanish
    // Yugurib sakrash: yerga tekkach poza birdan yo'qolmaydi, qadamga silliq o'tadi. Oldinga chiqqan oyoq bilan tushiladi
    const fly = flip >= 0 && !act && !dead && roll < 0; if (fly) { this.leapT = flip; this.leapK = flipK; } else this.leapT = Math.min(1, this.leapT + dt * 3); if (this.inAir && !fly && grounded) this.phase = Math.floor(this.phase) + 0.5; this.inAir = fly;
    this.leap = damp(this.leap, fly && !aiming && reload < 0 ? 1 : 0, fly ? 24 : act || dead || roll >= 0 ? 34 : 13, dt);
    const pose = act ? (act.slide ? SLIDE : VAULTS[act.kind]) : this.leap > 0.01 ? LEAPS[this.leapK] : null, air = !!pose?.air, at = act ? act.t : this.leapT, K = air ? kh : kf, aw = act ? smooth(act.t / (act.slide ? 0.14 : 0.16)) * (1 - smooth((act.t - 0.82) / 0.18)) : air ? this.leap : 0;
    this.t += dt; const t = this.t;
    this.run = damp(this.run, clamp(speed / 5, 0, 1.35), 12, dt);
    if (speed > 0.3) { this.mx = damp(this.mx, mx / speed, 14, dt); this.mz = damp(this.mz, mz / speed, 14, dt); }
    this.aim = damp(this.aim, aiming ? 1 : 0, aiming ? 26 : 8, dt); this.sprint = damp(this.sprint, sprint ? 1 : 0, 10, dt);
    if (!grounded || (act && !act.slide && act.t > 0.6)) this.land = fly ? 1.35 : 1; else this.land = damp(this.land, 0, 9, dt);
    this.air = damp(this.air, grounded ? 0 : 1, 14, dt); this.recoil = damp(this.recoil, 0, 18, dt); this.hurt = damp(this.hurt, 0, 8, dt);
    this.weak = damp(this.weak, weak, 4, dt); const D = this.dying && this.#fall(dt); this.pitch = damp(this.pitch, dead ? 0 : pitch, 25, dt);
    // O'tirish (duck), past pana ortida o'tirib olish (sit), devorga suyanish (hug)
    this.duck = damp(this.duck, grounded && !dead ? duck : 0, 13, dt); this.sit = damp(this.sit, cov?.low && cov.still ? cov.hug : 0, cov?.still ? 8 : 16, dt); this.hug = damp(this.hug, cov ? cov.hug : 0, 14, dt); if (cov) this.covSide = damp(this.covSide, cov.side, 9, dt);
    const dk = this.duck, st = this.sit, hg = this.hug, cs = this.covSide;
    // ---- Qadam: tezlikka qarab yurishdan (doim yerda) yugurishga (parvoz bosqichi bor) o'tadi ----
    const v = this.spd = damp(this.spd, speed, 14, dt), g = this.gait = clamp((v - 2) / 5.8, 0, 1), move = clamp(v / 1.3, 0, 1) * (1 - this.air);
    const duty = v < 4.6 ? lerp(0.62, 0.45, clamp((v - 2) / 2.6, 0, 1)) : lerp(0.45, 0.31, clamp((v - 4.6) / 3.2, 0, 1));   // oyoq yerda turadigan ulush
    const A0 = lerp(0.3, 0.45, g) + this.sprint * 0.05, A = A0 * move * (1 - this.skid), stride = (2 * A0) / duty;                                        // stride = 2A/duty: oyoq yerda sirpanmaydi
    const cyc0 = this.phase; this.phase += grounded ? (speed * dt) / stride : dt * 0.6;
    this.stepped = grounded && speed > 0.8 && Math.floor(cyc0 * 2) !== Math.floor(this.phase * 2);
    this.skid = damp(this.skid, skid, skid ? 20 : 9, dt); this.free = damp(this.free, Math.max(sprint ? 1 : 0, grounded || aiming ? 0 : 1), 10, dt);
    const sk = this.skid, tf = this.tiltF.step(clamp(az * 0.0075, -0.3, 0.26) * (grounded ? 1 : 0.3), dt), ts = this.tiltS.step(clamp(ax * 0.006, -0.22, 0.22) - clamp(turn, -1, 1) * 0.16 * this.run, dt);
    const TAU = PI * 2, u0 = this.phase - Math.floor(this.phase), v2 = (u0 * 2) % 1, sw = Math.cos(u0 * TAU), run = this.run * (1 - this.air), ph = this.phase * TAU;
    const rolling = roll >= 0 ? Math.sin(clamp(roll, 0, 1) * PI) : 0, crouch = Math.max(rolling, grounded ? this.land * 0.62 : 0, sk * 0.55);
    // Siqilish va cho'zilish: hajm saqlanadi
    const sy = clamp(this.sq.step(1 + (grounded ? 0 : clamp(Math.abs(vy) * 0.011, 0, 0.1)), dt), 0.74, 1.24), sxz = 1 / Math.sqrt(sy); this.root.scale.set(sxz, sy, sxz);

    // Tos harakat tomonga buriladi (yonlama yurganda oyoqlar chalishmaydi), gavda nishonda qoladi
    let ang = Math.atan2(this.mx, this.mz), sign = 1; if (Math.abs(ang) > 1.9) { ang = ang > 0 ? ang - PI : ang + PI; sign = -1; }
    this.hipYaw = damp(this.hipYaw, clamp(ang, -1.15, 1.15) * move * 0.8, 10, dt); this.dir = damp(this.dir, sign, 12, dt);
    // Yurishda eng past nuqta tegishdan keyin, yugurishda tayanch o'rtasida; parvozda eng baland
    const bob = -Math.cos((v2 - lerp(0.1, duty, g)) * TAU) * (lerp(0.028, 0.068, g) + this.sprint * 0.02) * move * (1 - sk), side = Math.cos((u0 - duty / 2) * TAU);
    const hipY = HIP - lerp(0.03, 0.085, g) * move + bob - crouch * 0.24 - dk * 0.33 - st * 0.15 - hg * 0.03 - (D ? D.knee * 0.42 : 0) - this.aim * 0.03 + Math.sin(t * 2.2) * 0.009 * (1 - move);
    const back = st * 0.05 + hg * (1 - dk) * 0.07;        // suyanganda tos devorga yaqinroq
    this.hips.position.set(-side * lerp(0.045, 0.016, g) * move, hipY - 0.8, -back);
    this.tumble.rotation.set(roll >= 0 ? smooth(roll) * TAU : 0, 0, 0);
    this.tumble.position.set(0, 0.8 - rolling * 0.2, 0);
    if (D) {
      const f = D.lie, T = this.tumble, K = FALL[D.kind]; T.rotation.set(K.rx * f + D.jolt * D.z * 0.16, K.ry * D.s * smooth(f), K.rz * D.s * f - D.jolt * D.x * 0.16); T.position.set(D.x * 0.42 * f, lerp(0.8, K.y, f), D.z * 0.42 * f + (D.kind === 'front' ? 0.25 : 0) * smooth(D.t / 0.5)); this.hips.position.y *= 1 - f;
    }
    if (pose) {
      const r = K(at, pose.rot, _k), T = this.tumble; T.rotation.set(r[0] * aw, (r[1] > PI ? r[1] - TAU : r[1]) * aw, r[2] * aw); T.position.y = pose.ground ? lerp(0.8, kf(act.t, pose.hip, _k)[0], aw) : 0.8;
      this.hips.position.multiplyScalar(1 - aw);
    }
    const twist = (1 - aw) * sw * lerp(0.17, 0.3, g) * move * this.dir * (1 - sk);
    const ch = Math.cos(this.hipYaw), sh = Math.sin(this.hipYaw), tx = tf * ch + ts * sh, tz = -(ts * ch - tf * sh);
    this.hips.rotation.set(tx * 0.45 - sk * 0.16 * this.dir, this.hipYaw + twist, -side * lerp(0.085, 0.05, g) * move + tz * 0.45);
    const lean = (lerp(0.05, 0.14, g) + this.sprint * 0.4) * move * this.dir * (1 - sk) + tx - sk * 0.3 * this.dir, hunch = this.weak * 0.13;
    this.torso.rotation.set(lean * (1 - this.aim * 0.55) + hunch - Math.cos((v2 - 0.35) * TAU) * lerp(0.015, 0.045, g) * move + rolling * 0.8 - this.hurt * 0.3 - this.pitch * 0.25,
      -this.hipYaw - twist * lerp(1.7, 2.3, g) * (1 - this.aim * 0.35), side * lerp(0.06, 0.035, g) * move + tz + this.hurt * 0.12 - cs * hg * (1 - st) * 0.07);
    if (reload >= 0) this.torso.rotation.y -= 0.32 * smooth(reload / 0.12) * (1 - smooth((reload - 0.84) / 0.16));        // chap yelka oldinga: qo'l baland qurolga yetadi
    this.torso.rotation.x += dk * (0.3 + 0.12 * move - 0.24 * this.aim) * (1 - st) * (1 - hg * 0.7) + st * 0.06 - hg * (1 - dk) * 0.05;
    if (D) { const K = FALL[D.kind], j = D.jolt; this.torso.rotation.x += j * D.z * 0.75 + smooth((D.t - 0.15) / 0.35) * (1 - D.lie) * 0.45 + K.torso[0] * D.lie; this.torso.rotation.y += j * D.x * 0.7 + K.torso[1] * D.s * D.lie; this.torso.rotation.z += -j * D.x * 0.5 + K.torso[2] * D.s * D.lie; }
    if (pose) { const r = K(at, pose.torso, _k); _q2.setFromEuler(_e.set(r[0], r[1], r[2], 'XYZ')); this.torso.quaternion.slerp(_q2, aw); this.hips.quaternion.slerp(_q2.identity(), aw); }
    this.torso.scale.setScalar(1 + Math.sin(t * 2.2) * 0.008 * (1 - move));
    // Gavdaning umumiy burilishi: bosh va qurolni undan mustaqil barqaror tutish uchun
    const inv = _q.setFromEuler(this.torso.rotation).premultiply(_q2.setFromEuler(this.hips.rotation)).invert();
    _e.set(-this.pitch * 0.8 + this.sprint * 0.1 + tf * 0.35 + hunch * 0.5 + bob * 0.5, (clamp(turn, -0.8, 0.8) + Math.sin(t * 0.55) * Math.sin(t * 0.23) * 0.35 * (1 - move)) * (1 - this.aim), this.aim * 0.07 + this.headLag.step(-ts * 0.7, dt) + Math.sin(t * 1.3) * 0.02 * (1 - move), 'YXZ');
    this.head.quaternion.setFromEuler(_e).premultiply(inv); if (rolling > 0) this.head.quaternion.slerp(_q2.identity(), Math.min(1, rolling * 1.6));
    if (D) { const K = FALL[D.kind], h = K.head, n = smooth((D.t - 0.2) / 0.3) * (1 - D.lie); this.head.quaternion.slerp(_q2.setFromEuler(_e.set(h[0] * D.lie + n * 0.4 - D.jolt * D.z * -0.6, h[1] * D.s * D.rest + D.jolt * D.x * 0.5, h[2] * D.s * D.rest, 'YXZ')), this.dead); }

    if (pose) { const r = this.tumble.rotation; _q2.setFromEuler(_e.set(-r.x * 0.62 - this.torso.rotation.x * 0.5, air ? -Math.sin(r.y) * 0.75 : -r.y * 0.6, -r.z * 0.45, 'YXZ')); this.head.quaternion.slerp(_q2, aw); this.torso.updateWorldMatrix(true, false); }

    // Oyoqlar: tayanch (tovon -> tovondan ko'tarilish -> barmoqdan itarish) va siltash
    const hq = _hq.setFromEuler(this.hips.rotation).invert(), md = _md.set(this.mx, 0, this.mz).normalize();
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1, u = (u0 + i * 0.5) % 1; let along, lift, foot;
      if (u < duty) {
        const q = u / duty, off = smooth((q - 0.5) / 0.5); along = lerp(A, -A, q); lift = off * lerp(0.105, 0.15, g) * move;
        foot = (off * lerp(0.6, 0.85, g) - (1 - smooth(q / 0.22)) * lerp(0.38, 0.12, g)) * move;
      } else {
        const q = (u - duty) / (1 - duty), e = q * q * (3 - 2 * q); along = lerp(-A, A, e) + Math.sin(q * PI) * (0.05 * g + this.sprint * 0.1) * move;
        const heel = Math.sin(PI * Math.pow(q, 0.62)); lift = (heel * (lerp(0.11, 0.4, g) + this.sprint * 0.07) + (1 - smooth(q / 0.35)) * lerp(0.105, 0.15, g)) * move;        // yugurishda tovon orqaga ko'tariladi
        foot = lerp(lerp(0.6, 0.95, g), -lerp(0.38, 0.12, g), smooth((q - 0.25) / 0.7)) * move;
      }
      const width = lerp(0.045, -0.02, g * move) + this.aim * 0.03 * (1 - move);        // yugurishda oyoq izi o'rtaga yaqinlashadi
      _s.set(sd * 0.118, -0.03, 0);
      const kn = dk * (1 - move) * (1 - st), sl = hg * (1 - dk) * (1 - move);        // kn - bir tizzada turish, sl - devorga suyanish
      _t.set(sd * (0.118 + width + st * 0.05 + kn * 0.03), 0, -sd * this.aim * 0.1 * (1 - move) * (1 - kn) + kn * (i ? 0.2 : -0.24) + st * (i ? 0.44 : 0.33) + sl * (i ? 0.1 : 0.2)).applyAxisAngle(_up, this.hipYaw).addScaledVector(md, along);
      if (!i) { lift += kn * 0.05; foot += kn * 0.75; } foot -= st * (i ? 0.25 : 0);
      _t.x -= this.hips.position.x; _t.y = 0.1 - hipY + lift; _t.applyQuaternion(hq);
      const tuck = Math.max(this.air, rolling), up = clamp(vy / 7, -1, 1) * 0.5 + 0.5;
      if (sk > 0.01) { _e2.set(sd * 0.2, 0, -sd * 0.06).applyAxisAngle(_up, this.hipYaw).addScaledVector(md, i ? 0.44 : -0.2); _e2.y = 0.1 - hipY; _t.lerp(_e2.applyQuaternion(hq), sk); foot = lerp(foot, i ? -0.3 : 0.35, sk); }
      _t.lerp(_e2.set(sd * 0.15, i ? lerp(-0.6, -0.5, up) : lerp(-0.56, -0.3, up), i ? lerp(-0.02, -0.34, up) : lerp(0.2, 0.34, up)), this.air); _t.lerp(_e2.set(sd * 0.13, -0.3, 0.24), rolling);
      if (D) { const K = FALL[D.kind].legs[(D.s > 0) === !!i ? 1 : 0]; _t.lerp(_e2.set(sd * K[0], K[1], K[2]), smooth(D.lie * 1.1)); foot = lerp(foot, 0.5, D.lie); }
      if (pose) { const r = K(at, i ? pose.L1 : pose.L0, _k); _e2.set(r[0], r[1], r[2]); if (pose.ground) this.hips.worldToLocal(this.root.localToWorld(_e2)); _t.lerp(_e2, aw); foot = lerp(foot, pose.ground ? (i ? -0.5 : 0.3) : air ? lerp(0.75, i ? -0.35 : 0.6, smooth((at - 0.7) / 0.3)) : 0.55, aw); }
      _pole.set(sd * (0.16 + st * 0.35 + kn * 0.1 + (D && D.kind === 'front' ? D.lie * 1.6 : 0) + (pose?.ground ? (i ? 0.1 : 0.9) * aw : 0)), 0, 1); const L = this.legs[i]; L.solve(_s, _t, _pole); L.end.rotation.set(foot * this.dir + tuck * 0.5, sd * lerp(0.16, 0.05, g), 0);
    }

    // Qurol holati: tushirilgan <-> nishonda
    const w = smooth(this.aim), sp = this.free * (1 - w), rl = this.swap; this.swap = damp(this.swap, 0, 9, dt);
    const airArm = this.air * (1 - w) + sk * 0.8, pump = -sw * move * 1.15 * (1 - airArm), swayY = -bob * 0.35 + Math.sin(ph * 2 + 0.8) * 0.01 * move;        // qo'l qarama-qarshi oyoq bilan birga
    // Yugurganda qurol o'ng qo'lda, ikkala qo'l tirsakdan bukilib siltanadi
    const rh = _e2.set(-0.3 + Math.max(0, pump) * 0.09, 0.1 + pump * 0.15 + airArm * 0.08, 0.13 + pump * 0.3 - airArm * 0.12);
    this.gun.position.set(lerp(-0.1, -0.13, w), lerp(0.17, 0.33, w) + swayY + rl * 0.1, lerp(0.3, 0.36, w) - this.recoil * 0.05).lerp(rh, sp);
    _e.set(0.42 - rl * 0.75, 0.75 + pump * 0.06 - rl * 0.45, -0.1 + pump * 0.05 + rl * 0.7, 'YXZ'); _qa.setFromEuler(_e);
    _e.set(0.35 - pump * 0.55, 0.12, 0.1, 'YXZ'); _qa.slerp(_qb.setFromEuler(_e), sp);
    _e.set(-this.pitch - this.recoil * 0.05 - rl * 0.5, -rl * 0.35, rl * 0.7, 'YXZ'); this.gun.quaternion.copy(_qa).slerp(_qb.setFromEuler(_e).premultiply(inv), w);
    // Pana ortida qurol ko'krak oldida, og'zi yuqoriga qaragan
    const hw = hg * (1 - w); if (hw > 0.01) { this.gun.position.lerp(_e2.set(-0.12 - cs * 0.02, 0.18 + st * 0.02, 0.36), hw); this.gun.quaternion.slerp(_qb.setFromEuler(_e.set(-1.22, -cs * 0.25, 0.3, 'YXZ')), hw); }
    // Qayta o'qlash: qurol yuz oldiga ko'tarilib qiyshaytiriladi, eski o'qdon silkib tashlanadi, yangisi kamardan olinib urib kiritiladi, zatvor tortiladi
    const rr = reload, on = (a, b) => (rr < 0 ? 0 : smooth((rr - a) / (b - a))), bump = (a, b) => (rr <= a || rr >= b ? 0 : Math.sin(((rr - a) / (b - a)) * PI)), hold = on(0, 0.12) * (1 - on(0.84, 1));
    if (rr >= 0) {
      const flick = bump(0.11, 0.24), slam = bump(0.53, 0.64), pull = bump(0.68, 0.76), snap = bump(0.75, 0.83);
      this.gun.position.lerp(_e2.set(-0.31 + hg * 0.1 + flick * 0.05, 0.54 + slam * 0.07 - pull * 0.02 + (1 - hold) * 0.02, 0.27 + hg * 0.08 - pull * 0.05 + snap * 0.03), hold);
      this.gun.quaternion.slerp(_qb.setFromEuler(_e.set(-0.92 - hg * 0.25 - slam * 0.14 + pull * 0.12 - snap * 0.16, 0.42, 0.62 - flick * 1.15 + pull * 0.2, 'YXZ')).premultiply(inv), hold);
      this.head.quaternion.multiply(_qb.setFromEuler(_e.set(0.1 * hold - slam * 0.1, 0.16 * hold, -0.1 * hold, 'YXZ'))); this.torso.rotation.z += (flick * 0.05 - slam * 0.03);
    }
    // Qo'llar tutqichlarga IK bilan boradi
    const drop = on(0.12, 0.18); this.mag.position.set(0, rr > 0 && rr < 0.2 ? -drop * 0.24 : 0, 0); this.mag.visible = !(rr > 0.18 && rr < 0.33);
    const hp = pose && act?.hands, hw0 = hp ? aw * pose.plant[0] * act.hold : 0, hw1 = hp ? aw * pose.plant[1] * act.hold : 0, fw = pose && !pose.ground && !air ? aw * (1 - act.hold * 0.3) : 0;
    if (fw && !pose.plant[0]) this.gun.position.lerp(_e2.set(...pose.free), fw);
    if (air) { this.gun.position.lerp(_e2.set(...kh(at, pose.H0, _k)), aw); this.gun.quaternion.slerp(_qb.setFromEuler(_e.set(...pose.gun, 'YXZ')), aw); }
    if (hw0 > 0) {        // o'ng qo'l qurol bilan birga tayanadi: qurol yotqiziladi
      this.torso.getWorldQuaternion(_qa).invert().multiply(this.root.quaternion).multiply(_qb.setFromEuler(_e.set(0, 0, PI / 2, 'YXZ'))); this.gun.quaternion.slerp(_qa, hw0);
      _pp.copy(act.hands[0]); _pp.y += 0.1; this.torso.worldToLocal(_pp).sub(_e2.set(0, -0.05, -0.02).applyQuaternion(this.gun.quaternion)); this.gun.position.lerp(_pp, hw0);
    }
    const grip = _t.set(0, -0.05, -0.02).applyQuaternion(this.gun.quaternion).add(this.gun.position);
    _s.set(-0.225, 0.35, -0.03); _pole.set(-0.7 + sp * 0.4, -1 + sp * 0.4, -0.35 - sp * 0.8); this.arms[0].solve(_s, grip, _pole); this.arms[0].end.quaternion.copy(this.gun.quaternion);
    const lh = _t.set(0.01, lerp(0.0, -0.12, rl), lerp(0.25, 0.14, rl)).applyQuaternion(this.gun.quaternion).add(this.gun.position);
    lh.lerp(_e2.set(0.3 - Math.max(0, -pump) * 0.11 + airArm * 0.22, 0.1 - pump * 0.17 + airArm * 0.3, 0.12 - pump * 0.33 - airArm * 0.06), Math.max(sp, sk * (1 - w)));
    if (rr >= 0) {        // chap qo'l yo'li: o'qdon -> kamar -> o'qdon joyi -> zatvor -> tutqich
      const M = MAGS[this.gi], at = (x, y, z) => _e2.set(x, y, z).applyQuaternion(this.gun.quaternion).add(this.gun.position);
      lh.lerp(at(M[0], M[1], M[2]), on(0.05, 0.13)); lh.lerp(_e2.set(0.31, -0.02, 0.16), on(0.18, 0.31)); lh.lerp(at(M[0], M[1] - 0.16 * (1 - on(0.5, 0.56)), M[2]), on(0.36, 0.5));
      if (rr > 0.33 && rr < 0.56) this.mag.position.copy(_e2.copy(lh).sub(this.gun.position).applyQuaternion(_qb.copy(this.gun.quaternion).invert())).sub(_pp.set(M[0], M[1], M[2]));
      lh.lerp(at(0.05, 0.11, 0.06 - bump(0.68, 0.77) * 0.13), on(0.6, 0.68)); lh.lerp(at(0.01, 0, 0.25), on(0.8, 0.92));
    }
    if (fw && !pose.plant[1]) lh.lerp(_e2.set(...pose.free), fw);
    if (air) lh.lerp(_e2.set(...kh(at, pose.H1, _k)), aw);
    if (hw1 > 0) { _pp.copy(act.hands[1]); _pp.y += 0.07; lh.lerp(this.torso.worldToLocal(_pp), hw1); }
    _s.set(0.225, 0.35, 0.05); _pole.set(0.8 - sp * 0.5, -1 + sp * 0.4, -sp * 1.1); this.arms[1].solve(_s, lh, _pole);
    _e.set(-0.5 + pump * 0.7, -0.15, 0, 'YXZ'); this.arms[1].end.quaternion.copy(this.gun.quaternion).slerp(_qb.setFromEuler(_e), sp);
    if (D && D.t > 0.12) {        // qo'llar qurolni qo'yib yuboradi: avval havoda ochiladi, keyin yerga bo'shashib tushadi
      const K = FALL[D.kind].hands, up = smooth((D.t - 0.12) / 0.16), dn = smooth((D.t - 0.45) / 0.5), wob = Math.sin(D.t * 9) * 0.04 * (1 - D.rest);
      for (const i of [0, 1]) { const sd = i ? 1 : -1, r = K[(D.s > 0) === !!i ? 1 : 0]; _t.set(sd * 0.225, 0.35, 0); _pp.copy(this.arms[i].end.position).lerp(_e2.set(sd * 0.5, 0.42 + wob, 0.22 - D.z * 0.12), up).lerp(_e2.set(sd * r[0], r[1], r[2]), dn); if (up < 1) _pp.lerp(this.arms[i].end.position, 0); _pole.set(sd * 0.5, -0.6, -0.8); this.arms[i].solve(_t, _pp, _pole); }
    }

    // Dum: S shaklida, uchi buralgan
    this.tailYaw = damp(this.tailYaw, clamp(-turn * 0.6 - this.mx * run * 0.5, -0.8, 0.8), 6, dt);
    const tp = this.tailP.step(clamp(-vy * 0.075, -0.7, 0.8) + run * 0.35 + this.sprint * 0.3 - tf * 1.2, dt), ty = this.tailY.step(clamp(-turn * 1.1 - ts * 2.2, -1.1, 1.1), dt);
    const tl = D ? 1 - clamp(D.lie, 0, 1) : 1; let tailA = lerp(-1.4, -0.75 + bob * 2.5 + tp, tl);        // yiqilganda dum ham bo'shashadi
    let y = 0.0, z = -0.13, x = 0; const seg = 0.043;
    for (let i = 0; i < 26; i++) {
      const k = i / 25; this.tailPts[i].set(x, y, z);
      tailA += (k < 0.2 ? -0.1 : k < 0.52 ? -0.015 : k < 0.9 ? 0.29 - run * 0.07 : 0.05) * tl;
      tailA += Math.sin(t * 2.6 - k * 5) * 0.012 * (1 + run);
      const yaw = (this.tailYaw * 0.5 + ty) * k + Math.sin(t * 1.9 - k * 4.2) * 0.38 * k * (1 - move * 0.6) - Math.sin(ph - k * 2.6) * 0.42 * k * move;
      x += Math.sin(yaw) * Math.cos(tailA) * seg; z -= Math.cos(yaw) * Math.cos(tailA) * seg; y = Math.max(y + Math.sin(tailA) * seg, tl < 0.5 ? -9 : 0.05 - hipY);
    }
    tube(this.tailPts, (k) => lerp(0.056, 0.036, k) * (k > 0.92 ? Math.sqrt(Math.max(0.0004, 1 - ((k - 0.92) / 0.08) ** 2)) : 1), 12, this.tail.geometry);
  }
}
const _k = [0, 0, 0], _pp = V();
const _e2 = V(), _up = V(0, 1, 0), _md = V(), _hq = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
