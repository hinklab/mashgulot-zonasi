/**
 * Grafika darajalari (Sozlamalar > Grafika sifati).
 * pr - tasvir aniqligi, dpr - ekrandan oshmaydigan chegara, few - zarralar ulushi, shadow - soya xaritasi o'lchami (0 = soyasiz),
 * half - soya har ikkinchi kadrda, bloom - porlash, msaa - chet silliqligi, air - chang va chiroq shu'lasi,
 * near - telefonda shu masofadan (metr) uzoqdagi robot sodda shaklda chiziladi.
 */
const PHONE = {
  low: { pr: 0.8, few: 0.25, shadow: 0, air: false, near: 3 },
  mid: { pr: 1.1, few: 0.45, shadow: 2048, air: true, near: 5 },
  high: { pr: 1.75, few: 0.8, shadow: 2048, air: true, near: 9 },
};
const DESKTOP = {
  low: { pr: 0.75, few: 0.4, shadow: 1024, half: true, bloom: false, msaa: 0, air: false },
  mid: { pr: 1, few: 0.7, shadow: 2048, half: true, bloom: true, msaa: 2, air: true },
  high: { pr: 2, few: 0, shadow: 2048, bloom: true, msaa: 4, air: true },
};
// Avto: odatdagi ko'rinish. FPS pasaysa avval robotlar yengillashadi (ko'p bo'lsa), keyin tasvir aniqligi kamayadi
const AUTO = [{ ...DESKTOP.high, pr: 1.25 }, { ...PHONE.mid, pr: 1.25 }];
export const levelOf = (name, phone) => (phone ? PHONE : DESKTOP)[name] || AUTO[+phone];

/** Telefonda robotlar ko'payganda: near - sodda shakl masofasi, wrecks - bir vaqtda yotadigan bo'laklar soni, map - radar yangilanishi (soniya) */
export const crowd = { near: 5, wrecks: 4, map: 0.05 };
/** FPS yetmayapti: robotlar, bo'laklar, zarralar va radar yengillashadi. Rasm o'lchami o'zgarmaydi, shuning uchun qotib qolmaydi */
export function lighten(g) { crowd.near = 3; crowd.wrecks = 2; crowd.map = 0.1; g.fx.few = Math.min(g.fx.few, 0.3); }

/** Darajani sahnaga qo'llaydi (o'yin ustida ham almashtirsa bo'ladi). Tasvir aniqligini resize() qo'yadi. */
export function applyLevel(g, q) {
  const w = g.world, s = w.sun, sm = g.renderer.shadowMap, p = g.post; g.fx.few = q.few; crowd.near = q.near ?? 5; crowd.wrecks = q.near === 3 ? 2 : 4; crowd.map = 0.05; w.motes.visible = q.air; if (w.halos) w.halos.visible = q.air;
  s.castShadow = q.shadow > 0; if (q.shadow && s.shadow.mapSize.x !== q.shadow) { s.shadow.mapSize.set(q.shadow, q.shadow); s.shadow.map?.dispose(); s.shadow.map = null; }
  if (!g.low) { sm.autoUpdate = !q.half; p.bloom = q.bloom; if (p.main.samples !== q.msaa) { p.main.samples = q.msaa; p.main.dispose(); } }
  sm.needsUpdate = true;
}

/** Ekrandagi FPS: har yarim soniyada haqiqiy chizilgan kadrlar soni. all - boshidan beri chizilgani, o'lchov uchun (stats.js) */
export class FpsMeter {
  constructor(el) { this.el = el; this.on = false; this.n = 0; this.t = 0; this.all = 0; }
  toggle(on) { this.on = on; this.el.hidden = !on; this.n = this.t = 0; this.el.textContent = '\u2013 FPS'; this.el.className = ''; }
  tick(now) {
    this.all++; if (!this.on) return; if (!this.t || now - this.t > 1500) { this.t = now; this.n = 0; return; }
    this.n++; const d = now - this.t; if (d < 500) return; const f = (this.value = Math.round((this.n * 1000) / d)); this.n = 0; this.t = now;
    this.el.textContent = f + ' FPS'; const c = f < 30 ? 'bad' : f < 50 ? 'mid' : ''; if (this.el.className !== c) this.el.className = c;
  }
}
