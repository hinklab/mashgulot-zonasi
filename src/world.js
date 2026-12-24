import * as THREE from 'three';
import { Builder, cyl, sph, torus, rbox, tube, V, seeded, canvasTex, clamp } from './util.js';

export const HALF = 30;           // xarita: -30..30
const N = HALF * 2;               // 1 metrli katakchalar
export const STEP = 0.5;          // zinaga ko'tarilish balandligi

function speckle(g, s, rnd, n, a) {
  for (let i = 0; i < n; i++) {
    const v = rnd() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${rnd() * a})`;
    const r = rnd() * 3 + 0.5; g.fillRect(rnd() * s, rnd() * s, r, r);
  }
}
function blotch(g, s, rnd, n, color, a) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * s, y = rnd() * s, r = 20 + rnd() * s * 0.16;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${color},${a * rnd()})`); gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function makeMaterials() {
  const rnd = seeded(77);
  const floor = canvasTex(1024, (g, s) => {
    g.fillStyle = '#59616e'; g.fillRect(0, 0, s, s);
    blotch(g, s, rnd, 40, '15,18,28', 0.5); blotch(g, s, rnd, 14, '120,80,50', 0.22);
    speckle(g, s, rnd, 9000, 0.09);
    const c = s / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      g.strokeStyle = 'rgba(8,10,16,.85)'; g.lineWidth = 5; g.strokeRect(i * c, j * c, c, c);
      g.strokeStyle = 'rgba(190,205,230,.10)'; g.lineWidth = 2; g.strokeRect(i * c + 5, j * c + 5, c - 10, c - 10);
    }
    g.strokeStyle = 'rgba(10,12,18,.6)'; g.lineWidth = 1.5;
    for (let k = 0; k < 9; k++) {
      let x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y);
      for (let i = 0; i < 9; i++) { x += (rnd() - 0.5) * 70; y += (rnd() - 0.5) * 70; g.lineTo(x, y); } g.stroke();
    }
  });
  const panel = canvasTex(512, (g, s) => {
    g.fillStyle = '#c4c8d0'; g.fillRect(0, 0, s, s);
    blotch(g, s, rnd, 22, '20,24,34', 0.4); blotch(g, s, rnd, 8, '130,80,45', 0.35); speckle(g, s, rnd, 3000, 0.08);
    g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 5; g.strokeRect(0, 0, s, s);
    g.fillStyle = 'rgba(0,0,0,.55)';
    for (const x of [26, s - 26]) for (let y = 26; y < s; y += 92) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  });
  const corr = canvasTex(512, (g, s) => {
    for (let i = 0; i < 8; i++) {
      const w = s / 8, gr = g.createLinearGradient(i * w, 0, i * w + w, 0);
      gr.addColorStop(0, '#6d6d6d'); gr.addColorStop(0.18, '#efefef'); gr.addColorStop(0.5, '#e2e2e2'); gr.addColorStop(0.68, '#5c5c5c'); gr.addColorStop(1, '#6d6d6d');
      g.fillStyle = gr; g.fillRect(i * w, 0, w, s);
    }
    blotch(g, s, rnd, 14, '70,38,20', 0.5); speckle(g, s, rnd, 2000, 0.1);
  });
  const hazard = canvasTex(128, (g, s) => {
    g.fillStyle = '#15161a'; g.fillRect(0, 0, s, s); g.fillStyle = '#c98a2c';
    for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(i * s, s); g.lineTo(i * s + s / 2, s); g.lineTo(i * s + s * 1.5, 0); g.lineTo(i * s + s, 0); g.fill(); }
  });
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const cont = (color) => std({ map: corr, bumpMap: corr, bumpScale: 2, color, roughness: 0.62, metalness: 0.35 });
  return {
    floor: std({ map: floor, roughness: 0.82, metalness: 0.1 }),
    concrete: std({ map: floor, color: 0xaab4c8, roughness: 0.9 }),
    wall: std({ map: panel, color: 0x4a5a78, roughness: 0.7, metalness: 0.35 }),
    steel: std({ map: panel, color: 0x5d6675, roughness: 0.5, metalness: 0.7 }),
    bronze: std({ map: panel, color: 0xa8734a, roughness: 0.42, metalness: 0.8 }),
    dark: std({ color: 0x1a1f2b, roughness: 0.6, metalness: 0.5 }),
    hazard: std({ map: hazard, roughness: 0.7 }),
    barrel: std({ color: 0xa8301c, roughness: 0.45, metalness: 0.4 }),
    cBlue: cont(0x3d68a8), cRust: cont(0xa85a34), cTeal: cont(0x3c7a80), cGray: cont(0x7a8494),
    blue: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.06, 0.42, 1.5) }),
    warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.4, 0.6) }),
    red: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.25, 0.12) }),
    sil: new THREE.MeshBasicMaterial({ color: 0x141f38, fog: false }),
  };
}

