import { V, clamp, smooth } from './util.js';

/** Kadrlar orasini silliq to'ldiradi: K = [[vaqt, a, b, c], ...] */
export function kf(q, K, out) {
  let i = 1; while (i < K.length - 1 && q > K[i][0]) i++;
  const a = K[i - 1], b = K[i], k = smooth((q - a[0]) / (b[0] - a[0] || 1)); for (let j = 1; j < a.length; j++) out[j - 1] = a[j] + (b[j] - a[j]) * k; return out;
}

/**
 * Parkur pozalari. rot - butun gavda burilishi (egilish, burilish, yonboshlash), torso - bel, L0/L1 - o'ng va chap oyoq (tosga nisbatan),
 * plant - to'siqqa tayanadigan qo'llar [o'ng, chap]. Vaqt 0..1, to'siqning o'rtasi 0.42 da.
 */
export const VAULTS = [
  { // Bosh oldinga sho'ng'ib, ikki qo'lga tayanib, tizzalarni yig'ib o'tish
    plant: [1, 1], lift: 0.1,
    rot: [[0, 0.2, 0, 0], [0.16, 0.7, 0, 0], [0.36, 1.42, 0, 0], [0.54, 1.05, 0, 0], [0.74, 0.2, 0, 0], [1, 0.1, 0, 0]],
    torso: [[0, 0.3, 0, 0], [0.36, -0.25, 0, 0], [0.56, 0.35, 0, 0], [0.8, 0.45, 0, 0], [1, 0.4, 0, 0]],
    L0: [[0, -0.14, -0.62, 0.1], [0.16, -0.14, -0.68, -0.1], [0.36, -0.16, -0.62, -0.3], [0.56, -0.2, -0.3, 0.3], [0.76, -0.15, -0.5, 0.42], [1, -0.12, -0.66, 0.16]],
    L1: [[0, 0.14, -0.4, 0.2], [0.16, 0.14, -0.5, -0.42], [0.36, 0.15, -0.3, -0.52], [0.56, 0.2, -0.28, 0.28], [0.76, 0.15, -0.34, 0.3], [1, 0.12, -0.5, -0.24]],
  },
  { // Chap qo'lga tayanib, oyoqlar o'ng tomondan o'tadi
    plant: [0, 1], lift: 0, free: [-0.42, 0.3, 0.3],
    rot: [[0, 0.15, 0, 0], [0.2, 0.2, 0.15, -0.45], [0.42, 0.12, 0.35, -1.2], [0.6, 0.1, 0.25, -0.95], [0.8, 0.1, 0, -0.25], [1, 0.1, 0, 0]],
    torso: [[0, 0.3, 0, 0], [0.42, 0.25, 0.2, 0.55], [0.8, 0.4, 0, 0.1], [1, 0.4, 0, 0]],
    L0: [[0, -0.14, -0.64, -0.2], [0.2, -0.3, -0.58, 0.1], [0.42, -0.2, -0.62, 0.22], [0.62, -0.14, -0.5, 0.42], [0.82, -0.12, -0.6, 0.34], [1, -0.12, -0.68, 0.08]],
    L1: [[0, 0.14, -0.6, 0.2], [0.2, 0.05, -0.64, -0.2], [0.42, 0.02, -0.46, 0.2], [0.62, 0.1, -0.36, 0.3], [0.82, 0.12, -0.45, 0.2], [1, 0.12, -0.5, -0.24]],
  },
  { // O'ng qo'lga tayanib, yonga burilib, oyoqlar chap tomondan baland o'tadi
    plant: [1, 0], lift: 0.06, free: [0.5, 0.42, -0.1],
    rot: [[0, 0.15, 0, 0], [0.18, 0.1, -0.7, 0.3], [0.42, 0.1, -0.85, 1.35], [0.6, 0.15, -0.45, 1.1], [0.82, 0.1, -0.2, 0.25], [1, 0.1, 0, 0]],
    torso: [[0, 0.3, 0, 0], [0.42, 0.15, -0.25, -0.5], [0.8, 0.5, -0.2, 0], [1, 0.4, 0, 0]],
    L0: [[0, -0.14, -0.64, -0.2], [0.18, -0.1, -0.68, 0], [0.42, -0.02, -0.66, 0.2], [0.62, -0.16, -0.4, 0.4], [0.82, -0.14, -0.5, 0.25], [1, -0.12, -0.66, 0.1]],
    L1: [[0, 0.14, -0.6, 0.2], [0.18, 0.46, -0.48, 0], [0.42, 0.4, -0.56, -0.12], [0.62, 0.22, -0.56, 0.2], [0.82, 0.14, -0.52, 0.2], [1, 0.12, -0.5, -0.24]],
  },
];
/** Sirpanish: bir oyoq oldinda, ikkinchisi bukilgan, chap qo'l yerda. Oyoqlar yerga nisbatan. */
export const SLIDE = {
  ground: true, plant: [0, 1],
  hip: [[0, 0.72], [0.16, 0.34], [0.3, 0.25], [0.74, 0.25], [0.88, 0.5], [1, 0.72]],
  rot: [[0, 0.1, 0, 0], [0.18, -0.55, -0.4, 0], [0.32, -0.72, -0.5, -0.12], [0.72, -0.6, -0.45, -0.1], [0.88, 0.3, -0.2, 0], [1, 0.35, 0, 0]],
  torso: [[0, 0.3, 0, 0], [0.24, 0.42, 0.25, 0], [0.72, 0.42, 0.25, 0], [1, 0.35, 0, 0]],
  L0: [[0, -0.12, 0.2, -0.3], [0.18, -0.24, 0.12, 0.2], [0.72, -0.26, 0.11, 0.16], [0.88, -0.14, 0.12, 0.1], [1, -0.12, 0.1, -0.1]],
  L1: [[0, 0.12, 0.12, 0.3], [0.18, 0.12, 0.12, 0.72], [0.72, 0.12, 0.1, 0.8], [0.88, 0.14, 0.12, 0.3], [1, 0.12, 0.1, 0.3]],
};

