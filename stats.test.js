// O'lchov: node --test stats.test.js. O'yindan ketgan xabarlar serverning o'z tekshiruvidan (server/count.js) o'tib, kunlik daftarga yig'iladi
import test from 'node:test';
import assert from 'node:assert/strict';
import { NOWHERE, Stats, dayOf, startStats } from './src/stats.js';
import * as server from './server/count.js';

const MIN = 60e3, DAY = 864e5, T0 = Date.UTC(2026, 11, 28, 7);        // Toshkentda dushanba, soat 12
function make(o = {}) {
  const mem = {}, book = {}, sent = [], w = { t: T0, book, sent, mem, msgs: () => sent.length };
  const store = o.store || { get: (k, d) => (k in mem ? JSON.parse(mem[k]) : d), set: (k, v) => { mem[k] = JSON.stringify(v); return true; } };
  const send = (m) => { sent.push(m); const r = server.read(JSON.stringify(m), w.t); assert.deepEqual(r?.k, m.k, 'server hamma kalitni taniydi'); server.add((book[r.day] ||= {}), r.k); return true; };
  /** Sahifa ochildi (yoki qayta yuklandi) */
  w.load = () => { w.p = 0; w.g = null; w.S = new Stats(store, send, { now: () => w.t, ...o }); w.S.show(); return w; };
  w.ready = () => { w.g = { state: 'menu', mode: undefined, hold: false, ended: false, levelNo: 0, camp: null, net: { room: null, seek: false }, meter: { all: 0 } }; w.S.look(w.p); w.S.g = w.g; w.S.look(w.p); return w; };
  /** sec soniya o'tdi, fps - shu paytdagi tezlik */
  w.run = (sec, fps = 60) => { for (let i = 0; i < sec; i++) { w.t += 1000; w.p += 1000; if (w.g) w.g.meter.all += fps; w.S.look(w.p); } return w; };
  w.level = (n, part = 1, ended = false) => { Object.assign(w.g, { state: 'play', mode: 'level', levelNo: n, camp: { part: part - 1 }, ended }); return w; };
  w.hide = () => { if (w.g?.state === 'play') w.g.state = 'paused'; const look = w.S.look; w.S.look = (t = w.p) => look.call(w.S, t); w.S.hide(); w.S.look = look; return w; };
  w.back = (ms) => { w.t += ms; w.p += ms; w.S.show(); return w; };
  w.day = (t = w.t) => book[dayOf(t)] || {}; return w;
}
const ats = (d) => Object.keys(d).filter((k) => k.startsWith('at:'));

