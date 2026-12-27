import { tr } from './i18n.js';
import * as THREE from 'three';
import { Builder, cyl, torus, rbox, seeded, canvasTex, clamp } from './util.js';
import { surface as surf, worldMat as wmat, groundMat, dataTex, fbm } from './shade.js';
import { liteGround, mergeStatic } from './lite.js';

/** Xaritalarning umumiy qurilish qismlari: materiallar, yozuvlar, konteyner, quti, to'siq */
const FONT = "Bahnschrift, 'DIN Alternate', 'Roboto Condensed', 'Arial Narrow', Arial, sans-serif";
function blotch(g, s, rnd, n, color, a, min = 20, max = 0.16) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * s, y = rnd() * s, r = min + rnd() * s * max, al = a * rnd();
    for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {      // chetidan oshgani qarama-qarshi tomonda davom etadi
      const X = x + ox, Y = y + oy; if (X + r < 0 || Y + r < 0 || X - r > s || Y - r > s) continue;
      const gr = g.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, `rgba(${color},${al})`); gr.addColorStop(1, `rgba(${color},0)`); g.fillStyle = gr; g.fillRect(X - r, Y - r, r * 2, r * 2);
    }
  }
}
/** Pastga oqqan zang izlari */
function streaks(g, s, rnd, n, color, a) { for (let i = 0; i < n; i++) { const x = rnd() * s, y = rnd() * s * 0.6, w = 2 + rnd() * 7, l = s * (0.12 + rnd() * 0.35), gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, `rgba(${color},${a * (0.4 + rnd() * 0.6)})`); gr.addColorStop(1, `rgba(${color},0)`); g.fillStyle = gr; g.fillRect(x, y, w, l); } }
function scratches(g, h, s, rnd, n, len = 26) { for (let i = 0; i < n; i++) { const x = rnd() * s, y = rnd() * s, a = rnd() * 6.28, l = 6 + rnd() * len; for (const [c, st] of [[g, `rgba(215,222,235,${0.04 + rnd() * 0.1})`], [h, 'rgba(110,110,110,.6)']]) { c.strokeStyle = st; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } } }
/** Qirrasi yo'nilgan panel: rang va balandlikda bir xil joyda */
function bevel(g, h, x, y, w, d, { up = 170, base = 128, line = 'rgba(4,6,12,.8)', b = 5 } = {}) {
  h.fillStyle = `rgb(${base - 70},${base - 70},${base - 70})`; h.fillRect(x, y, w, d); for (let i = 0; i <= b; i++) { const v = Math.round(base + (up - base) * (i / b)); h.fillStyle = `rgb(${v},${v},${v})`; h.fillRect(x + 2 + i, y + 2 + i, w - 4 - 2 * i, d - 4 - 2 * i); }
  g.strokeStyle = line; g.lineWidth = 3; g.strokeRect(x + 1, y + 1, w - 2, d - 2); g.strokeStyle = 'rgba(225,235,255,.13)'; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, w - 8, d - 8);
}
function rivet(g, h, x, y, r = 4) { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(x, y + 1, r + 1.5, 0, 7); g.fill(); g.fillStyle = 'rgba(200,208,222,.5)'; g.beginPath(); g.arc(x - 0.6, y - 0.8, r * 0.75, 0, 7); g.fill(); const q = h.createRadialGradient(x, y, 0, x, y, r + 1); q.addColorStop(0, '#fff'); q.addColorStop(1, '#8a8a8a'); h.fillStyle = q; h.beginPath(); h.arc(x, y, r, 0, 7); h.fill(); }

