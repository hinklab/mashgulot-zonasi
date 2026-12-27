import { tr } from './i18n.js';
import { Train } from './train.js';
import { Enemy } from './enemies.js';
import { clock } from './screens.js';
import { Lesson } from './lesson.js';
import { rand, clamp, damp, V } from './util.js';

const PHASE = ['ready', 'fight', 'clear', 'exit', 'done', 'fall'], NEAR = 2.2, GEN = 1.4, LAG = 10;        // GEN - generatorni yoqish uchun yonida turiladigan vaqt, LAG - ortda qolgan sherik necha soniya kutiladi

/**
 * Levelning borishi: bo'limlar, robot guruhlari, darvozalar va yiqilganda bo'lim boshidan davom etish.
 * Hamma holat state() dagi bir nechta raqamdan iborat: onlaynda uni robotlarni hisoblayotgan qurilma yuboradi, qolganlar apply() qiladi.
 * Har kim faqat o'z o'yinchisini suradi: qayta turish, bo'lim boshiga o'tish va poyezd zarbasi o'z qurilmasida bo'ladi.
 */
export class Campaign {
  constructor(g, level) { Object.assign(this, { g, level, part: 0, phase: 'ready', t: 0, group: 0, falls: 0, gap: 0, dark: false, power: level.parts.map((p) => !p.gen), crank: 0, lag: 0, tries: 0 }); this.map = g.world.map; this.train = level.rules?.includes('train') ? new Train(g, this) : null; for (const q of this.map.tunnel.gens) if (q) q.on = false; this.map.onLamp = () => g.audio.lamp(); this.map.onShut = (q) => { g.audio.gate(q); if (Math.abs(q.z - g.player.pos.z) < 14) g.fx.addShake(0.3); }; this.lesson = Lesson.need(g, level) ? new Lesson(g) : null; this.#enter(0, true); }
  get parts() { return this.level.parts; } get last() { return this.part === this.parts.length - 1; }
  /** Shu bo'limning robotlar kelayotgan darvozasi */
  get front() { return this.map.Z[this.part + 1]; }
  /** Bo'limda hali yengilmagan robotlar */
  get left() { let n = this.g.enemies.length + this.g.queue.length; for (let i = this.group; i < this.parts[this.part].waves.length; i++) n += this.#count(i); return this.phase === 'ready' || this.phase === 'fight' ? n : 0; }
  get more() { return this.g.net.team().length - 1; }
  #count(i) { return Object.values(this.parts[this.part].waves[i]).reduce((s, n) => s + Math.round(n * (1 + this.more * 0.6)), 0); }

  /** Bo'lim boshlanishi. at - o'yinchi bo'lim boshiga qo'yiladi (boshlanish yoki yiqilgandan keyin) */
  #enter(p, at) {
    const g = this.g, m = this.map, w = g.world; this.part = p; this.group = 0; this.phase = 'ready'; this.t = at ? 2.4 : 1.4; g.queue.length = 0; m.cur = p; this.crank = this.lag = 0; if (!at) this.tries = 0; this.train?.reset(); this.#light(p, at);
    for (let k = 0; k <= this.parts.length; k++) m.gate(w, k, k === p + 1 ? 'laser' : 'shut', at || k !== p); this.#hold(); this.#items(at);
    const P = g.player, x = [0, 1.6, -1.6, 3.2][g.net.slot] || 0, late = !at && g.net.on && P.pos.z > m.Z[p] - 1.6; if (at) P.respawn(x, m.Z[p] + (p ? -2 : 1.5), Math.PI); else if (g.net.on) P.revive(0.5); if (late) P.warp(x, m.Z[p] - 2);
    this.save = { score: g.score, kills: g.kills, tally: [...g.tally] }; g.ui.toast(at && !p && !this.falls ? this.level.name.toUpperCase() : tr`${p + 1}-BO\u2018LIM`, late ? tr('Sheriklaringiz yoniga o\u2018tkazildingiz') : at && this.falls ? (this.ease < 1 ? tr`Endi sizga ${Math.round((1 - this.ease) * 100)}% kam zarar yetadi` : tr('Shu bo\u2018lim boshidan davom etasiz')) : this.parts[p].tip || (g.net.on ? tr('Hammangiz birga o\u2018tasiz') : tr`${this.left} ta robot`));
  }
  /** p-bo'limgacha chiroqlar yonadi, lekin generatori yoqilmagan birinchi bo'limda to'xtaydi */
  #light(p, now) { const k = this.power.indexOf(false); this.map.light(k < 0 || k > p ? p : k - 1, now); }
  get gen() { return this.power[this.part] ? null : this.map.tunnel.gens[this.part]; }
  /** Generator: yonida turgan odam yoqadi. Chiroq birdan yonganda robotlar bir necha soniya garang bo'lib qoladi */
  #crank(dt, A) {
    const g = this.g, q = this.gen; if (!q) return; const on = A.some((p) => Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < 2.3); this.crank = clamp(this.crank + (on ? dt : -dt * 1.5), 0, GEN); if (this.crank < GEN) return;
    this.#lit(this.part); g.score += 200;
    for (const e of g.enemies) if (e.act !== 'leap' && e.pos.z > this.front - 2) { e.act = 'stun'; e.t = 0; e.stunT = 2.6; e.burst = 0; }
  }
  /** Generator yondi: ko'rinishi va ovozi */
  #lit(i) { const g = this.g, q = this.map.tunnel.gens[i]; this.power[i] = true; this.crank = 0; if (q) q.on = true; this.#light(this.part); if (i !== this.part || !q) return; g.audio.power(q); g.ui.toast(tr('CHIROQ YONDI'), g.enemies.length ? tr('Robotlar garang, foydalaning') : ''); }
  /** O'yinchi qayergacha yura oladi */
  #hold() { const m = this.map, open = this.phase === 'clear' || this.phase === 'exit'; this.g.world.hold = [open ? (this.last ? m.end + 1 : m.Z[this.part + 2] + 0.9) : this.front + 0.9, this.part ? m.Z[this.part] - 0.9 : 99]; }
  /** Poyezd o'tib ketdi: ikkala darvoza o'z holatiga qaytadi */
  gates() { const m = this.map, w = this.g.world; m.gate(w, this.part, 'shut'); m.gate(w, this.part + 1, this.phase === 'clear' || this.phase === 'exit' ? 'open' : 'laser'); }
  /** Jon va o'qlar: shu bo'limniki, darvoza ochilganda keyingisiniki ham qo'shiladi */
  #items(clear, p = this.part) { const g = this.g; if (clear) g.dropPickups(); if (this.laid === undefined || clear) this.laid = p - 1; if (this.laid >= p) return; this.laid = p; (this.map.items[p] || []).forEach(([x, z, k], i) => g.addPickup(x, z, k, false, -(p * 20 + i + 1))); }        // raqami hamma qurilmada bir xil, robotdan tushganlarnikidan ajralib turadi

