/** Bitta yozuvga mos keladimi. "https://*.nom.com" - shu saytning hamma bo'limlari: portal har o'yinni o'z bo'limidan ochadi */
const same = (from, o) => { const [a, b] = o.split('*'); return b === undefined ? from === o : from.startsWith(a) && from.endsWith(b) && /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(from.slice(a.length, -b.length)); };
/** O'yin ruxsat berilgan saytdan ochilganmi. list - wrangler.toml dagi ORIGINS, vergul bilan */
export const allowed = (from, list) => !!from && list.split(',').some((o) => same(from, o.trim()));
/** O'lchov daftarining nomi: portaldan kelgan sonlar saytnikiga qo'shilib ketmasin */
export const bookOf = (from) => (/^https:\/\/([a-z0-9-]+\.)*crazygames\.com$/.test(from) ? 'crazygames' : 'all');
