import * as THREE from 'three';
import { V, clamp } from './util.js';
import { MAP } from './shade.js';
import { buildSky, buildMotes } from './sky.js';
import { solo } from './lite.js';
import { makeMaterials, makeBarrel } from './kit.js';
import { buildYard } from './yard.js';

export const STEP = 0.5;          // zinaga ko'tarilish balandligi

/**
 * Xaritalarning umumiy qismi: to'qnashuv, zamin, nur, yo'l topish, chiroqlar va xaritani almashtirish.
 * Xaritaning o'zini alohida fayl quradi (yard.js, tunnel.js) va shunday obyekt qaytaradi:
 * b - yurish mumkin bo'lgan chegara, area - yer rasmi qoplaydigan joy, colliders, gates, barrelSpots, pickupSpots,
 * hemi, sun, sunDir, box (telefondagi soya chegarasi), points (kompyuterdagi 5 chiroq), baked (telefondagi tayyor nur), fog, bg, sky, env, tick.
 */
export class World {
  constructor(scene, low) {
    this.scene = scene; this.low = low; this.colliders = []; this.barrels = []; this.maps = new Map();
    this.mats = makeMaterials(low); this.sky = buildSky(scene); this.motes = buildMotes(scene, low ? 50 : 240);
    this.barrelProto = low ? solo(makeBarrel(this.mats)) : makeBarrel(this.mats); if (low) this.barrelProto.castShadow = true;
    this.hemi = new THREE.HemisphereLight(); const sun = this.sun = new THREE.DirectionalLight(), s = sun.shadow.camera; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); s.near = 5; scene.add(this.hemi, sun, sun.target);
    if (low) { s.far = 130; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; } else { s.left = s.bottom = -24; s.right = s.top = 24; s.far = 90; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; }
    // Chiroqlar soni hamma xaritada bir xil: o'zgarsa, videokarta hamma materialni qayta tayyorlardi
    this.points = low ? [] : Array.from({ length: 5 }, () => { const l = new THREE.PointLight(); scene.add(l); return l; });
    this.use('yard', buildYard);
  }

  /** Xaritani almashtiradi. Zavod xotirada qoladi (menyu shu yerda), boshqasi keyingisi ochilganda tozalanadi. Almashgan bo'lsa true */
  use(id, build) {
    const old = this.map; if (old?.id === id) return false; this.#dropBarrels(); let m = this.maps.get(id);
    if (!m) { m = build(this); m.id = id; for (const [k, q] of this.maps) if (k !== 'yard') { this.#dispose(q); this.maps.delete(k); } this.maps.set(id, m); }
    if (old) this.scene.remove(old.root); this.scene.add(m.root); this.map = m; const { b, area } = m;
    Object.assign(this, { b, hold: null, colliders: m.colliders, gates: m.gates, barrelSpots: m.barrelSpots, pickupSpots: m.pickupSpots, static: m.static, halos: m.halos || null, nx: b.x1 - b.x0, nz: b.z1 - b.z0 });
    this.heights = new Float32Array(this.nx * this.nz); this.flow = this.#newFlow(false); this.flowBig = this.#newFlow(true); this.resetBarrels(); this.#light(m);
    MAP.uMap.value.set(area.x0, area.z0, 1 / area.w, 1 / area.h); MAP.uLit.value = -1e4; MAP.uTorch.value.set(0, 0, 0, 0); MAP.uFar.value.set(0, m.baked && !this.low ? 1 : 0); if (m.baked) { MAP.uLamp.value = m.baked.lamp; MAP.uFloorLamp.value = m.baked.floor; }
    return true;
  }
  #light(m) {
    const s = this.scene, { hemi: h, sun, points } = this, c = sun.shadow.camera; h.color.setHex(m.hemi[0]); h.groundColor.setHex(m.hemi[1]); h.intensity = m.hemi[2]; sun.color.setHex(m.sun[0]); sun.intensity = m.sun[1];
    s.fog.color.setHex(m.fog[0]); s.fog.density = m.fog[1]; s.background = m.bg === null ? null : new THREE.Color(m.bg); if (s.environment) s.environmentIntensity = m.env; this.sky.userData.mesh.visible = m.sky;
    if (this.low) { [c.left, c.right, c.bottom, c.top] = m.box; c.updateProjectionMatrix(); this.#sunAt(0, 0, 66); this.sunZ = null; }
    points.forEach((l, i) => { const p = m.points[i]; l.position.set(p[0], p[1], p[2]); l.color.setHex(p[3]); l.intensity = p[4]; l.distance = p[5]; l.decay = p[6]; });
  }
  #sunAt(x, z, d) { const s = this.map.sunDir; this.sun.position.set(x + s.x * d, s.y * d, z + s.z * d); this.sun.target.position.set(x, 0, z); this.dirty = true; }
  #dispose(m) { m.root.traverse((o) => { o.geometry?.dispose(); if (o.material?.userData.own) { for (const t of o.material.userData.own) t.dispose?.(); o.material.dispose(); } }); m.baked?.lamp.dispose(); m.baked?.floor.dispose(); }

  solid(x0, z0, x1, z1, y0, y1, extra) {
    const c = { x0, z0, x1, z1, y0, y1, ...extra }; this.colliders.push(c); return c;
  }
  /** Nuqta xarita ichidami, chetidan pad metr ichkarida */
  inside(x, z, pad = 0) { const b = this.b; return x >= b.x0 + pad && x <= b.x1 - pad && z >= b.z0 + pad && z <= b.z1 - pad; }
  /** O'yinchi bora oladigan joymi: tunelda ochilmagan darvozadan nariga o'tib bo'lmaydi (hold) */
  open(x, z, pad = 0) { const h = this.hold; return this.inside(x, z, pad) && (!h || (z >= h[0] + pad && z <= h[1] - pad)); }
  /** Nuqtani xarita ichiga tortadi */
  pin(p, pad) { const b = this.b; p.x = clamp(p.x, b.x0 + pad, b.x1 - pad); p.z = clamp(p.z, b.z0 + pad, b.z1 - pad); return p; }

  #dropBarrels() { for (const b of this.barrels) if (b.alive) { this.scene.remove(b.mesh); this.colliders.splice(this.colliders.indexOf(b.col), 1); } this.barrels = []; }
  resetBarrels() {
    this.#dropBarrels();
    this.barrels = this.barrelSpots.map(([x, z]) => {
      const mesh = this.barrelProto.clone(); mesh.position.set(x, 0, z); this.scene.add(mesh);
      const b = { mesh, x, z, hp: 24, alive: true, fuse: -1 };
      b.col = this.solid(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0, 1.15, { barrel: b });
      return b;
    });
    this.rebuildGrid(); this.dirty = true;
  }
  removeBarrel(b) {
    b.alive = false; this.scene.remove(b.mesh);
    this.colliders.splice(this.colliders.indexOf(b.col), 1); this.rebuildGrid(); this.dirty = true;
  }
  update(dt, t, focus) {
    const m = this.map; this.sky.uniforms.t.value = this.motes.uniforms.t.value = t; this.motes.uniforms.c.value.copy(focus); m.tick(this, dt, t, focus);
    if (this.low) { if (m.follow) { const z = Math.round(focus.z / m.follow) * m.follow; if (z !== this.sunZ) { this.sunZ = z; this.#sunAt(0, z, 66); } } return; }        // telefonda soya faqat bo'lak almashganda chiziladi
    MAP.uFar.value.x = focus.z; const q = this.sun.shadow.mapSize.x / 48, fx = Math.round(focus.x * q) / q, fz = Math.round(focus.z * q) / q; this.#sunAt(fx, fz, 48);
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
    const b = this.b; p.x = clamp(p.x, b.x0 + r, b.x1 - r); p.z = clamp(p.z, b.z0 + r, b.z1 - r); return hit;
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
  cell(x, z) { return clamp(Math.floor(x - this.b.x0), 0, this.nx - 1) + clamp(Math.floor(z - this.b.z0), 0, this.nz - 1) * this.nx; }
  rebuildGrid() {
    const H = this.heights, N = this.nx, M = this.nz, { x0, z0 } = this.b; H.fill(0);
    for (const c of this.colliders) if (!c.over)        // over - bosh ustidagi narsa: yo'lga xalaqit bermaydi
      for (let j = Math.max(0, Math.ceil(c.z0 - z0 - 0.5)); j <= Math.min(M - 1, c.z1 - z0 - 0.5); j++)
        for (let i = Math.max(0, Math.ceil(c.x0 - x0 - 0.5)); i <= Math.min(N - 1, c.x1 - x0 - 0.5); i++)
          H[i + j * N] = Math.max(H[i + j * N], c.y1);
    // Katta boss uchun: yon atrofida to'siq bor katakchalar yopiq
    this.wide = new Uint8Array(N * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      let ok = 1;
      for (let b = -1; b <= 1 && ok; b++) for (let a = -1; a <= 1; a++) {
        const x = i + a, z = j + b;
        if (x < 0 || z < 0 || x >= N || z >= M || H[x + z * N] > 0.5) { ok = 0; break; }
      }
      this.wide[i + j * N] = ok;
    }
  }
  #newFlow(big) { const n = this.nx * this.nz; return { big, dist: new Int16Array(n), q: new Int32Array(n) }; }
  /** O'yinchi turgan katak. Devorga taqalgan bo'lsa, katagi devorniki bo'lib qoladi: yonidagi eng yaqin ochiq katak olinadi */
  #stand(p) {
    const H = this.heights, k = this.cell(p.x, p.z), y = (p.y || 0) + 0.6; if (H[k] <= y) return k; const i = k % this.nx, j = (k / this.nx) | 0; let bd = 9, best = k;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= this.nx || z >= this.nz || H[x + z * this.nx] > y) continue; const d = Math.hypot(x + this.b.x0 + 0.5 - p.x, z + this.b.z0 + 0.5 - p.z); if (d < bd) { bd = d; best = x + z * this.nx; } } return best;
  }
  /** list - o'yinchilar turgan joylar: har katak eng yaqiniga olib boradi */
  updateFlow(list) { this.#bfs(this.flow, list); this.#bfs(this.flowBig, list); }
  #bfs(f, list) {
    const { dist, q, big } = f, H = this.heights, N = this.nx, M = this.nz; dist.fill(-1);
    let head = 0, tail = 0;
    const seed = (k) => { if (dist[k] < 0) { dist[k] = 0; q[tail++] = k; } };
    const cells = list.map((p) => this.#stand(p)); cells.forEach(seed);
    const run = () => {
      while (head < tail) {
        const k = q[head++], i = k % N, j = (k / N) | 0;
        for (let d = 0; d < 4; d++) {
          const x = i + (d === 0) - (d === 1), z = j + (d === 2) - (d === 3);
          if (x < 0 || z < 0 || x >= N || z >= M) continue;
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
        const x = i0 + i, z = j0 + j; if (x < 0 || z < 0 || x >= N || z >= M) continue;
        const k = x + z * N; if (this.hold && z + this.b.z0 + 1 < this.hold[0]) continue; if (big ? this.wide[k] : H[k] < 0.5) seed(k);
      }
      run();
    }
  }
  /** Baland joyga chiqish: tepaga sakraladigan eng yaqin yer va unga olib boradigan yo'l xaritasi. from - robot turgan joy */
  climb(p, from) {
    const H = this.heights, N = this.nx, M = this.nz, i0 = Math.floor(p.x - this.b.x0), j0 = Math.floor(p.z - this.b.z0); let bs = 1e9, x = 0, z = 0;
    for (let j = Math.max(0, j0 - 4); j <= Math.min(M - 1, j0 + 4); j++) for (let i = Math.max(0, i0 - 4); i <= Math.min(N - 1, i0 + 4); i++) {
      if (H[i + j * N] > 0.5) continue; const X = i + this.b.x0 + 0.5, Z = j + this.b.z0 + 0.5, s = Math.hypot(X - p.x, Z - p.z) + 0.1 * Math.hypot(X - from.x, Z - from.z); if (s < bs) { bs = s; x = X; z = Z; }
    }
    if (bs === 1e9) return null; const flow = this.#newFlow(false); this.#bfs(flow, [{ x, z }]); return { x, z, flow };
  }
  /** O'yinchiga eng qisqa yo'l yo'nalishi */
  flowDir(p, big, out, f = big ? this.flowBig : this.flow) {
    const N = this.nx, M = this.nz, k = this.cell(p.x, p.z), i = k % N, j = (k / N) | 0;
    let best = f.dist[k] < 0 ? 1e9 : f.dist[k], bx = 0, bz = 0;
    const ok = (x, z) => x >= 0 && z >= 0 && x < N && z < M && f.dist[x + z * N] >= 0 && (big || this.heights[x + z * N] - p.y <= STEP + 0.05);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if ((!a && !b) || !ok(i + a, j + b)) continue;
      if (a && b && !(ok(i + a, j) && ok(i, j + b))) continue;
      const d = f.dist[i + a + (j + b) * N] + (a && b ? 0.4 : 0);
      if (d < best) { best = d; bx = i + a; bz = j + b; }
    }
    if (best === 1e9 || (!bx && !bz)) return out.set(0, 0, 0);
    return out.set(bx + this.b.x0 + 0.5 - p.x, 0, bz + this.b.z0 + 0.5 - p.z).normalize();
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