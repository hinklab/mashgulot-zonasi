import { tr, LOCALE } from './i18n.js';
import { clamp } from './util.js';
import { WEAPONS } from './weapons.js';
import { crowd } from './quality.js';
import { PORTAL } from './portal.js';
const $ = (id) => document.getElementById(id);
const COL = { runner: '#ff6a4a', shooter: '#ff6a4a', drone: '#ffb04a', boss: '#ff2a1a', guard: '#ff5aa0', bomber: '#ffe04a', target: '#ffd0a8' }, DOT = { hp: '#5dffa0', ammo: '#6cb8ff', shield: '#c78bff' };

export class UI {
  constructor(g) {
    this.g = g; this.cache = {}; this.mapT = 0; this.hitT = 0; this.toastT = 0; this.radar = $('map'); this.map = $('map').getContext('2d'); this.sp = $('speed').getContext('2d'); this.spT = 0; this.#mapBase();
  }
  set(id, v, f) { if (this.cache[id] !== v) { this.cache[id] = v; f($(id), v); } }
  text(id, v) { this.set(id, v, (e, x) => (e.textContent = x)); }

  /** Xarita almashganda radar rasmi qayta chiziladi */
  remap() { this.#mapBase(); }
  #mapBase() {
    const b0 = this.g.world.b, w = b0.x1 - b0.x0, h = b0.z1 - b0.z0, c = this.base = document.createElement('canvas'); c.width = w * 6; c.height = h * 6; const x = c.getContext('2d'); x.fillStyle = '#17213a'; x.fillRect(0, 0, c.width, c.height);
    for (const b of [...this.g.world.colliders].sort((a, d) => a.y1 - d.y1)) { if (b.barrel || b.over) continue; x.fillStyle = b.y1 > 2.5 ? '#6d83ad' : b.y1 > 1.5 ? '#465a82' : '#33456a'; x.fillRect((b.x0 - b0.x0) * 6, (b.z0 - b0.z0) * 6, (b.x1 - b.x0) * 6, (b.z1 - b.z0) * 6); }
  }
  #drawMap() {
    const x = this.map, g = this.g, p = g.watch || g.player, S = 180, k = 3.4; x.clearRect(0, 0, S, S); x.save(); x.fillStyle = '#0b1120'; x.fillRect(0, 0, S, S);
    x.translate(90, 90); x.translate(-p.pos.x * k, -p.pos.z * k); const b = g.world.b; x.drawImage(this.base, b.x0 * k, b.z0 * k, (b.x1 - b.x0) * k, (b.z1 - b.z0) * k);
    if (g.camp) for (const q of g.world.map.tunnel.gens) if (q) { x.fillStyle = q.on ? '#5dffa0' : '#ffc046'; x.fillRect(q.x * k - 4, q.z * k - 4, 8, 8); }
    const rail = g.camp?.train; if (rail?.on) { x.fillStyle = 'rgba(255,70,40,.4)'; x.fillRect(-1.9 * k, rail.front * k, 3.8 * k, (rail.back - rail.front) * k); if (rail.phase === 'pass') { x.fillStyle = '#ffe0a8'; x.fillRect(-1.45 * k, rail.col.z0 * k, 2.9 * k, (rail.col.z1 - rail.col.z0) * k); } }
    if (g.camp) for (const q of g.world.map.tunnel.gates) { x.fillStyle = q.mode === 'open' ? '#5dffa0' : '#ff5438'; x.fillRect(-4 * k, q.z * k - 2, 8 * k, 4); }
    const dot = (o, c, r) => { x.fillStyle = c; x.beginPath(); x.arc(o.x * k, o.z * k, r, 0, 7); x.fill(); };
    for (const q of g.world.barrels) if (q.alive) dot(q, '#c0452a', 1.8); for (const q of g.pickups) if (q.on) dot(q, DOT[q.kind], q.kind === 'shield' ? 4 : 3.2); for (const e of g.enemies) if (e.type !== 'target' || e.out) dot(e.pos, COL[e.type], e.type === 'boss' ? 7 : 3.6); for (const m of g.net.mates.values()) if (m.live && (!m.foe || m.spotted) && !(g.duel && m.dead)) { dot(m.pos, '#0b1120', 6); dot(m.pos, m.dead ? '#ff5438' : m.color, 4.4); } x.restore();
  }
  hit(crit, kill) { this.hitT = 0.14; const h = $('hit'); h.setAttribute('class', kill ? 'kill' : crit ? 'crit' : ''); }
  /** Anime tezlik chiziqlari: markazga yo'nalgan, faqat ekran chetida */
  #speed(dt, k) {
    if (!this.g.settings.motion || this.g.low) k = 0; this.set('speed', k > 0.06, (e, v) => (e.style.display = v ? 'block' : 'none')); if (k <= 0.06 || (this.spT -= dt) > 0) return; this.spT = 0.045;
    const x = this.sp, W = 640, H = 360; x.clearRect(0, 0, W, H); x.fillStyle = '#e6f1ff'; const n = Math.round(4 + k * 16);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, w = 0.004 + Math.random() * 0.009 * k, r = 0.88 + Math.random() * 0.35 - k * 0.1, c = Math.cos(a), s = Math.sin(a); x.globalAlpha = k * (0.06 + Math.random() * 0.16); x.beginPath(); x.moveTo(320 + c * 320 * r, 180 + s * 180 * r); x.lineTo(320 + Math.cos(a - w) * 480, 180 + Math.sin(a - w) * 270); x.lineTo(320 + Math.cos(a + w) * 480, 180 + Math.sin(a + w) * 270); x.fill(); }
  }
  /** Animatsiyani boshidan o'ynatish */
  pop(id, frames, ms) { $(id).animate(frames, { duration: ms, easing: 'ease-out' }); }
  float(txt, cls) { const d = document.createElement('div'); d.className = cls; d.textContent = txt; $('floats').append(d); setTimeout(() => d.remove(), 1000); }
  reloaded() { this.pop('ring', [{ opacity: 1, transform: 'scale(1)', stroke: '#fff' }, { opacity: 0, transform: 'scale(1.5)', stroke: '#fff' }], 380); this.pop('mag', [{ transform: 'scale(1.5)', color: '#fff' }, { transform: 'scale(1)' }], 380); this.pop('ticks', [{ opacity: 1, transform: 'scale(1.14)' }, { transform: 'scale(1)' }], 300); }
  healed(n) { this.float('+' + n, 'heal'); this.pop('heal', [{ opacity: 0.8 }, { opacity: 0 }], 700); this.pop('hpN', [{ transform: 'scale(1.35)', color: '#6dffac' }, { transform: 'scale(1)' }], 450); this.hpShow = 2; }
  #ticks(n) { const NS = 'http://www.w3.org/2000/svg', g = $('ticks'); g.replaceChildren(); for (let i = 0; i < n; i++) { const a = (50 - (100 * i) / (n - 1)) * Math.PI / 180, l = document.createElementNS(NS, 'line'), c = Math.cos(a), s = Math.sin(a); l.setAttribute('x1', c * 74); l.setAttribute('y1', s * 74); l.setAttribute('x2', c * 86); l.setAttribute('y2', s * 86); g.append(l); } }
  #combatHud(dt, p) {
    const k = p.hp / p.maxHp, m = p.mag / p.magSize, rl = p.reloadT >= 0, low = m <= 0.34, end = !p.mag && !p.spare;
    this.set('ticks', p.magSize, (e, n) => { this.#ticks(n); this.cache.on = null; });
    if (this.cache.on !== p.mag) { this.cache.on = p.mag; [...$('ticks').children].forEach((l, i) => l.setAttribute('class', i < p.mag ? '' : 'off')); }
    this.set('arcs', (rl ? 'rl ' : '') + (low ? 'low ' : '') + (k < 0.3 ? 'hurt' : ''), (e, v) => e.setAttribute('class', v));
    this.hpShow = Math.max(0, (this.hpShow || 0) - dt); this.set('arcH', k < 0.5 || this.hpShow > 0 ? 1 : 0, (e, v) => (e.style.opacity = v)); this.set('arcHB', Math.round(k * 100), (e, v) => (e.style.strokeDashoffset = 100 - v)); this.set('arcHG', Math.round(k * 100), (e, v) => (e.style.strokeDashoffset = 100 - v));
    this.set('ring', rl ? Math.round(p.reloadT * 100) : 0, (e, v) => { e.style.strokeDashoffset = 100 - v; }); this.set('crossW', rl, (e, v) => (e.style.opacity = v ? 0 : 1));
    const net = this.g.net, help = net.on && net.helping(), pc = (v) => Math.round(v * 20) * 5 + '%';
    const eye = this.g.watch, txt = this.g.duel && (p.dead || this.g.duel.still) ? (eye ? tr`Kuzatuv: ${eye.name}` + (this.g.duel.alive[0] < 2 ? '' : this.g.touch.on ? tr(' \u2022 ekranga teging: keyingisi') : tr(' \u2022 chap tugma: keyingisi')) : '') : net.on && p.dead && !this.g.ended && this.g.camp?.phase !== 'fall' ? (net.rev > 0 ? tr`Sherigingiz turg\u2018azmoqda ${pc(net.rev)}` : net.team().length > 1 ? tr('Yiqildingiz. Sherigingiz yoningizga kelsa, turasiz') : tr('Yiqildingiz')) : help ? tr`${help.name} turg\u2018azilmoqda ${pc(help.rev)}` : p.dead || rl ? '' : end ? tr('O\u2018q tugadi') : m <= 0.2 && p.spare ? (this.g.touch.on ? tr('Qayta o\u2018qlang') : tr('R \u2022 qayta o\u2018qlash')) : !p.crouch && !this.g.touch.on ? [p.near ? (PORTAL ? tr('X \u2022 panaga berkinish') : tr('Ctrl \u2022 panaga berkinish')) : '', p.up ? tr('Space \u2022 tirmashish') : ''].filter(Boolean).join('    ') : '', tip = txt || this.g.camp?.hint || '';
    this.set('tc', net.on && p.dead ? 'down' : '', (e, v) => (e.className = v)); this.text('prompt', tip); this.set('promptC', end ? 'warn' : '', (e, v) => (e.className = v)); this.text('hpW', k < 0.3 && !p.dead ? tr('Jon kam') : '');
  }
  /** Qurollar ro'yxati (kompyuter) va almashtirish tugmasi (telefon) */
  #guns(p) {
    const k = p.owned * 10 + p.wi; if (this.cache.guns === k) return; this.cache.guns = k;
    $('guns').replaceChildren(...WEAPONS.slice(0, p.owned > 1 ? p.owned : 0).map((w, i) => { const d = document.createElement('div'), n = document.createElement('kbd'); n.textContent = i + 1; d.className = i === p.wi ? 'on' : ''; d.append(w.name, n); return d; }));
    $('tGun').hidden = p.owned < 2; $('tGun').querySelector('path').setAttribute('d', p.W.icon);
  }
  damage(angle, dmg) { this.vig = clamp((this.vig || 0) + 0.2 + dmg / 60, 0, 1); this.hpShow = 2.5; this.float('\u2212' + Math.round(dmg), 'dmg'); this.pop('hpBox', [0, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 320); this.pop('hpN', [{ transform: 'scale(1.35)', color: '#ff5438' }, { transform: 'scale(1)' }], 420); if (angle === null) return; const d = document.createElement('i'); d.style.transform = `rotate(${angle}rad)`; $('dirs').append(d); setTimeout(() => d.remove(), 900); }
  toast(a, b = '') { $('toast').innerHTML = ''; const h = document.createElement('b'), s = document.createElement('span'); h.textContent = a; s.textContent = b; $('toast').append(h, s); $('toast').classList.add('on'); this.toastT = 2.6; }
  /** O'rgatish qadami: klaviaturada tugma belgisi, telefonda tugmaning o'zi yonadi. s - lesson.js dagi qadam yoki null */
  lesson(s, ok = false) {
    const t = this.g.touch.on; this.set('lesson', s ? s.id + t + ok : '', (e) => {
      document.querySelectorAll('.teach').forEach((b) => b.classList.remove('teach')); e.className = s ? (ok ? 'on ok' : 'on') : ''; if (!s) return;
      const b = document.createElement('span'); b.textContent = (t && s.touch) || s.text; const K = ok ? ['\u2713'] : t ? [] : s.keys; e.replaceChildren(...K.map((k) => { const x = document.createElement('kbd'); x.textContent = k; return x; }), b);
      if (t && !ok && s.btn) $(s.btn).classList.add('teach');
    });
  }
  feed(txt) { const d = document.createElement('div'); d.textContent = txt; $('feed').prepend(d); while ($('feed').children.length > 4) $('feed').lastChild.remove(); setTimeout(() => d.remove(), 2200); }

  update(dt) {
    const g = this.g, p = g.player;
    this.text('hpN', Math.ceil(p.hp)); this.set('hpB', Math.round((p.hp / p.maxHp) * 100), (e, v) => { e.style.transform = $('hpG').style.transform = `scaleX(${v / 100})`; e.parentNode.parentNode.classList.toggle('low', v < 30); });
    const sh = p.shieldT > 0; this.set('shield', !sh ? 0 : p.shieldT < 1.8 ? 2 : 1, (e, v) => { e.hidden = !v; e.className = v === 2 ? 'end' : ''; }); if (sh) { this.text('shN', Math.ceil(p.shieldT)); this.set('shB', Math.round((p.shieldT / p.shieldMax) * 100), (e, v) => (e.style.transform = `scaleX(${v / 100})`)); }
    this.text('mag', p.mag); this.text('res', g.range ? '\u221e' : p.spare); this.#guns(p); this.set('ammo', p.reloadT >= 0 ? 'rl' : p.mag <= p.magSize * 0.34 ? 'low' : '', (e, v) => (e.className = v)); this.set('rlB', p.reloadT >= 0 ? Math.round(p.reloadT * 50) : 0, (e, v) => (e.style.transform = `scaleX(${v / 50})`));
    this.set('sps', p.spearMax, (e, n) => { e.replaceChildren(...Array.from({ length: n }, () => document.createElement('i'))); this.cache.spv = null; });
    const sv = p.spears + '|' + Math.round(p.spearCd * 25) * 4; if (this.cache.spv !== sv) { this.cache.spv = sv; [...$('sps').children].forEach((e, i) => e.style.setProperty('--v', (i < p.spears ? 100 : i === p.spears ? Math.round(p.spearCd * 25) * 4 : 0) + '%')); }
    const D = g.duel; if (D) { const n = Math.ceil(D.phase === 'fight' ? D.t : D.phase === 'count' ? D.len : 0); this.text('waveL', tr('Raund')); this.text('wave', D.round || '\u2013'); this.text('leftL', tr('Vaqt')); if (n || D.phase !== 'over') this.text('left', n ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : '\u2013'); this.text('scoreL', tr('Hisob')); this.text('score', D.score); this.text('combo', D.big ? tr`Tirik ${D.alive.join(' : ')}` : ''); }
    else { this.text('scoreL', tr('Ochko')); this.text('score', g.score.toLocaleString(LOCALE)); this.text('waveL', g.range ? tr('Aniqlik') : g.camp ? tr('Bo\u2018lim') : tr('To\u2018lqin')); this.text('leftL', g.range ? tr('Singan') : g.camp ? tr('Robot') : tr('Dushman')); this.text('wave', g.range ? (p.shotsFired ? Math.round((p.shotsHit / p.shotsFired) * 100) + '%' : '\u2013') : g.camp ? `${g.camp.part + 1}/${g.camp.parts.length}` : g.wave ? `${g.wave}/5` : '\u2013'); this.text('left', g.range ? g.range.broken : g.remaining()); this.text('combo', g.combo > 1 ? tr`x${g.combo} seriya` : ''); }
    const boss = g.enemies.find((e) => e.type === 'boss'); this.set('boss', !!boss, (e, v) => (e.hidden = !v)); if (boss) this.set('bossB', Math.round((boss.hp / boss.maxHp) * 200), (e, v) => (e.style.transform = `scaleX(${v / 200})`));
    this.#speed(dt, p.rush * (1 - p.zoom)); this.#combatHud(dt, p); this.hitT -= dt; this.set('hit', this.hitT > 0, (e, v) => (e.style.opacity = v ? 1 : 0)); const gap = Math.round(5 + p.bloom * 12 + (p.aiming ? -2 : 3) + (p.steady < 1 ? -4 : Math.min(6, Math.hypot(p.vel.x, p.vel.z)))); this.set('cross', gap, (e, v) => e.style.setProperty('--g', v + 'px'));
    this.vig = Math.max(0, (this.vig || 0) - dt * 1.3); const low = p.hp / p.maxHp < 0.3 ? 0.42 + Math.sin(performance.now() / 480) * 0.08 : 0; this.set('vig', Math.round(Math.max(this.vig, low) * 25), (e, v) => (e.style.opacity = v / 25));
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('toast').classList.remove('on'); if ((this.mapT -= dt) < 0) { this.mapT = crowd.map; this.#drawMap(); }
    // Oldinga yo'nalish yuqorida: tayyor rasm har kadrda faqat aylantiriladi, qayta chizilmaydi
    this.radar.style.transform = `rotate(${(p.yaw + Math.PI).toFixed(4)}rad)`;
  }
}
