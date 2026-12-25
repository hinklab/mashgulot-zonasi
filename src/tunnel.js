import * as THREE from 'three';
import { Builder, cyl, rbox, V, clamp, damp, seeded, smooth } from './util.js';
import { MAP } from './shade.js';
import { bakeLamps, buildHalos } from './lite.js';
import { makeKit, wbox, lightCone, pack, floorMesh } from './kit.js';
import { LIGHTS, partZ, HALL, TAIL } from './levels.js';
import { buildTrain, LANE } from './train.js';

const W = 8, H = 7, GX = 4, GH = 4.2, LY = 5.3, HH = 12;        // yarim eni, shifti, darvoza yarim eni va balandligi, chiroq nuqtasi, baland zal shifti
const SUN = V(0.32, 1, 0.22).normalize();
/** Faqat chirog'i yonib bo'lgan bo'limda porlaydigan material */
function litGlow(r, g, b) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) }); m.userData.keep = m.userData.flat = true; m.userData.own = [];
  m.onBeforeCompile = (s) => { s.uniforms.uLit = MAP.uLit; s.vertexShader = 'varying float vZ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvZ=(modelMatrix*vec4(position,1.)).z;'); s.fragmentShader = 'varying float vZ;uniform float uLit;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight*=mix(.03,1.,step(uLit,vZ));\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'litGlow'; return m;
}

/**
 * Konteynerli tunel: levels.js dagi yozuvdan quriladi va -z tomonga ketadi.
 * Har bo'lim alohida to'da bo'lib turadi, faqat o'yinchi turgani va keyingisi chiziladi. Darvozalarni campaign.js boshqaradi (gate).
 */
