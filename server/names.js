/**
 * Ismlar. Boshqalarga ko'rinadigan yagona erkin matn shu, shuning uchun so'kinish serverda ushlanadi: o'zgartirilgan sahifa ham uni aylanib o'tolmaydi. So'kinishli ism o'rnida NO_NAME ko'rinadi.
 * PART - so'z ichida kelsa ham, WORD - alohida so'z bo'lsa, ONLY - ismning o'zi shu bo'lsa ushlanadi. Qisqa so'zlar PART ga yozilmaydi: "ass" Hassan, "dildo" Dildora, "jizz" Jizzax ichida bor.
 * Ikki ma'noli so'z o'tkaziladi: Huy - vyetnamcha ism. Yangi so'z qo'shilgach `node --test names.test.js`: u yuzlab oddiy ismni ham tekshiradi.
 * Yozilishi: bo'sh joy ajratadi, (?:a|b) - yoki, .* - davomi har qanday, ? - bo'lmasligi mumkin, (?!a) - ketidan a kelmasa, (?<!a) - oldida a turmasa. Harfi cho'zilgani (fuuuck), orasi ochilgani (s.u.k.a), raqam yoki o'xshash harf bilan yozilgani (5uka, xyй) o'zi taniladi.
 * Kirillcha so'zlarda й, ё, ў o'rniga и, е, у yoziladi: solishtirishdan oldin harf ustidagi belgilar olib tashlanadi.
 */
export const NO_NAME = 'O\u2018yinchi';