  update(dt) {
    const g = this.g, m = this.map, P = g.player; m.yaw = P.yaw; this.train?.update(dt); if (this.lesson && !this.lesson.over) this.lesson.update(dt); if (this.phase === 'fall') { this.#fall(dt); return; } if (g.slow < 1) g.slow = Math.min(1, damp(g.slow, 1.02, 1.1, dt)); if (!g.auth || g.ended) return; this.t -= dt; const A = g.net.team().filter((p) => !p.dead); this.#crank(dt, A);
    if (this.phase === 'ready') { if (!this.part && !this.falls && g.playT < 9 && g.net.loading) this.t = Math.max(this.t, 1); if (this.lesson?.hold) { this.t = Math.max(this.t, 0.4); if (!this.falls) g.playT = 0; } if (this.t <= 0) { this.phase = 'fight'; this.gap = 0; if (!this.part) g.audio.wave(); } }
    else if (this.phase === 'fight') {
      const L = this.parts[this.part].waves;
      if (g.queue.length) { if (!this.train?.on && g.enemies.length < 8 + this.more * 2 && (this.gap -= dt) <= 0) { this.spawn(g.queue.shift()); this.gap = rand(0.3, 0.8) / (1 + this.more * 0.5); } }
      else if (this.group < L.length) { if (g.enemies.length <= 2 && (this.gap -= dt) <= 0) { g.queue = Object.entries(L[this.group++]).flatMap(([t, n]) => Array(Math.round(n * (1 + this.more * 0.6))).fill(t)).sort(() => Math.random() - 0.5); this.gap = 0; } }
      else if (!g.enemies.length && this.t <= 0) this.#clear();
      if (this.big?.grounded) { const c = V(0, 0.4, 0).add(this.big.pos); this.big = null; g.shockwave(c.clone().setY(0), 11, 18); g.slam(c, 2.6, 0.9, 1.5); }
    } else if (A.length && !this.train?.on && this.#passed(A, dt)) {
      if (this.phase === 'exit') { this.phase = 'done'; g.ended = 'win'; g.endT = 0.5; P.invuln = 99; } else { g.score += 250; this.#enter(this.part + 1, false); }
    }
  }
  /** Hamma darvozadan o'tdimi. Kimdir o'tib, kimdir qolsa, LAG soniyadan keyin kutilmaydi: qolgan odam bo'lim boshiga o'tkaziladi */
  #passed(A, dt) { const z = this.front - (this.last ? 5 : NEAR), n = A.filter((p) => p.pos.z < z).length; if (n === A.length) return true; this.lag = n ? Math.max(0.01, (this.lag || LAG) - dt) : 0; return n > 0 && this.lag <= 0.01; }
  #clear() {
    const g = this.g, m = this.map; this.phase = this.last ? 'exit' : 'clear'; this.lag = 0; if (g.net.on) g.player.revive(0.5); g.shots.length = 0; m.gate(g.world, this.part + 1, 'open'); if (!this.last) m.gate(g.world, this.part + 2, 'laser', true); this.#light(this.part + 1); this.#hold(); this.#items(false, this.part + 1);
    g.audio.opened(); g.ui.toast(tr('YO\u2018L OCHIQ'), this.last ? tr('Chiqishga boring') : tr('Oldinga yuring'));
  }
  /** Robot qorong'ida, o'yinchidan 32-43 metr narida va darvoza ortida paydo bo'ladi */
  spawn(type) {
    if (type === 'boss') return this.#boss(); const g = this.g, w = g.world, m = this.map, lead = Math.min(...g.net.team().map((p) => p.pos.z)); const far = this.last ? m.end + 3 : m.Z[this.part + 2] + 2.5; let x = 0, z = 0;
    for (let i = 0; i < 24; i++) { x = rand(-6, 6); z = Math.max(far, Math.min(lead - rand(32, 43), this.front - rand(6, 11))); if (w.wide[w.cell(x, z)] && w.flow.dist[w.cell(x, z)] >= 0) break; }
    const e = new Enemy(g, type, x, z, this.level.hp * (1 + this.more * 0.12)); e.id = g.eid++; e.yaw = 0; e.sync(); g.enemies.push(e); if (type === 'shooter') this.#post(e); return e;
  }

  /** Boss zal shiftidan tushadi: tunel unga past */
  #boss() {
    const g = this.g, w = g.world, L = g.net.team().filter((p) => !p.dead), gap = (z) => Math.min(99, ...L.map((p) => Math.hypot(p.pos.x, p.pos.z - z))), z = gap(this.front + 12) > 10 ? this.front + 12 : this.front + 25, e = new Enemy(g, 'boss', 0, z, (this.level.boss || 1) * (1 + this.more * 0.7)); e.id = g.eid++; e.pos.y = 9; e.yaw = 0; e.grounded = false; e.sync(); g.enemies.push(e); this.big = e; g.strike(V(0, 0, z), 3.6, 0.95, 0, true);
    g.spawnFx(e); return e;
  }
  /** Boss yiqildi: qolgan to'dalar kelmaydi, yo'l ochiladi */
  bossDown() { this.group = this.parts[this.part].waves.length; this.t = 2.2; this.big = null; }