export function buildTunnel(lv) {
  return ({ mats: M, low }) => {
    const L = LIGHTS[lv.light], gl = L.glow || [5, 3.3, 1.8], root = new THREE.Group(), colliders = [], K = makeKit(M, colliders), { solid, box, deco, mark, flat, container, crate, barrier } = K, Z = partZ(lv), n = lv.parts.length, end = Z[n] - TAIL, rnd = seeded(lv.id.length * 31 + 7);
    const warm = low ? litGlow(gl[0] * 0.38, gl[1] * 0.35, gl[2] * 0.28) : litGlow(...gl), cold = low ? litGlow(0.03, 0.25, 1.1) : litGlow(0.1, 0.8, 2.4);

    // Umumiy to'qnashuv: devorlar, shift va ikki boshi. Baland zalda (tall) shift tepada, qiya devor yo'q
    const T0 = lv.parts.findIndex((p) => p.tall), tall = T0 >= 0 ? [Z[T0], Z[T0 + 1]] : null, high = (z) => !!tall && z < tall[0] && z > tall[1], ly = (z) => (high(z) ? HH - 1.7 : LY);
    solid(-W - 2, end - 2, -W, HALL + 2, 0, HH + 2); solid(W, end - 2, W + 2, HALL + 2, 0, HH + 2); solid(-W, HALL, W, HALL + 2, 0, 9); solid(-W, end - 2, W, end, 0, 9);
    for (const [a, b] of tall ? [[HALL + 2, tall[0] - 0.5], [tall[1] + 0.5, end - 2]] : [[HALL + 2, end - 2]]) { solid(-W - 2, b, W + 2, a, H, H + 2, { over: true }); for (const s of [-1, 1]) solid(s < 0 ? -W : 6.9, Math.max(b, end), s < 0 ? -6.9 : W, Math.min(a, HALL), 5.4, H, { over: true }); }
    if (tall) { solid(-W - 2, tall[1] - 1, W + 2, tall[0] + 1, HH, HH + 2, { over: true }); for (const z of [tall[0] + 0.5, tall[1] - 0.5]) solid(-W, z - 1, W, z + 1, H, HH, { over: true }); }

    const lamps = [], chunks = [], gens = []; for (let z = HALL - 3; z > end; z -= 8) { const q = Z.find((v, i) => i && Math.abs(v - z) < 3.4); lamps.push(q === undefined ? z : q + 3.4); }        // darvozaga taqalgan chiroq nariroq suriladi
    for (let p = 0; p <= n; p++) {
      const za = p ? Z[p] : HALL, zb = p < n ? Z[p + 1] : end, len = za - zb, mid = (za + zb) / 2, big = !!lv.parts[p]?.tall, shell = new Builder(), props = new Builder(); K.b = shell;
      // Devor, qiya shift, shift
      for (const s of [-1, 1]) {
        deco(M.wall, wbox(0.6, 4.6, len), { p: [s * (W + 0.3), 2.3, mid] }); if (big) deco(M.wall, wbox(0.6, HH - 4.6, len), { p: [s * (W + 0.3), (HH + 4.6) / 2, mid] }); else deco(M.wall, wbox(0.3, 3.95, len), { p: [s * 6.72, 5.75, mid], r: [0, 0, s * 0.824] });
        deco(M.concrete, wbox(0.5, 0.16, len), { p: [s * (W - 0.25), 0.08, mid] }); deco(M.hazard, wbox(0.05, 0.1, len, 1), { p: [s * (W - 0.51), 0.1, mid] }); deco(M.steel, wbox(0.08, 0.05, len), { p: [s * 0.78, 0.02, mid] });
      }
      if (big) hall(za, zb, mid, len); else deco(M.dark, wbox(11.2, 0.3, len), { p: [0, H + 0.15, mid] });
      if (lv.rules?.includes('train')) for (const s of [-1, 1]) deco(M.hazard, wbox(0.16, 0.02, len, 1), { p: [s * (LANE - 0.08), 0.014, mid] });
      const pipe = (mat, x, y, r) => deco(mat, cyl(r, r, len, 10), { p: [x, y, mid], r: [Math.PI / 2, 0, 0] }); pipe(M.bronze, -7.72, 3.75, 0.17); pipe(M.steel, -7.78, 3.35, 0.09); pipe(M.dark, -7.8, 3.12, 0.06); if (!big) { pipe(M.dark, 2.6, 6.8, 0.1); pipe(M.bronze, -2.9, 6.78, 0.14); }
      deco(M.dark, wbox(0.34, 0.1, len), { p: [7.72, 3.9, mid] }); for (let i = 0; i < 3; i++) pipe(M.dark, 7.62 + i * 0.1, 4, 0.04);
      // Qovurg'alar va ularga ilingan mayda narsalar
      for (let z = HALL - 7; z > end; z -= 8) {
        if (z > za - 0.4 || z < zb + 0.4) continue;
        for (const s of [-1, 1]) { deco(M.steel, wbox(0.42, 4.7, 0.6), { p: [s * 7.82, 2.35, z] }); if (!big) deco(M.steel, wbox(0.34, 3.9, 0.56), { p: [s * 6.62, 5.72, z], r: [0, 0, s * 0.824] }); deco(M.bronze, wbox(0.6, 0.5, 0.8), { p: [s * 7.76, 0.25, z] }); deco(cold, new THREE.BoxGeometry(0.05, 1.1, 0.1), { p: [s * 7.58, 2.3, z] }); }
        if (!big) deco(M.steel, wbox(10.8, 0.4, 0.56), { p: [0, H - 0.12, z] });
        const s = rnd() < 0.5 ? -1 : 1, q = z - 4 + rnd(); if (q < zb + 1.5 || q > za - 1.5) continue;
        const at = (y, o = 0.04) => ({ p: [s * (W - o), y, q], r: [0, -s * Math.PI / 2, 0] }), k = rnd(); if (k < 0.4) { deco(M.dark, rbox(0.9, 1.2, 0.3, 0.05), at(1.6, 0.12)); deco(M.bronze, rbox(0.7, 0.9, 0.06, 0.02), at(1.65, 0.29)); mark(M.yellow, '!', 0.42, 0.42, at(1.7, 0.33)); } else mark(k < 0.7 ? M.yellow : M.white, k < 0.7 ? 'XAVF' : k < 0.85 ? 'MZ' : 'OMBOR', 1.8, 1.8, at(2));
      }
      for (const z of lamps) if (z <= za && z > zb && !big) { for (const s of [-1, 1]) { deco(M.dark, rbox(0.42, 0.14, 2.6, 0.04), { p: [s * 1.7, H - 0.12, z] }); deco(warm, new THREE.BoxGeometry(0.26, 0.05, 2.4), { p: [s * 1.7, H - 0.21, z] }); } }
      // Yerdagi belgilar
      if (p < n) { mark(M.white, '0' + (p + 1), 2.6, 2.6, flat(-3, Z[p] - 3.4)); for (let i = 0; i < 2; i++) mark(M.yellow, '>', 1.4, 1.4, flat(3, Z[p] - 3 - i * 1.6)); }
      if (p) deco(M.hazard, wbox(8, 0.02, 0.7, 1), { p: [0, 0.012, Z[p] - 1] }); if (p < n) deco(M.hazard, wbox(8, 0.02, 0.7, 1), { p: [0, 0.012, Z[p + 1] + 1] });

      // Konteynerlar va boshqa to'siqlar
      K.b = props; K.paint = true; const P = lv.parts[p]; if (P) for (const [t, ...a] of P.boxes) {
        if (t === 'c') container(a[0], za2(p, a[3]), a[2], za2(p, a[1]), M[a[4]], a[5] || 0); else if (t === 'k') crate(a[0], za2(p, a[1] + 2), 0, a[2] === 'S' ? M.crateS : M.crateB); else barrier(a[0], za2(p, a[3]), a[2], za2(p, a[1]));
        if (P.gen) gens[p] = generator(P.gen[0], za2(p, P.gen[1]) - 0.9);
      } else { container(-8, Z[n] - 16, -5, Z[n] - 10, M.cGray); container(5, Z[n] - 24, 8, Z[n] - 18, M.cRust); }
      for (const c of colliders) { if (c.x1 === W) c.x1 = W + 1; if (c.x0 === -W) c.x0 = -W - 1; }        // devorga taqalganlar devorga kirib turadi: oraga hech kim tiqilmaydi
      const g = new THREE.Group(); g.add(pack(shell, M, low, false)); if (props.map.size) g.add(pack(props, M, low)); if (gens[p]) g.add(gens[p].root); chunks.push(g); root.add(g);
    }
    function za2(p, d) { return Z[p] - d; }
    /** Baland zal: ustunlar, tepada yurar kran va osma chiroqlar; ikki boshida darvoza ustidagi devor */
    function hall(za, zb, mid, len) {
      deco(M.dark, wbox(W * 2 + 1, 0.3, len + 1), { p: [0, HH + 0.15, mid] }); for (const [z, f] of [[za - 0.35, -1], [zb + 0.35, 1]]) { deco(M.wall, wbox(W * 2, HH - H, 0.3), { p: [0, (HH + H) / 2, z] }); deco(M.bronze, wbox(W * 2, 0.4, 0.5), { p: [0, H + 0.1, z + f * 0.1] }); mark(M.white, 'MZ', 3, 3, { p: [0, 9.4, z + f * 0.17], r: [0, f > 0 ? 0 : Math.PI, 0] }); for (const s of [-1, 1]) mark(M.yellow, 'XAVF', 2, 2, { p: [s * 5, 9.2, z + f * 0.17], r: [0, f > 0 ? 0 : Math.PI, 0] }); }
      for (let z = za - 3.5; z > zb + 2; z -= 8) for (const s of [-1, 1]) { deco(M.steel, wbox(0.5, HH - 4, 0.8), { p: [s * 7.78, (HH + 4) / 2, z] }); deco(M.bronze, wbox(0.8, 0.5, 1), { p: [s * 7.7, 7.4, z] }); deco(cold, new THREE.BoxGeometry(0.05, 1.5, 0.12), { p: [s * 7.5, 6, z] }); deco(M.steel, wbox(0.3, 2.6, 0.4), { p: [s * 7, 10.9, z], r: [0, 0, s * 0.9] }); }
      for (const s of [-1, 1]) { deco(M.steel, wbox(0.35, 0.5, len - 1), { p: [s * 7.35, 9.35, mid] }); deco(M.hazard, wbox(0.06, 0.2, len - 1, 1), { p: [s * 7.15, 9.35, mid] }); deco(M.dark, wbox(1, 0.12, len - 1), { p: [s * 7.45, 5.2, mid] }); for (const y of [5.7, 6.15]) deco(M.steel, cyl(0.03, 0.03, len - 1, 6), { p: [s * 6.98, y, mid], r: [Math.PI / 2, 0, 0] }); }
      for (const z of [mid - 3, mid + 1]) deco(M.hazard, wbox(14.6, 0.55, 0.4, 1), { p: [0, 9.85, z] }); deco(M.dark, wbox(2.2, 0.7, 4.6), { p: [-3, 10.3, mid - 1] }); deco(M.bronze, cyl(0.45, 0.45, 1.6, 16), { p: [-3, 9.7, mid - 1], r: [0, 0, Math.PI / 2] }); deco(M.dark, cyl(0.05, 0.05, 2.2, 8), { p: [-3, 8.5, mid - 1] }); deco(M.steel, rbox(0.6, 0.7, 0.35, 0.06), { p: [-3, 7.2, mid - 1] });
      for (const z of lamps) if (z <= za && z > zb) for (const s of [-1, 1]) { for (const f of [-1, 1]) deco(M.dark, cyl(0.03, 0.03, 1.4, 6), { p: [s * 3.4 + f * 0.4, HH - 0.7, z] }); deco(M.dark, rbox(1.3, 0.22, 2.8, 0.05), { p: [s * 3.4, HH - 1.4, z] }); deco(warm, new THREE.BoxGeometry(1, 0.05, 2.5), { p: [s * 3.4, HH - 1.54, z] }); }
      mark(M.yellow, '!', 5, 5, flat(0, zb + 12)); for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; if (i % 2) deco(M.hazard, wbox(1, 0.02, 0.3, 1), { p: [Math.sin(a) * 5.6, 0.013, zb + 12 + Math.cos(a) * 5.6], r: [0, a, 0] }); }
    }

    /** Generator: yonida bir oz tursangiz ishga tushadi. Ustidagi chirog'i qorong'ida ham ko'rinib turadi: sariq - o'chiq, yashil - yoniq */
    function generator(x, z) {
      const s = x < 0 ? -1 : 1; solid(x - 0.9, z - 0.9, x + 0.9, z + 0.9, 0, 1.5); deco(M.dark, wbox(1.8, 0.2, 1.8), { p: [x, 0.1, z] }); deco(M.bronze, rbox(1.5, 0.95, 1.7, 0.06), { p: [x, 0.67, z] }); deco(M.hazard, wbox(1.54, 0.16, 1.74, 1), { p: [x, 0.28, z] });
      for (const k of [-0.5, 0, 0.5]) deco(M.steel, cyl(0.27, 0.27, 1.24, 14), { p: [x, 1.2, z + k], r: [0, 0, Math.PI / 2] }); deco(M.dark, wbox(1.3, 0.1, 1.5), { p: [x, 1.45, z] }); deco(M.dark, cyl(0.07, 0.07, 2.4, 10), { p: [x + s * 0.55, 2.2, z - 0.6] }); mark(M.yellow, '!', 0.62, 0.62, { p: [x - s * 0.765, 0.75, z - 0.35], r: [0, -s * Math.PI / 2, 0] });
      const glow = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), k = low ? 1.5 : 1, b = new Builder(), G = new THREE.Group(); glow.userData.keep = glow.userData.flat = true; glow.userData.own = [];
      b.add(glow, cyl(0.16 * k, 0.16 * k, 0.42 * k, 14), { p: [x + s * 0.55, 3.55, z - 0.6] }); b.add(glow, new THREE.BoxGeometry(0.04, 0.34, 0.5), { p: [x - s * 0.77, 0.78, z + 0.4] }); G.add(pack(b, M, low)); return { x, z, root: G, glow, on: false };
    }

    // Darvozalar: 0 - kirish (doim yopiq), n - chiqish
    const col = { red: new THREE.Color(...(low ? [1, 0.012, 0.006] : [3.6, 0.2, 0.09])), green: new THREE.Color(...(low ? [0.03, 1, 0.3] : [0.2, 2.8, 0.9])) }, gates = Z.map((z0, k) => gate(k ? z0 : HALL - 0.6, k));
    function gate(z, k) {
      const b = new Builder(), glow = new THREE.MeshBasicMaterial({ color: col.red.clone() }), G = new THREE.Group(); glow.userData.keep = glow.userData.flat = true; glow.userData.own = []; K.b = b;
      for (const s of [-1, 1]) {
        solid(s < 0 ? -W : GX, z - 0.5, s < 0 ? -GX : W, z + 0.5, 0, H); deco(M.wall, wbox(W - GX, H, 1), { p: [s * (W + GX) / 2, H / 2, z] }); deco(M.bronze, wbox(0.6, GH + 0.5, 1.5), { p: [s * (GX + 0.1), (GH + 0.5) / 2, z] }); deco(M.hazard, wbox(0.64, 1.1, 1.54, 1), { p: [s * (GX + 0.1), 0.6, z] });
        for (const f of [-1, 1]) { deco(glow, new THREE.BoxGeometry(0.12, 2.6, 0.06), { p: [s * (GX + 0.1), 2.7, z + f * 0.77] }); mark(M.yellow, 'XAVF', 1.6, 1.6, { p: [s * 6.1, 2.4, z + f * 0.51], r: [0, f > 0 ? 0 : Math.PI, 0] }); deco(M.dark, rbox(0.5, 0.5, 0.3, 0.08), { p: [s * 2.9, GH + 0.75, z + f * 0.6] }); deco(glow, cyl(0.17, 0.17, 0.1, 16), { p: [s * 2.9, GH + 0.75, z + f * 0.78], r: [Math.PI / 2, 0, 0] }); }
      }
      solid(-GX, z - 0.5, GX, z + 0.5, GH, H, { over: true }); deco(M.wall, wbox(GX * 2, H - GH, 1), { p: [0, (H + GH) / 2, z] }); deco(M.bronze, wbox(GX * 2 + 0.8, 0.5, 1.5), { p: [0, GH + 0.05, z] });
      const nm = k === n ? '>' : '0' + (k + 1); if (k) mark(M.white, nm, 1.5, 1.5, { p: [0, GH + 1.35, z + 0.52] }); G.add(pack(b, M, low));
      // Ko'tariladigan temir eshik
      const d = new Builder(); K.b = d; deco(M.dark, wbox(GX * 2, GH, 0.3), { p: [0, GH / 2, 0] }); for (let i = 0; i < 6; i++) deco(M.steel, wbox(GX * 2 - 0.1, 0.14, 0.4), { p: [0, 0.55 + i * 0.65, 0] }); for (const x of [-2, 2]) deco(M.steel, wbox(0.3, GH, 0.42), { p: [x, GH / 2, 0] }); deco(M.hazard, wbox(GX * 2, 0.36, 0.44, 1), { p: [0, 0.18, 0] });
      const door = pack(d, M, low); door.children.forEach((m) => (m.matrixAutoUpdate = true)); door.position.z = z; G.add(door);
      // Lazer to'r: robot o'tadi, odam o'tolmaydi
      const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(...(low ? [1, 0.07, 0.04] : [1.5, 0.1, 0.05])), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), lb = new Builder(); lm.userData.own = []; for (let i = 0; i < 5; i++) lb.add(lm, new THREE.BoxGeometry(GX * 2, 0.055, 0.03), { p: [0, 0.4 + i * 0.55, 0] }); const haze = lm.clone(); haze.color.set(0.9, 0.05, 0.02); haze.userData.own = []; for (let i = 0; i < 5; i++) lb.add(haze, new THREE.BoxGeometry(GX * 2, 0.3, 0.004), { p: [0, 0.4 + i * 0.55, 0] });
      const bars = lb.build(false); bars.children.forEach((m) => (m.receiveShadow = false)); bars.position.z = z + 0.35; G.add(bars); root.add(G);
      return { z, root: G, door, bars, glow, lm, haze, y: 0, to: 0, laser: 0, col: solid(-GX, z - 0.5, GX, z + 0.5, 0, GH) };
    }

    const area = { x0: -W - 1, z0: end - 1, w: 2 * W + 2, h: HALL - end + 2 }, fg = new THREE.PlaneGeometry(area.w, area.h); fg.rotateX(-Math.PI / 2); fg.translate(0, 0, area.z0 + area.h / 2);
    for (let i = 0; i < 4; i++) fg.attributes.uv.setXY(i, (fg.attributes.position.getX(i) + 100) / 8, -fg.attributes.position.getZ(i) / 8);
    root.add(floorMesh(M, low, fg, colliders.filter((c) => !gates.some((g) => g.col === c)), [], area));
    const cones = low ? [] : lamps.map((z) => { const m = high(z) ? lightCone(0, z, 10.4, 5.2, 6.6, 4, L.cone) : lightCone(0, z, 6.6, 3.3, 4.2, 2, L.cone); root.add(m); return m; });
    const lampC = new THREE.Color(L.lamp[0]), baked = bakeLamps(lamps.map((z) => ({ x: 0, y: ly(z), z, c: lampC, i: L.lamp[1] * (low ? 1.05 : 1) * (high(z) ? 2.1 : 1), cut: L.lamp[2] * (high(z) ? 1.35 : 1), decay: L.lamp[3] })), area), off = () => [0, -9, 0, 0xffffff, 0, 1, 1.6];
    let train = null; if (lv.rules?.includes('train')) { train = buildTrain(K, M, low); root.add(train.root, train.strip); }
    const items = lv.parts.map((p, k) => p.items.map(([x, d, t]) => [x, Z[k] - d, t]));

    const map = {
      root, colliders, gates: [], b: { x0: -W, x1: W, z0: end, z1: HALL }, area, sky: false, fog: L.fog, bg: L.fog[0], env: 0.4, hemi: low ? [L.hemi[0], L.hemi[1], L.hemi[2] * 0.72] : L.hemi, sun: L.sun, sunDir: SUN, box: [-30, 30, -30, 30], follow: low ? 14 : 0, baked,
      points: Array.from({ length: 5 }, off), pickupSpots: [], items, barrelSpots: lv.parts.flatMap((p, k) => p.barrels.map(([x, d]) => [x, Z[k] - d])), halos: low ? buildHalos(root, lamps.flatMap((z) => [-1, 1].map((s) => (high(z) ? [s * 3.4, HH - 1.6, z, 4, 0.5, 0.3, 0.13] : [s * 1.7, H - 0.3, z, 2.6, 0.5, 0.3, 0.13])))) : null,
      Z, end, lit: 0, cur: 0, tunnel: { gates, chunks, gens }, train, top: 5.9, torch: 0, yaw: 0,
      /** k-darvoza: 'shut' - temir eshik yopiq, 'laser' - robotlar o'tadi, 'open' - yo'l ochiq. now - birdaniga */
      gate(w, k, mode, now) {
        const g = gates[k]; g.mode = mode; g.to = mode === 'shut' ? 0 : mode === 'laser' ? 2.95 : GH - 0.1; g.laser = mode === 'laser' ? 1 : 0; g.glow.color.copy(mode === 'open' ? col.green : col.red); if (now) g.y = g.to; this.fix(w, g);
      },
      fix(w, g) { g.col.y0 = g.y; g.col.over = g.y > 2.4; w.rebuildGrid(); w.dirty = true; },
      /** Dron yo'li: darvozadan past uchib o'tadi, keyin bo'lim ichida qoladi. Qaytadi: uchish balandligi (0 - odatdagidek) */
      fly(p, q) {
        const a = Z[Math.min(this.cur + 1, n)]; q.z = clamp(q.z, a + 2, (this.cur ? Z[this.cur] : HALL) - 2); if (p.z > a + 1.3) return 0;
        if (p.z < a - 4.2) { q.x = 0; q.z = a - 3; return 4.1; } if (p.y > 2.1 || Math.abs(p.x) > 2.6) { q.x = 0; q.z = a - 2.6; } else { q.x = clamp(p.x, -2, 2); q.z = a + 2.5; } return 1.5;
      },
      /** p-bo'limgacha chiroqlar yonadi */
      light(p, now) { this.lit = p >= n ? end - 9 : Z[p + 1] - 0.5; if (now) MAP.uLit.value = this.lit; },
      tick(w, dt, t, focus) {
        const U = MAP.uLit, was = U.value; if (was < -9e3) U.value = this.lit; else if (was !== this.lit) { U.value = Math.max(this.lit, was - dt * 20); if (lamps.some((z) => z < was && z >= U.value)) this.onLamp?.(); }
        for (let k = 0; k < gates.length; k++) {
          const g = gates[k]; if (g.y !== g.to) { const v = g.to < g.y ? 9 : 2.6; g.y = g.to < g.y ? Math.max(g.to, g.y - v * dt) : Math.min(g.to, g.y + v * dt); if (g.y === g.to) { this.fix(w, g); if (!g.to) this.onShut?.(g); } }
          g.door.position.y = g.y; g.lm.opacity = damp(g.lm.opacity, g.laser * (0.85 + 0.1 * Math.sin(t * 9)), 8, dt); g.haze.opacity = g.lm.opacity * 0.16; g.bars.visible = g.lm.opacity > 0.02; g.root.visible = k >= this.cur && k <= this.cur + 2;
        }
        for (const q of gens) if (q) { const v = q.on ? 1 : 0.45 + 0.55 * (Math.sin(t * 5) > 0 ? 1 : 0.25); q.glow.color.setRGB(...(q.on ? [0.15, 2.4, 0.7] : [3.4 * v, 1.7 * v, 0.25 * v])); if (low) q.glow.color.multiplyScalar(0.45); }
        // Chirog'i yonmagan joyda o'yinchining qo'l fonari yonadi
        const T = MAP.uTorch.value; this.torch = damp(this.torch, L.torch && focus.z < U.value + 12 ? 1 : 0, 5, dt); const tk = this.torch < 0.02 ? 0 : this.torch * L.torch, tx = Math.sin(this.yaw), tz = Math.cos(this.yaw); T.set(focus.x, focus.z, tx * tk, tz * tk);
        chunks.forEach((c, i) => { const on = (i >= this.cur || (i === this.cur - 1 && gates[this.cur].y > 0)) && i <= this.cur + 1; if (c.visible !== on) { c.visible = on; w.dirty = true; } });
        if (low) return; cones.forEach((c, i) => (c.visible = lamps[i] >= U.value && Math.abs(lamps[i] - focus.z) < 40));
        // Yaqin to'rtta chiroq haqiqiy, uzoqdagilari tayyor rasmdan olinadi; beshinchisi darvoza rangida
        const i0 = clamp(Math.round((lamps[0] - focus.z) / 8) - 1, 0, lamps.length - 4), i1 = lamps[i0] - focus.z > 12 ? 1 : 0; for (let i = 0; i < 4; i++) { const z = lamps[Math.min(lamps.length - 1, i0 + i1 + i)], l = w.points[i]; l.position.set(0, ly(z), z); l.color.copy(lampC); l.distance = L.lamp[2] * (high(z) ? 1.35 : 1); l.decay = L.lamp[3]; l.intensity = z >= U.value ? L.lamp[1] * (high(z) ? 2.1 : 1) * (1 - smooth((Math.abs(z - focus.z) - 9) / 8)) : 0; }
        if (tk && focus.z < U.value + 3) { const l = w.points[3]; l.position.set(focus.x + tx * 1.6, 2.3, focus.z + tz * 1.6); l.color.setRGB(0.86, 0.94, 1); l.distance = 20; l.decay = 1.3; l.intensity = 11 * tk; }        // devorlar soyada hisoblanadi, bu nur robotlar uchun
        const g = gates[Math.min(this.cur + 1, n)], l = w.points[4]; l.position.set(0, 3.4, g.z + 1.4); l.color.copy(g.mode === 'open' ? col.green : col.red); l.distance = 13; l.intensity = 9;
        if (train?.light) { l.position.set(0, 2.4, train.z + 2.6); l.color.setRGB(1, 0.78, 0.48); l.distance = 26; l.intensity = 46 * train.light; }
      },
    };
    map.static = chunks[0]; return map;
  };
}
