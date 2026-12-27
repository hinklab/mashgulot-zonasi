import { tr } from './i18n.js';
/**
 * Tunel levellari: faqat ma'lumot. Yangi level qo'shish uchun shu yerga yana bitta yozuv qo'shiladi, boshqa kod o'zgarmaydi.
 *
 * O'lchov: x - tunel eni bo'ylab (-8 chap devor, 8 o'ng devor), d - bo'lim boshidan oldinga necha metr.
 * boxes: ['c', x0, d0, x1, d1, rang, y] - konteyner (balandligi 2,8; y = 2.8 bo'lsa ikkinchi qavat), ['k', x, d, rang] - quti 2x2 (x - chap cheti),
 *        ['b', x0, d0, x1, d1] - past beton to'siq. Konteynerlar orasidagi yo'l kamida 3 metr bo'lsin, kamera sig'adi.
 * posts: [x, d] - otuvchi chiqib turadigan konteyner tepasi; gen: [x, d] - generator (1,8x1,8, d - old cheti), u yoqilmaguncha bo'lim qorong'i.
 * barrels: [x, d]; items: [x, d, 'hp' | 'ammo' | 'shield']; waves: guruhlar, har biri oldingisi deyarli tugaganda keladi.
 * rules: ['train'] - bo'lim o'rtasidan poyezd o'tadi: |x| < 1,9 yo'lak bo'sh turadi va har 8 metrda chetga chiqadigan joy bo'ladi.
 * tall - baland zal (faqat bossli oxirgi bo'limda); boss - boss jonining ko'paytmasi.
 * star - uchinchi yulduz vaqti (soniya); hp - robotlar joni; gives - birinchi marta o'tilganda beriladigan qurol raqami; tip - bo'lim boshidagi maslahat.
 */
