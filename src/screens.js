import { COLORS } from './mate.js';
const $ = (id) => document.getElementById(id);
const num = (n) => Math.round(n).toLocaleString('ru');
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const ICONS = {
  chain: 'M13 2.5L5 13.5h5.5L9.5 21.5L19 9.5h-6z',
  leech: 'M12 20.5C5 15.5 3 12 3 8.7A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.7c0 3.3-2 6.8-9 11.8zM12 10v5M9.5 12.5h5',
  spear: 'M4.5 19.5L17 7M13.5 4.5l6-.500-.500 6zM4 14v6h6',
  roll: 'M4 12a8 8 0 1 1 3 6.2M4 7v5h5M12 9v3l2 1.5',
  crit: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4',
  boom: 'M12 2.5l2.2 5.3L19.5 5l-1.7 5.3L22 13l-5 1.2l.800 5.3l-4.6-2.8L9.5 21l-.700-5l-6-.500L7 12L3.5 7.5l5.7.800z',
  dmg: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 6.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11zM12 11.5v1',
  hp: 'M12 3l7.5 3v5.5c0 4.6-3.1 7.9-7.5 9.5c-4.4-1.6-7.5-4.9-7.5-9.5V6zM12 8.5v6M9 11.5h6',
  reload: 'M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 3.5v4h-4M12 8v4.2l2.8 1.8',
};
const NEXT = { 2: 'otuvchi robotlar qo\u2018shiladi', 3: 'dronlar qo\u2018shiladi', 4: 'dushmanlar yanada ko\u2018p', 5: 'oxirgi jang, boss keladi' };
const SCREENS = ['menu', 'coop', 'settings', 'confirm', 'paused', 'upgrade', 'end'];
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

