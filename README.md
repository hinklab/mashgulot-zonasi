# Mashğulot Zonasi

O'ynash: https://hinklab.github.io/mashgulot-zonasi/ (telefon va kompyuterda). Internetsiz: yig'madan keyin `dist/index.html` faylini Chrome yoki Edge'da oching (internet va server kerak emas). Telefonda sensorli boshqaruv o'zi yoqiladi, ekran yotiq ushlanadi.

Ishlab chiqish: `npm install`, keyin `npm run dev`. Yangi yig'ma: `npm run build`.

| Fayl | Vazifasi |
|---|---|
| src/character.js | Personaj modeli va animatsiyasi |
| src/player.js | Harakat, kamera, otish |
| src/moves.js | Parkur: to'siqdan oshish, konteynerga tirmashish, sakrash va sirpanish pozalari |
| src/weapons.js | Qurollar (`WEAPONS`) va kuchaytirishlar (`UPGRADES`): zarar, o'qdon, tezlik. `advise` eng mosini "Tavsiya" deb belgilaydi |
| src/enemies.js | Robotlar va bossning aqli, parchalanishi (jon, tezlik: `TYPES`) |
| src/robots.js | Robotlar modellari va qadami |
| src/shade.js | Materiallar: normal xarita, yeyilgan qirralar, nam zamin |
| src/sky.js | Osmon, oy, aks etuvchi muhit, havodagi zarralar |
| src/render.js | Porlash (bloom) va rang uyg'unligi (kompyuterda) |
| src/lite.js | Telefon uchun yengil chizish: tayyor chiroqlar, birlashtirilgan modellar |
| src/world.js | Xaritani almashtirish (`use`), to'qnashuv, yo'l topish |
| src/yard.js | Zavod xaritasi |
| src/tunnel.js | Konteynerli tunel: devor, chiroq va darvozalar, `levels.js` dagi yozuvdan quriladi |
| src/kit.js | Xarita qismlari: konteyner, quti, to'siq, zamin, yozuvlar |
| src/levels.js | Levellar ro'yxati (faqat ma'lumot, yangi level shu yerga qo'shiladi). Ishlab chiqishda `?ochiq` hamma levelni ochadi |
| src/progress.js | Doimiy yutuqlar: ochilgan levellar, yulduzlar, kuchaytirishlar (brauzer xotirasida) |
| src/campaign.js | Levelning borishi: bo'limlar, robot guruhlari, otuvchilar joyi, generator, yulduzlar, boss, yiqilganda davom etish, sheriklar bilan bir xil holatda ushlash (`state`, `apply`, `lead`) |
| src/train.js | 4-level poyezdi: modeli, signali, yerdagi xavf yo'lagi va zarbasi |
| src/main.js | O'yin jarayoni (to'lqinlar: `WAVES`) |
| src/touch.js | Telefon boshqaruvi: joystik, kamera, tugmalar |
| src/gyro.js | Giroskop: telefonni burib nishonga olish |
| src/lesson.js | 1-level boshidagi o'rgatish qadamlari. Yangi o'yinchini (`Lesson.fresh`) "O'ynash" levellar oynasisiz to'g'ri shu levelga kiritadi |
| src/ui.js | Jang paytidagi ko'rsatkichlar |
| src/screens.js | Menyu, sozlamalar, pauza, kuchaytirish, natija |
| src/quality.js | Grafika darajalari va FPS ko'rsatkichi |
| src/cover.js | Pana topish, ortiga berkinish va mo'ralab otish |
| src/shield.js | Vaqtinchalik qalqon pufagi |
| src/range.js | Shug'ullanish zonasi: nishonlar va relslar |
| src/net.js | Onlayn o'yin: xona, xabarlar, raqib qidirish, kim robotlarni boshqarishi |
| src/duel.js | Jang (1x1 dan 4x4 gacha): jamoalar, raundlar, vaqt, hisob, raqib uzilganda 30 soniya kutish |
| src/mate.js | Sherik yoki raqibning ko'rinishi, harakati va tegish nuqtalari |
| src/friends.js | Do'stlar: 8 xonali kod, ro'yxat, kim onlayn, o'yinga taklif (levelning nomi bilan) |
| src/stats.js | O'lchov: kirdi, jang boshladi, qayerda chiqib ketdi (pastda "O'lchov" bo'limi) |
| server/ | Xona serveri (Cloudflare Worker): xabar uzatadi, 1x1, 2x2, 3x3, 4x4 uchun raqib topadi, do'stlar ro'yxatini saqlaydi |
| server/count.js, stats.js, stats.html | O'lchov qoidalari, kunlik daftar va natijalar sahifasi |
| src/i18n.js, lang.js | Tilni tanlash va tarjimalar |
| src/effects.js, audio.js | Effektlar, ovoz (chap va o'ng quloqqa ajratilgan) |
| sim.js, simnet.js, shots.js | Sinov boti, bitta sahifada bir nechta onlayn o'yinchi, ko'rinishlarni rasmga yig'ish (yig'maga kirmaydi) |
| levels.test.js, progress.test.js, lesson.test.js, stats.test.js | Level ma'lumoti, yutuqlar, o'rgatish va o'lchov testi: `node --test` |

