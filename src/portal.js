import { tr } from './i18n.js';

/**
 * CrazyGames uchun alohida yig'ma: npm run build:portal, natijasi dist-portal/index.html. Portal qoidalariga ko'ra unda:
 *   - saytga olib boradigan havola va to'liq ekran tugmasi yo'q (to'liq ekranni portalning o'zi ochadi), do'stga havola emas, kod beriladi;
 *   - Ctrl ishlatilmaydi: portalda oyna to'liq ekran bo'lmasa, Ctrl+W sahifani yopib yuboradi;
 *   - maxfiylik oynasi bor, o'lchov uchun o'yinchining brauzeriga hech narsa yozilmaydi (src/stats.js).
 * index.html da "web" - faqat saytda, "cg" - faqat portalda ko'rinadigan narsalar.
 */
export const PORTAL = import.meta.env.MODE === 'portal';

/** Telefonning "Ulashish" oynasi ochiladimi */
export const sharing = (g) => !PORTAL && g.touch.on && !!navigator.share;

/** Do'stni chaqirish: telefonda "Ulashish" oynasi, kompyuterda havola nusxalanadi, portalda faqat kod. say(matn, xatomi) - natijasini yozadi */
export async function share(g, { hash, code, text }, say) {
  const url = `${location.origin}${location.pathname}#${hash}`;
  try {
    if (sharing(g)) { await navigator.share({ title: 'Mashg\u2018ulot Zonasi', text, url }); return; }
    await copy(PORTAL ? code : url); say(PORTAL ? tr('Kod nusxalandi. Uni do\u2018stingizga yuboring.') : tr('Havola nusxalandi. Uni do\u2018stingizga yuboring.'));
  } catch (e) { if (e?.name !== 'AbortError') say(tr`Nusxalab bo\u2018lmadi. Kodni ayting: ${code}`, true); }
}
/** Boshqa sayt ichida ochilgan o'yinga brauzer yangi usulda nusxalashni taqiqlashi mumkin, eskisi esa ishlayveradi */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); } catch (e) {
    const t = document.createElement('textarea'), was = document.activeElement; t.value = text; t.style.cssText = 'position:fixed;opacity:0;-webkit-user-select:text;user-select:text'; document.body.append(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); was?.focus?.({ preventScroll: true }); if (!ok) throw e;
  }
}
