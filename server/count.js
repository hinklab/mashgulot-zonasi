/**
 * O'lchov qoidalari: qaysi sonlar qabul qilinadi va kunlik daftarga qanday qo'shiladi. Kalitlarning ma'nosi src/stats.js boshida yozilgan.
 * Ro'yxatda yo'q har qanday narsa tashlab yuboriladi: daftarga ism yoki boshqa shaxsiy ma'lumot tushib qolmaydi.
 */
const KEY = /^(open|new|back|start|min|sec|fps[0-2]|(?:at|in):(?:load|fail|menu|wait|yard|range|duel|[1-9]\d?\.[1-9w]))$/, MOVE = /^(at:|fps)/, HOURS = 4 * 3600;
/** Kun raqami, Toshkent vaqti bilan */
export const dayOf = (t) => Math.floor((t + 5 * 36e5) / 864e5);

/** O'yindan kelgan matnni tekshiradi: { day, dev, k } yoki null. Telefon soati noto'g'ri bo'lsa, bugunga yoziladi */
export function read(text, now = Date.now()) {
  let m; try { m = JSON.parse(text); } catch { return null; } if (!m || typeof m.k !== 'object' || !m.k) return null;
  const today = dayOf(now), k = {}; for (const [x, n] of Object.entries(m.k).slice(0, 80)) if (KEY.test(x) && Number.isInteger(n) && (x === 'sec' ? n > 0 : n === 1 || (n === -1 && MOVE.test(x)))) k[x] = Math.min(n, HOURS);
  return Object.keys(k).length ? { day: Number.isInteger(m.day) && Math.abs(m.day - today) <= 1 ? m.day : today, dev: m.ph ? 'p' : 'c', k } : null;
}
/** Sonlarni daftarga qo'shadi. Yo'lda yo'qolgan xabar tufayli son noldan pastga tushib ketmaydi */
export function add(d, k) { for (const x in k) { const n = (d[x] || 0) + k[x]; if (n > 0) d[x] = n; else delete d[x]; } return d; }
