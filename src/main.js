import { tr } from './i18n.js';
import * as THREE from 'three';
import './style.css';
import { World } from './world.js';
import { bakeSky, buildEnv } from './sky.js';
import { Blobs, cheapShadows, solo } from './lite.js';
import { Post } from './render.js';
import { Player } from './player.js';
import { Enemy, prewarm, updateWrecks } from './enemies.js';
import { Effects } from './effects.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { Screens, clock } from './screens.js';
import { Range } from './range.js';
import { Net, SERVER } from './net.js';
import { Friends } from './friends.js';
import { Duel } from './duel.js';
import { Campaign } from './campaign.js';
import { LEVELS } from './levels.js';
import { Progress } from './progress.js';
import { startStats } from './stats.js';
import { PORTAL } from './portal.js';
import { buildTunnel } from './tunnel.js';
import { levelOf, applyLevel, lighten, FpsMeter } from './quality.js';
import { Touch } from './touch.js';
import { Gyro, GYRO_MODE } from './gyro.js';
import { WEAPONS, UPGRADES, advise } from './weapons.js';
import { Builder, detail, V, rand, pick, clamp, rbox, torus, damp } from './util.js';

const WAVES = [{ runner: 12 }, { runner: 12, shooter: 8 }, { runner: 13, shooter: 8, drone: 8 }, { runner: 16, shooter: 11, drone: 10 }, { boss: 1, runner: 6, drone: 4 }];
const NAMES = { runner: tr('Yuguruvchi robot'), shooter: tr('Otuvchi robot'), drone: tr('Dron'), boss: tr('BOSS'), guard: tr('Qalqonli robot'), bomber: tr('Portlovchi robot') };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('shoxli-ovchi:' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('shoxli-ovchi:' + k, JSON.stringify(v)); return true; } catch { return false; /* xotira yopiq bo'lsa ham o'yin ishlaydi */ } } };
const stats = startStats(store, SERVER, PORTAL);        // o'yin qurilishidan oldin: ocha olmaganlar ham sanalsin
const DEFAULTS = { quality: 'auto', fps: false, sens: 1, gyro: GYRO_MODE, gsens: 1.5, vol: 0.7, assist: true, full: true, motion: !matchMedia('(prefers-reduced-motion: reduce)').matches };
const SRC = ['enemy', 'boom', 'player', 'barrel'], COL = ['fire', 'blue'];
const _d = V(), _a = V(), _b = V(), _c = V();

