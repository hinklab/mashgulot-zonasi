import { COLORS, FOE, ally } from './mate.js';
import { WINS } from './duel.js';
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
const SCREENS = ['menu', 'coop', 'friends', 'settings', 'confirm', 'paused', 'upgrade', 'end'];
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

/** Jangdan tashqari ekranlar: menyu, sozlamalar, pauza, tasdiqlash, kuchaytirish, natija */
export class Screens {
  constructor(g) {
    this.g = g; this.name = ''; this.safeT = 0; this.back = null;
    const on = (id, f) => { $(id).onclick = f; };
    on('play', () => { g.gyro.ask(); g.start(); }); on('resume', () => { g.gyro.ask(); g.resume(); }); on('train', () => { g.gyro.ask(); g.start('range'); }); on('again', () => { if (!g.net.room) { g.start(); return; } const d = g.net.duel; g.toLobby(); if (d) g.net.ready(true); }); on('tomenu', () => g.toMenu());
    on('mset', () => this.settings()); on('pset', () => this.settings()); on('sback', () => this.close()); on('cno', () => this.close());
    on('restart', () => (g.range ? g.start('range') : this.confirm('Qaytadan boshlaysizmi?', 'Qaytadan boshlash', () => g.start()))); on('quit', () => (g.range ? g.toMenu() : g.net.on ? this.confirm(g.duel ? 'Jangdan chiqasizmi?' : 'Xonadan chiqasizmi?', 'Chiqish', () => g.toMenu(), g.duel ? (g.duel.alive[0] > 1 || g.duel.big ? 'Jamoangiz jangni sizsiz davom ettiradi.' : 'Chiqsangiz, raqib g\u2018olib bo\u2018ladi.') : 'Sheriklaringiz jangni sizsiz davom ettiradi.') : this.confirm('Bosh menyuga chiqasizmi?', 'Jangni tark etish', () => g.toMenu())));
    on('sreset', () => { g.resetSettings(); this.#sync(); }); on('full', () => { const out = !!document.fullscreenElement; g.setSetting('full', !out); if (out) document.exitFullscreen(); else g.full(); });
    $('full').hidden = !document.fullscreenEnabled; $('addHome').hidden = document.fullscreenEnabled || navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches; document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'To\u2018liq ekrandan chiqish' : 'To\u2018liq ekran'; });
    document.querySelectorAll('[data-set]').forEach((i) => {
      const k = i.dataset.set; i.addEventListener('input', () => { g.setSetting(k, i.type === 'checkbox' ? i.checked : i.type === 'radio' ? i.value : +i.value); if (k === 'gyro') g.gyro.ask(); this.#sync(); });
      if (k === 'vol') i.addEventListener('change', () => { g.audio.init(); g.audio.ui(); });      // yangi balandlikni eshittirish
    });
    // Sheriklar rejimi
    $('coopB').hidden = !g.net.ready; on('coopB', () => this.coop()); on('coBack', () => { if (g.net.seek) { g.net.cancel(); g.net.leave(); this.lobby(); this.#at($('coFindB')); return; } const r = g.net.room; g.net.cancel(); g.net.leave(); if (r) { this.coop(); return; } this.show('menu', $('coopB')); });
    on('coStart', () => { const n = g.net, r = n.room; if (!n.duel) n.start(); else if (n.quick && r.list.length < 2) { n.leave(); this.#find(); } else n.ready(!r.list.find((x) => x.s === r.you).r); });
    $('palsB').hidden = !g.net.ready; on('palsB', () => this.friends()); on('frBack', () => { g.pals.shown = false; this.show('menu', $('palsB')); });
    this.mode = g.lastMode; document.querySelectorAll('[name=net]').forEach((i) => { i.checked = i.value === this.mode; i.onchange = () => { this.mode = i.value; g.setMode(i.value); this.#say(''); this.lobby(); }; }); document.querySelectorAll('[name=size]').forEach((i) => { i.checked = +i.value === g.lastSize; i.onchange = () => { g.setSize(+i.value); this.lobby(); }; }); on('coSwap', () => g.net.swap()); on('coFindB', () => this.#find()); on('coLink', () => this.#share());
    on('coNew', () => this.host()); $('coForm').onsubmit = (e) => { e.preventDefault(); const c = $('coCode').value.replace(/\D/g, ''); if (c.length !== 5) { this.#say('Kod 5 ta raqamdan iborat.', true); $('coCode').setAttribute('aria-invalid', 'true'); $('coCode').focus(); return; } this.#enter((n) => g.net.join(c, n)); };
    $('coCode').oninput = () => { $('coCode').removeAttribute('aria-invalid'); this.#say(''); };
    // Otib yoki tugma bosib turgan paytda ochilgan ekranda tasodifiy tanlov bo'lmasin
    for (const n of SCREENS) $(n).tabIndex = -1; document.addEventListener('pointerdown', () => this.#keys(false), true);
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
    this.name = document.body.dataset.screen = name; for (const s of SCREENS) $(s).hidden = s !== name; if (name === 'play') { document.activeElement?.blur?.(); this.#keys(false); return; }
    if (name === 'upgrade' || name === 'end') this.safeT = performance.now() + 600;
    $(name).scrollTop = 0; this.#at(focus);
    if (name === 'menu') this.#best(); if (name === 'paused') { const n = this.g.net.on; $('pT').textContent = n ? 'Menyu' : 'Pauza'; $('pNet').hidden = !n; $('pNet').textContent = `O\u2018yin to\u2018xtamaydi: ${this.g.duel ? (this.g.duel.big ? 'raqiblar' : 'raqib') : 'robotlar'} sizga hujum qilishi mumkin.`; $('quit').textContent = this.g.duel ? 'Jangdan chiqish' : n ? 'Xonadan chiqish' : 'Bosh menyu'; this.#run(); }
  }
  /** Tugma atrofidagi chet faqat klaviatura bilan yurilganda ko'rinadi (body.tab), sichqoncha yoki barmoq bosilsa yo'qoladi */
  #keys(on) { document.body.classList.toggle('tab', on); }
  /** Klaviatura bilan yurilayotgan bo'lsa, fokus shu tugmaga, aks holda ekranning o'ziga tushadi: hech narsa belgilanmaydi, Tab birinchi tugmadan boshlaydi */
  #at(b) { (b && document.body.classList.contains('tab') ? b : $(this.name)).focus({ preventScroll: true }); }
  /** Ekranda bosib bo'ladigan narsalar, tartib bilan */
  #list() { return [...$(this.name).querySelectorAll('button, input'), ...$('inv').querySelectorAll('button')].filter((b) => b.offsetParent && !b.disabled); }
  /** Ustiga ochiladigan ekran; yopilganda fokus uni ochgan tugmaga qaytadi */
  #over(name) { this.back = { name: this.name, focus: document.activeElement }; this.show(name); }
  close() { const b = this.back; if (b) { this.back = null; this.show(b.name, b.focus); } }
  settings() { this.#over('settings'); }
  // ---------- sheriklar xonasi ----------
  /** Havola orqali kelgan bo'lsa, kod tayyor turadi */
  invited() { const d = /^#dost=(\d{8})$/.exec(location.hash); if (d && this.g.net.ready) { history.replaceState(null, '', location.pathname + location.search); this.friends(d[1]); return; } const m = /^#xona=(\d{5})$/.exec(location.hash); if (!m || !this.g.net.ready) return; $('coCode').value = m[1]; this.coop(); if ($('coName').value) this.#at($('coJoin')); else $('coName').focus(); }
  friends(code) { this.back = null; this.show('friends'); this.g.pals.open(code); }
  /** Xona ochish va kod bilan kirish; do'stlar oynasidagi chaqiruv va taklif ham shu yerdan o'tadi */
  host() { if (this.name !== 'coop') this.coop(); return this.#enter((n) => this.g.net.create(n, this.mode)); }
  enter(code) { this.coop(); return this.#enter((n) => this.g.net.join(code, n)); }
  coop(text = '') { const n = $('coName'); if (!n.value) n.value = this.g.name; this.lobby(); this.show('coop'); this.#say(text, !!text); }
  /** Navbatda nechta odam yig'ildi */
  queue(n, of) { $('coHave').textContent = of > 2 ? `${of / 2}x${of / 2}: ${n} / ${of} kishi yig\u2018ildi` : 'Raqib qidirilmoqda'; }
  /** Navbatdan raqib qidirish. Vaqt ko'rinib turadi, uzoq cho'zilsa do'st chaqirish taklif qilinadi */
  #find() {
    const size = this.g.lastSize; this.queue(1, size * 2); const t0 = performance.now(), show = () => { const s = Math.floor((performance.now() - t0) / 1000); $('coTime').textContent = clock(s); $('coWait').textContent = s < 20 ? (size > 1 ? 'Hamma yig\u2018ilishi bilan jang boshlanadi.' : 'Boshqa o\u2018yinchi kirishi bilan jang boshlanadi.') : size > 1 ? 'Odam yetishmayapti. Kutishingiz, kichikroq jang tanlashingiz yoki xona ochib, do\u2018stlaringizni chaqirishingiz mumkin.' : 'Hozir navbatda boshqa o\u2018yinchi yo\u2018q. Kutishingiz yoki xona ochib, do\u2018stingizni chaqirishingiz mumkin.'; }; show();
    clearInterval(this.findT); this.findT = setInterval(show, 500); this.#enter((n) => this.g.net.find(n, size)).finally(() => clearInterval(this.findT));
  }
  async #enter(f) {
    const n = $('coName').value.trim() || this.g.name || 'O\u2018yinchi', B = [$('coNew'), $('coJoin'), $('coFindB')]; this.g.setName(n); this.g.audio.init(); B.forEach((b) => (b.disabled = true)); this.#say('Ulanmoqda\u2026');
    const p = f(n); if (this.g.net.seek) this.#say(''); const e = await p; B.forEach((b) => (b.disabled = false)); if (this.name !== 'coop') return e; if (e) this.#say(e, true); else if (e === null) this.#say(''); else this.lobby(); return e;
  }
  #say(t, bad) { $('coMsg').textContent = t; $('coMsg').className = bad ? 'bad' : ''; }
  async #share() {
    const r = this.g.net.room; if (!r) return; const url = `${location.origin}${location.pathname}#xona=${r.code}`;
    try { if (this.g.touch.on && navigator.share) await navigator.share({ title: 'Mashg\u2018ulot Zonasi', text: `Xonamga kiring. Kod: ${r.code}`, url }); else { await navigator.clipboard.writeText(url); this.#say('Havola nusxalandi. Uni do\u2018stingizga yuboring.'); } } catch (e) { if (e?.name !== 'AbortError') this.#say(`Nusxalab bo\u2018lmadi. Kodni ayting: ${r.code}`, true); }
  }
  /** Xona holati o'zgardi */
  lobby(text) {
    this.g.pals?.render();
    const N = this.g.net, seek = N.seek && !(N.room?.list.length >= this.g.lastSize * 2), r = seek ? null : N.room, was = !$('coRoom').hidden, D = this.mode === 'duel'; $('coForm').hidden = !!r || seek; $('coFind').hidden = !seek; $('coRoom').hidden = !r; $('coBack').textContent = seek ? 'Bekor qilish' : r ? 'Xonadan chiqish' : 'Orqaga';
    $('coT').textContent = r ? (N.duel ? 'Raqiblarga qarshi' : 'Sheriklar bilan') : 'Onlayn o\u2018yin'; if (seek && this.name === 'coop') this.#at($('coBack'));
    if (!r) { $('coKo').textContent = D ? `Robotsiz, 1x1 dan 4x4 gacha. ${WINS} raund yutgan jamoa g\u2018olib bo\u2018ladi.` : '4 kishigacha birga robotlarga qarshi jang qilasiz.'; $('coFindB').hidden = $('coSize').hidden = !D; $('coFindB').textContent = `Raqib topish: ${this.g.lastSize}x${this.g.lastSize}`; $('coNew').classList.toggle('main', !D); $('coActs').classList.toggle('two', D); return; } if (N.duel) { this.#duelRoom(r, text, was); return; } $('coNum').parentNode.hidden = $('coList').hidden = false; $('coTeams').hidden = $('coSwap').hidden = true; $('coGo').className = ''; const lead = r.host === r.you, n = r.list.length;
    $('coNum').textContent = r.code; $('coLink').textContent = this.g.touch.on && navigator.share ? 'Havolani yuborish' : 'Havolani nusxalash';
    $('coList').replaceChildren(...r.list.map((x) => { const li = el('li', '', x.n); li.style.setProperty('--c', COLORS[x.s]); const t = [x.s === r.you ? 'siz' : '', x.s === r.host ? 'xona egasi' : ''].filter(Boolean).join(', '); if (t) li.append(el('span', '', t)); return li; }));
    $('coStart').textContent = 'Boshlash'; $('coStart').hidden = !lead; $('coStart').disabled = n < 2 || r.started; this.#say(text ?? (r.started ? 'Jang tugashi kutilmoqda.' : lead ? (n < 2 ? 'Do\u2018stingiz kirishini kuting. Unga kod yoki havolani yuboring.' : '') : 'Xona egasi boshlashini kuting.'));
    if (this.name === 'coop' && (!was || !$('coop').contains(document.activeElement))) this.#at(lead && n > 1 ? $('coStart') : $('coLink'));
  }
  /** Jang xonasi: chapda o'z jamoasi, o'ngda raqiblar. Ikkala tomonda odam bo'lib, hamma "Tayyorman" bossa, jang boshlanadi */
  #duelRoom(r, text, was) {
    const N = this.g.net, n = r.list.length, me = r.list.find((x) => x.s === r.you), our = r.list.filter((x) => x.t === me.t), their = r.list.filter((x) => x.t !== me.t), b = $('coStart'), again = N.quick && n < 2, wait = r.list.filter((x) => !x.r && x !== me);
    $('coNum').parentNode.hidden = N.quick; $('coNum').textContent = r.code; $('coLink').textContent = this.g.touch.on && navigator.share ? 'Havolani yuborish' : 'Havolani nusxalash'; $('coList').hidden = true; $('coTeams').hidden = false;
    const fill = (id, L, foe) => $(id).replaceChildren(...(L.length ? L : [null]).map((x) => { if (!x) return el('li', 'none', 'Hali hech kim yo\u2018q'); const li = el('li'); li.style.setProperty('--c', foe ? FOE : ally(x.s)); li.append(el('b', '', x.n + (x === me ? ' (siz)' : '')), el('span', x.r ? 'ok' : '', r.started ? 'jangda' : x.r ? 'tayyor' : 'tayyor emas')); return li; }));
    $('coOur').textContent = `Sizning jamoa: ${our.length}`; $('coTheir').textContent = `Raqiblar: ${their.length}`; fill('coA', our); fill('coB', their, true);
    b.hidden = false; b.disabled = r.started || (n < 2 && !again); b.textContent = again ? 'Yangi raqib topish' : me.r ? 'Tayyor emasman' : 'Tayyorman'; const s = $('coSwap'); s.hidden = n < 2; s.disabled = r.started || their.length > 3; $('coGo').className = s.hidden ? '' : 'two';
    this.#say(text ?? (r.started ? 'Jang tugashi kutilmoqda.' : again ? (r.size > 1 ? 'Boshqalar chiqib ketdi.' : 'Raqib chiqib ketdi.') : n < 2 ? 'Do\u2018stlaringiz kirishini kuting. Ularga kod yoki havolani yuboring, 8 kishi sig\u2018adi.' : !their.length ? 'Raqib jamoada hech kim yo\u2018q. Biringiz jamoani almashtiring.' : !me.r ? 'Hamma tayyor bo\u2018lsa, jang boshlanadi.' : wait.length === 1 ? `${wait[0].n} tayyor bo\u2018lishi kutilmoqda.` : `Yana ${wait.length} kishi tayyor bo\u2018lishi kutilmoqda.`));
    if (this.name === 'coop' && (!was || !$('coop').contains(document.activeElement))) this.#at(b.disabled ? $('coLink') : b);
  }
  confirm(title, yes, f, text = 'Hozirgi jang va to\u2018plangan ochko saqlanmaydi.') { $('cD').textContent = text; $('cT').textContent = title; $('cyes').textContent = yes; $('cyes').onclick = () => { this.back = null; f(); }; this.#over('confirm'); }

  key(e) {
    const act = document.activeElement, c = e.code;
    if (e.repeat && (c === 'Space' || c === 'Enter')) { e.preventDefault(); return; }
    if (c === 'Escape' || (c === 'KeyP' && this.name === 'paused')) { if (e.repeat) return; if (this.name === 'paused') this.g.resume(); else if (this.name === 'settings' || this.name === 'confirm') this.close(); else if (this.name === 'coop' && !this.g.net.room) $('coBack').click(); else if (this.name === 'friends') $('frBack').click(); return; }
    const d = this.name === 'upgrade' && /^(?:Digit|Numpad)([123])$/.exec(c); if (d) { if (!this.#guarded()) $('cards').children[d[1] - 1]?.click(); return; }
    // Hech narsa tanlanmagan bo'lsa, Enter ekranning asosiy tugmasini bosadi
    if (c === 'Enter' || c === 'NumpadEnter') { if (!act?.matches('button, input, a')) { const L = this.#list(), b = L.find((x) => 'first' in x.dataset) || L.find((x) => x.classList.contains('main')); if (b && !this.#guarded()) { e.preventDefault(); b.click(); } } return; }
    if (c === 'Tab') {
      if (e.altKey || e.ctrlKey || e.metaKey || document.body.classList.contains('tab')) return; this.#keys(true); if (act?.type === 'text') return;
      const L = this.#list(); let b = e.shiftKey ? L.at(-1) : L[0]; if (!b) return; if (b.type === 'radio') b = L.find((x) => x.name === b.name && x.checked) || b; e.preventDefault(); b.focus(); return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[c]; if (!step || ((act?.type === 'range' || act?.type === 'text') && /Left|Right/.test(c))) return;
    const list = this.#list(); if (!list.length) return;
    e.preventDefault(); this.#keys(true); const i = list.indexOf(act); list[i < 0 ? 0 : (i + step + list.length) % list.length].focus();
  }

  #best() { const b = this.g.best, i = this.g.bestInfo; $('best').textContent = b ? `Rekord: ${num(b)} ochko` + (i ? ` \u2022 ${i.win ? 'g\u2018alaba' : i.wave + '-to\u2018lqin'} \u2022 ${i.time}` : '') : 'Hali rekord yo\u2018q. Birinchisini o\u2018rnating.'; }
  #stats(box, rows) { box.replaceChildren(...rows.map(([k, v]) => { const d = el('div'); d.append(el('b', '', v), el('span', '', k)); return d; })); }
  #run() {
    const g = this.g, P = g.player; if (g.duel) { this.#stats($('pstats'), [['Raund', g.duel.round || '\u2013'], ['Hisob', g.duel.score], ['Aniqlik', P.shotsFired ? Math.round((P.shotsHit / P.shotsFired) * 100) + '%' : '\u2013'], ['Vaqt', clock(g.playT)]]); $('pups').textContent = ''; return; } if (g.range) { this.#stats($('pstats'), [['Aniqlik', P.shotsFired ? Math.round((P.shotsHit / P.shotsFired) * 100) + '%' : '\u2013'], ['Ochko', num(g.score)], ['Singan nishon', g.range.broken], ['Vaqt', clock(g.playT)]]); $('pups').textContent = ''; return; }
    this.#stats($('pstats'), [['To\u2018lqin', g.wave ? `${g.wave}/5` : 'tayyorgarlik'], ['Ochko', num(g.score)], ['Yo\u2018q qilingan', g.kills], ['Vaqt', clock(g.playT)]]);
    const u = g.upgradeList().filter((x) => x.n); $('pups').textContent = u.length ? 'Kuchaytirishlar: ' + u.map((x) => x.name + (x.n > 1 ? ` \u00d7${x.n}` : '')).join(', ') : '';
  }
  upgrades(list, wave, gun, cb) {
    $('upS').textContent = (gun ? `Yangi qurol: ${gun.name}. ` : '') + `Keyingi: ${wave + 1}-to\u2018lqin, ${NEXT[wave + 1]}`;
    $('cards').replaceChildren(...list.map((u, i) => {
      const b = el('button', 'card'), top = el('span', 'ctop'), rows = el('span', 'crows'); if (u.why) { b.dataset.first = ''; b.classList.add('best'); }
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(svg.namespaceURI, 'path'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[u.id]); svg.append(p);
      const k = el('kbd', '', i + 1); k.setAttribute('aria-hidden', 'true'); top.append(svg, k);
      for (const [name, from, to] of u.rows) { const r = el('span', 'crow'), v = el('span', 'cval'); v.append(el('i', '', from), ' \u2192 ', el('b', '', to)); r.append(el('span', '', name), v); rows.append(r); }
      if (u.why) b.append(el('span', 'tip', 'Tavsiya')); b.append(top, el('strong', '', u.name)); if (u.why) b.append(el('span', 'why', u.why)); if (u.desc) b.append(el('span', 'cdesc', u.desc)); b.append(rows, el('small', '', u.n ? `Olingan: ${u.n} marta` : 'Hali olinmagan')); b.onclick = () => cb(u); return b;
    }));
  }
  /** Jang natijasi. how: win | lose | draw */
  endDuel(how, s) {
    const win = how === 'win'; $('end').className = 'screen center ' + (win ? 'win' : how); $('endT').textContent = win ? 'G\u2018alaba!' : how === 'draw' ? 'Durang' : 'Mag\u2018lubiyat';
    $('endS').textContent = s.quit === 'lost' ? `${s.foe} 30 soniya ichida qaytmadi, jang to\u2018xtatildi.` : s.quit ? `${s.foe} jangni tark etdi.` : how === 'draw' ? `${s.foe} bilan kuchingiz teng keldi.` : win ? `${s.foe} yengildi.` : `${s.foe} yutdi.`; $('endN').textContent = `${s.mine} : ${s.theirs}`; $('endU').textContent = 'raund'; $('endR').textContent = '';
    $('pips').setAttribute('aria-label', `${s.res.length} raunddan ${s.mine} tasini yutdingiz`); $('pips').hidden = !s.res.length; $('pips').style.setProperty('--n', Math.max(5, s.res.length)); $('pips').replaceChildren(...s.res.map((w, i) => el('i', w === s.me ? 'ok' : w < 0 ? '' : 'stop', i + 1)));
    this.#stats($('stats'), [['Yetkazilgan zarar', num(s.dealt)], ['Aniqlik', s.acc + '%'], ['Vaqt', s.time]]); $('endL').hidden = !s.big; $('again').textContent = s.quit ? 'Xonaga qaytish' : 'Revansh';
    // Chap ustun - o'z jamoasi, o'ng ustun - raqiblar
    if (s.big) { const T = [false, true].map((f) => s.list.filter((x) => !!x.foe === f).sort((a, b) => b.kills - a.kills)), n = Math.max(T[0].length, T[1].length), L = []; for (let i = 0; i < n; i++) for (const t of T) { const x = t[i], li = el('li', x ? '' : 'gap'); if (x) { li.style.setProperty('--c', x.foe ? FOE : ally(x.slot)); li.append(el('b', '', x.name + (x.me ? ' (siz)' : '')), el('span', '', x.kills + ' ta raqib')); } else li.setAttribute('aria-hidden', 'true'); L.push(li); } $('endL').replaceChildren(...L); $('endL').classList.add('sides'); $('endL').setAttribute('aria-label', 'Kim nechta raqibni yiqitdi'); }
    $('endTip').hidden = how !== 'lose' || s.big; $('endTip').textContent = 'Maslahat: otganingizda raqib radarida ko\u2018rinasiz, otib joyingizni almashtiring.';
  }
  end(win, s) {
    const t = this.g.touch.on;
    $('end').className = 'screen center ' + (win ? 'win' : 'lose'); $('endT').textContent = win ? 'G\u2018alaba!' : 'Mag\u2018lubiyat'; $('endS').textContent = win ? 'Zavod tozalandi, boss yo\u2018q qilindi.' : `${s.wave}-to\u2018lqinda to\u2018xtadingiz.`;
    $('endU').textContent = 'ochko'; $('pips').hidden = false; $('pips').style.setProperty('--n', 5); $('endN').textContent = num(s.score); $('endR').textContent = s.record ? (s.prev ? `Yangi rekord! Avvalgisidan ${num(s.score - s.prev)} ochko ko\u2018p` : 'Birinchi rekordingiz!') : !s.prev ? '' : `Rekordgacha ${num(s.prev - s.score)} ochko qoldi`; $('endR').classList.toggle('rec', s.record);
    $('pips').setAttribute('aria-label', `5 to\u2018lqindan ${win ? 5 : Math.max(0, s.wave - 1)} tasi tozalandi`); $('pips').replaceChildren(...[1, 2, 3, 4, 5].map((n) => el('i', win || n < s.wave ? 'ok' : n === s.wave ? 'stop' : '', n)));
    this.#stats($('stats'), [['Yo\u2018q qilingan', s.kills], ['Aniqlik', s.acc + '%'], ['Vaqt', s.time]]); const T = s.team; $('endL').hidden = !T; $('endL').classList.remove('sides'); $('again').textContent = T ? 'Xonaga qaytish' : 'Yana o\u2018ynash'; if (T) $('endL').replaceChildren(...T.map((x) => { const li = el('li', '', x.name + (x.me ? ' (siz)' : '')); li.style.setProperty('--c', COLORS[x.slot]); li.append(el('span', '', x.kills + ' ta robot')); return li; }));
    $('endTip').hidden = win; $('endTip').textContent = 'Maslahat: ' + (s.wave === 5 ? 'bossning ko\u2018k yadrosi va boshiga oting, qizil doiralardan chiqib keting.' : s.acc < 25 ? (t ? 'nishon tugmasini yoqib oting, shunda' : 'o\u2018ng tugmani bosib nishonga oling, shunda') + ' o\u2018qlar aniqroq tegadi.' : s.wave >= 3 ? `nayzani${t ? '' : ' (Q)'} to\u2018plangan robotlarga oting, qizil bochkalarni ham portlating.` : `zarbadan ${t ? 'dumalash tugmasi' : 'C'} bilan qoching, jon kamaysa xaritadagi yashil belgiga boring.`);
  }
}
