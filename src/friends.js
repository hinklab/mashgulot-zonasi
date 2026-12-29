import { tr, named, NO_NAME } from './i18n.js';
import { SERVER } from './net.js';
import { levelTitle } from './levels.js';
import { share, sharing } from './portal.js';

const $ = (id) => document.getElementById(id), el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
/** Sinovda bitta brauzerda bir nechta odam bo'lishi uchun: ?p=1, ?p=2 */
const KEY = 'shoxli-ovchi:me' + ((import.meta.env.DEV && new URLSearchParams(location.search).get('p')) || '');
const mem = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* xotira yopiq: kod shu oyna yopilguncha ishlaydi */ } } };
const spaced = (c) => c.slice(0, 4) + ' ' + c.slice(4), digits = (n) => String(1 + Math.floor(Math.random() * 9)) + Array.from(crypto.getRandomValues(new Uint8Array(n - 1)), (x) => x % 10).join(''), hex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
const ST = [tr('Onlayn'), tr('Xonada'), tr('O\u2018yinda')], TEXT = { none: tr('Bunday kod topilmadi. Raqamlarni tekshiring.'), self: tr('Bu o\u2018zingizning kodingiz.'), have: tr('Bu odam allaqachon do\u2018stingiz.'), many: tr('Ro\u2018yxat to\u2018lgan: 40 ta do\u2018st sig\u2018adi.'), full: tr('Bu odamda javobsiz so\u2018rovlar juda ko\u2018p. Keyinroq urinib ko\u2018ring.'), slow: tr('Juda ko\u2018p so\u2018rov yubordingiz. Bir daqiqa kuting.'), gone: tr('So\u2018rov bekor qilingan.'), off: tr('Do\u2018stingiz hozir onlayn emas.') };
const HOLD = 90e3, AGAIN = 15e3;        // taklif qancha turadi, qayta chaqirish oralig'i

/**
 * Do'stlar. Hisob yo'q: bu qurilma o'ziga 8 xonali kod va maxfiy kalit oladi, ikkalasi brauzer xotirasida turadi.
 * Do'stlar oynasi birinchi marta ochilgunicha serverga ulanmaydi; keyin o'yin ochiq turganda ulanib turadi, shunda do'stlar onlayn ekanini ko'radi va taklif yetib keladi.
 */