/** UV si metrda hisoblangan quti: tekstura cho'zilmaydi */
function wbox(w, h, d, tile = 4) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile);
  }
  return g;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.barrels = [];
    this.mats = makeMaterials();
    this.gates = [
      { x: 0, z: -28, dx: 0, dz: 1 }, { x: 0, z: 28, dx: 0, dz: -1 },
      { x: -28, z: 0, dx: 1, dz: 0 }, { x: 28, z: 0, dx: -1, dz: 0 },
    ];
    this.pickupSpots = [[20, -21, 'hp'], [-21, 19, 'hp'], [-10, -24, 'ammo'], [10, 18, 'ammo'], [-26, -4, 'ammo'], [26, 5, 'hp']];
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

    // Zamin
    const fg = new THREE.PlaneGeometry(64, 64); fg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) fg.attributes.uv.setXY(i, fg.attributes.uv.getX(i) * 8, fg.attributes.uv.getY(i) * 8);
    deco(M.floor, fg);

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
    this.core = new THREE.Mesh(cyl(1.05, 1.05, 4.6, 24), M.blue);
    this.core.position.y = 3.8; this.scene.add(this.core);
    this.coreRings = [2.6, 3.8, 5].map((y) => {
      const r = new THREE.Mesh(torus(1.42, 0.09), M.bronze); r.rotation.x = Math.PI / 2; r.position.y = y; this.scene.add(r); return r;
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
    };
    container(-24, -22, -18, -19, M.cBlue); container(-23, -22, -17, -19, M.cRust, 2.8);
    container(-16, -27, -13, -21, M.cGray); container(-12, -14, -6, -11, M.cRust); container(-25, -13, -22, -7, M.cTeal);
    container(18, 18, 24, 21, M.cTeal); container(18, 18, 24, 21, M.cBlue, 2.8);
    container(12, 21, 15, 27, M.cRust); container(8, 11, 14, 14, M.cBlue); container(22, 8, 25, 14, M.cGray);

    // Qutilar
    const crate = (x, z, y = 0, m = M.bronze) => {
      box(x, z, x + 2, z + 2, 1.3, m, y, 2);
      for (const yy of [0.07, 1.23]) deco(M.dark, wbox(2.06, 0.14, 2.06), { p: [x + 1, y + yy, z + 1] });
    };
    [[-14, -11], [4, -16], [11, -6], [-15, -3], [12, 3], [-9, 9], [4, 18], [-6, 22], [7, 25], [-28, 3], [27, 15], [-6, -22], [15, 12], [6, 14]].forEach(([x, z], i) => crate(x, z, 0, i % 3 ? M.bronze : M.steel));
    crate(23, -25, 2.4); crate(15, -18, 2.4, M.steel); crate(-25, 22, 2); crate(-18, 14, 2, M.steel);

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
      else deco(M.sil, new THREE.BoxGeometry(8 + rnd() * 10, h, 8 + rnd() * 8), { p: [x, h / 2, z], r: [0, rnd(), 0] });
    }
    this.static = b.build(); this.scene.add(this.static);

    // Portlovchi bochkalar
    const bb = new Builder();
    bb.add(M.barrel, cyl(0.4, 0.4, 1.15, 18), { p: [0, 0.575, 0] });
    for (const y of [0.05, 0.4, 0.75, 1.12]) bb.add(M.dark, torus(0.4, 0.03, Math.PI * 2, 18), { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
    bb.add(M.hazard, cyl(0.408, 0.408, 0.2, 18), { p: [0, 0.57, 0] });
    this.barrelProto = bb.build();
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
    if (this.heights) this.rebuildGrid();
  }
  removeBarrel(b) {
    b.alive = false; this.scene.remove(b.mesh);
    this.colliders.splice(this.colliders.indexOf(b.col), 1); this.rebuildGrid();
  }

  #sky() {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
    const g = c.getContext('2d'), rnd = seeded(9);
    const gr = g.createLinearGradient(0, 0, 0, 1024);
    gr.addColorStop(0, '#060a18'); gr.addColorStop(0.32, '#12224a'); gr.addColorStop(0.47, '#33497c'); gr.addColorStop(0.505, '#6f5a68'); gr.addColorStop(0.54, '#1c2438'); gr.addColorStop(1, '#0a0d16');
    g.fillStyle = gr; g.fillRect(0, 0, 2048, 1024);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(215,228,255,${rnd() * 0.8})`; const r = rnd() * 1.8 + 0.4; g.fillRect(rnd() * 2048, rnd() * 420, r, r); }
    blotch(g, 2048, rnd, 0, '0,0,0', 0);
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 2048, y = 330 + rnd() * 140; g.save(); g.translate(x, y); g.scale(5, 1);
      const cl = g.createRadialGradient(0, 0, 0, 0, 0, 45); cl.addColorStop(0, 'rgba(100,120,170,.22)'); cl.addColorStop(1, 'rgba(100,120,170,0)');
      g.fillStyle = cl; g.fillRect(-45, -45, 90, 90); g.restore();
    }
    const mx = 1290, my = 250, halo = g.createRadialGradient(mx, my, 20, mx, my, 170);
    halo.addColorStop(0, 'rgba(170,200,255,.6)'); halo.addColorStop(1, 'rgba(170,200,255,0)');
    g.fillStyle = halo; g.fillRect(mx - 170, my - 170, 340, 340);
    g.fillStyle = '#e8f0ff'; g.beginPath(); g.arc(mx, my, 34, 0, 7); g.fill();
    g.fillStyle = 'rgba(140,160,200,.35)'; for (const [a, b2, r] of [[-10, -8, 9], [12, 6, 7], [-4, 14, 5]]) { g.beginPath(); g.arc(mx + a, my + b2, r, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 20), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false }));
    m.renderOrder = -1; this.scene.add(m);
    this.scene.fog = new THREE.FogExp2(0x1c2a48, 0.013);
  }

  #lights() {
    this.scene.add(new THREE.HemisphereLight(0x9ab8ff, 0x3a2c26, 0.9));
    const sun = this.sun = new THREE.DirectionalLight(0xc2d6ff, 2.4);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera; s.left = s.bottom = -24; s.right = s.top = 24; s.near = 5; s.far = 90;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    this.scene.add(sun, sun.target);
    this.lampLights = []; for (const [x, z] of this.lamps) { const l = new THREE.PointLight(0xffa35c, 38, 17, 1.7); l.position.set(x, 4.6, z); this.scene.add(l); this.lampLights.push(l); }
    this.coreLight = new THREE.PointLight(0x4aa8ff, 70, 24, 1.6); this.coreLight.position.set(0, 7.6, 0); this.scene.add(this.coreLight);
  }

  update(dt, t, focus) {
    this.coreLight.intensity = 65 + Math.sin(t * 2.4) * 18;
    this.core.scale.x = this.core.scale.z = 1 + Math.sin(t * 2.4) * 0.03;
    this.coreRings.forEach((r, i) => { r.position.y = 3.8 + Math.sin(t * 0.9 + i * 2.1) * 1.7; });
    const q = 2048 / 48, fx = Math.round(focus.x * q) / q, fz = Math.round(focus.z * q) / q;
    this.sun.position.set(fx + 22, 40, fz + 14); this.sun.target.position.set(fx, 0, fz);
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
    let best = max, col = null, ax = 0;
    for (const c of this.colliders) {
      let t0 = 0, t1 = best, a = -1;
      const lo = [c.x0 - pad, c.y0 - pad, c.z0 - pad], hi = [c.x1 + pad, c.y1 + pad, c.z1 + pad];
      const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
      let ok = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < lo[i] || oo[i] > hi[i]) { ok = false; break; } continue; }
        let n = (lo[i] - oo[i]) / dd[i], f = (hi[i] - oo[i]) / dd[i]; if (n > f) { const q = n; n = f; f = q; }
        if (n > t0) { t0 = n; a = i; } if (f < t1) t1 = f;
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && a >= 0 && t0 < best) { best = t0; col = c; ax = a; }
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
  updateFlow(pos) { this.#bfs(this.flow, pos); this.#bfs(this.flowBig, pos); }
  #bfs(f, pos) {
    const { dist, q, big } = f, H = this.heights; dist.fill(-1);
    let head = 0, tail = 0;
    const seed = (k) => { if (dist[k] < 0) { dist[k] = 0; q[tail++] = k; } };
    const c0 = this.cell(pos.x, pos.z); seed(c0);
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
    if (tail < 400) {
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