test('kirish darhol sanaladi, qayerda chiqib ketgani esa sahifa yopilganda', () => {
  const w = make().load(); assert.deepEqual(w.day(), { open: 1, new: 1 }); w.ready().run(3); assert.equal(w.msgs(), 1);
  w.hide(); assert.deepEqual(w.day(), { open: 1, new: 1, 'in:menu': 1, 'at:menu': 1 }); w.hide(); assert.equal(w.msgs(), 2, 'o\u2018zgarish bo\u2018lmasa, xabar ketmaydi');
});
test('ochilishini kutmagan va o\u2018yin ochilmagan odam alohida', () => {
  const a = make().load().run(2).hide(); assert.deepEqual(ats(a.day()), ['at:load']); const b = make().load(); b.S.broken = true; b.run(1).hide(); assert.deepEqual(ats(b.day()), ['at:fail']);
});
test('jang, bir daqiqa, bo\u2018limlar va oxirgi joy', () => {
  const w = make().load().ready(); w.level(1).run(40); w.level(1, 2).run(30); w.hide(); const d = w.day();
  assert.deepEqual([d.start, d.min, d['in:1.1'], d['in:1.2'], d['at:1.2'], d.fps2], [1, 1, 1, 1, 1, 1]); assert.ok(d.sec >= 68 && d.sec <= 70, 'soniya: ' + d.sec); assert.equal(d['at:1.1'], undefined);
});
test('qaytib kelib davom etgan odam ikki marta sanalmaydi, joyi va tezligi ko\u2018chadi', () => {
  const w = make().load().ready(); w.level(1, 2).run(20, 60).hide(); assert.deepEqual([ats(w.day()), w.day().fps2], [['at:1.2'], 1]);
  w.back(5 * MIN); w.level(1, 3).run(60, 25); w.level(1, 3, 'win').run(1); w.g.state = 'end'; w.run(3).hide(); const d = w.day();
  assert.deepEqual(ats(d), ['at:1.w']); assert.deepEqual([d.open, d.start, d.min, d.fps1, d.fps2, d['in:1.w']], [1, 1, 1, 1, undefined, 1]);
});
test('sahifa qayta yuklansa ham o\u2018sha tashrif davom etadi', () => {
  const w = make().load().ready(); w.level(2, 1).run(30).hide(); w.t += 2 * MIN; w.load(); assert.equal(w.day().open, 1); w.run(1).hide(); assert.deepEqual(ats(w.day()), ['at:2.1']);
  w.load().ready().run(5).hide(); assert.deepEqual(ats(w.day()), ['at:2.1'], 'menyuga qaytgan odam 2-levelda to\u2018xtagan'); w.level(2, 1).run(35).hide(); assert.deepEqual([w.day().open, w.day().min, w.day().start], [1, 1, 1]);
});
test('yarim soatdan keyin yangi tashrif, lekin yangi o\u2018yinchi emas', () => {
  const w = make().load().ready(); w.level(1).run(10).hide(); w.back(31 * MIN); assert.deepEqual([w.day().open, w.day().new], [2, 1]); w.level(1).run(10).hide(); assert.deepEqual([w.day().start, w.day()['at:1.1']], [2, 2]);
});
test('ertasiga qaytgani bir marta sanaladi, indiniga qaytgani sanalmaydi', () => {
  const w = make().load().ready().hide(); w.t += DAY; w.load().ready().hide(); assert.deepEqual([w.day().open, w.day().new, w.day().back], [1, undefined, 1]);
  w.t += 60 * MIN; w.load().hide(); assert.deepEqual([w.day().open, w.day().back], [2, 1]); w.t += DAY; w.load().hide(); assert.equal(w.day().back, undefined);
  const late = make().load().hide(); late.t += 2 * DAY; late.load().hide(); assert.equal(late.day().back, undefined);
});
test('o\u2018lchovdan oldin ham o\u2018ynagan odam yangi emas', () => { const w = make({ old: true }).load().hide(); assert.equal(w.day().new, undefined); w.t += DAY; w.load().hide(); assert.deepEqual([w.day().open, w.day().back], [1, undefined]); });
test('portalda o\u2018yinchining brauzeriga hech narsa yozilmaydi', () => {
  const w = make({ store: NOWHERE, old: true }).load().ready(); w.level(1).run(20).hide(); w.back(5 * MIN).run(1).hide(); assert.deepEqual([w.day().open, w.day().start], [1, 1], 'sahifa ochiq turguncha bitta tashrif');
  w.t += DAY; w.load().hide(); assert.deepEqual([w.day().open, w.day().new, w.day().back], [1, undefined, undefined], 'kecha kirgan odamni tanib bo\u2018lmaydi');
  /** Sahifani brauzersiz ochadi. Qaytaradi: xotiraga yozilgan kalitlar, xabar ketgan manzil va xabar */
  const open = (portal) => {
    const wrote = [], sent = [], fake = { location: { search: '' }, navigator: { sendBeacon: (u, m) => !!sent.push(u, JSON.parse(m).k) }, matchMedia: () => ({ matches: true }), document: { hidden: false, addEventListener() {} }, addEventListener() {}, setInterval: () => 0 };
    const was = Object.keys(fake).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]); for (const k in fake) Object.defineProperty(globalThis, k, { value: fake[k], configurable: true });
    try { startStats({ get: (k, d) => d, set: (k) => !!wrote.push(k) }, 'wss://server.example', portal); } finally { for (const [k, d] of was) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } return [wrote, ...sent];
  };
  assert.deepEqual(open(true), [[], 'https://server.example/son', { open: 1 }]); assert.deepEqual(open(false), [['stat'], 'https://server.example/son', { open: 1, new: 1 }]);
});
test('kun yarim tunda emas, tashrif boshlangan kunga yoziladi', () => {
  const w = make(); w.t = Date.UTC(2026, 11, 28, 18, 55); const t = w.t; w.load().ready(); w.level(1).run(600).hide(); assert.notEqual(dayOf(w.t), dayOf(t)); assert.equal(w.day(t)['at:1.1'], 1); assert.deepEqual(w.day(), {});
});
test('shug\u2018ullanish jang emas, zavod, onlayn jang va kutish alohida joylar', () => {
  const go = (o) => { const w = make().load().ready(); Object.assign(w.g, o); return w.run(70).hide().day(); };
  const r = go({ state: 'play', mode: 'range' }); assert.deepEqual([ats(r), r.start, r.min, r.sec], [['at:range'], undefined, undefined, undefined]);
  assert.deepEqual(ats(go({ state: 'play', mode: 'game' })), ['at:yard']); assert.deepEqual(ats(go({ state: 'play', mode: 'duel' })), ['at:duel']); assert.deepEqual(ats(go({ net: { room: {}, seek: false } })), ['at:wait']); assert.deepEqual(ats(go({ net: { room: null, seek: true } })), ['at:wait']);
});
test('pauza, tik ushlangan telefon, yopiq oyna va uxlagan kompyuter vaqtga qo\u2018shilmaydi', () => {
  const c = make().load().ready(); c.level(1).run(10, 60).run(50, 0).run(10, 60).hide(); assert.ok(c.day().sec >= 18 && c.day().sec <= 20, 'soniya: ' + c.day().sec); assert.equal(c.day().fps2, 1);
  const w = make().load().ready(); w.level(1).run(10); w.p += 3600e3; w.run(3); w.g.state = 'paused'; w.run(100); w.g.state = 'play'; w.g.hold = true; w.run(100); w.g.hold = false; w.run(4).hide(); assert.ok(w.day().sec >= 13 && w.day().sec <= 17, 'soniya: ' + w.day().sec); assert.equal(w.day().min, undefined);
});
test('tezlik uch pog\u2018onada, besh soniyadan kam o\u2018ynaganda aytilmaydi', () => {
  for (const [fps, k] of [[20, 'fps0'], [29, 'fps0'], [30, 'fps1'], [49, 'fps1'], [50, 'fps2'], [60, 'fps2']]) { const w = make().load().ready(); w.level(1).run(12, fps).hide(); assert.equal(w.day()[k], 1, fps + ' kadr'); }
  const w = make().load().ready(); w.level(1).run(4).hide(); assert.deepEqual(Object.keys(w.day()).filter((k) => k.startsWith('fps')), []);
});
test('xotirasi yopiq yoki yozuvi buzuq qurilmada ham ishlaydi', () => {
  const w = make({ store: { get: (k, d) => d, set: () => false } }).load().ready(); w.level(1).run(10).hide(); w.back(MIN); w.level(1, 2).run(5).hide(); assert.deepEqual([w.day().open, ats(w.day())], [1, ['at:1.2']]);
  for (const bad of [5, 'x', [], { v: 7 }, { v: {} }, { v: { t: T0 } }]) { const m = make(); m.mem.stat = JSON.stringify(bad); m.load().hide(); assert.equal(m.day().open, 1, JSON.stringify(bad)); }
});
test('xabarda kun, qurilma turi va sonlardan boshqa narsa yo\u2018q', () => {
  const w = make({ phone: true }).load().ready(); w.level(3, 2).run(70).hide(); for (const m of w.sent) { assert.deepEqual(Object.keys(m), ['day', 'ph', 'k']); assert.equal(m.ph, 1); assert.ok(Object.values(m.k).every(Number.isInteger)); assert.ok(JSON.stringify(m).length < 400); }
});

