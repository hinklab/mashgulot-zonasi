import { tr, DOT } from './i18n.js';
/** Qurollar. O'q zaxirasi umumiy: `cost` bitta o'q zaxiradan qancha olishini bildiradi. `hip`/`ads` - sochilish, `fall` - zarar kamayadigan masofa, `near` - nishonda kamera masofasi (optika). */
export const WEAPONS = [
  { id: 'rifle', name: tr('Miltiq'), info: tr('har masofada'), dmg: 13, pellets: 1, rate: 0.108, mag: 30, reload: 1.6, cost: 1, hip: 0.011, ads: 0.003, kick: 0.013, shake: 0.035, zoom: 48, charge: 1, push: 1.6, icon: 'M2 9.5h12l1-1.5h3v1.5h4V12h-7l-1 2h-2.5l-1 4.5H8L9 14H6l-4 2z' },
  { id: 'shotgun', name: tr('Pitra miltiq'), info: tr('yaqindan juda kuchli'), dmg: 10, pellets: 8, rate: 0.72, mag: 6, reload: 1.7, cost: 5, hip: 0.058, ads: 0.04, fall: [8, 22], kick: 0.05, shake: 0.16, zoom: 52, charge: 3, push: 6, icon: 'M2 11.5L7 9h15v3H12l-1.5 2.5H7.5L5.5 18H2.5zM13 12v2.5h6V12' },
  { id: 'sniper', name: tr('Uzoq otar'), info: tr('uzoqdan, bir necha robotni teshib o\u2018tadi'), dmg: 80, pellets: 1, rate: 0.9, mag: 5, reload: 1.9, cost: 7, hip: 0.028, ads: 0, pierce: 3, kick: 0.06, shake: 0.2, zoom: 27, near: 0.5, charge: 4, push: 5, icon: 'M1.5 15.5V12L6 10.5h16.5V12H13l-1 2.5H9.5L8.5 18H6l.8-3.5zM8 7h7M9.5 7v3.5M13.5 7v3.5' },
];

/** O'yinchining kuchaytirishsiz ko'rsatkichlari */
export const STATS = { maxHp: 100, dmgK: 1, magK: 1, reloadK: 1, critK: 2, chain: 0, leech: 0, boom: 0, spearMax: 2, spearTime: 9, rollTime: 0.95, rollSafe: 0.42 };

/** Kuchaytirishlar: har to'lqindan keyin 3 tasi tasodifiy chiqadi. rows: [nomi, hozir, keyin] */
const sec = (t) => t.toFixed(1).replace('.', DOT) + tr(' s'), times = (k) => '\u00d7' + String(+k.toFixed(1)).replace('.', DOT), pct = (k) => Math.round(k * 100) + '%';
export const UPGRADES = [
  { id: 'dmg', max: 9, name: tr('Kuchli o\u2018q'), rows: (P) => [[tr('Zarar'), pct(P.dmgK), pct(P.dmgK * 1.25)]], f: (P) => (P.dmgK *= 1.25) },
  { id: 'hp', max: 9, name: tr('Mustahkam zirh'), rows: (P) => [[tr('Eng ko\u2018p jon'), P.maxHp, P.maxHp + 25], [tr('Hozirgi jon'), Math.ceil(P.hp), P.maxHp + 25]], f: (P) => { P.maxHp += 25; P.hp = P.maxHp; } },
  { id: 'reload', max: 3, name: tr('Tez qo\u2018l'), rows: (P) => [[tr('Qayta o\u2018qlash'), sec(P.reloadTime), sec(P.reloadTime * 0.7)], [tr('O\u2018qdon'), pct(P.magK), pct(P.magK + 0.2)]], f: (P) => { P.reloadK *= 0.7; P.magK += 0.2; } },
  { id: 'chain', max: 3, name: tr('Zanjirli chaqmoq'), desc: tr('O\u2018qlar vaqti-vaqti bilan yaqin robotlarga chaqmoq uradi.'), rows: (P) => [[tr('Nishonlar'), P.chain, P.chain + 2]], f: (P) => (P.chain += 2) },
  { id: 'leech', max: 3, name: tr('Jon qaytarish'), desc: tr('Har yo\u2018q qilingan robot jon beradi.'), rows: (P) => [[tr('Har robotdan'), '+' + P.leech, '+' + (P.leech + 5)]], f: (P) => (P.leech += 5) },
  { id: 'spear', max: 2, name: tr('Qo\u2018shimcha nayza'), rows: (P) => [[tr('Nayzalar'), P.spearMax, P.spearMax + 1], [tr('Tiklanish'), sec(P.spearTime), sec(P.spearTime * 0.7)]], f: (P) => { P.spearMax++; P.spears++; P.spearTime *= 0.7; } },
  { id: 'roll', max: 2, name: tr('Chaqqon dumalash'), rows: (P) => [[tr('Kutish'), sec(P.rollTime), sec(P.rollTime * 0.7)], [tr('Zarar tegmaydi'), sec(P.rollSafe), sec(P.rollSafe + 0.1)]], f: (P) => { P.rollTime *= 0.7; P.rollSafe += 0.1; } },
  { id: 'crit', max: 3, name: tr('Aniq zarba'), rows: (P) => [[tr('Boshga zarar'), times(P.critK), times(P.critK + 0.5)]], f: (P) => (P.critK += 0.5) },
  { id: 'boom', max: 2, name: tr('Portlovchi yakun'), desc: tr('Yo\u2018q qilingan robot portlab, atrofidagilarga zarar yetkazadi.'), rows: (P) => [[tr('Ehtimol'), pct(P.boom), pct(P.boom + 0.3)]], f: (P) => (P.boom += 0.3) },
];