  /** Otuvchiga konteyner ustidan bo'sh joy beriladi; joy qolmasa, pastda yuradi */
  #post(e) {
    const g = this.g, w = g.world, L = (this.parts[this.part].posts || []).filter(([x, d]) => !g.enemies.some((o) => o.post && o.post.x === x && o.post.z === this.map.Z[this.part] - d)); if (!L.length) return;
    const [x, d] = L[Math.floor(rand(L.length))], q = V(x, 0, this.map.Z[this.part] - d); q.y = w.heights[w.cell(q.x, q.z)]; const c = w.climb(q, e.pos); if (c && c.flow.dist[w.cell(e.pos.x, e.pos.z)] >= 0) { e.post = q; e.foot = c; }
  }

  /** Bitta bo'limda ikkinchi yiqilishdan boshlab zarar kamayadi: 20%, keyin 40%. Keyingi bo'limda yana odatdagidek */
  get ease() { return 1 - Math.min(2, Math.max(0, this.tries - 1)) * 0.2; }
  /** Yakka o'yinchi yoki butun jamoa yiqildi: ekran qorayib, shu bo'lim boshidan davom etadi */
  fell() { if (this.phase === 'done' || this.phase === 'fall') return; this.falls++; this.tries++; this.phase = 'fall'; this.t = 2.5; if (this.g.net.on) this.g.ui.toast(tr('HAMMA YIQILDI'), tr('Shu bo\u2018lim boshidan davom etasiz')); else this.g.slow = 0.45; }
  #fall(dt) {
    const g = this.g; g.slow = damp(g.slow, 1, 1.1, dt); this.t -= dt; this.#shade(this.t < 0.45); if (this.t <= 0 && g.auth) this.#restart();
  }
  #restart() {
    const g = this.g; g.sweep(); g.world.resetBarrels(); Object.assign(g, this.save, { tally: [...this.save.tally], combo: 0, slow: 1 }); this.#enter(this.part, true); this.#shade(false);
  }
  #shade(on) { if (this.dark !== on) { this.dark = on; document.body.classList.toggle('dark', on); } }
  dispose() { this.lesson?.dispose(); this.#shade(false); this.train?.dispose(); this.g.world.hold = null; this.map.onLamp = this.map.onShut = null; }

  /** Ekrandagi yo'l-yo'riq */
  get hint() { if (this.train?.phase === 'warn') return this.train.danger(this.g.player.pos) ? tr('Relsdan chiqing!') : tr('Poyezd kelyapti'); const P = this.g.player.pos, z = P.z - this.front, q = this.phase === 'fight' ? this.gen : null; if (q) return this.crank > 0.05 ? tr`Yonmoqda: ${Math.round((this.crank / GEN) * 100)}%` : tr`Generator: ${Math.max(1, Math.round(Math.hypot(P.x - q.x, P.z - q.z)))} m`; if (this.lag) return P.z < this.front - NEAR ? tr`Sheriklar kutilmoqda: ${Math.ceil(this.lag)}` : tr`Shoshiling, ${Math.ceil(this.lag)} soniya qoldi: ${Math.round(z)} m`; return this.phase === 'clear' || this.phase === 'exit' ? (z > 4 ? tr`${this.last ? tr('Chiqish') : tr('Oldinga')}: ${Math.round(z)} m` : '') : (this.phase === 'fight' || this.phase === 'ready') && z < 2.4 ? tr('Avval hamma robotni yenging') : ''; }
  get stars() { return 1 + (this.falls ? 0 : 1) + (this.g.playT <= this.level.star ? 1 : 0); }
  result() {
    const g = this.g, P = g.player; return { n: g.levelNo, name: this.level.name, stars: this.stars, falls: this.falls, time: clock(g.playT), goal: clock(this.level.star), fast: g.playT <= this.level.star, score: g.score, kills: g.kills, acc: P.shotsFired ? Math.round((P.shotsHit / P.shotsFired) * 100) : 0 };
  }
  state() { const r = (x) => Math.round(x * 100) / 100; return [this.part, PHASE.indexOf(this.phase), this.group, this.falls, r(this.t), this.power.reduce((s, v, i) => s | (v ? 1 << i : 0), 0), this.train ? this.train.state() : 0, r(this.lag), r(this.crank), r(this.g.playT)]; }
  /** Boshqa qurilmadagi holat. Oradagi xabarlar tushib qolgan yoki odam o'yinga qayta kirgan bo'lsa ham to'g'ri joydan davom etadi */
  apply([part, ph, group, falls, t, power, train, lag, crank, playT]) {
    const g = this.g, phase = PHASE[ph], open = (p) => p === 'clear' || p === 'exit' || p === 'done'; if (Math.abs(g.playT - playT) > 0.6) g.playT = playT;
    if (phase === 'fall') { if (this.phase !== 'fall') { this.part = part; this.fell(); } this.falls = falls; this.t = t; return; }
    if (this.phase === 'fall' || falls !== this.falls) { this.falls = falls; this.part = part; this.#restart(); } else if (part !== this.part) this.#enter(part, false);
    this.power.forEach((v, i) => { if (!v && power & (1 << i)) this.#lit(i); }); if (open(phase) && !open(this.phase)) this.#clear(); if (phase === 'fight' && this.phase === 'ready' && !part) g.audio.wave();
    Object.assign(this, { phase, group, t, lag, crank }); if (this.train && train) this.train.apply(train);
  }
  /** Avvalgi boshqaruvchi chiqib ketdi: davomini shu qurilma hisoblaydi. Tepada turgan otuvchilar o'z joyida qoladi */
  lead() {
    const g = this.g, w = g.world; this.gap = 0.5; this.big = g.enemies.find((e) => e.type === 'boss' && !e.grounded && e.act !== 'jump') || null;
    for (const e of g.enemies) if (e.type === 'shooter' && e.pos.y > 2) { const [x, d] = (this.parts[this.part].posts || []).reduce((a, b) => (Math.hypot(b[0] - e.pos.x, this.map.Z[this.part] - b[1] - e.pos.z) < Math.hypot(a[0] - e.pos.x, this.map.Z[this.part] - a[1] - e.pos.z) ? b : a), [99, 99]), q = V(x, 0, this.map.Z[this.part] - d); if (Math.hypot(q.x - e.pos.x, q.z - e.pos.z) > 3) continue; q.y = w.heights[w.cell(q.x, q.z)]; const c = w.climb(q, e.pos); if (c) { e.post = q; e.foot = c; } }
  }
}