export class Friends {
  constructor(g) {
    this.g = g; this.id = mem.get(); this.list = null; this.ws = null; this.wait = 0; this.sent = new Map(); this.inv = null; this.st = 0; this.up = false; this.lost = false;
    if (!SERVER) return; if (this.id) this.connect(); setInterval(() => this.#tick(), 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) { this.wait = 0; this.#tick(); } });
    const on = (id, f) => { $(id).onclick = f; }; on('frLink', () => this.#share()); on('invYes', () => this.#join()); on('invNo', () => { const i = this.inv; this.#invite(null); if (i) this.#send({ c: 'late', to: i.to }); });
    $('frForm').onsubmit = (e) => { e.preventDefault(); const c = $('frCode').value.replace(/\D/g, ''); if (c.length !== 8) { this.say(tr('Kod 8 ta raqamdan iborat.'), true); $('frCode').setAttribute('aria-invalid', 'true'); $('frCode').focus(); return; } if (!this.up) { this.say(tr('Serverga hali ulanmadi. Biroz kuting.'), true); return; } $('frCode').removeAttribute('aria-invalid'); this.say(tr('So\u2018rov yuborilmoqda\u2026')); this.asked = c; this.#send({ c: 'add', to: c }); };
    $('frCode').oninput = () => { $('frCode').removeAttribute('aria-invalid'); this.say(''); }; $('frName').onchange = () => this.name($('frName').value);
  }
  /** Hozir chaqirsa bo'ladigan do'stlar */
  get online() { return this.list?.f.filter((x) => x.on) || []; }
  #status() { const n = this.g.net; return n.on || this.g.state === 'play' || this.g.state === 'paused' || this.g.state === 'upgrade' ? 2 : n.room ? 1 : 0; }
  #send(m) { if (this.up && this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  name(n) { this.g.setName(n.trim() || tr('O\u2018yinchi')); $('frName').value = this.g.name; this.#send({ c: 'name', n: this.g.name }); }

  // ---------- ulanish ----------
  connect() {
    if (!SERVER || this.ws) return; if (!this.id) { this.id = { c: digits(8), k: hex(), neu: 1 }; }        // server tasdiqlagandan keyin saqlanadi
    let ws; try { ws = this.ws = new WebSocket(`${SERVER}/me/${this.id.c}`); } catch { this.ws = null; this.#later(); return; }
    this.seen = performance.now(); this.pingAt = 0; ws.onopen = () => { this.st = this.#status(); ws.send(JSON.stringify({ c: 'hi', key: this.id.k, n: this.g.name || tr('O\u2018yinchi'), st: this.st, neu: this.id.neu })); };
    ws.onmessage = ({ data: s }) => { if (this.ws !== ws) return; this.seen = performance.now(); if (s !== 'q') this.#take(JSON.parse(s)); };
    ws.onclose = (e) => { if (this.ws !== ws) return; this.ws = null; this.up = false; if (e.code === 4001) { this.off = true; return; } this.#later(); };
  }
  #later() { this.tries = Math.min((this.tries || 0) + 1, 6); this.wait = performance.now() + 1500 * 2 ** this.tries * (0.7 + Math.random() * 0.6); if (this.tries > 1) { this.lost = true; this.render(); } }
  #tick() {
    const now = performance.now(), w = this.ws; if (this.inv && now > this.inv.end) this.#invite(null); if (!this.id || this.off) return; if (!w) { if (now > this.wait && navigator.onLine !== false) this.connect(); return; }
    if (w.readyState === 0 && now - this.seen > 12000) { w.onclose({}); w.close(); return; } if (!this.up) return; if (this.pingAt > this.seen) { if (now - this.pingAt > 6000) { w.onclose({}); w.close(); } return; } if (now - Math.max(this.pingAt, this.seen) > 25000) { this.pingAt = now; w.send('p'); }
    const s = this.#status(); if (s !== this.st) { if (s !== this.stN) { this.stN = s; this.stT = now; } else if (now - this.stT > 1500) { this.st = s; this.#send({ c: 'st', v: s }); } } else this.stN = s;
  }
  #take(m) {
    const f = this.list?.f.find((x) => x.c === m.to), anon = m.n === NO_NAME; for (const x of [m, ...(m.f || []), ...(m.in || [])]) if (x.n) x.n = named(x.n); if (m.pal) m.pal = named(m.pal);
    switch (m.c) {
      case 'name': { const no = anon && this.g.name !== NO_NAME; this.say(no ? tr('Bu ism mos kelmadi, boshqalar sizni \u201cO\u2018yinchi\u201d deb ko\u2018radi.') : '', no); break; }
      case 'list': if (!this.up) { this.up = true; this.lost = false; this.tries = 0; if (this.id.neu) { delete this.id.neu; mem.set(this.id); navigator.storage?.persist?.().catch?.(() => {}); } } this.list = m; this.#sort(); this.render(); break;
      case 'f': if (f) { f.on = m.on; f.st = m.st; f.n = m.n; this.#sort(); this.render(); } break;
      case 'ask': this.g.audio.ring(); this.#note(tr`${m.n} do\u2018st bo\u2018lmoqchi`, tr('Javobni \u201cDo\u2018stlar\u201d oynasida berasiz')); this.#send({ c: 'list' }); break;
      case 'pal': this.g.audio.ring(); this.#note(tr`${m.n} endi do\u2018stingiz`); if (this.shown) this.say(tr`${m.n} endi do\u2018stingiz.`); this.#send({ c: 'list' }); break;
      case 'gone': this.#send({ c: 'list' }); break;
      case 'ok': if (this.asked === m.to) { this.asked = ''; $('frCode').value = ''; this.say(m.pal ? tr`${m.pal} endi do\u2018stingiz.` : tr('So\u2018rov yuborildi. Do\u2018stingiz qabul qilishi kerak.')); } break;
      case 'inv': this.#invite(m); break;
      case 'sent': break;
      case 'late': this.sent.delete(m.to); this.#tell(tr`${m.n} hozir kela olmaydi.`); this.render(); break;
      case 'err':
        if (m.e === 'key') { this.ws.onclose = null; this.ws = null; this.id = null; this.connect(); return; }        // kod band yoki kalit to'g'ri kelmadi: yangi kod oladi
        if (m.e === 'off' || (m.e === 'none' && this.sent.has(m.to))) { this.sent.delete(m.to); this.#tell(TEXT.off, true); this.#send({ c: 'list' }); } else { this.asked = ''; this.say(TEXT[m.e] || tr('Bajarilmadi. Yana urinib ko\u2018ring.'), true); if (m.e === 'none') $('frCode').setAttribute('aria-invalid', 'true'); }
    }
  }
  #sort() { this.list.f.sort((a, b) => b.on - a.on || a.n.localeCompare(b.n)); }

  // ---------- taklif ----------
  /** Do'stni chaqirish. Xona bo'lmasa, avval xona ochiladi */
  async call(c) {
    const g = this.g, N = g.net; if (!N.room) { const e = await g.scr.host(); if (e || !N.room) return; } if (N.quick || !this.up) { if (!this.up) this.#tell(tr('Serverga ulanib bo\u2018lmadi. Internetni tekshiring.'), true); return; }
    this.sent.set(c, { t: performance.now(), room: N.code }); this.#send({ c: 'inv', to: c, room: N.code, mode: N.room.mode, lv: N.room.lv }); setTimeout(() => this.render(), AGAIN + 50); this.render(); const f = this.list?.f.find((x) => x.c === c); if (f) g.scr.lobby(tr`${f.n} chaqirildi. Javobi kutilmoqda.`);
  }
  #invite(m) {
    this.inv = m; if (m) m.end = performance.now() + HOLD; $('inv').hidden = !m; if (!m) return; $('invT').textContent = tr`${m.n} sizni o\u2018yinga chaqirmoqda`; $('invS').textContent = m.mode === 'duel' ? tr('Raqiblarga qarshi jang') : levelTitle(m.lv) || tr('Robotlarga qarshi, birga');
    this.g.audio.ring(); this.#note(tr`${m.n} o\u2018yinga chaqirmoqda`, tr('Qabul qilish uchun pauzani bosing'));
  }
  #join() {
    const g = this.g, m = this.inv; if (!m) return; const go = () => { this.#invite(null); g.toMenu(); g.scr.enter(m.room); };
    if (this.#status() === 2) g.scr.confirm(tr`${m.n}ning xonasiga o\u2018tasizmi?`, tr('O\u2018tish'), go, g.net.on ? tr('Hozirgi jangdan chiqasiz.') : undefined); else go();
  }
  /** O'yin paytida bildirishnoma. Jangda ko'z oldini to'smaydi, chetda yoziladi */
  #note(a, b) { const g = this.g; if (g.state !== 'play') return; if (g.net.on) g.ui.feed(a); else g.ui.toast(a, b); }

  // ---------- oyna ----------
  /** ok - do'st havolasi bilan kelgan bo'lsa, uning kodi */
  open(code = '') { this.shown = true; if (this.off && !this.lost) this.off = false; this.connect(); if (this.up) this.#send({ c: 'list' }); $('frName').value = this.g.name; if (code) $('frCode').value = code; this.say(code ? tr('Do\u2018stingiz kodi tayyor. \u201cQo\u2018shish\u201dni bosing.') : ''); this.render(); }
  say(t, bad) { $('frMsg').textContent = t; $('frMsg').className = bad ? 'bad' : ''; }
  #tell(t, bad) { if (this.g.net.room && this.g.scr.name === 'coop') this.g.scr.lobby(t); else this.say(t, bad); }
  async #share() {
    if (!this.up) return; const c = this.id.c; await share(this.g, { hash: 'dost=' + c, code: spaced(c), text: tr`Meni do\u2018st qilib qo\u2018shing. Kodim: ${spaced(c)}` }, (t, bad) => this.say(t, bad));
  }
  #button(txt, label, f, cls) { const b = el('button', cls, txt); b.type = 'button'; b.setAttribute('aria-label', label); b.onclick = f; return b; }
  /** "Chaqirish" tugmasi: bosilgach 15 soniya kutadi */
  #callB(f) { const s = this.sent.get(f.c), w = !!s && !!this.g.net.room && s.room === this.g.net.code && performance.now() - s.t < AGAIN, b = this.#button(w ? tr('Chaqirildi') : tr('Chaqirish'), tr`${f.n}ni o\u2018yinga chaqirish`, () => this.call(f.c), 'call'); b.disabled = w; return b; }
  render() {
    const L = this.list, box = $('frList'), act = document.activeElement, key = box.contains(act) || $('coPals').contains(act) ? act.getAttribute('aria-label') : '', n = L?.in.length || 0; $('palN').textContent = n || ''; $('palN').hidden = !n; $('palsB').setAttribute('aria-label', n ? tr`Do\u2018stlar, ${n} ta yangi so\u2018rov` : tr('Do\u2018stlar'));
    $('frNum').textContent = this.up ? spaced(this.id.c) : '\u2013'; $('frLink').disabled = !this.up; $('frLink').textContent = sharing(this.g) ? tr('Yuborish') : tr('Nusxalash'); $('frWait').hidden = this.up && !!L; $('frWait').textContent = this.lost ? tr('Serverga ulanib bo\u2018lmadi. Internetni tekshiring, o\u2018yin o\u2018zi qayta urinadi.') : tr('Ulanmoqda\u2026');
    const row = (cls, name, st, ...b) => { const li = el('li', cls), t = el('div'); t.append(el('b', '', name), el('span', '', st)); li.append(t, ...b); return li; }, X = [];
    if (L && this.up) {
      for (const x of L.in) X.push(row('ask', x.n, tr('do\u2018st bo\u2018lmoqchi'), this.#button(tr('Qabul'), tr`${x.n} so\u2018rovini qabul qilish`, () => this.#send({ c: 'yes', to: x.c }), 'call'), this.#button(tr('Rad'), tr`${x.n} so\u2018rovini rad etish`, () => this.#send({ c: 'no', to: x.c }))));
      for (const x of L.f) { const del = this.#button('\u00d7', tr`${x.n}ni do\u2018stlikdan chiqarish`, () => this.g.scr.confirm(tr`${x.n} do\u2018stlikdan chiqarilsinmi?`, tr('Chiqarish'), () => { this.#send({ c: 'del', to: x.c }); this.g.scr.friends(); }, tr('U ham sizni ro\u2018yxatida ko\u2018rmaydi. Keyin qayta qo\u2018shish mumkin.')), 'x'); X.push(row(x.on ? 'on' : '', x.n, x.on ? ST[x.st] : tr('Onlayn emas'), ...(x.on ? [this.#callB(x)] : []), del)); }
      for (const c of L.out) X.push(row('out', spaced(c), tr('javob kutilmoqda'), this.#button('\u00d7', tr`${spaced(c)} ga so\u2018rovni bekor qilish`, () => this.#send({ c: 'del', to: c }), 'x')));
      if (!X.length) X.push(el('li', 'none', tr('Hali do\u2018stingiz yo\u2018q. Kodingizni yuboring yoki do\u2018stingiz kodini yozing.')));
    }
    box.replaceChildren(...X); const r = this.g.net.room, O = r && !r.started && !this.g.net.quick && this.up ? this.online.filter((x) => !(x.st === 1 && r.list.some((y) => y.s !== r.you && y.n === x.n))) : []; $('coPals').hidden = !O.length; $('coPalL').replaceChildren(...O.map((x) => row('on', x.n, ST[x.st], this.#callB(x))));
    if (key) [...document.querySelectorAll('#frList button, #coPalL button')].find((b) => b.getAttribute('aria-label') === key)?.focus({ preventScroll: true });
  }
}