test('server: begona va buzuq xabar tashlab yuboriladi', () => {
  const r = (m) => server.read(typeof m === 'string' ? m : JSON.stringify(m), T0), day = dayOf(T0);
  for (const m of ['', 'x', 'null', '5', '[]', '{}', { k: null }, { k: {} }, { k: { ism: 1 } }, { k: { open: 5 } }, { k: { open: -1 } }, { k: { open: 1.5 } }, { k: { sec: -9 } }, { k: { 'at:Ali': 1 } }, { k: { 'at:1.2 ': 1 } }, { k: { __proto__x: 1 } }, { k: { open: '1' } }]) assert.equal(r(m), null, JSON.stringify(m));
  assert.deepEqual(r({ day, ph: 1, k: { open: 1, ism: 1, 'at:1.2': -1, sec: 1e9 }, ip: 'x' }), { day, dev: 'p', k: { open: 1, 'at:1.2': -1, sec: 14400 } });
  assert.deepEqual([day - 1, day, day + 1, day - 2, day + 9, 'x', null].map((d) => r({ day: d, k: { open: 1 } }).day - day), [-1, 0, 1, 0, 0, 0, 0], 'soati noto\u2018g\u2018ri telefon bugunga yoziladi');
});
test('server: son noldan pastga tushmaydi', () => { assert.deepEqual(server.add({ open: 2, 'at:1.1': 1 }, { open: 1, 'at:1.1': -1, 'at:1.2': 1, 'at:menu': -1 }), { open: 3, 'at:1.2': 1 }); });