/** Yozuv va belgilar (bitta rasmda 4x4 katak) */
const DECALS = ['01', '02', '03', '04', 'MZ', 'XAVF', 'REAKTOR', '!', 'A', 'B', 'D', 'E', '>', 'OLOV', 'OMBOR', '#'];
function decalTex() {
  const s = 1024, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), k = s / 4, rnd = seeded(61); g.textAlign = 'center'; g.textBaseline = 'middle';
  DECALS.forEach((t, i) => {
    const x = (i % 4) * k + k / 2, y = ((i / 4) | 0) * k + k / 2; g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = 'round';
    if (t === '!') { g.lineWidth = 16; g.beginPath(); g.moveTo(x, y - 88); g.lineTo(x + 98, y + 78); g.lineTo(x - 98, y + 78); g.closePath(); g.stroke(); g.font = `bold 118px ${FONT}`; g.fillText('!', x, y + 22); }
    else if (t === '>') { g.lineWidth = 30; for (const o of [-50, 20]) { g.beginPath(); g.moveTo(x - 80, y + o + 62); g.lineTo(x, y + o - 8); g.lineTo(x + 80, y + o + 62); g.stroke(); } }
    else if (t === '#') { for (let q = -4; q < 5; q += 2) { g.beginPath(); g.moveTo(x + q * 28 - 28, y + 100); g.lineTo(x + q * 28, y + 100); g.lineTo(x + q * 28 + 56, y - 100); g.lineTo(x + q * 28 + 28, y - 100); g.fill(); } }
    else { const w = tr(t), z = w.length > 5 ? 58 : w.length > 2 ? 86 : w.length > 1 ? 178 : 220; g.font = `bold ${z}px ${FONT}`; g.fillText(w, x, y + 6, k - 16); if (w.length > 2) { g.fillRect(x - 108, y - z * 0.78, 216, 7); g.fillRect(x - 108, y + z * 0.7, 216, 7); } }
  });
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { g.globalAlpha = rnd() * 0.8; const r = rnd() * 5 + 0.6; g.fillRect(rnd() * s, rnd() * s, r, r * (0.4 + rnd())); }        // bo'yoq ko'chgan
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

