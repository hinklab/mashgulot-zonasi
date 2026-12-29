// Ismlar va manzillar: node --test names.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NO_NAME, clean, rude } from './server/names.js';
import { allowed, bookOf } from './server/origin.js';
import { NO_NAME as SHOWN } from './src/i18n.js';

/** Vergul bilan ajratilgan ro'yxat */
const L = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

test('oddiy ismlar o\u2018tadi', () => {
  const ok = L(`
    Abdulloh_2009, Vali, Sardor, Jasur, Dilshodbek, Kamola, Bobur, Muhammadali77, Dildora, Dildorbek, Dildor, Sikandar, Iskandar, Jizzax, Jizzaxlik, Nozima, Nazira, Nazir, Nazim, Nazik, Nigora, Nigina, Nigmat, Omina, Omin, Amina, Amin, Aminjon, Aminga, Xurshid, Xurshida, Xushnud, Xusan, Xusniddin,
    Muxlisa, Suxrob, Rashit, Rashitov, Hassan, Hasan, Hasanboy, Kassim, Qosim, Behruz, Oybek, O\u2018tkir, O'tkirbek, G\u2018ayrat, G'olib, Ko'kaldosh, Ko\u2018tarma, Qo'tos, Is'hoq, As'ad, Sa'dulla, A'zam, Shohjahon, Shoxruh, Fotima, Zuhra, Jalol, Jaloliddin, Jalolbek, Jamshid, Analiz, Mudofaa, Kutfiya, Otabek,
    Pahlavon, Bekzod, Sherzod, Umida, Madina, Laylo, Gulnora, Farrux, Ulug\u2018bek, Anvar, Akmal, Botir, Dostonbek, Elyor, Islombek, Javohir, Komil, Lola, Mirzo, Nodir, Odil, Parviz, Qodir, Ravshan, Sanjar, Temur, Usmon, Yusuf, Zafar, Shuhrat, Charos, Sevinch, Sitora, Munisa, Malika, Barno, Kotib, Kutubxona,
    Себастьян, Небо, Лебедев, Лебедь, Хлебников, Глеб, Жеребец, Требуха, Зебра, Дебора, Хуан, Сухуми, Мандарин, Команда, Аманда, Вагинак, Вагиф, Нигора, Нигерия, Нигина, Педро, Херсон, Херувим, Сукачев, Сикорский, Сиканда, Кутузов, Кутаиси, Анальгин, Жалолиддин, Хусан, Художник, Худой, Худойберди,
    Александр, Дмитрий, Мухаммад, Ойбек, Ўткир, Ғайрат, Қодир, Ҳасан, Ҳулкар, Нўъмон, Кўклам, Шуҳрат, Феруза, Гулноза, Чемпион, Снайпер, Волк, Медведь, Йигит, Ёлка, Ибрагим, Эберхард, Небесный, Учёба, Победа, Обед, Суккот, Командир, Блямба, Кот, Котик, Котёнок, Муж, Мудрец,
    Mahmud aka, Mahmudaka, MaxmudAka, Hamud aka, Махмуд ака, Махмудака, Logan Dong, Megan Donkey, Евгений Герой, Сабля Дракона, Sablya Dracona, Упорно, Пенистый, Сигеру, Мин Хи, Xuyang, Xuying, Ni Xuyang, Ratna Huy, Krishna Huynh, Spidrman, Pussycat, Penistone, Snigger,
    Huy, Quang Huy, Huynh, Huyen, Xuyen, Xu Ying, Hue, Hui, Phuc, Phuket, Bich, Min-sik, Choi Min Sik, Hyunsik, Fukuda, Fukui, Fukushima, Chujo, Yuki, Suki, Takeshita, Sakura, Hiroshi, Wong, Nguyen, Dung, Angga, Putra, Putri, Dewi, Siti, Budi, Suharto,
    Vaginak, Vaghinak, Cumali, Cumhur, Sikirov, Sikh, Yarik, Mehmet, Ebru, Ebubekir, Ibrahim, Gokhan, Ozge, Gok, Kotak, Kotkin, Kot, Koty, Kutlu, Jebali, Jalabi, Jalabert, Jalapeno, Salopek, Cazzola, Vergara, Dominique, Monique, Unique, Computer, Pedro,
    Leblanc, LeBlanc, Ebanks, Eban, Ebenezer, Ebony, Eberhard, Ebert, Slutsky, Shitov, Shitikov, Scunthorpe, Penny, Dickens, Dickson, Hancock, Peacock, Babcock, Cocktail, Hitchcock, Assassin, Assassin47, Bass, Classic, Grass, Massive, Passat, Cassie, Essex, Sussex, Arsenal, Arsen, Arsenic, Titanic, Titus, Tito, Trapeze,
    Rapper, Rapper_uz, Wrapper, Draper, Grape, Therapist, Shrapnel, Analyst, Canal, Janus, Manus, Uranus, Raccoon, Niger, Nigel, Nigeria, Snapper, Document, Cucumber, Circumference, Accumulator, Hentley, Milford, Clitheroe, Horn, Hornet, Nudel, Wankel, Sextant, Sexton, Van Dyke, Gay, Lauda, Skay, Isis, Lund,
    xXx_Sniper_xXx, ProGamer, Player1, Player, Игрок, O\u2018yinchi, Shadow, Ninja2010, DarkLord666, NoobMaster69, Mr.Bean, Dr_Who, King_007, R2D2, C3PO, 4ever, l33t, Gr8, M4A1, AK-47, S1mple, 5opka, B0bur, T1mur, kkkkk, FCK_1992, Ali4, Vali_5, As5al, \u2605Star\u2605, \u{1f60e}Cool, 小明, さくら, 민식, محمد, योगी, Şükür, Ğani, Çinor, Öktam, Köroğlu, Kötü, Zoë, Renée, Björn`);
  assert.ok(ok.length > 340, 'ismlar: ' + ok.length); assert.deepEqual(ok.filter(rude), []); for (const n of ok) assert.equal(clean(n), [...n].slice(0, 14).join(''));
});
test('so\u2018kinish ushlanadi, belgi va raqam bilan yashirilsa ham', () => {
  const bad = L(`
    fuck, FUCK, Fuck_you, fuc_k, f_uck you, pi_dor, ху_йло, big_nig_ger, Ali_bitch, fuuuuck, F.u.c.k, f u c k, fu_ck, FuCk, fuck69, xXfuckXx, 1fuck1, ｆｕｃｋ, 𝕗𝕦𝕔𝕜, ⓕⓤⓒⓚ, ꜰᴜᴄᴋ, fuсk, phuck, motherfucker, Nigger, n1gg3r, NiGgA, niggggger, faggot, bitch, B1tch, a$$hole, asshole, ass, A55, Dick, BigDick, big_dick, big7dick, XDickX, d1ck99, D.I.C.K, cock, cunt, shit, sh!t, 5hit, 5h1t, bullshit, whore, slut,
    pussy, penis, pen1s, boobs, b00bs, sex, S3X, sexy, Sexy_Girl, porn, porno, pornostar, cum, anal, hitler, H1tler, Adolf_Hitler, nazi, rape, raaape, rapist, kys, 1488, Ali1488, wanker, dildo, jizz, suck my d,
    suka, Suka228, 5uka, s.u.k.a, s u k a, su ka, SUKA_BLYAT, sukaaa, cyka, blyat, blyad, bliat, pizda, p1zda, pizdec, xuy, XUY, x.u.y, naxuy, poxuy, xuylo, huylo, huynya, mudak, gandon, g4ndon, pidor, pidaras, p1dor, zalupa, shluxa, dolboeb, dalbayob, dalbaeb, dolboyob, yeban, zaebal, ebanat, ebany, eblan, yoban, ueban, govno, jopa, chmo,
    jalab, Jalab_qiz, onangjalab, jalabbb, qotoq, qo'toq, Qo\u2018toq, q0toq, qutoq, ko't, Ko\u2018t, köt, ko'ting, sik, sikay, sikaman, sikdim, siktir, s1ktir, onangni, Onangni_ami, onengni, qanjiq, fohisha, foxisha, haromi, xaromi, emchak, amingni,
    хуй, ХУЙ, xyй, х.у.й, х у й, хуууй, нахуй, похуй, хуйло, хуёво, охуел, пизда, пи3да, пиздец, пздц, блять, блядь, выблядок, пидр, мудила, порнуха, 6лядь, бля, сука, cукa, Сука228, с.у.к.а, сучка, мудак, гандон, пидор, пидорас, педик, залупа, шлюха, шалава, долбоёб, далбаеб, ебать, ёбаный, заебал, наебал, уебок, еблан, выебон, говно, жопа, чмо, манда, секс, порно, член_пенис, нигер, гитлер, фак,
    жалаб, қўтоқ, қутоқ, кўт, сикай, сиктир, онангни, қанжиқ, фоҳиша, ҳароми, эмчак,
    orospu, siktir_git, amk, yarrak, puta, puto, mierda, pendejo, cabrón, maricón, caralho, buceta, foda-se, merde, putain, connard, enculé, hurensohn, arschloch, Scheiße, wichser, ficken, cazzo, stronzo, vaffanculo, kurwa, kurwy, pierdol, chuj, chujowy, jebać, sharmuta, chutiya, madarchod, bhenchod, kontol, memek, putangina, \u{1f595}, Ali\u{1f595}`);
  assert.ok(bad.length > 230, 'so\u2018zlar: ' + bad.length); assert.deepEqual(bad.filter((n) => clean(n) !== NO_NAME), []);
});
test('ism tozalanadi', () => {
  assert.equal(clean('  Ali<b> '), 'Alib'); assert.equal(clean('a\u0000b\u200bc\u202ed'), 'abcd'); assert.equal(clean('x'.repeat(40)).length, 14); assert.equal([...clean('\u{1f600}'.repeat(20))].length, 14);
  for (const x of ['', '   ', '<>', '\u200b\u200b', null, undefined, 0]) assert.equal(clean(x), NO_NAME); assert.equal(SHOWN, NO_NAME, 'o\u2018yin ham shu nomni taniydi (src/i18n.js)');
  const t = performance.now(); for (let i = 0; i < 2000; i++) clean('aaaaaaaaaaaaaa' + i); clean('q'.repeat(1e5)); assert.ok(performance.now() - t < 1500, 'tez ishlaydi');
});
test('ruxsat berilgan manzillar', () => {
  const list = /^ORIGINS = "(.*)"/m.exec(readFileSync('server/wrangler.toml', 'utf8'))[1], yes = (o) => allowed(o, list);
  for (const o of ['https://hinklab.github.io', 'http://localhost:5173', 'https://www.crazygames.com', 'https://crazygames.com', 'https://mashgulot-zonasi.game-files.crazygames.com', 'https://games.crazygames.com', 'https://a.b.c.crazygames.com']) assert.ok(yes(o), o);
  for (const o of ['', null, 'null', 'http://hinklab.github.io', 'https://evil.github.io', 'http://www.crazygames.com', 'https://evilcrazygames.com', 'https://crazygames.com.evil.example', 'https://www.crazygames.com.evil.example', 'https://evil.example/.crazygames.com', 'https://evil.example#.crazygames.com', 'https://a@evil.example?.crazygames.com', 'https://.crazygames.com', 'https://a..crazygames.com', 'https://www.crazygames.com:8443', 'https://*.crazygames.com', 'http://localhost:5174', 'https://']) assert.ok(!yes(o), String(o));
});
test('portaldan kelgan sonlar alohida daftarga yoziladi', () => {
  for (const o of ['https://www.crazygames.com', 'https://x.game-files.crazygames.com', 'https://crazygames.com']) assert.equal(bookOf(o), 'crazygames'); for (const o of ['https://hinklab.github.io', 'http://localhost:5173', 'https://evilcrazygames.com', 'https://crazygames.com.evil.example']) assert.equal(bookOf(o), 'all');
});
