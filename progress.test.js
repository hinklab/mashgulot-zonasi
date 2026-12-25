// Doimiy yutuqlar: node --test progress.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Progress } from './src/progress.js';
import { UPGRADES } from './src/weapons.js';

const LV = ['a', 'b', 'c'].map((id, i) => ({ id, gives: [1, 2, 0][i], parts: [{ waves: [{ runner: 1 }] }] }));
const mem = (d) => { const m = { d, get: (k, q) => (m.d === undefined ? q : JSON.parse(JSON.stringify(m.d))), set: (k, v) => { m.d = JSON.parse(JSON.stringify(v)); return true; } }; return m; };

test('yangi o\u2018yinchi', () => { const p = new Progress(mem(), LV); assert.deepEqual([p.open(LV[0]), p.open(LV[1]), p.guns, p.owed, p.total, p.current.id], [true, false, 1, 0, 0, 'a']); });
test('level o\u2018tilsa keyingisi, qurol va kuchaytirish ochiladi, sahifa yangilansa ham qoladi', () => {
  const m = mem(), p = new Progress(m, LV), r = p.finish(LV[0], { falls: 1, fast: false, time: 200 }); assert.deepEqual(r, { first: true, was: 0, stars: 1, best: false, gun: 1 });
  const L = p.choices().map((u) => u.id); assert.equal(new Set(L).size, 3); const q = new Progress(m, LV); assert.deepEqual(q.choices().map((u) => u.id), L, 'taklif o\u2018zgarmasin'); assert.equal(q.choices().filter((u) => u.why).length, 1);
  assert.equal(q.pick('yoq'), false); assert.equal(q.pick(L[1]), true); assert.equal(q.pick(L[1]), false, 'ikki marta olinmasin'); const z = new Progress(m, LV); assert.deepEqual([z.ups[L[1]], z.owed, z.guns, z.open(LV[1]), z.open(LV[2]), z.current.id], [1, 0, 2, true, false, 'b']);
});
test('yulduzlar yig\u2018iladi, kamaymaydi', () => {
  const p = new Progress(mem(), LV); p.finish(LV[0], { falls: 0, fast: false, time: 300 }); assert.equal(p.stars(LV[0]), 2); const r = p.finish(LV[0], { falls: 2, fast: true, time: 100 }); assert.deepEqual([r.first, r.stars, r.best, r.gun, p.owed], [false, 3, true, 0, 1]); assert.equal(p.finish(LV[0], { falls: 5, fast: false, time: 400 }).stars, 3); assert.equal(p.levels.a.time, 100);
});
test('buzilgan yozuv', () => { for (const d of [null, 5, 'x', { levels: 3, ups: [] }, { levels: { a: null, b: 1 }, ups: { dmg: 'z', yoq: 4, chain: 99 }, offer: 'q' }]) { const p = new Progress(mem(d), LV); assert.equal(p.open(LV[0]), true); assert.ok((p.ups.chain || 0) <= 3); p.finish(LV[0], { falls: 0, fast: true, time: 1 }); assert.equal(p.stars(LV[0]), 3); } });
test('kuchaytirishlar o\u2018yinchiga beriladi', () => { const p = new Progress(mem({ v: 1, levels: { a: {}, b: {} }, ups: { hp: 1, dmg: 1 } }), LV), P = p.stats({}); p.give(P); assert.deepEqual([P.owned, P.maxHp, P.hp, P.dmgK], [3, 125, 125, 1.25]); });
test('hamma kuchaytirish to\u2018lsa, tanlov so\u2018ralmaydi', () => { const p = new Progress(mem({ levels: { a: {} }, ups: Object.fromEntries(UPGRADES.map((u) => [u.id, u.max])) }), LV); assert.equal(p.owed, 0); });
test('xotira yopiq bo\u2018lsa, yutuq sahifa yopilguncha turadi', () => { const p = new Progress({ get: (k, q) => q, set: () => false }, LV); p.finish(LV[0], { falls: 0, fast: true, time: 9 }); p.load(); assert.deepEqual([p.saved, p.stars(LV[0]), p.guns, p.pick(p.choices()[0].id), p.owed], [false, 3, 2, true, 0]); });
test('sherik bilan o\u2018tilgan level o\u2018z yo\u2018lida tartibni buzmaydi', () => {
  const p = new Progress(mem(), LV); p.finish(LV[2], { falls: 0, fast: false, time: 100 }); assert.deepEqual([p.open(LV[2]), p.open(LV[1]), p.current.id, p.owed], [true, false, 'a', 1]);
  p.finish(LV[0], { falls: 0, fast: false, time: 100 }); assert.deepEqual([p.open(LV[1]), p.current.id], [true, 'b']); p.finish(LV[1], { falls: 0, fast: false, time: 100 }); assert.equal(p.done(p.current), true);
});
test('kuchsiz sherikka shu level uchun vaqtincha beriladi, xotiraga yozilmaydi', () => {
  const m = mem({ v: 1, levels: {}, ups: { hp: 1 } }), p = new Progress(m, LV), L = p.loan(LV[2]); assert.deepEqual([L.guns, L.ups, L.names.length], [3, { dmg: 1 }, 3]); const P = p.stats({}), ups = p.give(P, L); assert.deepEqual([P.owned, ups.hp, ups.dmg], [3, 1, 1]);
  assert.deepEqual([p.ups, p.guns, new Progress(m, LV).ups], [{ hp: 1 }, 1, { hp: 1 }]); const q = new Progress(mem({ levels: { a: {}, b: {}, c: {} }, ups: { dmg: 2, hp: 1 } }), LV); assert.deepEqual([q.loan(LV[1]).names, q.loan(LV[1]).guns], [[], 3], 'kuchli sherikdan hech narsa olinmaydi');
});
