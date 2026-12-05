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