/** Yerdagi soya, nam joylar va darvoza shu'lasi: har metrga 4 nuqta. area - rasm qoplaydigan joy, gates - yerga tushadigan qizil shu'la */
export function groundTex(colliders, gates, low, area) {
  const W = Math.round(area.w * 4), D = Math.round(area.h * 4), H = new Float32Array(W * D), ax = (v) => Math.round((v - area.x0) * 4), az = (v) => Math.round((v - area.z0) * 4);
  for (const c of colliders) { if (c.y0 > 1 || c.barrel) continue; const v = clamp((c.y1 - c.y0) / 1.3, 0.25, 1); for (let j = Math.max(0, az(c.z0)); j < Math.min(D, az(c.z1)); j++) for (let i = Math.max(0, ax(c.x0)); i < Math.min(W, ax(c.x1)); i++) H[j * W + i] = Math.max(H[j * W + i], v); }
  const blur = (src, r) => { let a = src; for (let p = 0; p < 2; p++) for (const [n, m, d, e] of [[W, D, 1, W], [D, W, W, 1]]) { const o = new Float32Array(W * D); for (let q = 0; q < m; q++) { const b = q * e; let sum = 0; for (let i = -r; i <= r; i++) sum += a[b + clamp(i, 0, n - 1) * d]; for (let i = 0; i < n; i++) { o[b + i * d] = sum / (2 * r + 1); sum += a[b + Math.min(n - 1, i + r + 1) * d] - a[b + Math.max(0, i - r) * d]; } } a = o; } return a; };
  const S = 256, near = blur(H, 2), far = blur(H, 7), wet = fbm(S, 91, 9, 4), big = low ? fbm(S, 11, 14, 4) : null;
  return dataTex(W, (i, x, y) => {
    const X = x / 4 + area.x0, Z = y / 4 + area.z0, k = (y % S) * S + (x % S); let red = 0; for (const g of gates) red = Math.max(red, 1 - Math.hypot((X - g.x) * (g.dx ? 1 : 0.8), (Z - g.z) * (g.dz ? 1 : 0.8)) / 7.5);
    return [clamp(1 - near[i] * 0.85 - far[i] * 0.55, 0.16, 1) * (big ? 0.5 + 0.5 * big[k] : 1), wet[k], Math.max(0, red), 1];
  }, false, D);
}
export function makeMaterials(low) {
  const rnd = seeded(77), SZ = low ? 512 : 1024;
  const surface = (s, f, o) => surf(s, f, o, low), worldMat = low ? (o) => new THREE.MeshStandardMaterial({ ...o, normalScale: undefined }) : wmat;
  const floor = surface(SZ, (g, h, s) => {
    const u = s / 1024, c = s / 2; g.fillStyle = '#4c525d'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = [0, 9, -8, 4][i * 2 + j]; g.fillStyle = `rgb(${78 + v},${84 + v},${95 + v})`; g.fillRect(i * c, j * c, c, c); bevel(g, h, i * c, j * c, c, c, { up: 150, b: 6, line: 'rgba(6,8,14,.9)' }); }
    blotch(g, s, rnd, 26, '12,14,22', 0.34, 20 * u, 0.13); blotch(g, s, rnd, 10, '92,66,46', 0.2, 20 * u, 0.12); blotch(g, s, rnd, 9, '6,7,10', 0.6, 8 * u, 0.035);
    for (let k = 0; k < 7; k++) {          // yoriqlar: ingichka, tarmoqli
      let x = rnd() * s, y = rnd() * s, a = rnd() * 6.28; for (let i = 0; i < 16; i++) { a += (rnd() - 0.5) * 1.1; const nx = x + Math.cos(a) * 17 * u, ny = y + Math.sin(a) * 17 * u; for (const [q, st, w] of [[g, 'rgba(8,9,14,.72)', 1.7 * u + 0.4], [h, 'rgba(20,20,20,.85)', 2.2 * u + 0.4]]) { q.strokeStyle = st; q.lineWidth = w * (1 - i / 20); q.beginPath(); q.moveTo(x, y); q.lineTo(nx, ny); q.stroke(); } x = nx; y = ny; }
    }
    for (let k = 0; k < 26; k++) { const e = Math.floor(rnd() * 3) * c, p = rnd() * s, r = (3 + rnd() * 8) * u, v = rnd() < 0.5; for (const [q, st] of [[g, 'rgba(14,16,22,.7)'], [h, 'rgba(60,60,60,.9)']]) { q.fillStyle = st; q.beginPath(); q.ellipse(v ? e : p, v ? p : e, r, r * 0.7, rnd() * 3, 0, 7); q.fill(); } }
  }, { k: 4.5, grain: 0.11, tone: 0.2, seed: 5 });
  const panel = surface(512, (g, h, s) => {
    g.fillStyle = '#b9bec8'; g.fillRect(0, 0, s, s); const c = s / 2;
    bevel(g, h, 0, 0, s, c * 1.24, { up: 165 }); bevel(g, h, 0, c * 1.24, c, s - c * 1.24, { up: 165 }); bevel(g, h, c, c * 1.24, c, s - c * 1.24, { up: 165 });
    for (let i = 0; i < 5; i++) { const y = c * 1.24 + 40 + i * 22; for (const [q, st] of [[g, 'rgba(6,8,12,.8)'], [h, '#383838']]) { q.fillStyle = st; q.fillRect(c + 58, y, c - 116, 9); } }          // shamollatish panjarasi
    blotch(g, s, rnd, 20, '20,24,34', 0.4); blotch(g, s, rnd, 7, '120,72,40', 0.32); streaks(g, s, rnd, 16, '92,48,24', 0.42); streaks(g, s, rnd, 12, '14,16,22', 0.4);
    for (const x of [22, s - 22, c - 20, c + 20]) for (let y = 24; y < s; y += 77) if (x < 30 || x > s - 30 || y > c * 1.3) rivet(g, h, x, y); scratches(g, h, s, rnd, 46);
  }, { grain: 0.04, seed: 7 });
  const corr = surface(512, (g, h, s) => {
    const n = 8, w = s / n; g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < n; i++) { const p = (a) => i * w + a * w, gr = h.createLinearGradient(p(0), 0, p(1), 0), gg = g.createLinearGradient(p(0), 0, p(1), 0); for (const [a, v] of [[0, 40], [0.2, 40], [0.34, 220], [0.68, 220], [0.82, 40], [1, 40]]) { gr.addColorStop(a, `rgb(${v},${v},${v})`); gg.addColorStop(a, v < 100 ? '#8c8c8c' : '#dedede'); } h.fillStyle = gr; h.fillRect(p(0), 0, w + 1, s); g.fillStyle = gg; g.fillRect(p(0), 0, w + 1, s); }
    blotch(g, s, rnd, 16, '78,42,22', 0.5); streaks(g, s, rnd, 30, '86,42,18', 0.6); streaks(g, s, rnd, 14, '16,16,20', 0.4); scratches(g, h, s, rnd, 40, 60);
  }, { k: 7, grain: 0.03, seed: 9 });
  const crate = surface(512, (g, h, s) => {
    g.fillStyle = '#c0c2c8'; g.fillRect(0, 0, s, s); bevel(g, h, 0, 0, s, s, { up: 210, b: 7 }); bevel(g, h, 58, 74, s - 116, s - 148, { base: 90, up: 118, b: 6 });
    for (const [q, st, w] of [[g, 'rgba(0,0,0,.45)', 66], [h, '#5a5a5a', 64], [g, '#c0c2c8', 54], [h, '#d8d8d8', 50]]) { q.save(); q.beginPath(); q.rect(66, 82, s - 132, s - 164); q.clip(); q.strokeStyle = st; q.lineWidth = w; q.beginPath(); q.moveTo(50, s - 60); q.lineTo(s - 50, 60); q.stroke(); q.restore(); }
    blotch(g, s, rnd, 16, '20,22,30', 0.42); streaks(g, s, rnd, 14, '96,52,26', 0.4); for (const x of [29, s - 29]) for (const y of [36, s / 2, s - 36]) rivet(g, h, x, y, 7); for (const x of [s * 0.33, s * 0.67]) for (const y of [36, s - 36]) rivet(g, h, x, y, 7); scratches(g, h, s, rnd, 70, 60);
  }, { grain: 0.04, seed: 13 });
  const hazard = surface(256, (g, h, s) => {
    g.fillStyle = '#17181c'; g.fillRect(0, 0, s, s); g.fillStyle = '#d19a34'; for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(i * s, s); g.lineTo(i * s + s / 2, s); g.lineTo(i * s + s * 1.5, 0); g.lineTo(i * s + s, 0); g.fill(); }
    blotch(g, s, rnd, 12, '20,20,24', 0.5, 8, 0.1); g.fillStyle = 'rgba(52,54,62,.75)'; for (let i = 0; i < 46; i++) { const r = 1 + rnd() * 6; g.fillRect(rnd() * s, rnd() * s, r * 1.7, r); }
  }, { k: 2, seed: 17, tone: 0.2 });
  const win = canvasTex(256, (g, s) => { g.fillStyle = '#10182b'; g.fillRect(0, 0, s, s); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const on = rnd(); g.fillStyle = on > 0.9 ? '#e0a052' : on > 0.8 ? '#5c4a3c' : '#0a1020'; g.fillRect(x * 32 + 7, y * 32 + 9, 18, 12); } });
  const N = (k) => new THREE.Vector2(k, k), std = (o) => new THREE.MeshStandardMaterial(o), W = (t, o, n = 1) => worldMat({ ...t, normalScale: N(n), ...o }), glow = (...c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) });
  const cont = (color) => W(corr, { color, roughness: 0.58, metalness: 0.32 });
  const decal = decalTex(), dec = (color, o) => std({ map: decal, color, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...o });
  return {
    floorTex: floor, concrete: W(floor, { color: 0xa9b0be, roughness: 0.86 }), wall: W(panel, { color: 0x687793, roughness: 0.66, metalness: 0.35 }), steel: W(panel, { color: 0x6b7482, roughness: 0.48, metalness: 0.65 }), bronze: W(panel, { color: 0xb37a4e, roughness: 0.42, metalness: 0.75 }),
    crateB: W(crate, { color: 0xc28350, roughness: 0.55, metalness: 0.5 }), crateS: W(crate, { color: 0x8390a3, roughness: 0.5, metalness: 0.6 }), dark: worldMat({ color: 0x282e3b, roughness: 0.55, metalness: 0.55 }), hazard: W(hazard, { roughness: 0.68 }, 0.6), barrel: worldMat({ color: 0xb0331d, roughness: 0.4, metalness: 0.45 }),
    cBlue: cont(0x4a7ed0), cRust: cont(0xcf6a38), cTeal: cont(0x429ea6), cGray: cont(0x9aa5b6),
    white: dec(0xd7dce6), yellow: dec(0xd9a640), sil: new THREE.MeshBasicMaterial({ color: 0x111a30, fog: false }), city: new THREE.MeshBasicMaterial({ map: win, color: 0xb4bed4, fog: false }),
    blue: low ? glow(0.02, 0.22, 1.25) : glow(0.1, 0.75, 2.6), warm: low ? glow(1.7, 0.75, 0.2) : glow(5, 2.7, 1.05), red: low ? glow(1.15, 0.028, 0.01) : glow(3.6, 0.36, 0.16),
  };
}

