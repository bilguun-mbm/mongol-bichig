import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import { NNBSP, translateText } from '../engine/morphology.js';
import { normalizeTraditionalVisual } from '../engine/transliterate.js';

const canonicalByVisual = new Map();

for (const item of irregulars) {
  const vk = normalizeTraditionalVisual(item.traditional);
  if (!canonicalByVisual.has(vk)) {
    canonicalByVisual.set(vk, { traditional: item.traditional, harmony: item.harmony, meaning: item.meaning });
  }
  if (item.obliqueTraditional) {
    const ovk = normalizeTraditionalVisual(item.obliqueTraditional);
    if (!canonicalByVisual.has(ovk)) {
      canonicalByVisual.set(ovk, { traditional: item.obliqueTraditional, harmony: item.harmony, meaning: item.meaning });
    }
  }
}

for (const item of dictionary.words) {
  const vk = normalizeTraditionalVisual(item.traditional);
  if (!canonicalByVisual.has(vk)) {
    canonicalByVisual.set(vk, { traditional: item.traditional, harmony: item.harmony, meaning: item.meaning });
  }
  if (item.obliqueTraditional) {
    const ovk = normalizeTraditionalVisual(item.obliqueTraditional);
    if (!canonicalByVisual.has(ovk)) {
      canonicalByVisual.set(ovk, { traditional: item.obliqueTraditional, harmony: item.harmony, meaning: item.meaning });
    }
  }
}

/**
 * Menksoft PUA (U+E234..U+E34F) болон бусад хуучин кодчилолыг цэвэр Юникод (U+1800-U+18AF) болгох
 */
export function normalizeMongolianUnicode(text) {
  if (!text) return '';

  // Menksoft PUA зарим үндсэн тэмдэгтүүдийг стандарт Юникод руу буулгах
  const menksoftRanges = [
    [/[\uE264-\uE26B]/g, '\u1820'], // a
    [/[\uE26C-\uE273]/g, '\u1821'], // e
    [/[\uE274-\uE27B]/g, '\u1822'], // i
    [/[\uE27C-\uE283]/g, '\u1823'], // o
    [/[\uE284-\uE28B]/g, '\u1824'], // u
    [/[\uE28C-\uE293]/g, '\u1825'], // oe
    [/[\uE294-\uE29B]/g, '\u1826'], // ue
    [/[\uE29C-\uE2A5]/g, '\u1828'], // n
    [/[\uE2A6-\uE2AB]/g, '\u1829'], // ng
    [/[\uE2AC-\uE2B3]/g, '\u182A'], // b
    [/[\uE2BC-\uE2C5]/g, '\u182C'], // q/h
    [/[\uE2C6-\uE2D1]/g, '\u182D'], // g
    [/[\uE2D2-\uE2D9]/g, '\u182E'], // m
    [/[\uE2DA-\uE2E1]/g, '\u182F'], // l
    [/[\uE2E2-\uE2E9]/g, '\u1830'], // s
    [/[\uE2F2-\uE2FB]/g, '\u1832'], // t
    [/[\uE2FC-\uE305]/g, '\u1833'], // d
    [/[\uE306-\uE30D]/g, '\u1834'], // ch
    [/[\uE30E-\uE315]/g, '\u1835'], // j
    [/[\uE316-\uE31D]/g, '\u1836'], // y
    [/[\uE31E-\uE325]/g, '\u1837'], // r
  ];

  let out = String(text);
  for (const [regex, replacement] of menksoftRanges) {
    out = out.replace(regex, replacement);
  }

  // Давхардсан FVS хасах, салсан нөхцөлийн өмнөх жирийн зайг NNBSP (U+202F) болгох
  out = out
    .replace(/([\u180B-\u180D\u180F]){2,}/g, '$1')
    .replace(/ (\u1824\u1828|\u1826\u1828|\u1836\u1822\u1828|\u1820\u1834\u1820|\u1821\u1834\u1821|\u1832\u1820\u1822|\u1832\u1821\u1822)(?=[ \n\r]|$)/g, `${NNBSP}$1`);

  return out;
}

/**
 * 5-р шат: Толь бичиг ба эгшиг зохицлоор ижил дүрст (a/e, o/u, t/d) үгийг засах
 */
export function postprocessMongolianText(rawTradText) {
  const normalized = normalizeMongolianUnicode(rawTradText);
  const parts = normalized.split(/([ \t\r\n]+)/);
  const corrections = [];
  const fixedParts = [];

  for (const part of parts) {
    if (!part || /^[ \t\r\n]+$/.test(part)) {
      fixedParts.push(part);
      continue;
    }

    const vk = normalizeTraditionalVisual(part);
    const match = canonicalByVisual.get(vk);
    if (match && match.traditional !== part) {
      corrections.push({
        raw: part,
        fixed: match.traditional,
        reason: `Эгшиг зохицол ба толиор залруулав (${match.harmony} үг)`,
      });
      fixedParts.push(match.traditional);
    } else {
      fixedParts.push(part);
    }
  }

  const finalTrad = fixedParts.join('');
  const cyrillicText = translateText(finalTrad, 'trad-to-cyr').outputText;

  return {
    traditionalText: finalTrad,
    cyrillicText,
    corrections,
  };
}
