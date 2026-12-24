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
| src/cover.js | Pana topish, ortiga berkinish va mo'ralab otish |
| src/shield.js | Vaqtinchalik qalqon pufagi |
| src/range.js | Shug'ullanish zonasi: nishonlar va relslar |
| src/effects.js, audio.js | Effektlar, ovoz |
| sim.js | Sinov boti (yig'maga kirmaydi) |