class Game {
  constructor() {
    this.net = new Net(this); this.duel = null; this.low = matchMedia('(pointer: coarse)').matches; if (this.low) { detail.k = 0.55; cheapShadows(); } const r = this.renderer = new THREE.WebGLRenderer({ antialias: this.low, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = this.low ? 1.32 : 1.15; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; document.getElementById('view').append(r.domElement);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(64, 1, 0.08, 220); if (!this.low) { this.scene.environment = buildEnv(r); this.scene.environmentIntensity = 0.75; } this.post = new Post(r, this.low); if (this.low) { this.post.on = false; r.shadowMap.autoUpdate = false; }
    this.store = store; this.settings = { ...DEFAULTS, ...store.get('settings', {}) }; this.best = store.get('best', 0); this.name = store.get('name', ''); this.lastMode = store.get('mode', 'coop'); this.lastSize = store.get('size', 1); this.bestInfo = store.get('bestInfo', null); this.prog = new Progress(store, undefined, import.meta.env.DEV && location.search.includes('ochiq'));
    this.audio = new Sound(); this.audio.vol = this.settings.vol; this.world = new World(this.scene, this.low); if (this.low) { bakeSky(r, this.world.sky); this.blobs = new Blobs(this.scene); } this.fx = new Effects(this.scene, r, this.low); this.player = new Player(this); this.audio.head = this.player;
    this.enemies = []; this.shots = []; this.strikes = []; this.waves = []; this.queue = []; this.pickups = []; this.fuses = []; this.booms = []; this.wrecks = [];
    this.#pickupModels(); this.state = 'menu'; this.time = 0; this.meter = new FpsMeter(document.getElementById('fps')); this.meter.toggle(this.settings.fps);
    this.keys = {}; this.inp = { dx: 0, dy: 0, fire: false, aim: false }; this.#reset(); this.ui = new UI(this); this.touch = new Touch(this); this.gyro = new Gyro(this); this.scr = new Screens(this); this.pals = new Friends(this); this.#events();
    this.#level(); this.resize(); const done = prewarm(this.scene, this.low); r.setRenderTarget(this.post.on ? this.post.main : null); r.compile(this.scene, this.camera); r.setRenderTarget(null); this.#warm(); done(); this.scr.show('menu'); this.scr.invited(); document.body.classList.add('ready');
    let last = performance.now(); r.setAnimationLoop((now) => { if (this.low && now - last < 10) return;        // 120 Hz ekranda har ikkinchi kadr: batareya va qizish
      const dt = Math.min(0.05, (now - last) / 1000); this.#quality((now - last) / 1000); this.meter.tick(now); last = now; this.frame(dt); });
  }
  /** Yashirin turgan effekt va narsalarni ham bir marta chizadi: aks holda videokarta ularni birinchi otishma paytida tayyorlab, o'yin bir lahza qotadi */
  #warm() {
    const L = []; this.scene.traverse((o) => { if (o.isLight) return; L.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    try { this.draw(); } finally { for (const [o, v, c] of L) { o.visible = v; o.frustumCulled = c; } }
  }
  #pickupModels() {
    const glow = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) }), dark = this.world.mats.dark, br = this.world.mats.bronze, G = glow([0.3, 2.2, 0.8]), B = glow([0.3, 1.2, 2.6]);
    const h = new Builder(); h.add(dark, rbox(0.5, 0.5, 0.26, 0.07)); h.add(G, rbox(0.32, 0.1, 0.29, 0.02)); h.add(G, rbox(0.1, 0.32, 0.29, 0.02)); h.add(br, torus(0.42, 0.025));
    const sh = new THREE.Shape(); [[0, 0.32], [0.26, 0.22], [0.24, -0.06], [0, -0.33], [-0.24, -0.06], [-0.26, 0.22]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); const sg = (d, k) => { const q = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); q.translate(0, 0, -d / 2); q.scale(k, k, 1); return q; };
    const s = new Builder(); s.add(dark, sg(0.16, 1)); s.add(glow([1.25, 0.45, 2.7]), sg(0.2, 0.62)); s.add(br, torus(0.42, 0.025));
    const a = new Builder(); a.add(dark, rbox(0.56, 0.36, 0.34, 0.05)); a.add(br, rbox(0.6, 0.07, 0.38, 0.02), { p: [0, 0.12, 0] }); for (let i = -1; i < 2; i++) a.add(B, rbox(0.07, 0.17, 0.36, 0.02), { p: [i * 0.15, -0.05, 0] }); a.add(br, torus(0.42, 0.025)); this.proto = this.low ? { hp: solo(h.build()), ammo: solo(a.build()), shield: solo(s.build()) } : { hp: h.build(), ammo: a.build(), shield: s.build() };
  }
  addPickup(x, z, kind, temp = false, id = this.qid) { const mesh = this.proto[kind].clone(); this.scene.add(mesh); this.pickups.push({ x, z, y: this.world.ground(x, z, 0.3, 3), kind, mesh, on: true, t: 0, temp, life: 22, id }); this.qid = Math.max(this.qid, id + 1); if (temp) this.net.tell('P', id, x, z, ['hp', 'ammo', 'shield'].indexOf(kind)); }
  dropPickups() { for (const p of this.pickups) this.scene.remove(p.mesh); this.pickups.length = 0; }
  /** Maydonni robot, o'q va portlashlardan tozalaydi */
  sweep() { for (const e of this.enemies) e.dispose(); for (const w of this.wrecks) w.dispose(); this.dropPickups(); this.wrecks.length = this.enemies.length = this.shots.length = this.strikes.length = this.waves.length = this.queue.length = this.fuses.length = this.booms.length = 0; }
  #reset() {
    this.camp?.dispose(); this.camp = null; if (this.range) { this.range.dispose(); this.range = null; this.enemies.length = 0; }
    this.sweep(); this.qid = 0; this.eid = 1; this.world.resetBarrels(); if (this.mode !== 'range') for (const [x, z, k] of this.duel ? this.duel.spots : this.world.pickupSpots) this.addPickup(x, z, k); this.player.reset(); this.fx.reset(); Object.assign(this, { score: 0, kills: 0, wave: 0, combo: 0, comboT: 0, playT: 0, waveT: 3, spawnT: 0, between: true, flowT: 0, endT: 0, upT: 0, ended: false, slow: 1, ups: {}, done: 0, upN: 0, tally: [0, 0, 0, 0] });
  }

  // ---------- holat ----------
  /** Xaritani almashtiradi: 'yard' - zavod, boshqasi - level tuneli */
  setMap(id = 'yard', build) {
    if (!this.world.use(id, build)) return; const w = this.world; this.ui.remap(); this.blobs?.aim(w.map.sunDir); if (w.halos) { w.halos.uniforms.h.value = innerHeight * this.pr * 0.9; w.halos.visible = w.motes.visible; } this.renderer.shadowMap.needsUpdate = true;
  }
  /** Robotdan qolgan narsa xarita chetiga tiqilib qolmasin */
  dropAt(p) { const q = this.world.pin(_c.copy(p), 2); return [q.x, q.z]; }
  /** mode: 'game' - to'lqinlar, 'range' - shug'ullanish zonasi (faqat nishonlar), 'level' - tunel, level - LEVELS dagi yozuv */
  start(mode = 'game', level = LEVELS[0]) {
    this.net.leave(); this.duel = null; document.body.classList.remove('coop'); this.audio.init(); this.mode = mode; const lv = mode === 'level' ? level : null; this.setMap(lv ? 'level:' + lv.id : 'yard', lv && buildTunnel(lv)); this.#reset(); this.#clearInput(); this.state = 'play'; document.body.classList.toggle('range', mode === 'range'); this.scr.show('play');
    if (lv) this.#enterLevel(lv); else if (mode === 'range') { this.range = new Range(this); this.player.owned = WEAPONS.length; this.ui.toast(tr('SHUG\u2018ULLANISH'), tr('Nishonlarni sindiring, 30 soniyada qaytadi')); } else this.ui.toast(tr('TAYYORLANING'), tr('Birinchi to\u2018lqin yaqinlashmoqda')); this.lock();
  }
  /** Sheriklar bilan o'ynalganda kuchi yetmagan odamga yetishmagani vaqtincha qo'shiladi */
  #enterLevel(lv) { const p = this.prog.load(); this.level = lv; this.levelNo = LEVELS.indexOf(lv) + 1; this.between = false; this.ups = p.give(this.player, this.net.on ? p.loan(lv) : null); this.camp = new Campaign(this, lv); }
  /** Levelni ekrandan ochish. Tunel qurilguncha telefon qotib turadi, shuning uchun avval yozuv chiqadi, keyin quriladi */
  open(lv) { if (this.opening) return; this.audio.init(); this.#veil(lv, () => this.start('level', lv)); }
  #veil(lv, f) {
    if (!lv || this.world.map.id === 'level:' + lv.id) { f(); return; } const b = document.getElementById('load'), wait = (ms) => new Promise((r) => setTimeout(r, ms)); b.lastElementChild.textContent = lv.name; b.hidden = false; this.opening = true;
    // Telefonda shu bosishning o'zi to'liq ekranni ochib, ekranni yotqizadi. Avval shu tugaydi: qurilish paytida brauzer ekranni aylantira olmaydi
    wait(0).then(() => Promise.race([this.wide, wait(1500)])).then(() => setTimeout(() => { this.opening = false; try { f(); if (this.state === 'play') { this.#warm(); this.frame(1 / 60); } } finally { b.hidden = true; } }, 60));        // birinchi kadr eng og'iri, u ham yozuv ostida chiziladi
  }
  /** Onlayn o'yin (sheriklar yoki jang) hammada birga ochiladi */
  startCoop() { if (!this.opening) this.#veil(this.net.level, () => { if (this.net.room?.started && !this.net.on) this.#coop(); }); }
  #coop() {
    const lv = this.net.level; this.setMap(lv ? 'level:' + lv.id : 'yard', lv && buildTunnel(lv)); this.audio.init(); this.duel = this.net.duel ? new Duel(this) : null; this.mode = this.duel ? 'duel' : lv ? 'level' : 'game'; this.net.begin(); this.#reset(); this.duel?.place(this.player); this.#clearInput(); this.state = 'play'; document.body.classList.remove('range'); document.body.classList.add('coop'); this.scr.back = null; this.scr.show('play'); if (lv) this.#enterLevel(lv); else this.duel ? this.ui.toast(tr('TAYYORLANING'), this.duel.big ? tr('Jamoangiz yoningizda, raqib qarshi tomonda') : tr`Raqib: ${this.duel.rivals[0]}`) : this.ui.toast(tr('TAYYORLANING'), tr('Birinchi to\u2018lqin yaqinlashmoqda')); this.lock(); if (document.hidden) this.net.away(true);
  }
  /** Jang: yangi raund. Xarita va o'yinchi tiklanadi, vaqt va aniqlik davom etadi */
  newRound() { const P = this.player, { playT } = this, { shotsFired, shotsHit } = P; this.#reset(); Object.assign(P, { shotsFired, shotsHit }); this.playT = playT; this.duel.place(P); }
  /** Nishonga olish mumkin bo'lganlar */
  get foes() { return this.duel ? this.duel.mates(true).filter((m) => m.live && !m.dead) : this.enemies; }
  /** Yiqilgan o'yinchi kuzatayotgan sherik */
  get watch() { return this.duel?.watch || null; }
  /** Robot va to'lqinlarni shu qurilma hisoblaydimi */
  get auth() { return !this.net.on || this.net.host; }
  /** Tarmoqda o'yin to'xtamaydi: menyu ochiq bo'lsa ham qadam davom etadi */
  get live() { return this.state === 'play' || (this.net.on && (this.state === 'paused' || this.state === 'upgrade')); }
  resume() { this.audio.init(); this.#clearInput(); this.state = 'play'; this.scr.show('play'); this.lock(); }
  pause() { if (this.state !== 'play' || this.ended) return; this.state = 'paused'; if (this.net.on) this.#clearInput(); this.scr.show('paused'); this.unlock(); this.#hint(); }
  /** O'yindan xonaga qaytish: xona yopilmaydi */
  toLobby() { this.setMap(); this.net.stop(); this.duel = null; this.mode = 'game'; document.body.classList.remove('coop'); this.#reset(); this.state = 'menu'; this.unlock(); this.scr.back = null; this.scr.show('coop'); this.scr.lobby(); this.net.back(); }
  /** Level o'tilgani uchun bitta doimiy kuchaytirish tanlanadi, keyin done chaqiriladi */
  claim(done) {
    const P = this.player, c = this.camp, run = c ? { falls: c.falls, shotsHit: P.shotsHit, shotsCrit: P.shotsCrit } : {}, text = tr('U hamma levellarda doim sizda qoladi.');
    this.scr.upgrades(this.prog.load().choices(run), { title: tr('Doimiy kuchaytirish tanlang'), text, later: () => done(null) }, (u) => { if (this.prog.pick(u.id)) this.audio.pickup(); done(u); }); this.scr.show('upgrade');
  }
  /** Oxirgi o'yinni boshidan */
  again() { this.start(this.mode === 'level' || this.mode === 'range' ? this.mode : 'game', this.level); }
  toMenu() { this.setMap(); this.net.leave(); this.net.stop(); this.duel = null; this.mode = 'game'; document.body.classList.remove('range', 'coop'); this.#reset(); this.state = 'menu'; this.scr.show('menu'); this.unlock(); }
  lock() { if (this.touch.on) return; try { this.renderer.domElement.requestPointerLock?.()?.catch?.(() => this.#hint()); } catch { /* qulf bo'lmasa ham sichqoncha ishlaydi */ } }
  /** To'liq ekran: brauzer buni faqat bosishdan keyin ruxsat etadi, shuning uchun telefonda har bosishda tekshiriladi */
  async full() {
    if (PORTAL || !this.settings.full || document.fullscreenElement || !document.fullscreenEnabled) return;
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (this.touch.on) await screen.orientation?.lock?.('landscape');
    } catch { /* ruxsat bo'lmasa ham o'yin ishlaydi */ }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  /** Brauzer sichqonchani ushlashga ruxsat bermasa (masalan Esc'dan keyin darhol), nima qilishni aytadi */
  #hint() { const h = document.getElementById('lockHint'); h.hidden = this.touch.on || this.state !== 'play' || !!document.pointerLockElement; clearTimeout(this.hintT); this.hintT = setTimeout(() => (h.hidden = true), 5000); }
  setMode(m) { this.lastMode = m; store.set('mode', m); }
  setSize(n) { this.lastSize = n; store.set('size', n); }
  setName(n) { this.name = n; store.set('name', n); }
  resetSettings() { for (const k in DEFAULTS) this.setSetting(k, DEFAULTS[k]); }
  setSetting(k, v) { this.settings[k] = v; store.set('settings', this.settings); if (k === 'vol') this.audio.setVolume(v); if (k === 'gyro') this.gyro.sync(); if (k === 'quality') { this.#level(); this.resize(); } if (k === 'fps') this.meter.toggle(v); }
  #clearInput() { this.keys = {}; Object.assign(this.inp, { dx: 0, dy: 0, fire: false, aim: false, firePressed: false, weapon: -1, cycle: 0, jumpPressed: false, rollPressed: false, reloadPressed: false, spearPressed: false, coverPressed: false }); this.touch.clear(); }

  #events() {
    const el = this.renderer.domElement, I = this.inp; addEventListener('resize', () => this.resize());
    document.addEventListener('click', (e) => { if (this.touch.on && !e.target.closest?.('#full, #coop input')) this.wide = this.full(); });
    document.addEventListener('pointerlockerror', () => this.#hint());
    document.addEventListener('pointerlockchange', () => { this.#hint(); if (!document.pointerLockElement && this.state === 'play') this.pause(); });
    document.addEventListener('mousemove', (e) => { if (this.state !== 'play' || this.touch.on) return; I.dx += clamp(e.movementX, -250, 250); I.dy += clamp(e.movementY, -250, 250); });
    el.addEventListener('mousedown', (e) => { if (this.state !== 'play' || this.touch.on) return; if (!document.pointerLockElement) this.lock(); if (e.button === 0) I.fire = I.firePressed = true; if (e.button === 2) I.aim = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) I.fire = false; if (e.button === 2) I.aim = false; }); addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('blur', () => { this.#clearInput(); this.pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); this.net.away(document.hidden); });
    addEventListener('keydown', (e) => {
      if (this.state !== 'play') { this.scr.key(e); return; } if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'KeyC', 'KeyQ', 'KeyR'].includes(e.code) || (e.ctrlKey && !e.shiftKey)) e.preventDefault(); if (e.repeat) return; this.keys[e.code] = true;
      if (e.code === 'KeyX' || (!PORTAL && (e.code === 'ControlLeft' || e.code === 'ControlRight'))) I.coverPressed = true; if (e.code === 'Space') I.jumpPressed = true; if (e.code === 'KeyC') I.rollPressed = true; if (e.code === 'KeyR') I.reloadPressed = true; if (e.code === 'KeyQ') I.spearPressed = true; const n = /^(?:Digit|Numpad)([123])$/.exec(e.code); if (n) I.weapon = n[1] - 1; if (e.code === 'Escape' || e.code === 'KeyP') this.pause();
    });
    // Ctrl bosib turganda W bosilsa, brauzer sahifani yopib qo'ymasin: to'liq ekranda tugmalar o'yinga beriladi, boshqa payt so'raladi
    document.addEventListener('fullscreenchange', () => { const k = navigator.keyboard; if (document.fullscreenElement) k?.lock?.(['ControlLeft', 'ControlRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyQ', 'KeyC'])?.catch?.(() => {}); else k?.unlock?.(); });
    addEventListener('beforeunload', (e) => { if (this.state === 'play' && !this.touch.on && (this.keys.ControlLeft || this.keys.ControlRight)) e.preventDefault(); });
    el.addEventListener('wheel', (e) => { if (this.state !== 'play' || this.touch.on) return; e.preventDefault(); if (e.deltaY) I.cycle = Math.sign(e.deltaY); }, { passive: false });        // o'yin boshqa sayt ichida ochilganda qurol almashtirish o'sha sahifani surib yubormasin
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
  }
  resize() { const { clientWidth: w, clientHeight: h } = document.documentElement; this.hold = !!this.touch?.on && h > w && w < 700; this.touch?.pad.apply(); this.renderer.setPixelRatio(this.pr); this.renderer.setSize(w, h); this.post.size(w * this.pr, h * this.pr); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.fx.pm.uniforms.h.value = h * this.pr * 0.9; if (this.world.halos) this.world.halos.uniforms.h.value = h * this.pr * 0.9; }
  /** Tanlangan sifat darajasi. Avto rejimda aniqlik avvalgi safar topilgan qiymatdan boshlanadi */
  #level() {
    const n = this.settings.quality, q = levelOf(n, this.low); this.auto = !['low', 'mid', 'high'].includes(n); this.half = !!q.half; applyLevel(this, q);
    this.pr = Math.min(devicePixelRatio, q.pr, this.auto && this.low ? store.get('pr', 1.25) + 0.2 : 9); if (!this.low && n === 'low') this.pr = Math.min(devicePixelRatio, 1) * q.pr; this.slowT = 0; this.fps = 60; this.qLock = false; this.qFps = 0; this.eased = !this.low || !this.auto;
  }
  /** FPS pasaysa tasvir aniqligini kamaytiradi; foyda bermasa (ekran chastotasi past) qaytarib qo'yadi */
  #quality(dt) {
    if (!this.auto || dt > 0.25 || document.hidden || (this.qLock && this.eased)) return;
    this.fps += (1 / Math.max(dt, 0.001) - this.fps) * 0.04;
    this.slowT = this.fps < 48 ? this.slowT + dt : Math.max(0, this.slowT - dt);
    if (this.slowT < 2.5) return;
    this.slowT = 0;
    if (!this.eased && this.enemies.length > 3) { this.eased = true; lighten(this); return; }
    if (this.qLock) return;
    if (this.qFps && this.fps < this.qFps * 1.08) { this.pr = this.qPr; this.qLock = true; this.resize(); return; }
    if (this.pr <= 0.65) { this.qLock = true; return; }
    this.qFps = this.fps; this.qPr = this.pr; this.pr = Math.max(0.65, this.pr - 0.2); this.resize(); if (this.low) store.set('pr', this.pr);
  }

  frame(dt) {
    this.time += dt; this.net.update(dt); const live = this.live; if (this.state === 'play' && !this.hold) { if (this.gyro.read(dt, this.inp, this.player.W.zoom)) this.#gyroTip(); this.step(dt * this.slow); } else { this.inp.dx = this.inp.dy = 0; if (live && this.net.on) this.step(dt * this.slow); }
    if (this.state === 'menu') this.#menuCam(dt); else if (live) this.player.updateCamera(dt, this.camera);
    if (this.state !== 'paused' || live) this.fx.update(live ? dt * this.slow : dt);
    this.fx.setBullets(this.shots); this.fx.setMarks(this.strikes); this.world.update(dt, this.time, this.player.pos); this.audio.update(live && !this.ended, this.duel ? 0.6 : this.between || (this.camp && !this.enemies.length) ? 0.1 : clamp(0.35 + this.enemies.length * 0.08, 0, 1)); this.draw(); this.net.draw(this.camera);
  }
  /** Birinchi marta nishonga olganda giroskop borligini bir martagina aytadi */
  #gyroTip() { if (this.tipped || this.ui.toastT > 0 || (this.tipped = store.get('gyroTip', false))) return; this.tipped = true; store.set('gyroTip', true); this.ui.toast(tr('GIROSKOP'), tr('Telefonni burib mo\u2018ljalni to\u2018g\u2018rilang')); }
  draw() { if (this.blobs) this.#lite(); if (this.half && (this.odd = !this.odd)) this.renderer.shadowMap.needsUpdate = true; this.post.render(this.scene, this.camera); }
  /** Telefon: qahramonlar tagidagi soya dog'lari; soya xaritasi faqat bochka portlaganda yangilanadi */
  #lite() {
    const w = this.world, B = this.blobs, P = this.player, r = P.char.root; if (w.dirty) { w.dirty = false; this.renderer.shadowMap.needsUpdate = true; }
    B.begin(); if (r.visible) { const y = this.state === 'menu' ? 0 : P.grounded ? P.visY : w.ground(r.position.x, r.position.z, 0.3, P.pos.y); B.add(r.position.x, y, r.position.z, Math.max(0, r.position.y - y), P.low ? 0.6 : 0.46, P.low ? 0.8 : 1.9); }
    for (const m of this.net.mates.values()) if (m.live) { const y = w.ground(m.pos.x, m.pos.z, 0.3, m.pos.y + 0.1); B.add(m.pos.x, y, m.pos.z, Math.max(0, m.pos.y - y), m.low || m.dead ? 0.6 : 0.46, m.low || m.dead ? 0.8 : 1.9); }
    for (const e of this.enemies) { if (e.type === 'target') { if (e.rail && e.root.visible) B.add(e.pos.x, 0, e.pos.z, 0, 0.3, 1.2); continue; } const p = e.pos, y = e.type !== 'drone' && e.grounded ? p.y : w.ground(p.x, p.z, 0.3, p.y); B.add(p.x, y, p.z, Math.max(0, p.y - y), e.T.r, e.type === 'drone' ? 0.3 : e.T.h * 0.85); } B.end();
  }
  #menuCam(dt) {
    const p = this.player, a = 0.42 + Math.sin(this.time * 0.22) * 0.5; p.facing = 0; p.char.root.position.set(0, 0, 13); p.char.root.rotation.y = 0; p.char.root.visible = true; p.char.update(dt, {});
    const wide = innerWidth > innerHeight, off = wide ? -0.95 : 0, c = this.camera; c.position.set(Math.sin(a) * 4.3, 1.35, 13 + Math.cos(a) * 4.3); c.lookAt(Math.cos(a) * off, 1.15, 13 - Math.sin(a) * off); if (c.fov !== 42) { c.fov = 42; c.updateProjectionMatrix(); }
  }

  // ---------- o'yin qadami ----------
  step(dt) {
    const I = this.inp, K = this.keys, on = (...c) => (c.some((k) => K[k]) ? 1 : 0); I.fwd = on('KeyW', 'ArrowUp'); I.back = on('KeyS', 'ArrowDown'); I.left = on('KeyA', 'ArrowLeft'); I.right = on('KeyD', 'ArrowRight'); I.sprint = on('ShiftLeft', 'ShiftRight'); I.amp = 1;
    const T = this.touch; if (T.on && (T.x || T.y)) { I.fwd = T.y; I.right = T.x; I.back = I.left = 0; I.sprint = T.sprint; I.amp = T.amp; }
    if (this.bot) this.bot(I, dt);
    if (this.duel?.still) { I.fwd = I.back = I.left = I.right = 0; I.fire = I.firePressed = I.jumpPressed = I.rollPressed = I.spearPressed = I.coverPressed = false; }
    if (I.firePressed && this.watch) this.duel.turn(); this.playT += dt; this.player.update(dt, I); I.dx = I.dy = 0; I.firePressed = I.jumpPressed = I.rollPressed = I.reloadPressed = I.spearPressed = I.coverPressed = false; I.weapon = -1; I.cycle = 0;
    if (this.range) { this.range.update(dt); this.player.reserve = 270; this.player.hp = this.player.maxHp; } else if ((this.flowT -= dt) <= 0) { this.flowT = 0.2; if (this.auth && !this.duel) { const L = this.net.team(), A = L.filter((p) => !p.dead); this.world.updateFlow((A.length ? A : L).map((p) => p.pos)); } }
    for (const e of [...this.enemies]) if (!e.dead) e.update(dt); updateWrecks(this, dt); this.#separate(); this.#shots(dt); this.#hazards(dt); this.#pickups(dt);
    if ((this.comboT -= dt) <= 0) this.combo = 0; if (this.duel) this.duel.update(dt); else if (this.camp) this.camp.update(dt); else this.#waves(dt); this.ui.update(dt); T.update(this.player);
    if (this.net.on && !this.duel && !this.ended && this.net.host && this.net.lost(dt)) { if (this.camp) this.camp.fell(); else { this.ended = 'lose'; this.endT = 2; } }
    if (this.net.on && !this.ended && this.done > this.upN && this.upT <= 0 && this.state !== 'upgrade') this.upT = 1.8;
    if (this.state === 'upgrade' && !this.between) document.querySelector('#cards .card')?.click();        // kechikkanga birinchi kuchaytirish beriladi
    if (this.ended === 'lose') this.slow = damp(this.slow, 1, 1.1, dt);        // zarba sekin, yiqilish odatdagi tezlikda
    if (this.ended && (this.endT -= dt) <= 0) this.#finish();
    else if (this.upT > 0 && (this.upT -= dt) <= 0 && !this.ended) this.offerUpgrade();
  }
  #separate() {
    if (this.range) return; if (this.duel) { const P = this.player; if (!P.dead && !P.act) for (const f of this.net.mates.values()) if (f.live && !f.dead && Math.abs(f.pos.y - P.pos.y) < 1.2) this.#push(f.pos, P.pos, 0.8, 0); return; }
    const E = this.enemies, M = this.net.host ? [...this.net.mates.values()].filter((m) => m.live && !m.dead) : []; for (let i = 0; i < E.length; i++) { const a = E[i]; if (a.type !== 'drone') for (const m of M) if (Math.abs(a.pos.y - m.pos.y) < 1.2) this.#push(a.pos, m.pos, a.T.r + 0.42, a.type === 'boss' ? 0 : 1, true); if (a.type === 'drone') { for (let j = i + 1; j < E.length; j++) if (E[j].type === 'drone') this.#push(a.pos, E[j].pos, 1.7, 0.5); continue; } for (let j = i + 1; j < E.length; j++) { const b = E[j]; if (b.type !== 'drone') this.#push(a.pos, b.pos, a.T.r + b.T.r + 0.1, a.type === 'boss' ? 0 : b.type === 'boss' ? 1 : 0.5); } if (Math.abs(a.pos.y - this.player.pos.y) < 1.2 && !this.player.act) this.#push(a.pos, this.player.pos, a.T.r + 0.42, a.type === 'boss' ? 0 : 0.8); }
    this.#unwedge();
  }
  /** Itarilganlar devorga kirib qolmasin: avval o'yinchi devordan chiqariladi, joy yetmasa robot orqaga suriladi */
  #unwedge() {
    if (!this.pushed) return; this.pushed = false; const w = this.world, P = this.player, p = P.pos, E = this.enemies; if (!P.act) { w.resolve(p, 0.38, 1.2); const h = w.hold; if (h) p.z = clamp(p.z, h[0], h[1]); }
    for (const e of E) { if (e.type === 'drone' || e.type === 'target' || e.net) continue; if (!P.act && Math.abs(e.pos.y - p.y) < 1.2) this.#push(e.pos, p, e.T.r + 0.42, 1, true); if (e.act !== 'jump') w.resolve(e.pos, e.T.r, e.T.h); } this.pushed = false;
  }
  #push(a, b, r, share, one) { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= r || d < 1e-4) return; this.pushed = true; const k = (r - d) / d; a.x -= dx * k * share; a.z -= dz * k * share; if (!one) b.x += dx * k * (1 - share), b.z += dz * k * (1 - share); }

  /** Dunyo va dushmanlar bo'ylab nur */
  trace(o, d, max, skip) { const h = this.world.raycast(o, d, max); let best = h; for (const e of this.enemies) { if (e.dead || skip?.includes(e)) continue; const r = e.ray(o, d, best ? best.t : max); if (r) best = { t: r.t, enemy: e, crit: r.crit, block: r.block }; } if (this.duel) for (const m of this.foes) { if (skip?.includes(m)) continue; const r = m.ray(o, d, best ? best.t : max); if (r) best = { t: r.t, enemy: m, crit: r.crit }; } return best; }
  enemyShot(p, v, dmg, r, e) { if (this.shots.length >= 120) return; this.shots.push({ p, v, dmg, r, l: 4 }); if (e) this.net.tell('s', e.id, p.x, p.y, p.z, v.x, v.y, v.z, dmg, r); }
  #shots(dt) {
    const P = this.player, c = P.center(_a); for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], len = s.v.length() * dt; _d.copy(s.v).normalize(); s.l -= dt; const h = this.world.raycast(s.p, _d, len + s.r); let hit = false;
      _b.subVectors(c, s.p); const t = clamp(_b.dot(_d), 0, len); _b.copy(s.p).addScaledVector(_d, t); const dx = _b.x - c.x, dz = _b.z - c.z, dy = _b.y - c.y;
      if (!P.dead && dx * dx + dz * dz < (0.38 + s.r) ** 2 && Math.abs(dy) < (P.low ? 0.6 : 1) && (!h || t <= h.t)) { hit = P.hurt(s.dmg, s.p.clone().addScaledVector(_d, -4)); if (P.shieldT > 0) hit = 'shield'; }
      if (!hit) for (const m of this.net.mates.values()) {        // sherikka tekkan o'q shu yerda so'nadi, zararni u o'zi hisoblaydi
        if (!m.live || m.dead || m.away) continue; const q = m.center(_c); _b.subVectors(q, s.p); const n = clamp(_b.dot(_d), 0, len); _b.copy(s.p).addScaledVector(_d, n); if ((_b.x - q.x) ** 2 + (_b.z - q.z) ** 2 < (0.38 + s.r) ** 2 && Math.abs(_b.y - q.y) < (m.low ? 0.6 : 1) && (!h || n <= h.t)) { hit = m.shieldT > 0 ? 'shield' : true; break; }
      }
      if (hit) this.fx.burst(_b, 10, 5, hit === 'shield' ? 'violet' : 'red', { life: 0.3, size: 0.1 }); else if (h) { _b.copy(s.p).addScaledVector(_d, h.t); this.fx.burst(_b, 7, 4, 'red', { life: 0.3, size: 0.09, dir: h.normal }); if (h.col?.barrel && this.auth) this.damageBarrel(h.col.barrel, 8); }
      if (hit || h || s.l <= 0) this.shots.splice(i, 1); else s.p.addScaledVector(s.v, dt);
    }
  }
  shockwave(p, r, dmg) { this.waves.push({ p: p.clone(), r: 1, R: r, dmg, hit: false }); this.fx.ring(p.clone().setY(p.y + 0.12), r, 'fire', 1); this.net.tell('v', p.x, p.y, p.z, r, dmg); }
  /** Boss yerga urdi */
  slam(p, size, shake, vol) { this.fx.explosion(p, size); this.fx.addShake(shake); this.audio.explode(p, vol); this.net.tell('o', p.x, p.y, p.z, size, shake, vol); }
  /** Boss raketa uchirdi */
  launch(o) { this.fx.flash(o, 2, 'fire', 0.12); this.audio.spear(); for (let i = 0; i < 14; i++) this.fx.emit(o, _b.set(rand(-0.6, 0.6), 14 + i * 1.4, rand(-0.6, 0.6)), 0.6, 0.4, 'fire'); this.net.tell('l', o.x, o.y, o.z); }
  strike(p, r, t, dmg, quiet = false) { this.net.tell('t', p.x, p.y, p.z, r, t, dmg, quiet); if (!quiet) { this.world.pin(p, 1); p.y = this.world.ground(p.x, p.z, 0.3, p.y + 0.5); } this.strikes.push({ p, r, t, T: t, dmg, quiet }); }
  #hazards(dt) {
    const P = this.player; for (let i = this.waves.length - 1; i >= 0; i--) { const w = this.waves[i]; w.r += 13 * dt; const d = Math.hypot(P.pos.x - w.p.x, P.pos.z - w.p.z); if (!w.hit && Math.abs(d - w.r) < 0.7 && P.pos.y < w.p.y + 0.55) { w.hit = true; if (P.hurt(w.dmg, w.p)) { P.vel.y = 6; } } if (w.r > w.R) this.waves.splice(i, 1); }
    for (let i = this.strikes.length - 1; i >= 0; i--) { const s = this.strikes[i]; s.t -= dt; if (s.t < 0.35 && !s.quiet) this.fx.emit(_a.copy(s.p).setY(s.p.y + s.t * 60), _b.set(0, 0, 0), 0.25, 0.7, 'fire'); if (s.t <= 0) { this.strikes.splice(i, 1); if (!s.quiet) this.explode(s.p.clone().setY(s.p.y + 0.3), s.r, s.dmg, 'enemy'); } }
    for (let i = this.booms.length - 1; i >= 0; i--) { const b = this.booms[i]; b.t -= dt; if (b.t <= 0) { this.booms.splice(i, 1); if (b.by === undefined) this.explode(b.p, 3.8, 60 * P.dmgK, 'boom'); else this.explode(b.p, 3.8, 95, 'barrel', 'fire', b.by, !this.auth); } }
    for (let i = this.fuses.length - 1; i >= 0; i--) { const f = this.fuses[i]; f.t -= dt; if (f.t <= 0) { this.fuses.splice(i, 1); if (f.b.alive) { this.net.tell('B', this.world.barrels.indexOf(f.b), f.by); this.world.removeBarrel(f.b); this.explode(V(f.b.x, 0.7, f.b.z), 5, 95, 'barrel', 'fire', f.by); } } }
  }
  /** by - kim portlatgani, far - boshqa qurilmada hisoblangan portlash: bu yerda faqat ko'rinishi va o'yinchiga ta'siri */
  explode(p, r, dmg, src, col = 'fire', by = this.net.slot, far = false) {
    if (typeof src === 'number') src = SRC[src]; if (typeof col === 'number') col = COL[col]; if (!far && (src === 'boom' || src === 'player')) this.net.say('e', p.x, p.y, p.z, r, SRC.indexOf(src), COL.indexOf(col));
    this.fx.explosion(p, r, col); this.audio.explode(p, r / 4.5); const P = this.player; this.fx.addShake(clamp(0.75 - p.distanceTo(P.pos) / 26, 0, 0.7));
    const fall = (c) => { const d = p.distanceTo(c); return d > r ? 0 : 1 - 0.65 * (d / r); };
    if (src !== 'enemy' && !far) for (const e of [...this.enemies]) { if (e.dead || (e.type === 'target' && !e.out)) continue; const c = e.center(V()), pad = e.type === 'boss' ? 1.2 : 0.4, k = fall(c.addScaledVector(_d.subVectors(p, c).normalize(), Math.min(pad, p.distanceTo(c)))); if (k > 0) this.damageEnemy(e, dmg * k * (e.type === 'boss' ? 0.75 : e.type === 'guard' ? 1.4 : 1), false, V().subVectors(e.pos, p).setY(0).normalize(), 9 * k, by); }
    const D = this.duel, other = far && src === 'player', M = D && by !== this.net.slot && this.net.mates.get(by), foe = other && !!M?.foe, k = src === 'boom' || (other && !foe) || (M && !M.foe) ? 0 : fall(P.center(_a)); if (k > 0) { const n = Math.round(src === 'enemy' ? dmg : dmg * k * (foe ? 1 : src === 'player' ? 0.12 : D ? 0.75 : 0.3)); if (D) D.by = by; if (P.hurt(n, p) && foe) this.net.say('w', n, by); }
    if (!far && (src !== 'enemy' || this.auth)) for (const b of this.world.barrels) if (b.alive && Math.hypot(b.x - p.x, b.z - p.z) < r) this.damageBarrel(b, 99, 0.18, by);
  }
  /** Zanjirli chaqmoq: eng yaqin n ta robotga ketma-ket sakraydi */
  chain(from, n, dmg) {
    const seen = new Set([from]); let a = from.center(V());
    for (let i = 0; i < n; i++) {
      let best = null, bd = 9; for (const e of this.enemies) { if (e.dead || seen.has(e)) continue; const d = e.center(_b).distanceTo(a); if (d < bd) { bd = d; best = e; } }
      if (!best) break; seen.add(best); const b = best.center(V()); this.fx.bolt(a, b); this.net.say('z', a.x, a.y, a.z, b.x, b.y, b.z); this.audio.zap(b); this.damageEnemy(best, dmg, false, _d.subVectors(b, a).setY(0).normalize().clone(), 1); a = b;
    }
  }
  damageBarrel(b, d, delay = 0.05, by = this.net.slot) { if (!b?.alive || b.hp <= 0) return; if (!this.auth) { this.net.say('b', this.world.barrels.indexOf(b), d); return; } b.hp -= d; if (b.hp <= 0) this.fuses.push({ b, t: delay, by }); }
  damageEnemy(e, dmg, crit, dir, push = 1.6, by = this.net.slot) {
    const mine = by === this.net.slot; if (this.duel) { if (this.duel.phase !== 'fight') return; this.net.say('H', this.duel.round, dmg, e.slot); if (e.shieldT > 0) { e.bubble.hit(this.player.pos, e.center(V())); return; } this.duel.dealt += dmg; e.char.hurt = 1; this.ui.hit(crit, false); this.audio.hit(crit); return; }        // jonini raqibning o'zi kamaytiradi
    if (e.dead) return; if (e.type === 'target') { this.#broke(e, dir); return; }
    if (!this.auth) { this.net.say('h', e.id, dmg, crit ? 1 : 0, dir.x, dir.z, push); e.hurt(dir, dmg, crit); this.ui.hit(crit, false); this.audio.hit(crit); return; }        // jonini host kamaytiradi
    e.hp -= dmg; e.hurt(dir, dmg, crit); if (e.type !== 'boss') e.push.addScaledVector(dir, push).setY(0); const kill = e.hp <= 0; if (mine) { this.ui.hit(crit, kill); this.audio.hit(crit); } if (!kill) return;
    this.combo++; this.comboT = 4; const pts = Math.round(e.T.score * (1 + Math.min(this.combo - 1, 10) * 0.1) * (crit ? 1.25 : 1)); this.score += pts; this.net.tell('k', e.id, crit ? 1 : 0, dir.x, dir.z, push, by, pts); this.fell(e, crit, dir, push, by, pts);
  }
  /** Qalqonga otilyapti: birinchi marta nima qilish kerakligi aytiladi */
  blocked(e) { if (this.shTip2 || this.ui.toastT > 0 || (this.blockN = (this.blockN || 0) + 1) < 5) return; this.shTip2 = true; this.ui.toast(tr('QALQON'), tr('Yonidan o\u2018ting yoki nayza oting')); }
  /** Robotni hech kim urmadi: o'zi portladi yoki poyezd urdi. Ochko berilmaydi */
  burst(e, dir = _d.set(0, 0, 1).clone(), push = 2) { if (e.dead) return; e.dead = true; this.net.tell('k', e.id, 0, dir.x, dir.z, push, -1, 0); this.fell(e, false, dir, push, -1, 0); }
  /** Robot yo'q qilindi: hamma qurilmada bir xil. by - kim urgani (-1 - hech kim) */
  fell(e, crit, dir, push, by, pts) {
    if (e.type === 'bomber') { const c = e.center(V()); if (by < 0 && e.act === 'fuse') this.explode(c, 3.6, 30, 'enemy', 'fire', this.net.slot, !this.auth); else this.booms.push({ p: c, t: 0.07, by: Math.max(0, by) }); }
    const P = this.player, mine = by === this.net.slot; e.dead = true; this.kills++; if (by >= 0) this.tally[by]++; if (mine) { if (!this.auth) this.ui.hit(crit, true); this.audio.kill(); } if (mine && P.leech && !P.dead && P.hp < P.maxHp) { const h = Math.min(P.leech, P.maxHp - P.hp); P.hp += h; this.ui.float('+' + Math.ceil(h), 'heal'); } if (by >= 0) this.ui.feed(`${mine ? '' : this.net.name(by) + ': '}${NAMES[e.type]}${crit ? tr(' \u2022 aniq zarba') : ''}  +${pts}`);
    const c = e.center(); this.fx.explosion(c, e.type === 'boss' ? 6 : 1.5); this.fx.debris(c, e.type === 'boss' ? 40 : 5, 6, e.type === 'boss' ? 0.3 : 0.13); this.audio.explode(c, e.type === 'boss' ? 2 : 0.55); e.wreck(dir, 2.2 + Math.min(4, push * 0.6)); this.enemies.splice(this.enemies.indexOf(e), 1);
    if (mine && e.type !== 'boss' && Math.random() < P.boom) this.booms.push({ p: c.clone(), t: 0.12 });
    if (e.type === 'boss') { this.booms.length = 0; this.fx.addShake(1); this.slow = 0.35; this.queue.length = 0; this.shots.length = this.strikes.length = this.waves.length = 0; for (const o of [...this.enemies]) { o.dead = true; this.fx.explosion(o.center(), 1.5); o.wreck(_d.set(rand(-1, 1), 0, rand(-1, 1)), 3); } this.enemies.length = 0; if (this.camp) { this.player.invuln = 2.5; this.camp.bossDown(); return; } this.ended = 'win'; this.endT = 1.3; this.player.invuln = 99; return; }
    if (!this.auth) return; const need = this.net.team().some((p) => p.hp < p.maxHp * 0.4); if (this.pickups.filter((x) => x.temp).length < 4 && Math.random() < (need ? 0.28 : 0.18)) this.addPickup(...this.dropAt(e.pos), Math.random() < 0.14 ? 'shield' : need || (this.player.reserve > 90 && Math.random() < 0.5) ? 'hp' : 'ammo', true);
  }
  /** Shug'ullanish: nishon sindi */
  #broke(e, dir) {
    const c = e.center(V()), [, pts, txt] = this.range.hit(e, dir); this.enemies.splice(this.enemies.indexOf(e), 1); this.kills++; this.combo++; this.comboT = 4; const n = Math.round(pts * (1 + Math.min(this.combo - 1, 10) * 0.1)); this.score += n;
    this.ui.hit(pts === 100, true); this.audio.smash(c); if (pts === 100) this.audio.kill(); this.fx.burst(c, 10, 4, 'spark', { life: 0.35, size: 0.1 }); this.ui.feed(`${txt ? txt + '  ' : tr('Nishon  ')}+${n}`);
  }
  #pickups(dt) {
    const P = this.player; for (let i = this.pickups.length - 1; i >= 0; i--) {
      const q = this.pickups[i]; q.t += dt; if (!q.on) { if (q.t > (q.kind === 'shield' ? 45 : 28)) { q.on = true; q.mesh.visible = true; } continue; }
      q.mesh.position.set(q.x, q.y + 0.75 + Math.sin(this.time * 2.4 + q.x) * 0.09, q.z); q.mesh.rotation.y = this.time * 1.6; if (q.temp && q.t > q.life - 4) q.mesh.visible = Math.sin(q.t * 16) > -0.3;
      const want = q.kind === 'hp' ? P.hp < P.maxHp : q.kind === 'shield' ? P.shieldT <= 0 : P.reserve < 270; if (want && !P.dead && Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < 1.15 && Math.abs(P.pos.y - q.y) < 1.6) { if (q.kind === 'hp') { this.ui.healed(Math.round(Math.min(35, P.maxHp - P.hp))); P.hp = Math.min(P.maxHp, P.hp + 35); } else if (q.kind === 'shield') { P.shieldOn(); if (!this.shTip) { this.shTip = true; this.ui.toast(tr('QALQON'), tr`${P.shieldMax} soniya zarar tegmaydi`); } } else P.reserve = Math.min(270, P.reserve + 60); this.audio.pickup(); this.ui.feed(q.kind === 'hp' ? tr('+35 jon') : q.kind === 'shield' ? tr`Qalqon: ${P.shieldMax} soniya` : tr`+${Math.floor(60 / P.W.cost)} o\u2018q`); this.net.say('p', q.id); this.fx.burst(q.mesh.position, 14, 3, { hp: 'green', ammo: 'blue', shield: 'violet' }[q.kind], { life: 0.5, size: 0.12, grav: -2 }); q.on = false; q.t = 0; q.mesh.visible = false; }
      if (q.temp && (!q.on || q.t > q.life)) { this.scene.remove(q.mesh); this.pickups.splice(i, 1); }
    }
  }

  // ---------- to'lqinlar ----------
  remaining() { return !this.auth ? this.net.left : this.camp ? this.camp.left : this.enemies.length + this.queue.length; }
  spawn(type) {
    if (this.camp) return this.camp.spawn(type);
    const L = this.net.team(), gs = this.world.gates.map((g) => ({ g, d: Math.min(...L.map((p) => Math.hypot(g.x - p.pos.x, g.z - p.pos.z))) })).sort((a, b) => b.d - a.d), g = type === 'boss' ? gs[0].g : pick(gs.slice(0, 3)).g, o = type === 'boss' ? 0 : rand(-2.2, 2.2);
    const e = new Enemy(this, type, g.x + g.dz * o, g.z + g.dx * o, type === 'boss' ? 1 + (L.length - 1) * 0.7 : (1 + (this.wave - 1) * 0.08) * (1 + (L.length - 1) * 0.12)); e.id = this.eid++; this.enemies.push(e); this.spawnFx(e); return e;
  }
  spawnFx(e) {
    const type = e.type; if (this.camp) { if (type === 'boss') { this.audio.roar(e.pos); this.ui.toast(tr('BOSS'), tr('Yadrosi va boshiga oting')); } return; }        // tunelda robot qorong'idan chiqib keladi
    this.fx.burst(e.center(), 18, 4, 'red', { life: 0.5, size: 0.2, grav: 0 }); this.fx.ring(V(e.pos.x, 0.08, e.pos.z), type === 'boss' ? 5 : 1.8, 'red'); this.audio.tone({ dur: 0.3, f: 120, f2: 420, type: 'sawtooth', v: 0.1, pos: e.pos });
  }
  waveToast(n) { this.audio.wave(); this.ui.toast(this.wave === 5 ? tr('SO\u2018NGGI TO\u2018LQIN') : tr`${this.wave}-TO\u2018LQIN`, this.wave === 5 ? tr('Boss keldi: ko\u2018k yadrosi va boshini nishonga oling') : tr`${n} ta dushman`); }
  /** To'lqin tugadi. n - nechta to'lqin tozalangani */
  cleared(n = this.done + 1) { this.done = n; this.shots.length = 0; this.ui.toast(tr('TO\u2018LQIN TOZALANDI'), tr`+${this.wave * 250} ochko`); if (this.net.on) this.player.revive(0.5); }
  #waves(dt) {
    if (this.ended || this.range || !this.auth || (this.player.dead && !this.net.on)) return; const more = this.net.team().length - 1;
    if (this.between) { if (this.net.on && this.done && !this.net.chosen(dt)) return; if ((this.waveT -= dt) <= 0) { this.between = false; this.wave++; this.queue = Object.entries(WAVES[this.wave - 1]).flatMap(([t, n]) => Array(t === 'boss' ? 1 : Math.round(n * (1 + more * 0.6))).fill(t)).sort((a, b) => (b === 'boss') - (a === 'boss') || Math.random() - 0.5); this.spawnT = 0; this.waveToast(this.queue.length); } return; }
    if (this.queue.length && this.enemies.length < 6 + this.wave + more * 2 && (this.spawnT -= dt) <= 0) { this.spawn(this.queue.shift()); this.spawnT = rand(0.7, 1.5) / (1 + more * 0.5); }
    if (!this.queue.length && !this.enemies.length) { this.between = true; this.waveT = this.net.on ? 3 : 99; this.score += this.wave * 250; this.cleared(); this.upT = 1.8; }
  }
  upgradeList() { const P = this.player; return UPGRADES.map((u) => ({ ...u, n: this.ups[u.id] || 0, rows: u.rows(P) })); }
  /** 3 ta tasodifiy kuchaytirish; jon kam bo'lsa, zirh albatta chiqadi */
  drawUpgrades() {
    const all = this.upgradeList().filter((u) => u.n < u.max); for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    const P = this.player, hp = all.findIndex((u) => u.id === 'hp'); if (P.hp < P.maxHp * 0.35 && hp > 2) all[1] = all[hp]; const L = all.slice(0, 3), A = advise(L, P, (this.net.on ? this.upN + 1 : this.wave) + 1); for (const u of L) if (u.id === A.id) u.why = A.why; return L;
  }
  offerUpgrade() {
    const P = this.player; this.state = 'upgrade'; this.scr.back = null; if (this.net.on) this.#clearInput(); this.unlock(); const gun = WEAPONS[P.owned]; if (gun) P.owned++;
    this.scr.upgrades(this.drawUpgrades(), { gun, wave: this.net.on ? this.upN + 1 : this.wave }, (u) => { if (this.state !== 'upgrade') return; u.f(P); P.dmgK *= 1.15; this.ups[u.id] = u.n + 1; P.reserve = Math.max(P.reserve, 150); P.hp = Math.min(P.maxHp, P.hp + 20); this.upN++; if (!this.net.on) this.waveT = 3; this.audio.pickup(); this.resume(); if (gun) this.ui.toast(tr('YANGI QUROL'), `${gun.name}: ${gun.info}`); }); this.scr.show('upgrade');
  }
  onPlayerDead(x, z) { if (this.net.on) { const D = this.duel, by = D?.by ?? -1; if (by === -2) return; this.net.say('d', x, z, by); D?.fell(this.net.slot, by); return; } if (this.camp) { this.camp.fell(); return; } this.ended = 'lose'; this.endT = 2.7; this.slow = 0.4; }
  #finish() {
    const win = this.ended === 'win', P = this.player; if (this.camp) { this.state = 'end'; const c = this.camp, r = c.result(); this.scr.endLevel({ ...r, team: this.net.on ? this.#team() : null, got: this.prog.finish(c.level, { falls: c.falls, fast: r.fast, time: Math.round(this.playT) }) }); this.scr.show('end'); this.unlock(); this.audio.win(); if (this.net.on) this.net.finish(); return; } if (this.duel) { this.#finishDuel(); return; } if (this.net.on) { this.#finishCoop(win); return; } if (win) this.score += Math.round(P.hp * 10); const prev = this.best, record = this.score > prev, time = clock(this.playT); if (record) { this.best = this.score; this.bestInfo = { win, wave: this.wave, time }; store.set('best', this.best); store.set('bestInfo', this.bestInfo); }
    this.state = 'end'; this.scr.end(win, { score: this.score, prev, kills: this.kills, wave: this.wave, record, acc: P.shotsFired ? Math.round((P.shotsHit / P.shotsFired) * 100) : 0, time }); this.scr.show('end'); this.unlock(); win ? this.audio.win() : this.audio.lose();
  }
  #finishDuel() {
    const D = this.duel, P = this.player; this.state = 'end'; this.scr.endDuel(this.ended, { mine: D.mine, theirs: D.theirs, me: D.side, res: D.res, quit: D.quit, big: D.big, foe: D.big ? tr('Raqib jamoa') : D.rivals[0], list: Object.values(D.names).map((x) => ({ slot: x.s, name: x.n, me: x.s === this.net.slot, foe: x.t !== D.side, kills: D.kills[x.s] })), acc: P.shotsFired ? Math.round((P.shotsHit / P.shotsFired) * 100) : 0, dealt: Math.round(D.dealt), time: clock(this.playT) });
    this.scr.show('end'); this.unlock(); this.ended === 'win' ? this.audio.win() : this.audio.lose(); this.net.finish();
  }
  /** Kim nechta robotni yo'q qildi */
  #team() { return this.net.room.list.map((x) => ({ slot: x.s, name: x.n, me: x.s === this.net.slot, kills: this.tally[x.s] || 0 })); }
  /** Jamoaviy natija: yakka rekordga qo'shilmaydi */
  #finishCoop(win) {
    const P = this.player, team = this.#team(); this.state = 'end';
    this.scr.end(win, { score: this.score, prev: 0, kills: this.kills, wave: this.wave, record: false, acc: P.shotsFired ? Math.round((P.shotsHit / P.shotsFired) * 100) : 0, time: clock(this.playT), team }); this.scr.show('end'); this.unlock(); win ? this.audio.win() : this.audio.lose(); this.net.finish();
  }
}

/** O'yin ocha olmasa yoki grafika to'xtasa: sabab va keyingi qadam */
function fail(text) { stats.broken = true; const b = document.getElementById('boot'); b.className = 'fail'; b.setAttribute('role', 'alert'); document.body.dataset.screen = 'boot'; document.querySelectorAll('.screen').forEach((s) => (s.hidden = true)); document.getElementById('bootT').textContent = text; const r = document.getElementById('bootB'); r.hidden = false; r.onclick = () => location.reload(); r.focus(); }
function boot() {
  try {
    const game = new Game(); stats.watch(game); if (import.meta.env.DEV) window.game = game;
    game.renderer.domElement.addEventListener('webglcontextlost', () => { game.pause(); game.unlock(); game.state = 'fail'; fail(tr('Videokarta javob bermay qoldi, shu sabab o\u2018yin to\u2018xtadi. Qayta oching: rekord va sozlamalar saqlangan.')); });
  } catch (e) { console.error(e); fail(tr('O\u2018yin ochilmadi. Chrome yoki Edge\u2019ning yangi versiyasidan foydalaning va brauzer sozlamalarida \u201cgrafik tezlashtirish\u201d yoqilganini tekshiring.')); }
}
setTimeout(boot, 60);      // avval "Yuklanmoqda" yozuvi chizilsin
