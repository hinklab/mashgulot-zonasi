// Onlayn sinov: bitta sahifada bir nechta o'yinchi (iframe). Brauzerda import('/simnet.js') orqali ishlaydi, o'yinga kirmaydi
import { makeBot, levelBot } from '/sim.js';
export const F = [], W = (ms) => new Promise((r) => setTimeout(r, ms)), G = (i) => F[i].contentWindow.game;
export const NAMES = ['Abdulloh_2009', 'Vali', 'Sardor', 'Jasur', 'Dilshodbek', 'Kamola', 'Bobur', 'Muhammadali77'];
export function reset() { window.game?.renderer.setAnimationLoop(null); for (const f of F) { clearInterval(f.tick); f.remove(); } F.length = 0; document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;background:#222;display:flex;flex-wrap:wrap;align-content:flex-start;overflow:auto'; }
/** n ta o'yinchi. Kadrlar taymer bilan yuradi, shuning uchun oyna yashirin bo'lsa ham ishlaydi */
export async function mk(n, w = 740, h = 360) {
  for (let i = 0; i < n; i++) {
    sessionStorage.clear(); const f = document.createElement('iframe'); f.style.cssText = `width:${w}px;height:${h}px;border:0;flex:none`; f.src = '/?p=' + F.length; document.body.append(f); await new Promise((r) => (f.onload = r)); for (let k = 0; k < 100 && !f.contentWindow.game; k++) await W(50);
    const g = f.contentWindow.game; g.renderer.setAnimationLoop(null); g.audio.init = () => {}; g.pause = () => {}; g.lock = () => {}; let last = performance.now(); f.err = []; f.contentWindow.addEventListener('error', (e) => f.err.push(e.message));
    f.tick = setInterval(() => { const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t; if (f.stop) return; try { g.frame(dt); } catch (e) { if (f.err.length < 5) f.err.push(e.stack.slice(0, 300)); } }, 33); F.push(f);
  }
}
/** Sekin kompyuterda chizish xabarlarni kechiktiradi: hisobni tekshirganda o'chirib qo'yiladi */
export const render = (on) => F.forEach((f, i) => { if (on) delete G(i).draw; else G(i).draw = () => {}; });
export const bots = (sk) => F.forEach((f, i) => (G(i).bot = sk ? makeBot(G(i), sk) : null));
export const $ = (i, id) => F[i].contentDocument.getElementById(id);
export const snap = () => F.map((f, i) => { const g = G(i), D = g.duel; return D ? [D.round, D.phase, +D.t.toFixed(1), D.score, D.alive.join(':'), Math.round(g.player.hp), D.kills.join('')].join(' ') : g.state; });
export async function until(f, ms) { const t = performance.now(); while (!f() && performance.now() - t < ms) await W(50); return Math.round(performance.now() - t); }
export const cut = (i) => { const w = F[i].contentWindow; w.RW ||= w.WebSocket; w.WebSocket = function () { throw new Error('off'); }; G(i).net.ws.close(); };
export const heal = (i) => { const w = F[i].contentWindow; w.WebSocket = w.RW; };
/** Vaqtni k marta tezlashtiradi (chizmasdan): level bir daqiqadan tezroq sinaladi. Server soniyasiga 60 xabardan ortig'ini olmaydi, shuning uchun k 3 dan oshmasin */
export function fast(k) {
  for (const f of F) { const w = f.contentWindow, g = w.game, t0 = performance.now(); w.performance.now = () => t0 + (performance.now() - t0) * k; g.draw = () => {}; clearInterval(f.tick); let last = w.performance.now(); f.tick = setInterval(() => { const t = w.performance.now(); let n = 0; if (f.stop) { last = t; return; } while (t - last > 33 && n++ < 12) { last += 33.3; try { g.frame(1 / 30); } catch (e) { if (f.err.length < 5) f.err.push(e.stack.slice(0, 300)); } } if (n > 11) last = t; }, 8); }
}
/** Har o'yinchining yutug'i alohida, xotirada: n ta level o'tilgan */
export function progress(i, n, ups = {}) { const g = G(i), L = {}; g.prog.all.slice(0, n).forEach((l) => (L[l.id] = { clean: false, fast: false, time: 200 })); const m = { d: { v: 1, levels: L, ups, offer: [] } }; g.prog.store = { get: () => JSON.parse(JSON.stringify(m.d)), set: (k, v) => { m.d = JSON.parse(JSON.stringify(v)); return true; } }; g.prog.load(); }
export const levelBots = (sk) => F.forEach((f, i) => (G(i).bot = sk && G(i).camp ? levelBot(G(i), sk) : null));
export const camp = () => F.map((f, i) => { const g = G(i), c = g.camp; return c ? [c.part + 1, c.phase, 't' + c.t.toFixed(1), 'f' + c.falls, 'e' + g.enemies.length, 'left' + g.remaining(), 'hp' + Math.round(g.player.hp), 'z' + g.player.pos.z.toFixed(0), c.train ? c.train.phase : '', c.power.map(Number).join(''), 'sc' + g.score, g.net.host ? 'HOST' : '', g.ended || ''].join(' ') : g.state + ':' + g.scr.name; });