/** Jangdan tashqari ekranlar: menyu, sozlamalar, pauza, tasdiqlash, kuchaytirish, natija */
export class Screens {
  constructor(g) {
    this.g = g; this.name = ''; this.safeT = 0; this.back = null;
    const on = (id, f) => { $(id).onclick = f; };
    on('play', () => { g.gyro.ask(); g.start(); }); on('resume', () => { g.gyro.ask(); g.resume(); }); on('train', () => { g.gyro.ask(); g.start('range'); }); on('again', () => (g.net.room ? g.toLobby() : g.start())); on('tomenu', () => g.toMenu());
    on('mset', () => this.settings()); on('pset', () => this.settings()); on('sback', () => this.close()); on('cno', () => this.close());
    on('restart', () => (g.range ? g.start('range') : this.confirm('Qaytadan boshlaysizmi?', 'Qaytadan boshlash', () => g.start()))); on('quit', () => (g.range ? g.toMenu() : g.net.on ? this.confirm('Xonadan chiqasizmi?', 'Chiqish', () => g.toMenu(), 'Sheriklaringiz jangni sizsiz davom ettiradi.') : this.confirm('Bosh menyuga chiqasizmi?', 'Jangni tark etish', () => g.toMenu())));
    on('sreset', () => { g.resetSettings(); this.#sync(); }); on('full', () => { const out = !!document.fullscreenElement; g.setSetting('full', !out); if (out) document.exitFullscreen(); else g.full(); });
    $('full').hidden = !document.fullscreenEnabled; $('addHome').hidden = document.fullscreenEnabled || navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches; document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'To\u2018liq ekrandan chiqish' : 'To\u2018liq ekran'; });
    document.querySelectorAll('[data-set]').forEach((i) => {
      const k = i.dataset.set; i.addEventListener('input', () => { g.setSetting(k, i.type === 'checkbox' ? i.checked : i.type === 'radio' ? i.value : +i.value); if (k === 'gyro') g.gyro.ask(); this.#sync(); });
      if (k === 'vol') i.addEventListener('change', () => { g.audio.init(); g.audio.ui(); });      // yangi balandlikni eshittirish
    });
    // Sheriklar rejimi
    $('coopB').hidden = !g.net.ready; on('coopB', () => this.coop()); on('coBack', () => { g.net.cancel(); g.net.leave(); this.show('menu', $('coopB')); }); on('coStart', () => g.net.start()); on('coLink', () => this.#share());
    on('coNew', () => this.#enter((n) => g.net.create(n))); $('coForm').onsubmit = (e) => { e.preventDefault(); const c = $('coCode').value.replace(/\D/g, ''); if (c.length !== 5) { this.#say('Kod 5 ta raqamdan iborat.', true); $('coCode').setAttribute('aria-invalid', 'true'); $('coCode').focus(); return; } this.#enter((n) => g.net.join(c, n)); };
    $('coCode').oninput = () => { $('coCode').removeAttribute('aria-invalid'); this.#say(''); };
    // Otib yoki tugma bosib turgan paytda ochilgan ekranda tasodifiy tanlov bo'lmasin
    document.addEventListener('click', (e) => { if (e.isTrusted && this.#guarded()) { e.stopImmediatePropagation(); e.preventDefault(); return; } if (e.target.closest?.('button')) g.audio.ui(); }, true);
    for (const id of ['keys', 'keysT']) { const c = $(id).cloneNode(true); c.removeAttribute('id'); $('pkeys').append(c); } g.gyro.onChange = () => this.#sync(); this.#sync();
  }
  #guarded() { return (this.name === 'upgrade' || this.name === 'end') && performance.now() < this.safeT; }
  #sync() {
    const s = this.g.settings; document.querySelectorAll('[data-set]').forEach((i) => { const v = s[i.dataset.set]; if (i.type === 'checkbox') i.checked = v; else if (i.type === 'radio') i.checked = v === i.value; else { i.value = v; i.style.setProperty('--p', ((v - i.min) / (i.max - i.min)) * 100 + '%'); } });
    $('quS').textContent = { low: 'Eng tez: aniqlik past, soya va effektlar kam', mid: 'Tezlik va ko\u2018rinish muvozanati', high: 'Eng tiniq tasvir, kuchli qurilma uchun' }[s.quality] || 'O\u2018yin sekinlashsa, tasvir aniqligi o\u2018zi pasayadi';
    const y = this.g.gyro.state; $('oGy').textContent = s.gsens.toFixed(1).replace('.', ',') + '\u00d7'; $('sGy').disabled = s.gyro === 'off'; $('gyF').classList.toggle('off', s.gyro === 'off');
    $('gyS').textContent = s.gyro === 'off' ? 'Kamera faqat barmoq bilan buriladi' : y === 'none' ? 'Bu qurilmada giroskop topilmadi' : y === 'denied' ? 'Ruxsat berilmadi. Sahifani yangilab, qayta yoqing' : s.gyro === 'aim' ? 'Nishon tugmasi yoqilganda telefonni burib mo\u2018ljalga olasiz' : 'Telefonni bursangiz, kamera ham buriladi';
    $('oSens').textContent = s.sens.toFixed(2).replace('.', ',') + '\u00d7'; $('oVol').textContent = s.vol ? Math.round(s.vol * 100) + '%' : 'O\u2018chiq';
  }
  show(name, focus) {
    this.name = document.body.dataset.screen = name; for (const s of SCREENS) $(s).hidden = s !== name; if (name === 'play') { document.activeElement?.blur?.(); return; }
    if (name === 'upgrade' || name === 'end') this.safeT = performance.now() + 600;
    const s = $(name); s.scrollTop = 0; (focus || s.querySelector('[data-first]') || s.querySelector('button'))?.focus({ preventScroll: true });
    if (name === 'menu') this.#best(); if (name === 'paused') { const n = this.g.net.on; $('pT').textContent = n ? 'Menyu' : 'Pauza'; $('pNet').hidden = !n; $('quit').textContent = n ? 'Xonadan chiqish' : 'Bosh menyu'; this.#run(); }
  }
  /** Ustiga ochiladigan ekran; yopilganda fokus uni ochgan tugmaga qaytadi */
  #over(name) { this.back = { name: this.name, focus: document.activeElement }; this.show(name); }
  close() { const b = this.back; if (b) { this.back = null; this.show(b.name, b.focus); } }
  settings() { this.#over('settings'); }
  // ---------- sheriklar xonasi ----------
  /** Havola orqali kelgan bo'lsa, kod tayyor turadi */
  invited() { const m = /^#xona=(\d{5})$/.exec(location.hash); if (!m || !this.g.net.ready) return; $('coCode').value = m[1]; this.coop(); if ($('coName').value) $('coJoin').focus(); else $('coName').focus(); }
  coop(text = '') { const n = $('coName'); if (!n.value) n.value = this.g.name; this.lobby(); this.show('coop'); this.#say(text, !!text); }
  async #enter(f) {
    const n = $('coName').value.trim() || 'O\u2018yinchi', B = [$('coNew'), $('coJoin')]; this.g.setName(n); this.g.audio.init(); B.forEach((b) => (b.disabled = true)); this.#say('Ulanmoqda\u2026');
    const e = await f(n); B.forEach((b) => (b.disabled = false)); if (this.name !== 'coop') return; this.#say(e, !!e); if (!e) this.lobby();
  }
  #say(t, bad) { $('coMsg').textContent = t; $('coMsg').className = bad ? 'bad' : ''; }
  async #share() {
    const r = this.g.net.room; if (!r) return; const url = `${location.origin}${location.pathname}#xona=${r.code}`;
    try { if (this.g.touch.on && navigator.share) await navigator.share({ title: 'Mashg\u2018ulot Zonasi', text: `Xonamga kiring. Kod: ${r.code}`, url }); else { await navigator.clipboard.writeText(url); this.#say('Havola nusxalandi. Uni do\u2018stingizga yuboring.'); } } catch (e) { if (e?.name !== 'AbortError') this.#say(`Nusxalab bo\u2018lmadi. Kodni ayting: ${r.code}`, true); }
  }
  /** Xona holati o'zgardi */
  lobby(text) {
    const r = this.g.net.room, was = !$('coRoom').hidden; $('coForm').hidden = !!r; $('coRoom').hidden = !r; $('coBack').textContent = r ? 'Xonadan chiqish' : 'Orqaga'; if (!r) return; const lead = r.host === r.you, n = r.list.length;
    $('coNum').textContent = r.code; $('coLink').textContent = this.g.touch.on && navigator.share ? 'Havolani yuborish' : 'Havolani nusxalash';
    $('coList').replaceChildren(...r.list.map((x) => { const li = el('li', '', x.n); li.style.setProperty('--c', COLORS[x.s]); const t = [x.s === r.you ? 'siz' : '', x.s === r.host ? 'xona egasi' : ''].filter(Boolean).join(', '); if (t) li.append(el('span', '', t)); return li; }));
    $('coStart').hidden = !lead; $('coStart').disabled = n < 2 || r.started; this.#say(text ?? (r.started ? 'Jang tugashi kutilmoqda.' : lead ? (n < 2 ? 'Do\u2018stingiz kirishini kuting. Unga kod yoki havolani yuboring.' : '') : 'Xona egasi boshlashini kuting.'));
    if (this.name === 'coop' && (!was || !$('coop').contains(document.activeElement))) (lead && n > 1 ? $('coStart') : $('coLink')).focus({ preventScroll: true });
  }
  confirm(title, yes, f, text = 'Hozirgi jang va to\u2018plangan ochko saqlanmaydi.') { $('cD').textContent = text; $('cT').textContent = title; $('cyes').textContent = yes; $('cyes').onclick = () => { this.back = null; f(); }; this.#over('confirm'); }

  key(e) {
    const act = document.activeElement, c = e.code;
    if (e.repeat && (c === 'Space' || c === 'Enter')) { e.preventDefault(); return; }
    if (c === 'Escape' || (c === 'KeyP' && this.name === 'paused')) { if (e.repeat) return; if (this.name === 'paused') this.g.resume(); else if (this.name === 'settings' || this.name === 'confirm') this.close(); else if (this.name === 'coop' && !this.g.net.room) $('coBack').click(); return; }
    const d = this.name === 'upgrade' && /^(?:Digit|Numpad)([123])$/.exec(c); if (d) { if (!this.#guarded()) $('cards').children[d[1] - 1]?.click(); return; }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[c]; if (!step || ((act?.type === 'range' || act?.type === 'text') && /Left|Right/.test(c))) return;
    const list = [...$(this.name).querySelectorAll('button, input')].filter((b) => b.offsetParent); if (!list.length) return;
    e.preventDefault(); const i = list.indexOf(act); list[i < 0 ? 0 : (i + step + list.length) % list.length].focus();
  }

  #best() { const b = this.g.best, i = this.g.bestInfo; $('best').textContent = b ? `Rekord: ${num(b)} ochko` + (i ? ` \u2022 ${i.win ? 'g\u2018alaba' : i.wave + '-to\u2018lqin'} \u2022 ${i.time}` : '') : 'Hali rekord yo\u2018q. Birinchisini o\u2018rnating.'; }
  #stats(box, rows) { box.replaceChildren(...rows.map(([k, v]) => { const d = el('div'); d.append(el('b', '', v), el('span', '', k)); return d; })); }
  #run() {
    const g = this.g, P = g.player; if (g.range) { this.#stats($('pstats'), [['Aniqlik', P.shotsFired ? Math.round((P.shotsHit / P.shotsFired) * 100) + '%' : '\u2013'], ['Ochko', num(g.score)], ['Singan nishon', g.range.broken], ['Vaqt', clock(g.playT)]]); $('pups').textContent = ''; return; }
    this.#stats($('pstats'), [['To\u2018lqin', g.wave ? `${g.wave}/5` : 'tayyorgarlik'], ['Ochko', num(g.score)], ['Yo\u2018q qilingan', g.kills], ['Vaqt', clock(g.playT)]]);
    const u = g.upgradeList().filter((x) => x.n); $('pups').textContent = u.length ? 'Kuchaytirishlar: ' + u.map((x) => x.name + (x.n > 1 ? ` \u00d7${x.n}` : '')).join(', ') : '';
  }
  upgrades(list, wave, gun, cb) {
    $('upS').textContent = (gun ? `Yangi qurol: ${gun.name}. ` : '') + `Keyingi: ${wave + 1}-to\u2018lqin, ${NEXT[wave + 1]}`;
    $('cards').replaceChildren(...list.map((u, i) => {
      const b = el('button', 'card'), top = el('span', 'ctop'), rows = el('span', 'crows'); if (!i) b.dataset.first = '';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(svg.namespaceURI, 'path'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[u.id]); svg.append(p);
      const k = el('kbd', '', i + 1); k.setAttribute('aria-hidden', 'true'); top.append(svg, k);
      for (const [name, from, to] of u.rows) { const r = el('span', 'crow'), v = el('span', 'cval'); v.append(el('i', '', from), ' \u2192 ', el('b', '', to)); r.append(el('span', '', name), v); rows.append(r); }
      b.append(top, el('strong', '', u.name)); if (u.desc) b.append(el('span', 'cdesc', u.desc)); b.append(rows, el('small', '', u.n ? `Olingan: ${u.n} marta` : 'Hali olinmagan')); b.onclick = () => cb(u); return b;
    }));
  }
  end(win, s) {
    const t = this.g.touch.on;
    $('end').className = 'screen center ' + (win ? 'win' : 'lose'); $('endT').textContent = win ? 'G\u2018alaba!' : 'Mag\u2018lubiyat'; $('endS').textContent = win ? 'Zavod tozalandi, boss yo\u2018q qilindi.' : `${s.wave}-to\u2018lqinda to\u2018xtadingiz.`;
    $('endN').textContent = num(s.score); $('endR').textContent = s.record ? (s.prev ? `Yangi rekord! Avvalgisidan ${num(s.score - s.prev)} ochko ko\u2018p` : 'Birinchi rekordingiz!') : !s.prev ? '' : `Rekordgacha ${num(s.prev - s.score)} ochko qoldi`; $('endR').classList.toggle('rec', s.record);
    $('pips').setAttribute('aria-label', `5 to\u2018lqindan ${win ? 5 : Math.max(0, s.wave - 1)} tasi tozalandi`); $('pips').replaceChildren(...[1, 2, 3, 4, 5].map((n) => el('i', win || n < s.wave ? 'ok' : n === s.wave ? 'stop' : '', n)));
    this.#stats($('stats'), [['Yo\u2018q qilingan', s.kills], ['Aniqlik', s.acc + '%'], ['Vaqt', s.time]]); const T = s.team; $('endL').hidden = !T; $('again').textContent = T ? 'Xonaga qaytish' : 'Yana o\u2018ynash'; if (T) $('endL').replaceChildren(...T.map((x) => { const li = el('li', '', x.name + (x.me ? ' (siz)' : '')); li.style.setProperty('--c', COLORS[x.slot]); li.append(el('span', '', x.kills + ' ta robot')); return li; }));
    $('endTip').hidden = win; $('endTip').textContent = 'Maslahat: ' + (s.wave === 5 ? 'bossning ko\u2018k yadrosi va boshiga oting, qizil doiralardan chiqib keting.' : s.acc < 25 ? (t ? 'nishon tugmasini yoqib oting, shunda' : 'o\u2018ng tugmani bosib nishonga oling, shunda') + ' o\u2018qlar aniqroq tegadi.' : s.wave >= 3 ? `nayzani${t ? '' : ' (Q)'} to\u2018plangan robotlarga oting, qizil bochkalarni ham portlating.` : `zarbadan ${t ? 'dumalash tugmasi' : 'C'} bilan qoching, jon kamaysa xaritadagi yashil belgiga boring.`);
  }
}