/** UV si metrda hisoblangan quti: tekstura cho'zilmaydi (tile = 0: har yuzaga bitta rasm) */
export function wbox(w, h, d, tile = 4) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv; if (!tile) return g;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile);
  }
  return g;
}

/** Yig'ilgan narsalarni sahnaga tayyorlaydi: yozuv va chiroqlar soya tashlamaydi, telefonda hammasi bir nechta to'rga qo'shiladi */
export function pack(b, M, low, cast = true) {
  const g = b.build(cast), F = [M.white, M.yellow, M.sil, M.city, M.blue, M.red, M.warm]; g.children.forEach((m) => { if (F.includes(m.material) || m.material.userData.flat) m.castShadow = false; }); return low ? mergeStatic(g) : g;
}
export function floorMesh(M, low, geo, colliders, glow, area) {
  const F = M.floorTex, gt = groundTex(colliders, glow, low, area), m = new THREE.Mesh(geo, low ? liteGround(F.map, gt) : groundMat({ ...F, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.8, metalness: 0.05 }, gt)); m.material.userData.own = [gt]; m.receiveShadow = true; return m;
}

/** Bitta xaritani qurish asboblari. K.b - narsalar qaysi to'dadagi to'rga qo'shilayotgani, colliders - to'qnashuv qutilari */
export function makeKit(M, colliders) {
  const K = { b: new Builder(), cn: 0, kn: 0 }, solid = (x0, z0, x1, z1, y0, y1, extra) => { const c = { x0, z0, x1, z1, y0, y1, ...extra }; colliders.push(c); return c; };
  const box = (x0, z0, x1, z1, h, mat, y = 0, tile = 4) => {
    K.b.add(mat, wbox(x1 - x0, h, z1 - z0, tile), { p: [(x0 + x1) / 2, y + h / 2, (z0 + z1) / 2] });
    return solid(x0, z0, x1, z1, y, y + h);
  };
  const deco = (mat, geo, o) => K.b.add(mat, geo, o);
  /** Yozuv: name - DECALS dagi belgi */
  const mark = (mat, name, w, h, o) => { const k = DECALS.indexOf(name), g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, ((k % 4) + uv.getX(i)) / 4, 1 - (((k / 4) | 0) + 1 - uv.getY(i)) / 4); K.b.add(mat, g, o); };
  const flat = (x, z, r = 0, y = 0.012) => ({ p: [x, y, z], q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, r, 'YXZ')) });
  const rim = (x0, z0, x1, z1, h) => {
    deco(M.hazard, wbox(x1 - x0 + 0.06, 0.18, z1 - z0 + 0.06, 1), { p: [(x0 + x1) / 2, h - 0.11, (z0 + z1) / 2] });
  };
  const container = (x0, z0, x1, z1, mat, y = 0) => {
    box(x0, z0, x1, z1, 2.8, mat, y, 2.4);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) deco(M.dark, wbox(0.16, 2.84, 0.16), { p: [cx + sx * (w / 2 - 0.05), y + 1.42, cz + sz * (d / 2 - 0.05)] });
    for (const yy of [0.08, 2.74]) {
      for (const sz of [-1, 1]) deco(M.dark, wbox(w, 0.16, 0.12), { p: [cx, y + yy, cz + sz * (d / 2 - 0.02)] });
      for (const sx of [-1, 1]) deco(M.dark, wbox(0.12, 0.16, d), { p: [cx + sx * (w / 2 - 0.02), y + yy, cz] });
    }
    // Eshik (qisqa tomonlarda) va raqam (uzun tomonlarda)
    const long = w > d, n = '0' + (++K.cn), end = (long ? w : d) / 2, half = (long ? d : w) / 2; for (const sg of [-1, 1]) {
      const e = (u, v, o = 0) => (long ? [cx + sg * (end + o), y + v, cz + u] : [cx + u, y + v, cz + sg * (end + o)]), rz = long ? [0, Math.PI / 2, 0] : [0, 0, 0];
      for (const u of [-1, 1]) { deco(K.paint ? mat : M.steel, wbox(half * 0.88, 2.4, 0.05, 2.4), { p: e(u * half * 0.46, 1.4, 0.005), r: rz }); for (const k of [0.24, 0.68]) { deco(M.dark, cyl(0.025, 0.025, 2.5, 8), { p: e(u * half * k, 1.4, 0.06) }); deco(M.dark, rbox(0.2, 0.06, 0.05, 0.015), { p: e(u * half * k + 0.05 * u, 1.15, 0.08), r: rz }); } }
      const f = (u, v) => ({ p: long ? [cx + u, y + v, cz + sg * (half + 0.03)] : [cx + sg * (half + 0.03), y + v, cz + u], r: long ? [0, sg > 0 ? 0 : Math.PI, 0] : [0, (sg * Math.PI) / 2, 0] }); mark(M.white, K.cn < 5 ? n : 'MZ', 1.5, 1.5, f(-sg * (long ? 1 : -1) * (end - 1.2), 1.5)); if (K.cn % 2) mark(M.yellow, '!', 0.8, 0.8, f(sg * (long ? 1 : -1) * (end - 0.8), 1.6));
    }
  };
  const crate = (x, z, y = 0, m = M.crateB) => {
    box(x, z, x + 2, z + 2, 1.3, m, y, 0); K.kn++; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; if ((i + K.kn) % 2) mark(M.white, K.kn % 3 ? 'MZ' : 'OLOV', 0.62, 0.62, { p: [x + 1 + Math.sin(a) * 1.006, y + 0.72, z + 1 + Math.cos(a) * 1.006], r: [0, a, 0] }); }
    for (const yy of [0.07, 1.23]) deco(M.dark, wbox(2.06, 0.14, 2.06), { p: [x + 1, y + yy, z + 1] });
  };
  const barrier = (x0, z0, x1, z1) => {
    box(x0, z0, x1, z1, 1.05, M.concrete);
    deco(M.hazard, wbox(x1 - x0 + 0.04, 0.2, z1 - z0 + 0.04, 1), { p: [(x0 + x1) / 2, 0.8, (z0 + z1) / 2] });
  };
  return Object.assign(K, { M, solid, box, deco, mark, flat, rim, container, crate, barrier });
}
/** Chiroq ostidagi xira nur konusi: tepasi (x, z), balandligi h */
const cones = {};
export function lightCone(x, z, h = 4.7, y = 2.55, r = 2.3, top = 0.3, tint = '.36,.19,.075') {
  const coneMat = (cones[tint] ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, vertexShader: 'varying float h;varying float f;void main(){h=uv.y;vec4 m=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float h;varying float f;void main(){gl_FragColor=vec4(vec3(' + tint + ')*pow(clamp(h,0.,1.),2.2)*pow(clamp(f,0.,1.),1.7)*.42,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  const m = new THREE.Mesh(new THREE.CylinderGeometry(top, r, h, 28, 1, true), coneMat); m.position.set(x, y, z); return m;
}
/** Portlovchi bochka namunasi */
export function makeBarrel(M) {
  const bb = new Builder();
  bb.add(M.barrel, new THREE.LatheGeometry([[0, 0.02], [0.38, 0.02], [0.4, 0.05], [0.385, 0.3], [0.41, 0.34], [0.41, 0.4], [0.385, 0.44], [0.385, 0.74], [0.41, 0.78], [0.41, 0.84], [0.385, 0.88], [0.4, 1.12], [0.36, 1.15], [0.34, 1.1], [0, 1.1]].map((p) => new THREE.Vector2(...p)), 26)); bb.add(M.dark, cyl(0.06, 0.06, 0.05, 12), { p: [0.18, 1.12, 0.06] });
  for (const y of [0.05, 1.12]) bb.add(M.dark, torus(0.395, 0.025, Math.PI * 2, 26), { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
  bb.add(M.hazard, new THREE.CylinderGeometry(0.392, 0.392, 0.2, 26, 1, true), { p: [0, 0.59, 0] });
  M.hazard.userData.stripe = true; return bb.build();
}
