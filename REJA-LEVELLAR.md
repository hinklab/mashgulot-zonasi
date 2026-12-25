# Tunel levellari: reja

Maqsad: konteynerli tunelda 5 ta level. Robotlar tunel ichkarisidan kelaveradi, o'yinchi ularni yengib, oldinga yuradi. Yakka ham, sheriklar bilan ham o'tiladi. Yangi level qo'shish oson bo'lishi kerak.

Raqamlar (robotlar soni, uzunlik, vaqt) boshlang'ich taxmin, sinov boti va o'yinda sinab aniqlashtiriladi.

## 1. Level qanday o'tadi

1. Tunel uzunligi taxminan 100 metr, eni 16, shifti 7 metr. U 3 bo'limga bo'lingan, oralarida temir darvoza bor.
2. Bo'limga kirganda robotlar qorong'i ichkaridan, 30-45 metr naridan guruh-guruh kela boshlaydi. Avval ko'zlari yonib ko'rinadi, keyin o'zlari chiqadi. Orqadan va o'yinchining ko'z oldida paydo bo'lmaydi.
3. Hammasi yengilgach chiroq yashil yonadi, darvoza ochiladi, "Oldinga" belgisi chiqadi. Bo'lim boshida jon va o'q turadi.
4. Uchinchi bo'limdan keyin chiqish eshigi ochiladi: level o'tildi.
5. Yiqilsa, levelning boshidan emas, shu bo'limning boshidan davom etadi. Urinishlar cheklanmaydi, lekin yulduz kamayadi.

Yulduzlar: 1 - level o'tildi, 2 - bir marta ham yiqilmadi, 3 - belgilangan vaqtdan tez o'tdi. O'tilgan levelni yulduz uchun qayta o'ynash mumkin.

Konteynerlar uch xil ish qiladi: pana, tepasiga tirmashib chiqiladigan baland joy va yo'lni burib, robotlarni ikki tomondan keltiradigan devor. Har bo'limda kamida ikkita yo'l bo'ladi: pastdan va konteynerlar ustidan.

## 2. Beshta level

Har level bitta yangi narsa qo'shadi, shunda ular bir-biriga o'xshab qolmaydi.

| # | Nomi | Yangi narsa | Robotlar (bir kishiga) | Yutuq |
|---|---|---|---|---|
| 1 | Kirish | Yugurish, pana, tirmashish. Yorug', keng | 30 yuguruvchi | Pitra miltiq |
| 2 | Yuk yo'li | Otuvchilar konteynerlar ustida turadi, ularga aylanib yoki tepadan boriladi | 24 yuguruvchi, 14 otuvchi | Uzoq otar |
| 3 | Qorong'i qism | Chiroqlar o'chgan. Har bo'limda generatorni yoqsangiz, joy yorishadi. Dronlar | 20 yuguruvchi, 12 otuvchi, 14 dron | Kuchaytirish |
| 4 | Poyezd yo'li | O'rtadan vaqti-vaqti bilan poyezd o'tadi: oldin signal va chiroq, keyin hammani, robotlarni ham urib ketadi. Qalqonli robot | 22 yuguruvchi, 14 otuvchi, 10 dron, 6 qalqonli | Kuchaytirish |
| 5 | Depo | Uchinchi bo'lim baland zal, unda boss. Portlovchi robot | 20 yuguruvchi, 10 otuvchi, 8 dron, 6 qalqonli, 8 portlovchi, boss | Kuchaytirish |

Yangi robotlar:
- **Qalqonli** (4-level): oldidan o'q o'tmaydi. Yonidan, orqasidan, konteyner ustidan yoki nayza bilan uriladi. Sekin yuradi.
- **Portlovchi** (5-level): yugurib kelib portlaydi. Uzoqdan otilsa, yonidagi robotlarni ham portlatadi.

Robotlarning joni levelga qarab oshadi: 1; 1,15; 1,3; 1,45; 1,6 barobar. Boss joni 1,2 barobar: 1,6 bilan jang juda cho'zilib ketdi.

## 3. Rivojlanish

- Level birinchi marta o'tilganda 3 ta kuchaytirishdan bittasi tanlanadi, u **doimiy qoladi**. "Tavsiya" belgisi shu yerda ham ishlaydi.
- Qurollar ham doimiy ochiladi: 1-leveldan keyin pitra miltiq, 2-leveldan keyin uzoq otar.
- Keyingi level avvalgisi o'tilgach ochiladi.
- Yutuqlar qurilmaning brauzer xotirasida saqlanadi, do'stlik kodi kabi. Brauzer ma'lumotlari tozalansa, yo'qoladi. Hammasi bitta joyda va versiya raqami bilan saqlanadi, keyin serverga ko'chirish oson bo'ladi.

