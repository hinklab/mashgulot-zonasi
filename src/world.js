import * as THREE from 'three';
import { Builder, cyl, sph, torus, rbox, tube, V, seeded, canvasTex, clamp } from './util.js';
import { surface as surf, worldMat as wmat, groundMat, dataTex, fbm, noiseTex } from './shade.js';
import { buildSky, buildMotes, MOON } from './sky.js';
import { bakeLamps, buildHalos, liteGround, mergeStatic, single, solo } from './lite.js';

export const HALF = 30;           // xarita: -30..30
const N = HALF * 2;               // 1 metrli katakchalar
export const STEP = 0.5;          // zinaga ko'tarilish balandligi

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
    else { const z = t.length > 5 ? 58 : t.length > 2 ? 86 : t.length > 1 ? 178 : 220; g.font = `bold ${z}px ${FONT}`; g.fillText(t, x, y + 6, k - 16); if (t.length > 2) { g.fillRect(x - 108, y - z * 0.78, 216, 7); g.fillRect(x - 108, y + z * 0.7, 216, 7); } }
  });
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { g.globalAlpha = rnd() * 0.8; const r = rnd() * 5 + 0.6; g.fillRect(rnd() * s, rnd() * s, r, r * (0.4 + rnd())); }        // bo'yoq ko'chgan
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

/** Yerdagi soya, nam joylar va darvoza shu'lasi: 256x256, butun maydon uchun */
function groundTex(colliders, gates, low) {
  const S = 256, H = new Float32Array(S * S), at = (v) => Math.round(((v + 32) / 64) * S);
  for (const c of colliders) { if (c.y0 > 1 || c.barrel) continue; const v = clamp((c.y1 - c.y0) / 1.3, 0.25, 1); for (let j = Math.max(0, at(c.z0)); j < Math.min(S, at(c.z1)); j++) for (let i = Math.max(0, at(c.x0)); i < Math.min(S, at(c.x1)); i++) H[j * S + i] = Math.max(H[j * S + i], v); }
  const blur = (src, r) => { let a = src; for (let p = 0; p < 2; p++) for (const d of [1, S]) { const o = new Float32Array(S * S), W = d === 1 ? S : 1; for (let q = 0; q < S; q++) { let sum = 0; for (let i = -r; i <= r; i++) sum += a[q * W + clamp(i, 0, S - 1) * d]; for (let i = 0; i < S; i++) { o[q * W + i * d] = sum / (2 * r + 1); sum += a[q * W + Math.min(S - 1, i + r + 1) * d] - a[q * W + Math.max(0, i - r) * d]; } } a = o; } return a; };
  const near = blur(H, 2), far = blur(H, 7), wet = fbm(S, 91, 9, 4), big = low ? fbm(S, 11, 14, 4) : null;
  return dataTex(S, (i, x, y) => {
    const X = (x / S) * 64 - 32, Z = (y / S) * 64 - 32; let red = 0; for (const g of gates) red = Math.max(red, 1 - Math.hypot((X - g.x) * (g.dx ? 1 : 0.8), (Z - g.z) * (g.dz ? 1 : 0.8)) / 7.5);
    return [clamp(1 - near[i] * 0.85 - far[i] * 0.55, 0.16, 1) * (big ? 0.5 + 0.5 * big[i] : 1), wet[i], Math.max(0, red), 1];
  }, false);
}

function makeMaterials(low) {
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
function wbox(w, h, d, tile = 4) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv; if (!tile) return g;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile);
  }
  return g;
}

