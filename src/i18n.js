import { WORDS } from './lang.js';

/**
 * Tillar. O'yin matni kodda o'zbekcha yoziladi va o'zi kalit bo'ladi: tr('Pauza'), tr`${n} ta robot`. Tarjimasi lang.js da turadi.
 * Til sahifa ochilganda bir marta tanlanadi, almashtirilganda sahifa qayta ochiladi: shuning uchun levellar va qurollar ro'yxati ham to'g'ri tilda bo'ladi.
 */
export const LANGS = { uz: 'O\u2018zbekcha', en: 'English', ru: 'Русский' };
/** Tor ekrandagi qisqa nomlari */
export const SHORT = { uz: 'O\u2018Z', en: 'EN', ru: 'РУ' };
const PRE = 'shoxli-ovchi:', KEY = PRE + 'lang', WEB = typeof document !== 'undefined';

/** Tilni aniqlash. q - ?lang= dagi til, saved - avval tanlangani, old - o'yin faqat o'zbekcha bo'lgan paytdan beri o'ynayotgan odam, langs - brauzer tillari, zone - vaqt mintaqasi */
export function pickLang({ q, saved, old, langs = [], zone = '' }) {
  if (Object.hasOwn(LANGS, q ?? '')) return q; if (Object.hasOwn(LANGS, saved ?? '')) return saved;
  const L = langs.map((l) => String(l).toLowerCase().split('-')[0]); if (old || L.includes('uz') || /^Asia\/(Tashkent|Samarkand)$/.test(zone)) return 'uz';
  return L.find((l) => Object.hasOwn(LANGS, l)) || (L.some((l) => ['be', 'kk', 'ky', 'tg', 'tk'].includes(l)) ? 'ru' : 'en');
}
function detect() {
  if (!WEB) return 'uz';        // testlar
  let saved = null, old = false, zone = ''; try { saved = JSON.parse(localStorage.getItem(KEY)); old = !saved && Object.keys(localStorage).some((k) => k.startsWith(PRE)); } catch { /* xotira yopiq */ }
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* eski brauzer */ }
  const l = pickLang({ q: new URLSearchParams(location.search).get('lang'), saved, old, langs: navigator.languages || [navigator.language], zone }); if (l !== saved) keep(l); return l;
}
function keep(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { return false; /* xotira yopiq: til har safar qayta aniqlanadi */ } }

export const lang = detect();
/** Son yozuvi: 1 234 va 0,5 yoki 1,234 va 0.5 */
export const LOCALE = lang === 'en' ? 'en' : 'ru', DOT = lang === 'en' ? '.' : ',';

/** Kalitda tutuq belgisining turi ahamiyatsiz */
export const norm = (s) => s.replace(/[\u2018\u2019\u02bb]/g, "'");
const table = (l) => { const i = { en: 1, ru: 2 }[l], m = new Map(); if (i) for (const w of WORDS) m.set(norm(w[0]), w[i]); return m; };
const form = (l, n, f) => { n = Math.abs(+n) || 0; if (l !== 'ru') return f[n === 1 ? 0 : 1]; const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? f[0] : a > 1 && a < 5 && (b < 12 || b > 14) ? f[1] : f[2]; };
/** {0} - qiymat, {0|robot|robots} - shu songa mos so'z (ruschada uch shakl) */
export const fill = (l, s, v) => s.replace(/\{(\d)(?:\|([^}]*))?\}/g, (_, i, f) => (f === undefined ? v[i] : form(l, v[i], f.split('|'))));
export function translator(l) {
  const T = table(l);
  return (s, ...v) => { const key = typeof s === 'string' ? s : s.reduce((a, x, i) => a + `{${i - 1}}` + x), w = T.get(norm(key)); if (w === undefined) return typeof s === 'string' ? s.replace(/\|\w+$/, '') : s.reduce((a, x, i) => a + v[i - 1] + x); return fill(l, w, v); };
}
export const tr = translator(lang);
/** Ismi yo'q yoki so'kinishli odamga server shu nomni beradi (server/names.js), ekranda u o'yinchining tilida ko'rinadi */
export const NO_NAME = 'O\u2018yinchi', named = (n) => (n === NO_NAME ? tr(NO_NAME) : n);

export function setLang(l) {
  if (l === lang) return; const u = new URL(location.href); if (keep(l)) u.searchParams.delete('lang'); else u.searchParams.set('lang', l); if (u.href !== location.href) location.replace(u.href); else location.reload();
}

/** index.html dagi matnlar */
if (WEB) {
  document.documentElement.lang = lang;
  if (lang !== 'uz') {
    const W = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (W.nextNode()) { const n = W.currentNode, s = n.data.trim(); if (s && !n.parentNode.closest('script,style')) { const w = tr(s); if (w !== s) n.data = n.data.replace(s, () => w); } }
    for (const a of ['aria-label', 'placeholder']) for (const e of document.querySelectorAll(`[${a}]`)) e.setAttribute(a, tr(e.getAttribute(a)));
  }
}
