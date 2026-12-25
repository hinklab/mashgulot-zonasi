// Level ma'lumotini tekshiradi: node --test levels.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, LIGHTS, partZ } from './src/levels.js';

const W = 8, GATE = 4, TYPES = ['runner', 'shooter', 'drone', 'boss', 'guard', 'bomber'], ITEMS = ['hp', 'ammo', 'shield'];
const rect = ([t, a, b, c, d, , y = 0]) => (t === 'k' ? { x0: a, x1: a + 2, d0: b, d1: b + 2, y: 0, h: 1.3 } : { x0: a, x1: c, d0: b, d1: d, y, h: t === 'c' ? 2.8 : 1.05 });
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.d0 < b.d1 && b.d0 < a.d1 && a.y < b.y + b.h && b.y < a.y + a.h;
const solids = (p) => [...p.boxes.map(rect), ...(p.gen ? [{ x0: p.gen[0] - 0.9, x1: p.gen[0] + 0.9, d0: p.gen[1], d1: p.gen[1] + 1.8, y: 0, h: 1.5 }] : [])];
/** Bo'limni pad kenglikdagi odam bosib o'ta oladimi (faqat yerdan) */
function reach(p, pad) {
  const S = 0.25, nx = (2 * W) / S, nd = p.len / S, R = solids(p).filter((r) => r.y < 1), wall = (i, j) => { const x = -W + (i + 0.5) * S, d = (j + 0.5) * S; if (Math.abs(x) > W - pad || (d > p.len - 0.5 - pad && Math.abs(x) > GATE - pad)) return true; return R.some((r) => x > r.x0 - pad && x < r.x1 + pad && d > r.d0 - pad && d < r.d1 + pad); };
  const seen = new Uint8Array(nx * nd), q = [[nx / 2, 4]]; seen[nx / 2 + 4 * nx] = 1; for (const [i, j] of q) { if (j === nd - 1) return true; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= nx || y >= nd || seen[x + y * nx] || wall(x, y)) continue; seen[x + y * nx] = 1; q.push([x, y]); } } return false;
}

test('id va yorug\u2018lik', () => { assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length); for (const l of LEVELS) assert.ok(LIGHTS[l.light], l.id); });
for (const lv of LEVELS) {
  lv.parts.forEach((p, i) => test(`${lv.id} ${i + 1}-bo\u2018lim`, () => {
    const R = solids(p);
    for (const r of R) { assert.ok(r.x0 >= -W && r.x1 <= W && r.d0 >= 4 && r.d1 <= p.len - 3, `chegaradan chiqqan ${JSON.stringify(r)}`); if (r.y) assert.ok(R.some((o) => !o.y && o.x0 <= r.x0 && o.x1 >= r.x1 && o.d0 <= r.d0 && o.d1 >= r.d1), 'havoda turgan konteyner'); }
    R.forEach((a, k) => R.slice(k + 1).forEach((b) => assert.ok(!hit(a, b), `ustma-ust ${JSON.stringify([a, b])}`)));
    assert.ok(reach(p, 1.2), 'yerdan 2,4 metr kenglikda yo\u2018l yo\u2018q');
    for (const [x, d, k] of [...p.items, ...p.barrels.map((b) => [...b, 'hp'])]) { assert.ok(ITEMS.includes(k) && d > 0 && d < p.len && Math.abs(x) < W - 0.5); assert.ok(!R.some((r) => !r.y && x > r.x0 - 0.45 && x < r.x1 + 0.45 && d > r.d0 - 0.45 && d < r.d1 + 0.45), `to\u2018siq ichida: ${x}, ${d}`); }
    for (const [x, d] of p.posts || []) { const top = R.filter((r) => r.y === 0 && r.h === 2.8 && x > r.x0 + 0.9 && x < r.x1 - 0.9 && d > r.d0 + 0.9 && d < r.d1 - 0.9); assert.equal(top.length, 1, `otuvchi joyi konteyner ustida emas: ${x}, ${d}`); assert.ok(!R.some((r) => r.y && x > r.x0 - 0.6 && x < r.x1 + 0.6 && d > r.d0 - 0.6 && d < r.d1 + 0.6), 'otuvchi joyida ikkinchi qavat'); }
    if (LIGHTS[lv.light].torch) assert.ok(p.gen, 'qorong\u2018i levelda generator yo\u2018q');
    if (lv.rules?.includes('train')) {        // rels ustida hech narsa yo'q, har joydan 4 metr ichida chetga chiqsa bo'ladi
      assert.ok(!R.some((r) => r.x0 < 1.9 && r.x1 > -1.9), 'rels ustida to\u2018siq'); for (const [x] of p.barrels) assert.ok(Math.abs(x) > 2.4, 'bochka relsga yaqin');
      const safe = (d) => [-1, 1].some((s) => !R.some((r) => r.d0 < d + 0.7 && r.d1 > d - 0.7 && r.x0 < Math.max(s * 1.9, s * 3.4) && r.x1 > Math.min(s * 1.9, s * 3.4))); for (let d = 1; d < p.len - 1; d += 0.5) assert.ok([...Array(17)].some((_, i) => { const q = d - 4 + i * 0.5; return q > 1 && q < p.len - 1 && safe(q); }), `chetga chiqadigan joy yo\u2018q: ${d}`);
    }
    const boss = p.waves.some((w) => w.boss); assert.equal(!!p.tall, boss, 'boss faqat baland zalda'); if (boss) assert.equal(i, lv.parts.length - 1, 'boss oxirgi bo\u2018limda');
    assert.ok(p.waves.length); for (const w of p.waves) for (const [t, n] of Object.entries(w)) assert.ok(TYPES.includes(t) && n > 0);
  }));
  test(`${lv.id} umumiy`, () => { assert.ok(lv.parts.reduce((s, p) => s + p.barrels.length, 0) <= 31, 'onlaynda 31 bochkadan ko\u2018p sig\u2018maydi'); assert.equal(partZ(lv).length, lv.parts.length + 1); assert.ok(lv.star > 30); });
}
