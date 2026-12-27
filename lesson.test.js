// 1-level boshidagi o'rgatish: node --test lesson.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Lesson, STEPS } from './src/lesson.js';

function make() {
  const mem = {}, g = { levelNo: 1, kills: 0, enemies: [], net: { on: false }, prog: { done: () => false, total: 0, free: false }, best: 0, store: { get: (k, d) => mem[k] ?? d, set: (k, v) => (mem[k] = v) }, audio: { ready() {} }, shown: null, ui: { toastT: 0, lesson: (s, ok) => (g.shown = s && (ok ? 'ok' : s.id)) },
    player: { pos: { x: 0, z: 0 }, vel: { y: 0 }, yaw: 0, dead: false, vault: null, invuln: 0, rollT: -1, slideT: -1, reloadT: -1, mag: 30, magSize: 30, spare: 90 } };
  const L = new Lesson(g), run = (sec, f) => { for (let t = 0; t < sec && !L.over; t += 0.05) { f?.(); g.player.invuln = Math.max(0, g.player.invuln - 0.05); L.update(0.05); } }; return { g, L, P: g.player, run };
}
const calm = (o) => { o.run(2, () => (o.P.pos.z -= 0.2)); o.run(2, () => (o.P.yaw += 0.1)); o.P.vel.y = 8; o.run(0.1); o.P.vel.y = 0; o.run(1); };

test('qadamlar tartib bilan, robotlar yurish va qarash o\u2018rganilguncha kutadi', () => {
  const o = make(), { g, L, P, run } = o; run(0.2); assert.equal(g.shown, 'move'); assert.ok(L.hold); run(1.2, () => (P.pos.z -= 0.2)); assert.equal(g.shown, 'ok'); run(1); assert.equal(g.shown, 'look');
  run(1, () => (P.yaw += 0.1)); run(1); assert.equal(g.shown, 'jump'); P.vel.y = 8; run(0.1); P.vel.y = 0; assert.ok(!L.hold); run(1); assert.equal(g.shown, null);
  g.enemies = [{ dist: 30 }]; run(0.1); assert.equal(g.shown, 'fire'); run(60); assert.equal(g.shown, 'fire'); assert.ok(P.invuln > 0);
  g.kills = 1; run(2); assert.equal(P.invuln, 0); assert.equal(g.shown, null);
  g.enemies[0].dist = 4; run(0.1); assert.equal(g.shown, 'roll'); P.rollT = 0; run(0.1); P.rollT = -1; run(1); P.mag = 5; run(0.1); assert.equal(g.shown, 'reload'); P.reloadT = 0; run(1);
  assert.ok(L.over); assert.equal(g.shown, null); assert.ok(!Lesson.need(g, {}));
});
test('o\u2018zi bilib qilgan harakat so\u2018ralmaydi', () => { const o = make(); o.P.rollT = 0; o.run(0.1); o.P.rollT = -1; calm(o); o.g.kills = 1; o.run(1); o.g.enemies = [{ dist: 3 }]; o.run(1); assert.equal(o.g.shown, null); });
test('hech narsa qilmagan odam ham abadiy kutib qolmaydi', () => { const o = make(); o.run(40); assert.ok(!o.L.hold); });
test('faqat yakka o\u2018yinda va 1-levelni o\u2018tmaganlarga', () => {
  const { g } = make(); assert.ok(Lesson.need(g, {})); assert.ok(!Lesson.need({ ...g, levelNo: 2 }, {})); assert.ok(!Lesson.need({ ...g, net: { on: true } }, {})); assert.ok(!Lesson.need({ ...g, prog: { done: () => true } }, {}));
});
test('faqat yangi o\u2018yinchi levellar oynasisiz to\u2018g\u2018ri jangga tushadi', () => {
  const { g } = make(); assert.ok(Lesson.fresh(g)); const no = (o) => assert.ok(!Lesson.fresh({ ...g, ...o }), JSON.stringify(o));
  no({ prog: { total: 1 } }); no({ prog: { total: 0, free: true } }); no({ best: 500 }); no({ store: { get: (k, d) => (k === 'lesson' ? true : d) } });
});
test('xotira yopiq bo\u2018lsa ham bir sahifada ikki marta o\u2018rgatilmaydi', () => {
  const { g } = make(); g.store = { get: (k, d) => d, set: () => false }; assert.ok(Lesson.need(g, {}) && Lesson.fresh(g)); new Lesson(g).finish(); assert.ok(!Lesson.need(g, {}) && !Lesson.fresh(g));
});
test('har qadamda matn va tugma bor', () => { for (const s of STEPS) assert.ok(s.text && s.keys.length && (s.btn || s.touch), s.id); });