## Tillar

O'zbekcha, inglizcha va ruscha. Matn kodda o'zbekcha yoziladi: `tr('Pauza')` yoki tr bilan boshlangan shablon, tarjimasi `src/lang.js` ga qo'shiladi. `node --test i18n.test.js` tarjimasiz qolgan matnni topadi. Til birinchi kirishda o'zi tanlanadi, bosh menyuda almashtiriladi. Kerakli tilda ochiladigan havola: `?lang=en`, `?lang=ru`, `?lang=uz`.

## Havola ko'rinishi

Telegram va boshqa joylarda havola ostida rasm (`public/share.jpg`, 1200x630) va tavsif chiqadi, ular `index.html` boshidagi `og:` teglarida. Boshqa tildagi tavsif uchun alohida manzil bor: `/en/` va `/ru/` (`public/en`, `public/ru`), ular o'yinni shu tilda ochadi. Manzil o'zgarsa, uchala faylda ham almashtiriladi.

## Onlayn server

Sinash: `server` papkasida `npm install` va `npm run dev` (8787-port), alohida oynada o'yinning `npm run dev`i. Server tekshiruvi: `npm test`, joylangani uchun `npm test -- wss://mashgulot.ipage-uz.workers.dev`.

Hozirgi server: `mashgulot.ipage-uz.workers.dev`. `server/worker.js` o'zgarsa, `npm run deploy` yetadi: avval server, keyin sayt. Xona turlari: `coop` (zavod), `level` (tunel leveli, xona egasi tanlaydi), `duel`. Server 3-versiyali eski sahifalarni zavod va janglarda qabul qiladi, `level` xonasida esa "Sahifani yangilang" deydi (`NEED`). Boshqa hisobga joylash (`server` papkasida):

1. https://dash.cloudflare.com/sign-up da bepul hisob oching.
2. `npx wrangler login`: brauzerda ruxsat berasiz.
3. `npm run deploy`: oxirida `https://mashgulot.<nom>.workers.dev` manzili chiqadi.
4. Shu manzilni `src/net.js` dagi `LIVE` ga `wss://` bilan yozing. `LIVE` bo'sh bo'lsa, saytda "Onlayn" tugmasi ko'rinmaydi.

O'yin boshqa saytdan ochilsa, manzilini `server/wrangler.toml` dagi `ORIGINS` ga qo'shing.

## O'lchov

Serverda faqat kunlik umumiy sonlar turadi: nechta kirish va nechtasi birinchi marta, nechtasi jang boshladi, nechtasi 1 daqiqa jang qildi, jang vaqti, ertasiga qaytganlar, qaysi joyda chiqib ketilgani va tasvir tezligi. Hammasi telefon va kompyuter uchun alohida. Ism, IP manzil, joylashuv yoki qurilma raqami yozilmaydi, cookie yo'q. O'yinchining birinchi kirgan kuni faqat o'z brauzerida turadi, serverga "birinchi marta" yoki "ertasiga qaytdi" degan belgining o'zi boradi. Fayldan ochilgan o'yin hech narsa yubormaydi.

Natijalar: https://mashgulot.ipage-uz.workers.dev/natija, kalit bilan ochiladi. Kalit faqat Cloudflare'da turadi, faylga yozilmaydi. Yoqish (`server` papkasida):

1. `npm run deploy`.
2. `npx wrangler secret put STATS_KEY`: so'raganda uzun kalit o'ylab topib yozing, sahifaga ham shu bilan kirasiz. Kalitni almashtirish ham shu buyruq bilan.
3. Shundan keyin saytni yangilang.

O'zingizning kirishlaringiz sanalmasin desangiz, o'yinni har bir qurilmada bir marta `?sanoq=0` bilan oching: menyuda "bu qurilma sanalmaydi" deb yozib turadi. `?sanoq=1` uni qaytaradi.

Kompyuterda sinash: ikkala `npm run dev` yurganda sonlar http://localhost:8787/natija da, kaliti `sinov`. Bir tashrifdan odatda 2 ta xabar ketadi. Server kuniga 40 000 tadan ortig'ini yozmaydi (`LIMIT`), chunki Cloudflare'ning bepul chegarasi onlayn o'yinga ham kerak.