const _o = V(), _n = V(), _e = V();
/** Oldindagi past to'siqdan oshib o'tsa bo'ladimi? Yo'q bo'lsa null, bo'lsa sakrash yo'li */
export function findVault(w, p, dir, reach, R, H) {
  _o.set(p.x, p.y + 0.62, p.z); const h = w.raycast(_o, dir, reach); if (!h?.col || h.col.barrel || Math.abs(h.normal.y) > 0.5 || -h.normal.dot(dir) < 0.72) return null;
  const c = h.col, top = c.y1 - p.y; if (top < 0.62 || top > 1.5) return null;
  // To'siqning narigi cheti
  let t1 = 1e9; for (const [o, d, a, b] of [[p.x, dir.x, c.x0, c.x1], [p.z, dir.z, c.z0, c.z1]]) if (Math.abs(d) > 1e-6) t1 = Math.min(t1, Math.max((a - o) / d, (b - o) / d));
  if (t1 - h.t > 3) return null; const len = t1 + R + 0.3;
  _e.copy(p).addScaledVector(dir, len); if (Math.abs(_e.x) > 29 || Math.abs(_e.z) > 29) return null;
  _e.y = w.ground(_e.x, _e.z, R, p.y + 0.05); if (_e.y > p.y + 0.45) return null;
  const x = _e.x, z = _e.z; if (w.resolve(_e, R, H)) return null; if (Math.hypot(_e.x - x, _e.z - z) > 0.01) return null;
  // Tepasi va yon tomonlari ochiq bo'lsin
  _n.set(dir.z, 0, -dir.x); for (const s of [-0.32, 0, 0.32]) if (w.raycast(_o.set(p.x, c.y1 + 0.5, p.z).addScaledVector(_n, s), dir, len + 0.2, 0.05)) return null;
  return { from: p.clone(), dir: dir.clone(), len, end: _e.y, top: c.y1, near: h.t, far: t1, a: clamp(h.t / len, 0.08, 0.6), b: clamp(t1 / len, 0.3, 0.95) };
}
