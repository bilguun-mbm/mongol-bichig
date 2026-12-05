/**
 * Бичгийн хэвийн CSS ангийг буцаана
 */
export function getMongolFontClass(fontStyle) {
  if (fontStyle?.startsWith('mongol-font-')) return fontStyle;
  switch (fontStyle) {
    case 'dashtseden':
      return 'mongol-font-dashtseden';
    case 'brush':
      return 'mongol-font-brush';
    case 'classic':
      return 'mongol-font-classic';
    default:
      return 'mongol-font-print';
  }
}

/**
 * ЗӨВХӨН дэлгэц дээрх Тунгаамал кодчилолтой фонтод («Дашцэдэн») зориулсан хөрвүүлэлт:
 * Стандарт Юникод (U+182C ᠬ, U+182D ᠭ) текст нь хэвээр үлдэх боловч
 * эм үгийн х/г үсгийг Али-Гали U+1888 (ᢈ) / U+1889 (ᢉ) болгон дүрслэнэ.
 * Хуулах (clipboard) болон орчуулгын логикт хэзээ ч ашиглахгүй!
 */
export function formatMongolForDisplay(text, fontStyle) {
  if (!text || (fontStyle !== 'dashtseden' && fontStyle !== 'mongol-font-dashtseden')) return text;

  return String(text).replace(/[\u180B-\u180F\u1820-\u18AF\u202F]+/g, (token) => {
    const segs = token.split(/([\u202F\u180E])/);
    return segs
      .map((seg) => {
        if (seg === '\u202F' || seg === '\u180E' || !seg) return seg;
        const hasFem = /[\u1821\u1825\u1826]/.test(seg);
        const hasMasc = /[\u1820\u1823\u1824]/.test(seg);
        const hasI = /\u1822/.test(seg);

        if ((hasFem && !hasMasc) || (!hasMasc && hasI)) {
          return seg.replace(/\u182C/g, '\u1888').replace(/\u182D/g, '\u1889');
        }
        return seg
          .replace(/\u182C(?=[\u1821\u1825\u1826])/g, '\u1888')
          .replace(/\u182D(?=[\u1821\u1825\u1826])/g, '\u1889');
      })
      .join('');
  });
}
