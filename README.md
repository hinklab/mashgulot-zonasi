# Mashğulot Zonasi

O'ynash: https://hinklab.github.io/mashgulot-zonasi/ (telefon va kompyuterda). Internetsiz: yig'madan keyin `dist/index.html` faylini Chrome yoki Edge'da oching (internet va server kerak emas). Telefonda sensorli boshqaruv o'zi yoqiladi, ekran yotiq ushlanadi.

Ishlab chiqish: `npm install`, keyin `npm run dev`. Yangi yig'ma: `npm run build`.

| Fayl | Vazifasi |
|---|---|
| src/character.js | Personaj modeli va animatsiyasi |
| src/player.js | Harakat, kamera, otish |
| src/moves.js | Parkur: to'siqdan oshish va sirpanish pozalari |
| src/weapons.js | Qurollar (`WEAPONS`) va kuchaytirishlar (`UPGRADES`): zarar, o'qdon, tezlik |
| src/enemies.js | Robotlar va bossning aqli, parchalanishi (jon, tezlik: `TYPES`) |
| src/robots.js | Robotlar modellari va qadami |
| src/shade.js | Materiallar: normal xarita, yeyilgan qirralar, nam zamin |
| src/sky.js | Osmon, oy, aks etuvchi muhit, havodagi zarralar |
| src/render.js | Porlash (bloom) va rang uyg'unligi (kompyuterda) |
| src/lite.js | Telefon uchun yengil chizish: tayyor chiroqlar, birlashtirilgan modellar |
| src/world.js | Xarita, to'qnashuv, yo'l topish |
| src/main.js | O'yin jarayoni (to'lqinlar: `WAVES`) |
| src/touch.js | Telefon boshqaruvi: joystik, kamera, tugmalar |
| src/gyro.js | Giroskop: telefonni burib nishonga olish |
| src/ui.js | Jang paytidagi ko'rsatkichlar |
| src/screens.js | Menyu, sozlamalar, pauza, kuchaytirish, natija |
| src/quality.js | Grafika darajalari va FPS ko'rsatkichi |
| src/cover.js | Pana topish, ortiga berkinish va mo'ralab otish |
| src/shield.js | Vaqtinchalik qalqon pufagi |
| src/range.js | Shug'ullanish zonasi: nishonlar va relslar |
| src/net.js | Sheriklar rejimi: xona, xabarlar, kim robotlarni boshqarishi |
| src/mate.js | Sherikning ko'rinishi va harakati |
| server/ | Xona serveri (Cloudflare Worker), faqat xabar uzatadi |
| src/effects.js, audio.js | Effektlar, ovoz |
| sim.js | Sinov boti (yig'maga kirmaydi) |

## Sheriklar rejimi serveri

Sinash: `server` papkasida `npm install` va `npm run dev` (8787-port), alohida oynada o'yinning `npm run dev`i. Server tekshiruvi: `npm test`, joylangani uchun `npm test -- wss://mashgulot.ipage-uz.workers.dev`.

Hozirgi server: `mashgulot.ipage-uz.workers.dev`. `server/worker.js` o'zgarsa, `npm run deploy` yetadi. Boshqa hisobga joylash (`server` papkasida):

1. https://dash.cloudflare.com/sign-up da bepul hisob oching.
2. `npx wrangler login`: brauzerda ruxsat berasiz.
3. `npm run deploy`: oxirida `https://mashgulot.<nom>.workers.dev` manzili chiqadi.
4. Shu manzilni `src/net.js` dagi `LIVE` ga `wss://` bilan yozing. `LIVE` bo'sh bo'lsa, saytda "Sheriklar bilan" tugmasi ko'rinmaydi.

O'yin boshqa saytdan ochilsa, manzilini `server/wrangler.toml` dagi `ORIGINS` ga qo'shing.