const LATIN = {
  part: `
    fuck fvck phuck fuk(?:you|off|ker|king) fck(?:you|off|ing) motherfu mothafu (?<!s)nigger nigga niqq[ae] fag+ot bitch biatch asshole arsehole whore pussy(?!cat|willow) penis(?!t) cocksuck suckmy blowjob handjob cumshot deepthroat gangbang masturb orgasm
    hitler p(?:a?e)dophil pedofil bullshit shithead shitty dumbass wanker pornhub
    pizd pid[ao]r pederast zalup shly?u[hx] shalava d[oa]lb[oa][yj]?[eo]b poxu[yi] pohuy g[oa]vno mandavosh
    q[ou]t[oa]q k[ou]toq jalab(?!i|e) jalap(?!e) qanjiq qanchiq f[oa][hx]ish emcha[kg] kotakbas
    orospu yarrak pezevenk amcik amciq gotveren aminako[yi]
    mierda pendej[oa] cabron maricon gilipoll hijodeput hijueput caralh buceta arrombad filhodaput putain connard connasse encule niquetamere hurensohn arschloch wichser fotze schlampe scheis missgeburt
    puttana stronz vaffanc coglion minchia kurw[ay] pierd[oa]l skurw sharmut sharmout kos+omak chutiya madarch bhench behench bhosd putangina kontol ngentot pukimak`,
  word: `
    ass asses arse cocks? dicks? cunts? shits? sluts? cum cumming tits titties boobs? sex sexy sexi porn(?:o.*|star.*)? ra(?!pp)pe[drs]? rapist anal anus nazis? dildos? jizz milf hentai twat wank retards? tranny kys fags? fuq vagina vulva clit horny nudes?
    suka cyka syka suchka suchara blya (?:vy|u)?bl(?:y|i|j)a[td].* mudak.* mudilo.* mudoz.* g[ao]ndon.* pidr.* naxu[yi].* nahuy.* x(?:uy|ui) xu[yi](?:lo|la|nya|na|ov|es|ak).* hu[yi](?:lo|nya|es|ov|ak).* oxue[nlt].* ohue[nlt].* oxuel.* axue[nlt].* ahue[nlt].* zhop[aue] jop[au] chmo chmoshnik pedik drochi.* drocher.* pzd.* traxat.* trahat.*
    (?:za|na|u|vy|po|ot|raz|ob)?y?eb(?:at|al[ao]?m?|anat.*|ank?[oy].*|anut.*|lan.*|uch.*|ash.*|nut.*|is.*) yob(?:an.*|nut.*) yeban y?ueb(?:ok|an|ische).*
    sik(?:ay|ey|am|aman|asan|dim|di|ib|ish.*|tir.*|vor.*|gan|erim|erler|eyim|ecem|ik|im|dir) on[ae]ng(?:iz)?(?:ni|di|ga).* opangni oyingni [ao]mingni [ao]mingga har?omi xaromi (?:h|x)aromzoda koting(?:ni|ga|iz).* siget.* sigey.*
    amk kahpe qahpe qahbe puta putos? putas verga culo merda merde porra foda foder foda?sse fodase viado piroca carajo salope pute hure nutte arsch fick ficken cazz[oi] chuj(?:a|e|em|ow[aeiy])? cipa jeba[cn].* zjeb.* pojeb.* wyjeb.* zajeb.* gandu lavda memek bangsat`,
  only: 'sik',
};
const CYRIL = {
  part: `
    ху[иеюя] пизд пзд пид[ао]р педераст залуп шлюх шалав д[оа]лб[оа][ие]?[ео]б г[оа]вн[оа] мандавош трахн трахат гитлер зигхаил пенис(?!т) сперм мастурб оргазм
    жалаб(?!и) қ[уо]т[оа]қ қ[оу]така?б қанжиқ канжик ф[оа][хҳ]иш эмча[кг] онангни онангди онангга котакбас`,
  word: `
    сука суки сучка сучк.* сучара бля бляха (?:вы|у)?бля[дт].* муда[кч].* мудил.* мудоз.* г[ао]ндон.* пидр.* ниг+ер(?!и).* порн[оуаиы].* чмо чмошник жоп[ауеы].* манда хер нахер похер херня херов.* секс.* минет вагина анал анус дроч[иеу].* соси отсоси пососи сосать фак факю педик
    (?:за|на|у|вы|по|от|раз|об|до|про|долбо)?ъ?еб(?:а|у|и|н|л|е|ы|о|ш|т)?.* сик(?:аи|аман|ам|тир.*|иш.*|дим) [ао]мингни [хҳ]ароми [хҳ]аромзода сиге[ит].*`,
  only: 'сик',
};
/** Butun ismga qaraladiganlar: 1488, o'rta barmoq va tutuq belgisi ma'nosini o'zgartiradigan so'z (ko't: usiz u ruscha "mushuk" bo'lib qoladi) */
const RAW = /1488|\u{1f595}|(?<!\p{L})[kк](?:[oо]['`´\u2018\u2019\u02bb\u02bc]|ö|ў)[tт](?:[iи]н?ng?.*|[gг]?[aа]|[aа][kк].*)?(?!\p{L})/iu;

/** Har harf bir necha marta takrorlanishi mumkin */
const rx = (s, a = '', b = '') => new RegExp(`${a}(?:${s.trim().split(/\s+/).join('|').replace(/(\p{L}|\[[^\]]+\])([?+]?)/gu, (_, x, k) => (k === '+' ? x + x + '*' : x + (k ? '*' : '+')))})${b}`, 'u');
const build = (L) => ({ part: rx(L.part), head: rx(L.part, '^'), word: rx(L.word, '^', '$'), only: rx(L.only, '^', '$') });
/** Ko'rinishi o'xshash harf va raqamlar */
const pairs = (...L) => Object.fromEntries(L.flatMap(([a, b]) => [...a].map((c, i) => [c, [...b][i]])));
const VIEWS = [
  { ...build(LATIN), map: pairs(['авекмнорстухіјѕһ', 'abekmhopctyxijsh'], ['αβεικνορτυχ', 'abeiknoptux'], ['ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢ', 'abcdefghijklmnoprstuvwyz'], ['ıłøđɡß', 'ilodgs'], ['0134578@$!|€', 'oieastbasiie']) },
  { ...build(CYRIL), map: pairs(['acehkmoptxyun', 'асенкмортхуип'], ['0346@', 'озчба']), need: /[а-яқғҳ]/ },
];

export function rude(name) {
  if (RAW.test(name)) return true; const s = name.normalize('NFKD').replace(/\p{M}/gu, ''), W = new Set(), ALL = new Set(), TAIL = new Set();
  // BigDick ham, big_dick ham ikki so'z; s.u.k.a va su ka bitta so'z
  for (const t of [s, s.replace(/(\p{Ll})(?=\p{Lu})|(\p{Lu})(?=\p{Lu}\p{Ll})/gu, '$& ')]) {
    const T = t.toLowerCase().split(/[^\p{L}\p{N}@$!|€]+/u).filter(Boolean); let one = ''; ALL.add(T.join('')); T.forEach((_, i) => TAIL.add(T.slice(i).join(''))); if (T.every((w) => w.length < 3)) W.add(T.join(''));
    for (const w of [...T, '']) { if (w.length === 1) { one += w; continue; } W.add(one); W.add(w); one = ''; }
  }
  // Bo'lib yozilgani (fuc_k) so'z boshidan qidiriladi: aks holda "Mahmud aka" va "Logan Dong" ham ushlanib qolardi. Chetidagi va o'rtasidagi raqam harf o'rnida ham, shunchaki raqam ham bo'lishi mumkin: 5uka, suka228, big7dick
  const forms = (L) => [...L].flatMap((w) => [w, w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''), ...w.split(/[^\p{L}]+/u)]).filter(Boolean);
  return VIEWS.some((v) => {
    if (v.need && !v.need.test(s.toLowerCase())) return false; const to = (w) => [...w].map((c) => v.map[c] || c).join(''), w = forms(W).map(to), a = forms(ALL).map(to);
    return w.some((x) => v.word.test(x)) || w.some((x) => v.part.test(x)) || forms(TAIL).map(to).some((x) => v.head.test(x)) || a.some((x) => v.only.test(x));
  });
}
/** Ismni ko'rsatishga tayyorlaydi: ko'rinmas belgilar va < > olinadi, 14 belgidan ortig'i kesiladi */
export function clean(s) { const n = [...String(s || '').replace(/[\p{C}<>]/gu, '').trim()].slice(0, 14).join(''); return !n || rude(n) ? NO_NAME : n; }