export const LEVELS = [
  {
    id: 'kirish', name: tr('Kirish|level'), star: 165, hp: 1, light: 'bright', gives: 1,
    parts: [
      {        // ochiq joy: yugurish va past to'siqdan oshish
        len: 32,
        boxes: [['b', -3, 8, 0, 9], ['k', 4.5, 9, 'S'], ['c', -8, 12, -5, 18, 'cBlue'], ['c', 2, 17, 5, 23, 'cRust'], ['k', -3.5, 21, 'B'], ['b', -7, 25, -4, 26]],
        barrels: [[0.5, 14.5], [6.8, 22.5]], items: [[-6.5, 5, 'ammo'], [6.8, 5, 'hp']],
        waves: [{ runner: 3 }, { runner: 5 }],
      },
      {        // ilon izi yo'l: pana ortidan otish
        len: 34,
        boxes: [['c', -8, 8, -2, 11, 'cTeal'], ['b', 2, 6, 5, 7], ['c', 2, 15, 8, 18, 'cGray'], ['c', 5, 18, 8, 24, 'cBlue'], ['k', -4.5, 17, 'B'], ['c', -8, 22, -2, 25, 'cRust'], ['b', 1, 25.5, 4, 26.5]],
        barrels: [[-7, 13], [3.6, 20], [-1, 27.5]], items: [[-6.5, 4.5, 'ammo'], [6.8, 4.5, 'hp'], [6.8, 13, 'shield'], [-6.8, 19.5, 'ammo']],
        waves: [{ runner: 5 }, { runner: 6 }, { runner: 4 }],
      },
      {        // ikki yo'l: pastdan yon tomondan yoki konteynerlar ustidan
        len: 36,
        boxes: [['k', -4, 7, 'S'], ['c', -8, 10, -2, 13, 'cRust'], ['c', -2, 10, 4, 13, 'cBlue'], ['b', 5, 17, 8, 18], ['k', -7, 15.5, 'B'], ['c', -4, 21, 2, 24, 'cGray'], ['c', 2, 21, 8, 24, 'cTeal'], ['c', 5, 21, 8, 24, 'cTeal', 2.8], ['b', -3, 28, 0, 29]],
        barrels: [[6.5, 14.5], [-6.5, 23], [4.5, 27]], items: [[-6.5, 4.5, 'ammo'], [6.8, 4.5, 'hp'], [1, 15.5, 'shield'], [5.5, 26, 'ammo']],
        waves: [{ runner: 5 }, { runner: 6 }, { runner: 6 }],
      },
    ],
  },
  {
    id: 'yuk', name: tr('Yuk yo\u2018li'), star: 200, hp: 1.15, light: 'dim', gives: 2,
    parts: [
      {        // tepadagi otuvchilar bilan tanishish: har biriga aylanib borsa bo'ladi
        len: 34, tip: tr('Otuvchilar konteyner ustiga chiqadi'),
        boxes: [['b', -2, 7, 2, 8], ['c', -8, 11, -2, 14, 'cRust'], ['k', 4, 10, 'S'], ['c', 2, 17, 8, 20, 'cBlue'], ['k', -5, 19, 'B'], ['c', -8, 24, -5, 30, 'cGray'], ['b', 0, 25, 3, 26]],
        posts: [[-4.5, 12.5], [4.5, 18.5], [-6.5, 26]], barrels: [[-3.4, 15.2], [4.6, 23]], items: [[-6.5, 5, 'ammo'], [6.8, 5, 'hp'], [-6.8, 16, 'ammo']],
        waves: [{ runner: 4 }, { runner: 2, shooter: 2 }, { runner: 2, shooter: 2 }],
      },
      {        // uch yo'lak: ikki konteyner orasidan, chapdan yoki tepadan
        len: 36,
        boxes: [['c', -4, 9, -1, 15, 'cTeal'], ['c', 2.5, 12, 5.5, 18, 'cGray'], ['k', -6.5, 18, 'S'], ['c', -8, 23, -2, 26, 'cRust'], ['b', 1, 22, 4, 23], ['c', 5, 24, 8, 30, 'cBlue']],
        posts: [[-2.5, 12], [4, 15], [-4, 24.5], [6.5, 27]], barrels: [[0.6, 17], [-6.5, 28], [3.8, 28.5]], items: [[-6.5, 4.5, 'ammo'], [6.8, 4.5, 'hp'], [6.9, 16, 'shield'], [-6.8, 14, 'ammo']],
        waves: [{ runner: 3, shooter: 2 }, { runner: 3, shooter: 2 }, { runner: 2, shooter: 1 }],
      },
      {        // qal'a: ikki qavatli devor va o'rtadagi darcha
        len: 38,
        boxes: [['b', -6, 7, -3, 8], ['b', 3, 7, 6, 8], ['c', -3, 12, 3, 15, 'cGray'], ['k', 5, 18, 'B'], ['k', -7, 18, 'S'], ['c', -8, 21, -2, 24, 'cBlue'], ['c', 2, 21, 8, 24, 'cRust'], ['c', -8, 21, -5, 24, 'cTeal', 2.8], ['b', -2, 28, 2, 29], ['c', 5, 28, 8, 34, 'cTeal']],
        posts: [[0, 13.5], [-3.5, 22.5], [4.5, 22.5], [6.5, 31]], barrels: [[-4.2, 19.7], [4, 26], [-6, 30]], items: [[-6.5, 4.5, 'ammo'], [6.8, 4.5, 'hp'], [0, 17, 'shield'], [-6.8, 26, 'ammo'], [6.8, 26, 'hp']],
        waves: [{ runner: 3, shooter: 2 }, { runner: 3, shooter: 2 }, { runner: 2, shooter: 1 }],
      },
    ],
  },
  {
    id: 'qorongi', name: tr('Qorong\u2018i qism'), star: 210, hp: 1.3, light: 'dark',
    parts: [
      {        // generator yaqin: nima qilish kerakligi shu yerda o'rganiladi
        len: 34, tip: tr('Generatorni yoqsangiz, joy yorishadi'),
        boxes: [['k', -4, 7, 'S'], ['c', 2, 9, 8, 12, 'cTeal'], ['b', -7, 13, -4, 14], ['c', -3, 17, 3, 20, 'cRust'], ['c', -8, 23, -5, 29, 'cGray'], ['k', 5, 24, 'B']], gen: [6.9, 14],
        posts: [[4.5, 10.5], [0, 18.5], [-6.5, 25]], barrels: [[-5.5, 20], [1, 24]], items: [[-6.5, 5, 'ammo'], [6.8, 5, 'hp'], [4.5, 21.5, 'ammo']],
        waves: [{ runner: 4 }, { runner: 2, drone: 2 }, { shooter: 3, drone: 2 }],
      },
      {        // generator chap devorda, konteyner orqasida
        len: 36,
        boxes: [['c', -8, 8, -2, 11, 'cBlue'], ['b', 2, 7, 5, 8], ['c', -1.5, 14, 1.5, 20, 'cGray'], ['k', 5.5, 15, 'S'], ['k', -5, 15, 'B'], ['c', 2, 24, 8, 27, 'cRust'], ['b', -5, 26, -2, 27]], gen: [-6.9, 20],
        posts: [[-4.5, 9.5], [0, 17], [4.5, 25.5]], barrels: [[3.2, 12.5], [-6.5, 29]], items: [[-6.5, 4.5, 'ammo'], [6.8, 4.5, 'hp'], [6.8, 20, 'shield'], [-6.8, 13, 'ammo']],
        waves: [{ runner: 4, drone: 1 }, { shooter: 3, drone: 2 }, { runner: 3, shooter: 1, drone: 2 }],
      },
      {        // generatorgacha otuvchilar ostidan o'tiladi
        len: 38,
        boxes: [['c', -4, 8, 2, 11, 'cRust'], ['k', 6, 10, 'S'], ['c', -8, 15, -5, 21, 'cTeal'], ['c', 2, 15, 8, 18, 'cGray'], ['b', -5, 17, -3, 18], ['c', -4, 25, 2, 28, 'cBlue'], ['k', 6, 26, 'B']], gen: [6.9, 19.5],
        posts: [[-1, 9.5], [-6.5, 18], [4.5, 16.5], [-1, 26.5]], barrels: [[-3.8, 13.5], [4, 23], [-6.5, 30]], items: [[-6.5, 4.5, 'ammo'], [6.8, 4.5, 'hp'], [0, 21, 'shield'], [-6.8, 23.5, 'ammo'], [6.8, 24, 'hp']],
        waves: [{ runner: 3, shooter: 2 }, { runner: 4, drone: 3 }, { shooter: 3, drone: 2 }],
      },
    ],
  },
  {
    id: 'poyezd', name: tr('Poyezd yo\u2018li'), star: 260, hp: 1.45, light: 'rail', rules: ['train'],
    parts: [
      {        // rels o'rtada, chetga chiqadigan joy har ikki tomonda
        len: 34, tip: tr('Signal chalinsa, relsdan chiqing'),
        boxes: [['c', -8, 8, -5, 14, 'cBlue'], ['k', 4, 8, 'S'], ['c', 2.2, 13, 8, 16, 'cRust'], ['b', -6, 18, -3, 19], ['c', -8, 22, -2.2, 25, 'cTeal'], ['k', 5.5, 22, 'B'], ['b', 3, 27, 6, 28]],
        posts: [[5, 14.5], [-5, 23.5], [-6.5, 11]], barrels: [[3, 11.2], [-4, 16.5], [6.9, 20]], items: [[-6.5, 5, 'ammo'], [6.8, 5, 'hp'], [6.8, 18.5, 'ammo']],
        waves: [{ runner: 4 }, { runner: 3, shooter: 2 }, { shooter: 2, guard: 1 }],
      },
      {        // konteynerlar rels yoqasida: qochish uchun joy tanlab yuriladi
        len: 36, tip: tr('Qalqonli robotni yonidan oting'),
        boxes: [['c', -5.2, 8, -2.2, 14, 'cGray'], ['k', 3, 8, 'B'], ['c', 5, 13, 8, 19, 'cBlue'], ['k', -7.5, 18, 'S'], ['c', 2.2, 23, 5, 29, 'cRust'], ['c', -8, 24, -2.2, 27, 'cTeal']],
        posts: [[-3.7, 11], [6.5, 16], [3.6, 26], [-5, 25.5]], barrels: [[6.8, 10.8], [-6.5, 22], [7, 31]], items: [[-6.8, 5, 'ammo'], [6.8, 5, 'hp'], [-6.8, 15, 'shield'], [6.8, 21, 'ammo']],
        waves: [{ runner: 4, drone: 2 }, { shooter: 3, guard: 1 }, { runner: 3, drone: 2, guard: 1 }],
      },
      {        // ikki tomonda to'rt tepa: relsda uzoq turib bo'lmaydi
        len: 38,
        boxes: [['k', -5, 7, 'S'], ['c', 2.2, 8, 8, 11, 'cTeal'], ['c', -8, 14, -2.2, 17, 'cBlue'], ['k', 4, 16, 'B'], ['c', 5, 21, 8, 27, 'cGray'], ['c', -5, 22, -2.2, 28, 'cRust'], ['b', 2.4, 30, 5.4, 31]],
        posts: [[5, 9.5], [-5, 15.5], [6.5, 24], [-3.6, 25]], barrels: [[-3.4, 11.5], [3.2, 20], [-6.5, 30.5]], items: [[-6.5, 4.5, 'ammo'], [6.8, 4.5, 'hp'], [6.8, 13.5, 'shield'], [-6.8, 20, 'ammo'], [6.8, 29, 'hp']],
        waves: [{ runner: 4, shooter: 2 }, { drone: 3, shooter: 3, guard: 1 }, { runner: 4, drone: 3, shooter: 2, guard: 2 }],
      },
    ],
  },
  {
    id: 'depo', name: tr('Depo'), star: 280, hp: 1.6, boss: 1.2, light: 'depot',
    parts: [
      {        // portlovchilar bilan tanishish: keng joy, uzoqdan otsa bo'ladi
        len: 34, tip: tr('Portlovchi robotni uzoqdan oting'),
        boxes: [['c', -4, 8, -1, 11, 'cRust'], ['k', 4, 9, 'B'], ['c', 2, 15, 8, 18, 'cGray'], ['k', -6, 15, 'S'], ['c', -8, 22, -2, 25, 'cBlue'], ['b', 1, 24, 4, 25]],
        posts: [[5, 16.5], [-5, 23.5]], barrels: [[-6.5, 11], [6.6, 21], [0.5, 20.5]], items: [[-6.5, 5, 'ammo'], [6.8, 5, 'hp'], [-6.8, 19.5, 'ammo']],
        waves: [{ bomber: 3, runner: 2 }, { runner: 4, shooter: 3 }, { bomber: 2, runner: 3, guard: 1 }],
      },
      {        // ustaxona: hamma robotlar birga keladi
        len: 38,
        boxes: [['b', -6, 7, -2, 8], ['c', 2.5, 8, 5.5, 14, 'cTeal'], ['c', -8, 13, -2, 16, 'cRust'], ['k', 0, 18, 'S'], ['c', 5, 20, 8, 26, 'cBlue'], ['c', -4, 23, 2, 26, 'cGray'], ['k', -7.5, 28, 'B'], ['b', 3, 30, 6, 31]],
        posts: [[4, 11], [-5, 14.5], [6.5, 23], [-1, 24.5]], barrels: [[-6.5, 10.5], [4.2, 17.5], [-6.5, 20.5], [0, 29.5]], items: [[-6.8, 4.5, 'ammo'], [6.8, 4.5, 'hp'], [0, 11.5, 'shield'], [6.8, 17.5, 'ammo'], [-5.5, 25, 'hp']],
        waves: [{ runner: 4, drone: 3, shooter: 2 }, { guard: 2, shooter: 3, drone: 2 }, { bomber: 3, runner: 3, guard: 1, drone: 3, shooter: 2 }],
      },
      {        // baland zal: boss
        len: 44, tall: true, tip: tr('Depo zali'),
        boxes: [['b', -6, 9, -3, 10], ['b', 3, 9, 6, 10], ['c', -8, 16, -5, 22, 'cRust'], ['c', 5, 16, 8, 22, 'cBlue'], ['k', -7.5, 28, 'S'], ['k', 5.5, 28, 'B']],
        barrels: [[-6.5, 12.5], [6.5, 12.5], [0, 13], [-6.5, 25], [6.5, 25]], items: [[-6.5, 4.5, 'ammo'], [6.8, 4.5, 'hp'], [0, 17, 'shield'], [-6.8, 33, 'ammo'], [6.8, 33, 'hp'], [6.8, 14.5, 'ammo']],
        waves: [{ runner: 4, guard: 2 }, { boss: 1 }],
      },
    ],
  },
];
/** "3-level: Qorong'i qism". Bu sayt versiyasida bunday level bo'lmasa, bo'sh */
export const levelTitle = (id) => { const i = LEVELS.findIndex((l) => l.id === id); return i < 0 ? '' : tr`${i + 1}-level: ${LEVELS[i].name}`; };
/** Hali qurilmagan levellar: levellar oynasida "Tez orada" deb turadi */
export const SOON = [];
/** Tunel ko'rinishi: lamp - chiroq rangi va kuchi, fog - narisini yopadigan qorong'ilik, glow va cone - lampa va nurining rangi, torch - qo'l fonari kuchi */
export const LIGHTS = {
  bright: { lamp: [0xffc68c, 50, 19, 1.5], hemi: [0xa9bfe8, 0x5a4c42, 1.25], sun: [0xcfdcff, 0.9], fog: [0x0d1422, 0.021] },
  dim: { lamp: [0xc4e4f2, 44, 18, 1.55], glow: [2.6, 4, 4.4], cone: '.15,.23,.27', hemi: [0x9fc0d8, 0x46505a, 1.05], sun: [0xc2dcec, 0.75], fog: [0x0c1820, 0.023] },
  dark: { lamp: [0xffa860, 56, 19, 1.5], glow: [5, 2.7, 1.1], hemi: [0x8296c4, 0x3c3a48, 0.95], sun: [0x9fb4ea, 0.6], fog: [0x070b16, 0.027], torch: 1.8 },
  rail: { lamp: [0xffb478, 50, 19, 1.5], glow: [5, 3, 1.4], hemi: [0x9db0dc, 0x5c4338, 1.15], sun: [0xe0d8f0, 0.85], fog: [0x100f1a, 0.021] },
  depot: { lamp: [0xd4e2ff, 50, 19, 1.5], glow: [3.3, 3.9, 4.8], cone: '.2,.23,.3', hemi: [0xa6bbe8, 0x4e4a4a, 1.2], sun: [0xcfdcff, 0.95], fog: [0x0d1424, 0.018] },
};
/** Bo'lim boshidan har bo'limning z i; tunel -z tomonga ketadi */
export const partZ = (lv) => lv.parts.reduce((a, p) => [...a, a[a.length - 1] - p.len], [0]);
export const HALL = 5, TAIL = 38;        // kirish oldidagi joy va chiqishdan keyingi qorong'i davomi
