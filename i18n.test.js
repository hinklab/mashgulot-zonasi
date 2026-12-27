// Tarjimalar: node --test i18n.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseAst } from 'vite';
import { WORDS } from './src/lang.js';
import { LANGS, norm, pickLang, translator } from './src/i18n.js';

const KEYS = new Set(WORDS.map((w) => norm(w[0]))), HTML = readFileSync('index.html', 'utf8');
/** Koddagi hamma tr('...') va tr`...` kalitlari; bare - tr() siz qolgan, lekin lug'atda bor matnlar */
function scan() {
  const used = new Set(), bare = [];
  for (const n of readdirSync('src').filter((x) => x.endsWith('.js') && !['i18n.js', 'lang.js', 'kit.js', 'tunnel.js', 'yard.js'].includes(x))) {
    const src = readFileSync('src/' + n, 'utf8'), key = (q) => q.quasis.reduce((a, x, i) => a + (i ? `{${i - 1}}` : '') + x.value.cooked, '');
    const walk = (x) => {
      if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(walk); return; } if (x.type === 'ImportDeclaration') return;
      if (x.type === 'TaggedTemplateExpression' && x.tag.name === 'tr') { used.add(norm(key(x.quasi))); walk(x.quasi.expressions); return; }
      if (x.type === 'CallExpression' && x.callee.name === 'tr' && x.arguments[0].type === 'Literal') { used.add(norm(x.arguments[0].value)); return; }
      const k = x.type === 'Literal' && typeof x.value === 'string' ? x.value : x.type === 'TemplateLiteral' ? key(x) : null; if (k && (KEYS.has(norm(k)) || /\u2018/.test(k))) bare.push(`${n}: ${k}`);
      for (const p in x) if (p !== 'type') walk(x[p]);
    }; walk(parseAst(src));
  }
  return { used, bare };
}

test('koddagi hamma matn tarjima qilingan', () => {
  const { used, bare } = scan(); assert.ok(used.size > 200); assert.deepEqual([...used].filter((k) => !KEYS.has(k)), []);
  assert.deepEqual(bare.filter((x) => !/Mashg\u2018ulot Zonasi$/.test(x)), [], 'tr() siz qolgan matn');
});
test('index.html dagi hamma matn tarjima qilingan', () => {
  const body = HTML.slice(HTML.indexOf('<body')).replace(/<script[\s\S]*?<\/script>/g, ''), L = [...body.replace(/<[^>]*>/g, '\n').split('\n'), ...[...body.matchAll(/(?:aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1])];
  const same = /^(W|A|S|D|C|X|Q|R|P|Shift|Space|Ctrl|Esc|Zonasi|Mash.*|\dx\d|[\d:\u2013]+)$/;
  assert.deepEqual(L.map((s) => s.trim()).filter((s) => s && !same.test(s) && !KEYS.has(norm(s))), []);
});
test('lug\u2018at butun: takror yo\u2018q, qiymatlar joyida, shakllar soni to\u2018g\u2018ri', () => {
  assert.equal(KEYS.size, WORDS.length);
  const vals = (s) => [...new Set([...s.matchAll(/\{(\d)/g)].map((m) => m[1]))].sort().join();
  for (const w of WORDS) {
    assert.equal(w.length, 3, w[0]); for (const s of w) assert.ok(s && typeof s === 'string', w[0]);
    assert.equal(vals(w[1]), vals(w[0]), w[1]); assert.equal(vals(w[2]), vals(w[0]), w[2]);
    for (const [i, n] of [[1, 2], [2, 3]]) for (const m of w[i].matchAll(/\{\d\|([^}]*)\}/g)) assert.equal(m[1].split('|').length, n, w[i]);
    assert.ok(!/[\u0400-\u04ff]/.test(w[1]), 'inglizchada kirill harfi: ' + w[1]);
  }
});
test('son shakllari', () => {
  const en = translator('en'), ru = translator('ru'), uz = translator('uz'), f = (t, n) => t`${n} ta robot`;
  assert.deepEqual([1, 2].map((n) => f(en, n)), ['1 robot', '2 robots']); assert.equal(f(uz, 5), '5 ta robot');
  assert.deepEqual([1, 3, 5, 11, 12, 21, 24, 111].map((n) => f(ru, n)), ['1 робот', '3 робота', '5 роботов', '11 роботов', '12 роботов', '21 робот', '24 робота', '111 роботов']);
  assert.deepEqual([uz, en, ru].map((t) => t('Kirish|level')), ['Kirish', 'Entrance', 'Вход']); assert.equal(en('Kirish'), 'Join');
  assert.equal(en('Yo\u2018q bunday matn'), 'Yo\u2018q bunday matn'); assert.equal(en`${'$&{1}'} chiqdi`, '$&{1} left');
});
test('tilni aniqlash', () => {
  const p = (o) => pickLang(o); assert.deepEqual(Object.keys(LANGS), ['uz', 'en', 'ru']);
  assert.equal(p({ q: 'ru', saved: 'en', langs: ['uz'] }), 'ru'); assert.equal(p({ q: 'xx', saved: 'en', langs: ['uz'] }), 'en'); assert.equal(p({ q: 'toString', langs: ['de'] }), 'en');
  assert.equal(p({ old: true, langs: ['ru-RU'] }), 'uz'); assert.equal(p({ langs: ['ru-RU'], zone: 'Asia/Tashkent' }), 'uz'); assert.equal(p({ langs: ['en-US', 'uz-UZ'] }), 'uz');
  assert.equal(p({ langs: ['ru-RU', 'en'] }), 'ru'); assert.equal(p({ langs: ['de-DE', 'en'] }), 'en'); assert.equal(p({ langs: ['kk-KZ'] }), 'ru'); assert.equal(p({ langs: ['tr'] }), 'en');
});