/**
 * Chiqqan uchta kuchaytirishdan o'yinchining hozirgi holatiga eng mosi. next - keyingi to'lqin raqami.
 * lv - doimiy kuchaytirish uchun: { falls - oxirgi levelda necha marta yiqilgani, boss - keyingi levelda boss bormi }.
 * Har biriga foyda bahosi beriladi: jon kam bo'lsa zirh va jon qaytarish, olomonda chaqmoq va portlash, bossga qarshi zarar ko'tariladi.
 */
export function advise(list, P, next, lv) {
  const lost = lv ? Math.min(1, lv.falls * 0.45) : 1 - P.hp / P.maxHp, boss = lv ? lv.boss : next >= 5, low = lost > 0.4, head = P.shotsHit ? P.shotsCrit / P.shotsHit : 0;
  const S = {
    dmg: [boss ? 1.9 : 1.5, boss ? tr('Boss tezroq yiqiladi') : tr('Robotlar tezroq yiqiladi')],
    hp: [1.1 + lost * 1.8, lv ? (low ? tr('Yiqilgan edingiz, jon ko\u2018payadi') : tr('Keyingi levellar og\u2018irroq')) : low ? tr('Joningiz kam, to\u2018liq tiklaydi') : tr('Keyingi to\u2018lqin og\u2018irroq')],
    leech: [1.1 + lost * 0.9 + (boss ? -0.4 : 0.2), low ? (lv ? tr('Yiqilgan edingiz, jon jangda tiklanadi') : tr('Joningiz kam, jangda tiklanadi')) : tr('Robotlar ko\u2018p, jon tez tiklanadi')],
    chain: [boss ? 1 : 1.5, tr('Robotlar to\u2018da bo\u2018lib keladi')],
    boom: [boss ? 0.8 : 1.35, tr('Robotlar to\u2018da bo\u2018lib keladi')],
    crit: [0.6 + head * 1.6, head > 0.3 ? tr('Boshga ko\u2018p tekkizyapsiz') : tr('Boshga otsangiz, foydasi katta')],
    reload: [1.2, tr('Kamroq to\u2018xtab, ko\u2018proq otasiz')],
    spear: [1.1, boss ? tr('Nayza bossga kuchli zarba beradi') : tr('Nayza to\u2018dani birdan yiqitadi')],
    roll: [0.8 + lost * 0.3, tr('Zarbalardan osonroq qochasiz')],
  };
  let best = null; for (const u of list) if (!best || S[u.id][0] > S[best.id][0]) best = u;
  return best && { id: best.id, why: S[best.id][1] };
}
