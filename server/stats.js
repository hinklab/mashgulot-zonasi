import { DurableObject } from 'cloudflare:workers';
import { add, dayOf, read } from './count.js';
import PAGE from './stats.html';

/** LIMIT - bir kunda yoziladigan xabarlar: bepul tarifdagi kunlik 100 ming yozish onlayn o'yinga ham kerak, o'lchov uni yeb qo'ymasin */
const LIMIT = 40e3, YEAR = 366, SAFE = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' };
const say = (status, text = null) => new Response(text, { status, headers: { ...SAFE, 'content-type': 'text/plain; charset=utf-8' } });
const hash = (s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));

/** O'lchov daftari: har kunga bitta yozuv { n - xabarlar soni, p - telefonlardan, c - kompyuterlardan }. Xabar kimdan kelgani yozilmaydi */
export class Stats extends DurableObject {
  async add(day, dev, k) { const id = 'd' + day, d = (await this.ctx.storage.get(id)) || { n: 0, p: {}, c: {} }; if (d.n >= LIMIT) return; d.n++; add(d[dev], k); await this.ctx.storage.put(id, d); }
  async days(from) { const L = await this.ctx.storage.list({ start: 'd' + from }); return Object.fromEntries([...L].map(([id, d]) => [id.slice(1), { p: d.p, c: d.c }])); }
}

/** /son - o'yindan kelgan sonlar; /natija - o'yin egasining sahifasi; /natija/son - sahifaga sonlar, faqat STATS_KEY kaliti bilan */
export async function stats(req, env, path) {
  const book = env.STATS.get(env.STATS.idFromName('all'));
  if (path === '/son') {
    const from = req.headers.get('Origin') || ''; if (req.method !== 'POST' || !env.ORIGINS.split(',').includes(from)) return say(403, 'Ruxsat yo\u2018q');
    if (from.startsWith('http://localhost') && new URL(req.url).hostname !== 'localhost') return say(204);        // kompyuterdagi sinovlar joylangan server sonlarini buzmasin
    if (+req.headers.get('Content-Length') > 4096) return say(413); const m = read(await req.text()); if (m) await book.add(m.day, m.dev, m.k); return say(204);
  }
  if (path === '/natija') return new Response(PAGE, { headers: { ...SAFE, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'" } });
  if (!env.STATS_KEY) return say(503, 'Serverga kalit qo\u2018yilmagan');
  const [a, b] = await Promise.all([hash(req.headers.get('Authorization') || ''), hash('Bearer ' + encodeURIComponent(env.STATS_KEY.trim()))]); if (!crypto.subtle.timingSafeEqual(a, b)) return say(403, 'Kalit to\u2018g\u2018ri kelmadi');
  const today = dayOf(Date.now()); return Response.json({ today, days: await book.days(today - YEAR) }, { headers: SAFE });
}