## 4. Sheriklar bilan

- 4 kishigacha. Xona ochgan odam o'ziga ochiq levellardan birini tanlaydi, hamma shu levelni o'ynaydi. Sherikning o'z leveli muhim emas.
- Level tugagach, xona keyingisiga o'tadi: "Keyingi level" tugmasi xona egasida.
- **Kuchi kam sherik** qiynalmasin: shu level uchun yetishmagan qurol va kuchaytirishlar unga vaqtincha beriladi. Kuchi ko'p sherik o'z kuchi bilan o'ynaydi.
- **Sherikning yutug'i**: o'tgan leveli unga ham o'tilgan deb yoziladi, kuchaytirishini ham oladi. O'z yo'lida levellar tartib bilan ochiladi, oldin o'tganlari sakrab ketiladi. Masalan, 2-leveldagi sherik siz bilan 4-ni o'tsa, 3-ni o'tgach to'g'ri 5-ga chiqadi.
- Robotlar har qo'shimcha odamga 60% ko'payadi (hozirgi qoida).
- Darvoza hamma yetib kelganda yopiladi. Ortda qolgan odam 10 soniyadan keyin bo'lim boshiga o'tkaziladi.
- Yiqilgan sherikni turg'azish hozirgidek. Hamma yiqilsa, bo'lim boshidan.
- Xona egasi o'yin paytida chiqib ketsa, level to'xtamaydi. Xonaga qaytilganda egalik keyingi odamga o'tadi va levelni u tanlaydi.
- Do'stni chaqirganda taklifda level ham yoziladi: "3-level: Qorong'i qism".

## 5. Ekranlar

- Bosh menyuda "O'ynash" levellar oynasini ochadi: 5 ta katak, nomi, yulduzlari, yopiqlarida qulf. Oxirgi ochiq level tanlangan turadi, bir bosishda boshlanadi.
- O'yinda o'ng yuqorida "To'lqin" o'rniga "Bo'lim 2/3" va qolgan robotlar. Radar tunelni ko'rsatadi, oldinga yo'nalish belgisi bor.
- Natija oynasi: yulduzlar, vaqt, yiqilishlar soni, "Keyingi level" va "Qayta o'ynash".
- Hozirgi 5 to'lqinli zavod o'chmaydi: levellar oynasida "Zavod" degan alohida rejim bo'lib qoladi, rekordi ham saqlanadi. Shug'ullanish zonasi va jamoaviy janglar o'z xaritasida, o'zgarmaydi.

## 6. Texnik qism

### Hozirgi kodda nima xalaqit beradi
- Xarita bitta va -30..30 metrga qotirilgan (`HALF`). Shu chegara `enemies, cover, duel, moves, range, main` ichida ham raqam bo'lib yozilgan.
- `World` bir marta quriladi, almashtirib bo'lmaydi. Osmon, oy va reaktor uning ichida.
- To'lqinlar soni 5 deb olingan (`WAVES`, natija, tavsiya).
- Boss sakraganda 5,5 metr ko'tariladi, o'zining bo'yi 4,6: 7 metrli tunelga sig'maydi. Shuning uchun boss zali 12 metr baland quriladi.

### Yechim
| Fayl | Ish |
|---|---|
| `src/world.js` | Umumiy qism: to'qnashuv, zamin, nur, yo'l topish. Chegara xaritaning o'zidan olinadi. Xaritani almashtirish va tozalash |
| `src/yard.js` (yangi) | Hozirgi zavod ko'rinishi, o'zgarmaydi |
| `src/tunnel.js` (yangi) | Tunelni level ma'lumotidan quradi: devor, shift, chiroq, darvoza, konteyner, rels |
| `src/levels.js` (yangi) | Levellar ro'yxati, faqat ma'lumot |
| `src/campaign.js` (yangi) | Bo'limlar, guruhlar, darvoza, yulduz, qayta boshlash, poyezd va generator |
| `src/progress.js` (yangi) | Ochilgan levellar, yulduzlar, doimiy kuchaytirishlar |
| `src/enemies.js`, `src/robots.js` | Ikki yangi robot, chegaralar xaritadan |
| `src/screens.js`, `src/ui.js` | Levellar oynasi, natija, bo'lim ko'rsatkichi, radar |
| `src/net.js`, `server/worker.js` | Xona turi `level`, level raqami, bo'lim holati |

### Yangi level qo'shish
Bitta level - `levels.js` dagi bitta yozuv, boshqa kod o'zgarmaydi:

```js
{
  id: 'yuk', name: 'Yuk yo\u2018li', star: 300, hp: 1.15, light: 'dim', gives: 'sniper',
  parts: [
    { len: 32, boxes: [[-5, 6, 'x'], [3, 12, 'z', 2]], items: [[0, 2, 'ammo']], waves: [{ runner: 6 }, { runner: 4, shooter: 3 }] },
    // yana ikki bo'lim
  ],
  rules: ['train'],
}
```

Levellar `id` bilan saqlanadi, raqam bilan emas: keyin orasiga yangisi qo'shilsa ham yutuqlar buzilmaydi.

`levels.test.js` har yozuvni tekshiradi: konteynerlar ustma-ust tushmagan, darvozagacha yo'l bor, boss o'ta oladi, robotlar chiqish joyi to'silmagan. Keyin sinov boti levelni oxirigacha o'ynab ko'radi.

### Onlayn
- Yangi xona turi `level` qo'shiladi, `coop` (zavod) va `duel` o'zgarmaydi. Eski sahifa ochiq qolgan odamga "Sahifani yangilang" chiqadi.
- Levelni serverga faqat xona egasi yozadi. Bo'lim, darvoza, generator va poyezd vaqtini robotlarni hisoblayotgan qurilma yuboradi, u uzilsa boshqasi davom ettiradi.
- Avval server joylanadi, keyin sayt.

### Telefon
- Tunel telefonga qulay: osmon va uzoq ko'rinish yo'q. Faqat yaqin ikki bo'lim chiziladi, narisini qorong'ilik yopadi.
- Chiroqlar oldindan hisoblab qo'yiladi (hozirgi usul).
- Ekrandagi robotlar soni hozirgi chegaradan oshmaydi, qolgani navbatda turadi.
- Shart: tezlik hozirgi zavoddagidan past bo'lmasin.

## 7. Bosqichlar

Har bosqich oxirida o'yin ishlab turadi, siz ko'rib, keyingisiga ruxsat berasiz.

1. ✔ **Asos.** Xaritani almashtirish, chegaralarni ajratish. Ko'rinishda hech narsa o'zgarmaydi. Tayyor: zavod, shug'ullanish va janglar avvalgidek ishlaydi, bot natijasi tushmagan.
2. ✔ **Tunel va 1-level.** Tunel ko'rinishi, bo'limlar, darvoza, qayta boshlash. Tayyor: 1-level boshidan oxirigacha o'ynaladi. Tunelning ko'rinishi va sur'atini shu yerda tasdiqlaysiz.
3. ✔ **Rivojlanish.** Levellar oynasi, yulduzlar, doimiy kuchaytirish, saqlash.
4. ✔ **2 va 3-level.** Tepadagi otuvchilar, qorong'ilik va generator.
5. ✔ **4 va 5-level.** Poyezd, qalqonli va portlovchi robotlar, boss zali.
6. ✔ **Sheriklar.** Xonada level tanlash, tenglashtirish, taklifda level, server.
7. ✔ **Sayqal va chiqarish.** Qiyinlik, telefon tezligi, server va sayt. Uchinchi yulduz vaqtlari qisqardi (165, 200, 210, 260, 280 soniya). Bitta bo'limda ikki marta yiqilgan odamga 20%, uch marta yiqilganga 40% kam zarar yetadi. Tunel tezroq quriladi va qurilayotganda "Tunel ochilmoqda" yozuvi turadi.

Bo'lim holati 2-bosqichdanoq onlaynga mos yoziladi, shunda 6-bosqichda qayta yozilmaydi.

## 8. Xavflar

- **Kamera tor joyda.** Tunel eni 16 metr, konteynerlar orasidagi yo'l kamida 3 metr bo'ladi. 1-levelda tekshiriladi.
- **Konteyner tepasida turib olish.** Otuvchi, dron va sakraydigan yuguruvchi tepaga yetadi, har bo'limda ulardan biri bo'ladi yoki tepadagi joy qisqa bo'ladi.
- **Poyezd adolatsiz tuyulishi.** Signal kamida 3 soniya oldin, xavfli chiziq yerda yonadi, har 8 metrda qochish joyi bor.
- **Kuchaytirishlar yig'ilib, o'yin osonlashishi.** Robotlar joni levelga qarab oshadi, kuchaytirishlarda yuqori chegara bor.

## 9. Keyingi levellar uchun g'oyalar

Suv bosgan qism, harakatlanuvchi konteynerlar (kran), lift shaxtasi, vagon ustida ketayotgan jang, haftalik qiyin level.