export class World {
  constructor(scene, low) {
    this.scene = scene; this.low = low;
    this.colliders = [];
    this.barrels = [];
    this.mats = makeMaterials(low);
    this.gates = [
      { x: 0, z: -28, dx: 0, dz: 1 }, { x: 0, z: 28, dx: 0, dz: -1 },
      { x: -28, z: 0, dx: 1, dz: 0 }, { x: 28, z: 0, dx: -1, dz: 0 },
    ];
    this.pickupSpots = [[0, -21, 'shield'], [-21, 1.5, 'shield'], [20, -21, 'hp'], [-21, 19, 'hp'], [-10, -24, 'ammo'], [10, 18, 'ammo'], [-26, -4, 'ammo'], [26, 5, 'hp']];
    this.#build();
    this.#sky();
    this.#lights();
    this.heights = new Float32Array(N * N);
    this.rebuildGrid();
    this.flow = this.#newFlow(false);
    this.flowBig = this.#newFlow(true);
  }

  solid(x0, z0, x1, z1, y0, y1, extra) {
    const c = { x0, z0, x1, z1, y0, y1, ...extra }; this.colliders.push(c); return c;
  }

  #build() {
    const M = this.mats, b = new Builder();
    const box = (x0, z0, x1, z1, h, mat, y = 0, tile = 4) => {
      b.add(mat, wbox(x1 - x0, h, z1 - z0, tile), { p: [(x0 + x1) / 2, y + h / 2, (z0 + z1) / 2] });
      return this.solid(x0, z0, x1, z1, y, y + h);
    };
    const deco = (mat, geo, o) => b.add(mat, geo, o);
    /** Yozuv: name - DECALS dagi belgi */
    const mark = (mat, name, w, h, o) => { const k = DECALS.indexOf(name), g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, ((k % 4) + uv.getX(i)) / 4, 1 - (((k / 4) | 0) + 1 - uv.getY(i)) / 4); b.add(mat, g, o); };
    const flat = (x, z, r = 0, y = 0.012) => ({ p: [x, y, z], q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, r, 'YXZ')) });

    // Zamin
    const fg = new THREE.PlaneGeometry(64, 64); fg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) fg.attributes.uv.setXY(i, fg.attributes.uv.getX(i) * 8, fg.attributes.uv.getY(i) * 8);
    this.floorGeo = fg;

    // Tashqi devorlar va darvozalar
    this.solid(-32, -32, 32, -30, 0, 14); this.solid(-32, 30, 32, 32, 0, 14);
    this.solid(-32, -32, -30, 32, 0, 14); this.solid(30, -32, 32, 32, 0, 14);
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
    this.solid(-2, -2, 2, 2, 0.4, 8);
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
    const E = this.energy = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, n: { value: noiseTex() } }, vertexShader: 'varying vec2 u;varying float f;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}',
      fragmentShader: 'varying vec2 u;varying float f;uniform float t;uniform sampler2D n;void main(){float a=texture2D(n,vec2(u.x*2.,u.y*.9-t*.16)).r,b=texture2D(n,vec2(u.x*3.+a*.35,u.y*1.7-t*.34)).g;float v=smoothstep(.3,.8,a*.6+b*.5);vec3 c=mix(vec3(.015,.12,.42),vec3(.22,1.05,2.5),v)+vec3(1.4,2.2,3.)*pow(v,4.)*.75;c*=.3+.9*pow(clamp(f,0.,1.),1.3);c*=.75+.25*smoothstep(0.,.12,u.y)*smoothstep(1.,.88,u.y);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    });
    this.core = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 4.6, 32, 1, true), E); this.core.position.y = 3.8; this.scene.add(this.core);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 4.5, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x9cc8ff, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.2, depthWrite: false })); glass.position.y = 3.8; if (!this.low) this.scene.add(glass);
    this.coreRings = [2.6, 3.8, 5].map((y) => {
      const r = new THREE.Mesh(torus(1.36, 0.075), M.bronze); if (this.low) single(r); r.rotation.x = Math.PI / 2; r.position.y = y; this.scene.add(r); return r;
    });

    // Baland platformalar + zinalar
    const stairs = (n, f) => { for (let i = 0; i < n; i++) { const [x0, z0, x1, z1] = f(i); box(x0, z0, x1, z1, 0.4 * (i + 1), M.steel); } };
    const rim = (x0, z0, x1, z1, h) => {
      deco(M.hazard, wbox(x1 - x0 + 0.06, 0.18, z1 - z0 + 0.06, 1), { p: [(x0 + x1) / 2, h - 0.11, (z0 + z1) / 2] });
    };
    box(14, -26, 26, -16, 2.4, M.concrete); rim(14, -26, 26, -16, 2.4);
    stairs(6, (i) => [8 + i, -23, 9 + i, -19]); stairs(6, (i) => [18, -11 - i, 22, -10 - i]);
    box(-26, 14, -16, 24, 2, M.concrete); rim(-26, 14, -16, 24, 2);
    stairs(5, (i) => [-12 - i, 17, -11 - i, 21]); stairs(5, (i) => [-23, 9 + i, -19, 10 + i]);

    // Konteynerlar
    const container = (x0, z0, x1, z1, mat, y = 0) => {
      box(x0, z0, x1, z1, 2.8, mat, y, 2.4);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) deco(M.dark, wbox(0.16, 2.84, 0.16), { p: [cx + sx * (w / 2 - 0.05), y + 1.42, cz + sz * (d / 2 - 0.05)] });
      for (const yy of [0.08, 2.74]) {
        for (const sz of [-1, 1]) deco(M.dark, wbox(w, 0.16, 0.12), { p: [cx, y + yy, cz + sz * (d / 2 - 0.02)] });
        for (const sx of [-1, 1]) deco(M.dark, wbox(0.12, 0.16, d), { p: [cx + sx * (w / 2 - 0.02), y + yy, cz] });
      }
      // Eshik (qisqa tomonlarda) va raqam (uzun tomonlarda)
      const long = w > d, n = '0' + (++this.cn), end = (long ? w : d) / 2, half = (long ? d : w) / 2; for (const sg of [-1, 1]) {
        const e = (u, v, o = 0) => (long ? [cx + sg * (end + o), y + v, cz + u] : [cx + u, y + v, cz + sg * (end + o)]), rz = long ? [0, Math.PI / 2, 0] : [0, 0, 0];
        for (const u of [-1, 1]) { deco(M.steel, wbox(half * 0.88, 2.4, 0.05, 2.4), { p: e(u * half * 0.46, 1.4, 0.005), r: rz }); for (const k of [0.24, 0.68]) { deco(M.dark, cyl(0.025, 0.025, 2.5, 8), { p: e(u * half * k, 1.4, 0.06) }); deco(M.dark, rbox(0.2, 0.06, 0.05, 0.015), { p: e(u * half * k + 0.05 * u, 1.15, 0.08), r: rz }); } }
        const f = (u, v) => ({ p: long ? [cx + u, y + v, cz + sg * (half + 0.03)] : [cx + sg * (half + 0.03), y + v, cz + u], r: long ? [0, sg > 0 ? 0 : Math.PI, 0] : [0, (sg * Math.PI) / 2, 0] }); mark(M.white, this.cn < 5 ? n : 'MZ', 1.5, 1.5, f(-sg * (long ? 1 : -1) * (end - 1.2), 1.5)); if (this.cn % 2) mark(M.yellow, '!', 0.8, 0.8, f(sg * (long ? 1 : -1) * (end - 0.8), 1.6));
      }
    }; this.cn = 0;
    container(-24, -22, -18, -19, M.cBlue); container(-23, -22, -17, -19, M.cRust, 2.8);
    container(-16, -27, -13, -21, M.cGray); container(-12, -14, -6, -11, M.cRust); container(-25, -13, -22, -7, M.cTeal);
    container(18, 18, 24, 21, M.cTeal); container(18, 18, 24, 21, M.cBlue, 2.8);
    container(12, 21, 15, 27, M.cRust); container(8, 11, 14, 14, M.cBlue); container(22, 8, 25, 14, M.cGray);

    // Qutilar
    const crate = (x, z, y = 0, m = M.crateB) => {
      box(x, z, x + 2, z + 2, 1.3, m, y, 0); this.kn = (this.kn || 0) + 1; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; if ((i + this.kn) % 2) mark(M.white, this.kn % 3 ? 'MZ' : 'OLOV', 0.62, 0.62, { p: [x + 1 + Math.sin(a) * 1.006, y + 0.72, z + 1 + Math.cos(a) * 1.006], r: [0, a, 0] }); }
      for (const yy of [0.07, 1.23]) deco(M.dark, wbox(2.06, 0.14, 2.06), { p: [x + 1, y + yy, z + 1] });
    };
    [[-14, -11], [4, -16], [11, -6], [-15, -3], [12, 3], [-9, 9], [4, 18], [-6, 22], [7, 25], [-28, 3], [27, 15], [-6, -22], [15, 12], [6, 14]].forEach(([x, z], i) => crate(x, z, 0, i % 3 ? M.crateB : M.crateS));
    crate(23, -25, 2.4); crate(15, -18, 2.4, M.crateS); crate(-25, 22, 2); crate(-18, 14, 2, M.crateS);

    // Beton to'siqlar
    const barrier = (x0, z0, x1, z1) => {
      box(x0, z0, x1, z1, 1.05, M.concrete);
      deco(M.hazard, wbox(x1 - x0 + 0.04, 0.2, z1 - z0 + 0.04, 1), { p: [(x0 + x1) / 2, 0.8, (z0 + z1) / 2] });
    };
    [[6, -9, 9, -8], [-9, -7, -6, -6], [7, 5, 8, 8], [-8, 3, -7, 6], [1, 8, 4, 9], [-20, -4, -17, -3], [17, -5, 20, -4], [18, 3, 19, 6], [-2, -12, 1, -11], [-14, 24, -13, 27], [-3, 15, 0, 16], [-17, 5, -14, 6], [11, -13, 12, -10]].forEach((a) => barrier(...a));

    // Sisternalar va quvurlar
    for (const [x, z] of [[-26.5, -26.5], [26.5, 26.5]]) {
      this.solid(x - 1.5, z - 1.5, x + 1.5, z + 1.5, 0, 5);
      deco(M.steel, cyl(1.45, 1.45, 4.4, 24), { p: [x, 2.2, z] });
      deco(M.steel, sph(1.45), { p: [x, 4.4, z], s: [1, 0.5, 1] });
      for (const y of [0.5, 2.2, 3.9]) deco(M.bronze, torus(1.47, 0.07), { p: [x, y, z], r: [Math.PI / 2, 0, 0] });
    }
    const pipe = (pts, r = 0.16) => deco(M.bronze, tube(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1).getPoints(30), () => r, 10));
    pipe([V(-26.5, 3.4, -25), V(-29.4, 3.4, -24), V(-29.4, 3.4, -6)]); pipe([V(-26.5, 1.8, -25), V(-29.3, 1.8, -23), V(-29.3, 1.8, -6)], 0.24);
    pipe([V(26.5, 3.4, 25), V(29.4, 3.4, 24), V(29.4, 3.4, 6)]); pipe([V(26.5, 1.8, 25), V(29.3, 1.8, 23), V(29.3, 1.8, 6)], 0.24);

    // Chiroq ustunlari
    this.lamps = [[-12.5, -8.5], [15.5, -8.5], [-11.5, 13.5], [16.5, 9.5]];
    for (const [x, z] of this.lamps) {
      this.solid(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0, 5);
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
    this.static = b.build(); this.scene.add(this.static); this.static.children.forEach((m) => { if ([M.white, M.yellow, M.sil, M.city, M.blue, M.red, M.warm].includes(m.material)) m.castShadow = false; });
    if (this.low) { this.scene.remove(this.static); this.static = mergeStatic(this.static); this.scene.add(this.static); }
    const F = M.floorTex, gt = groundTex(this.colliders, this.gates, this.low), fm = new THREE.Mesh(this.floorGeo, this.low ? liteGround(F.map, gt) : groundMat({ ...F, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.8, metalness: 0.05 }, gt)); fm.receiveShadow = true; this.scene.add(fm);
    // Chiroq nuri konuslari
    const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, vertexShader: 'varying float h;varying float f;void main(){h=uv.y;vec4 m=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz)));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float h;varying float f;void main(){gl_FragColor=vec4(vec3(.36,.19,.075)*pow(clamp(h,0.,1.),2.2)*pow(clamp(f,0.,1.),1.7)*.42,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    this.cones = this.lamps.map(([x, z]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 2.3, 4.7, 28, 1, true), cm); m.position.set(x, 2.55, z); this.scene.add(m); return m; });

    // Portlovchi bochkalar
    const bb = new Builder();
    bb.add(M.barrel, new THREE.LatheGeometry([[0, 0.02], [0.38, 0.02], [0.4, 0.05], [0.385, 0.3], [0.41, 0.34], [0.41, 0.4], [0.385, 0.44], [0.385, 0.74], [0.41, 0.78], [0.41, 0.84], [0.385, 0.88], [0.4, 1.12], [0.36, 1.15], [0.34, 1.1], [0, 1.1]].map((p) => new THREE.Vector2(...p)), 26)); bb.add(M.dark, cyl(0.06, 0.06, 0.05, 12), { p: [0.18, 1.12, 0.06] });
    for (const y of [0.05, 1.12]) bb.add(M.dark, torus(0.395, 0.025, Math.PI * 2, 26), { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
    bb.add(M.hazard, new THREE.CylinderGeometry(0.392, 0.392, 0.2, 26, 1, true), { p: [0, 0.59, 0] });
    M.hazard.userData.stripe = true; this.barrelProto = this.low ? solo(bb.build()) : bb.build(); if (this.low) this.barrelProto.castShadow = true;
    this.barrelSpots = [[-5.5, -9.5], [9.5, -4.5], [-10.5, 1.5], [10.5, 8.5], [-4.5, 11.5], [2.5, -19.5], [-19.5, -15.5], [16.5, 16.5], [-16.5, -17.5], [24.5, -8.5], [-24.5, 7.5], [2.5, 24.5], [20.5, -1.5]];
    this.resetBarrels();
  }

  resetBarrels() {
    for (const b of this.barrels) if (b.alive) { this.scene.remove(b.mesh); this.colliders.splice(this.colliders.indexOf(b.col), 1); }
    this.barrels = this.barrelSpots.map(([x, z]) => {
      const mesh = this.barrelProto.clone(); mesh.position.set(x, 0, z); this.scene.add(mesh);
      const b = { mesh, x, z, hp: 24, alive: true, fuse: -1 };
      b.col = this.solid(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0, 1.15, { barrel: b });
      return b;
    });
    if (this.heights) this.rebuildGrid(); this.dirty = true;
  }
  removeBarrel(b) {
    b.alive = false; this.scene.remove(b.mesh);
    this.colliders.splice(this.colliders.indexOf(b.col), 1); this.rebuildGrid(); this.dirty = true;
  }

  #sky() { this.sky = buildSky(this.scene); this.motes = buildMotes(this.scene, this.low ? 50 : 240); }

  /** Telefon: qimirlamas chiroqlar oldindan hisoblanadi, soya butun maydon uchun bir marta chiziladi */
  #liteLights() {
    this.scene.add(new THREE.HemisphereLight(0x9fb2e0, 0x443c40, 1.05)); const sun = this.sun = new THREE.DirectionalLight(0xc3d4fb, 4.4), s = sun.shadow.camera; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    s.left = -44; s.right = 44; s.bottom = -34; s.top = 34; s.near = 5; s.far = 130; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; sun.position.copy(MOON).multiplyScalar(66); this.scene.add(sun, sun.target); this.lampLights = [];
    const warm = new THREE.Color(0xff9a4e), blue = new THREE.Color(0x3f9dff); bakeLamps([...this.lamps.map(([x, z]) => ({ x, y: 4.6, z, c: warm, i: 62, cut: 19, decay: 1.7 })), { x: 0, y: 7.6, z: 0, c: blue, i: 90, cut: 26, decay: 1.6 }]);
    const H = [[0, 3.8, 0, 9, 0.02, 0.12, 0.34]]; for (const [x, z] of this.lamps) H.push([x, 4.9, z, 3.4, 0.62, 0.3, 0.1]);
    for (let q = 0; q < 4; q++) { const c = Math.cos((q * Math.PI) / 2), n = Math.sin((q * Math.PI) / 2), at = (x, y, z, s, ...k) => H.push([x * c + z * n, y, -x * n + z * c, s, ...k]); for (const x of [-3.5, 3.5]) at(x, 2.6, -29.1, 4.6, 0.3, 0.03, 0.012); at(0, 5.6, -29.1, 4, 0.22, 0.022, 0.01); for (let x = 6; x < 30; x += 6) for (const k of [-1, 1]) at(k * x, 3.4, -29.4, 1.7, 0.012, 0.08, 0.24); }
    this.halos = buildHalos(this.scene, H);
  }
  #lights() {
    if (this.low) { this.#liteLights(); return; }
    this.scene.add(new THREE.HemisphereLight(0x93b0ee, 0x3c3230, 1.05));
    const sun = this.sun = new THREE.DirectionalLight(0xbdd2ff, 2.5);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera; s.left = s.bottom = -24; s.right = s.top = 24; s.near = 5; s.far = 90;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    this.scene.add(sun, sun.target);
    this.lampLights = []; for (const [x, z] of this.lamps) { const l = new THREE.PointLight(0xff9a4e, 62, 19, 1.7); l.position.set(x, 4.6, z); this.scene.add(l); this.lampLights.push(l); }
    this.coreLight = new THREE.PointLight(0x3f9dff, 90, 26, 1.6); this.coreLight.position.set(0, 7.6, 0); this.scene.add(this.coreLight);
  }

  update(dt, t, focus) {
    this.sky.uniforms.t.value = this.motes.uniforms.t.value = this.energy.uniforms.t.value = t; this.motes.uniforms.c.value.copy(focus);
    if (this.coreLight) this.coreLight.intensity = 88 + Math.sin(t * 2.4) * 16;
    this.core.scale.x = this.core.scale.z = 1 + Math.sin(t * 2.4) * 0.03;
    this.coreRings.forEach((r, i) => { r.position.y = 3.8 + Math.sin(t * 0.9 + i * 2.1) * 1.7; });
    if (this.low) return; const q = this.sun.shadow.mapSize.x / 48, fx = Math.round(focus.x * q) / q, fz = Math.round(focus.z * q) / q;
    this.sun.position.set(fx + MOON.x * 48, MOON.y * 48, fz + MOON.z * 48); this.sun.target.position.set(fx, 0, fz);
  }

  // ---------- to'qnashuvlar ----------
  /** (x,z) dagi doira ostidagi eng baland sirt (feet+STEP dan past) */
  ground(x, z, r, feet) {
    let h = 0;
    for (const c of this.colliders) {
      if (c.y1 <= h || c.y1 > feet + STEP) continue;
      const dx = x - clamp(x, c.x0, c.x1), dz = z - clamp(z, c.z0, c.z1);
      if (dx * dx + dz * dz < r * r * 0.7) h = c.y1;
    }
    return h;
  }
  /** Bosh ustidagi eng past sirt (osilib turgan konteyner tagi) */
  ceil(x, z, r, head) {
    let h = 1e9; for (const c of this.colliders) { if (c.y0 < head - 0.05 || c.y0 >= h) continue; const dx = x - clamp(x, c.x0, c.x1), dz = z - clamp(z, c.z0, c.z1); if (dx * dx + dz * dz < r * r) h = c.y0; } return h;
  }
  /** Doirani qutilardan itarib chiqaradi. Devorga tegsa true */
  resolve(p, r, h) {
    let hit = false;
    for (let it = 0; it < 2; it++) for (const c of this.colliders) {
      if (c.y1 <= p.y + STEP || c.y0 >= p.y + h) continue;
      const cx = clamp(p.x, c.x0, c.x1), cz = clamp(p.z, c.z0, c.z1);
      let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      hit = true;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else {
        const l = p.x - c.x0, rr = c.x1 - p.x, b = p.z - c.z0, f = c.z1 - p.z, m = Math.min(l, rr, b, f);
        if (m === l) p.x = c.x0 - r; else if (m === rr) p.x = c.x1 + r; else if (m === b) p.z = c.z0 - r; else p.z = c.z1 + r;
      }
    }
    return hit;
  }
  /** Nur (o, d birlik) -> {t, normal, col} yoki null */
  raycast(o, d, max, pad = 0) {
    // Massiv yaratilmaydi: bu funksiya har kadrda yuzlab marta chaqiriladi
    let best = max, col = null, ax = 0; const ox = o.x, oy = o.y, oz = o.z, dx = d.x, dy = d.y, dz = d.z, px = Math.abs(dx) < 1e-8, py = Math.abs(dy) < 1e-8, pz = Math.abs(dz) < 1e-8;
    for (const c of this.colliders) {
      let t0 = 0, t1 = best, a = -1, n, f, q;
      if (px) { if (ox < c.x0 - pad || ox > c.x1 + pad) continue; }
      else { n = (c.x0 - pad - ox) / dx; f = (c.x1 + pad - ox) / dx; if (n > f) { q = n; n = f; f = q; } if (n > t0) { t0 = n; a = 0; } if (f < t1) t1 = f; if (t0 > t1) continue; }
      if (py) { if (oy < c.y0 - pad || oy > c.y1 + pad) continue; }
      else { n = (c.y0 - pad - oy) / dy; f = (c.y1 + pad - oy) / dy; if (n > f) { q = n; n = f; f = q; } if (n > t0) { t0 = n; a = 1; } if (f < t1) t1 = f; if (t0 > t1) continue; }
      if (pz) { if (oz < c.z0 - pad || oz > c.z1 + pad) continue; }
      else { n = (c.z0 - pad - oz) / dz; f = (c.z1 + pad - oz) / dz; if (n > f) { q = n; n = f; f = q; } if (n > t0) { t0 = n; a = 2; } if (f < t1) t1 = f; if (t0 > t1) continue; }
      if (a >= 0 && t0 < best) { best = t0; col = c; ax = a; }
    }
    const n = V();
    if (d.y < 0) { const t = (pad - o.y) / d.y; if (t >= 0 && t < best) return { t, normal: n.set(0, 1, 0), col: null }; }
    if (!col) return null;
    n.setComponent(ax, -Math.sign(d.getComponent(ax)));
    return { t: best, normal: n, col };
  }
  los(a, b) {
    const d = V().subVectors(b, a), l = d.length(); if (l < 0.01) return true;
    return !this.raycast(a, d.divideScalar(l), l);
  }

  // ---------- yo'l topish ----------
  cell(x, z) { return clamp(Math.floor(x + HALF), 0, N - 1) + clamp(Math.floor(z + HALF), 0, N - 1) * N; }
  rebuildGrid() {
    const H = this.heights; H.fill(0);
    for (const c of this.colliders)
      for (let j = Math.max(0, Math.ceil(c.z0 + HALF - 0.5)); j <= Math.min(N - 1, c.z1 + HALF - 0.5); j++)
        for (let i = Math.max(0, Math.ceil(c.x0 + HALF - 0.5)); i <= Math.min(N - 1, c.x1 + HALF - 0.5); i++)
          H[i + j * N] = Math.max(H[i + j * N], c.y1);
    // Katta boss uchun: yon atrofida to'siq bor katakchalar yopiq
    this.wide = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let ok = 1;
      for (let b = -1; b <= 1 && ok; b++) for (let a = -1; a <= 1; a++) {
        const x = i + a, z = j + b;
        if (x < 0 || z < 0 || x >= N || z >= N || H[x + z * N] > 0.5) { ok = 0; break; }
      }
      this.wide[i + j * N] = ok;
    }
  }
  #newFlow(big) { return { big, dist: new Int16Array(N * N), q: new Int32Array(N * N) }; }
  /** list - o'yinchilar turgan joylar: har katak eng yaqiniga olib boradi */
  updateFlow(list) { this.#bfs(this.flow, list); this.#bfs(this.flowBig, list); }
  #bfs(f, list) {
    const { dist, q, big } = f, H = this.heights; dist.fill(-1);
    let head = 0, tail = 0;
    const seed = (k) => { if (dist[k] < 0) { dist[k] = 0; q[tail++] = k; } };
    const cells = list.map((p) => this.cell(p.x, p.z)); cells.forEach(seed);
    const run = () => {
      while (head < tail) {
        const k = q[head++], i = k % N, j = (k / N) | 0;
        for (let d = 0; d < 4; d++) {
          const x = i + (d === 0) - (d === 1), z = j + (d === 2) - (d === 3);
          if (x < 0 || z < 0 || x >= N || z >= N) continue;
          const m = x + z * N;
          if (dist[m] >= 0 || (big ? !this.wide[m] : H[k] - H[m] > STEP || H[m] > 2.5)) continue;
          dist[m] = dist[k] + 1; q[tail++] = m;
        }
      }
    };
    run();
    // O'yinchi yetib bo'lmas joyda (masalan, konteyner ustida): atrofdagi polga boramiz
    if (tail < 400) for (const c0 of cells) {
      const i0 = c0 % N, j0 = (c0 / N) | 0, R = big ? 6 : 4;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const x = i0 + i, z = j0 + j; if (x < 0 || z < 0 || x >= N || z >= N) continue;
        const k = x + z * N; if (big ? this.wide[k] : H[k] < 0.5) seed(k);
      }
      run();
    }
  }
  /** O'yinchiga eng qisqa yo'l yo'nalishi */
  flowDir(p, big, out) {
    const f = big ? this.flowBig : this.flow, k = this.cell(p.x, p.z), i = k % N, j = (k / N) | 0;
    let best = f.dist[k] < 0 ? 1e9 : f.dist[k], bx = 0, bz = 0;
    const ok = (x, z) => x >= 0 && z >= 0 && x < N && z < N && f.dist[x + z * N] >= 0 && (big || this.heights[x + z * N] - p.y <= STEP + 0.05);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if ((!a && !b) || !ok(i + a, j + b)) continue;
      if (a && b && !(ok(i + a, j) && ok(i, j + b))) continue;
      const d = f.dist[i + a + (j + b) * N] + (a && b ? 0.4 : 0);
      if (d < best) { best = d; bx = i + a; bz = j + b; }
    }
    if (best === 1e9 || (!bx && !bz)) return out.set(0, 0, 0);
    return out.set(bx - HALF + 0.5 - p.x, 0, bz - HALF + 0.5 - p.z).normalize();
  }
  /** Ikki nuqta orasida to'g'ri yurish mumkinmi */
  walkClear(a, b, r = 0.45) {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), n = Math.ceil(l / 0.5);
    if (l < 0.1) return true;
    const sx = (-dz / l) * r, sz = (dx / l) * r;
    for (const s of [-1, 1]) {
      let h = a.y;
      for (let i = 1; i <= n; i++) {
        const H = this.heights[this.cell(a.x + (dx * i) / n + sx * s, a.z + (dz * i) / n + sz * s)];
        if (H - h > STEP) return false; h = H;
      }
    }
    return true;
  }
}
