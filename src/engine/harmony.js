/**
 * Эгшиг зохицох ёс (Vowel Harmony) тодорхойлох туслах функцүүд
 */

const MASC_CYRILLIC = new Set(['а', 'о', 'у', 'я', 'ё']);
const FEM_CYRILLIC = new Set(['э', 'ө', 'ү', 'е']);
const NEUTRAL_CYRILLIC = new Set(['и', 'й', 'ы']);

const MASC_TRAD = new Set(['\u1820', '\u1823', '\u1824']); // ᠠ ᠣ ᠤ
const FEM_TRAD = new Set(['\u1821', '\u1825', '\u1826']);  // ᠡ ᠥ ᠦ

/**
 * Кирилл үгийн эгшгийн ангиллыг тодорхойлно ('эр' | 'эм' | 'саармаг')
 */
export function detectCyrillicHarmony(word) {
  if (!word) return 'эм';
  const lower = word.toLowerCase();
  let hasNeutral = false;

  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    if (MASC_CYRILLIC.has(ch)) return 'эр';
    if (FEM_CYRILLIC.has(ch)) return 'эм';
    if (ch === 'ю') {
      // 'юу' бол эр, 'юү' бол эм, дан 'ю' бол дараагийн эгшиг харна
      const next = lower[i + 1];
      if (next === 'у' || next === 'а' || next === 'о') return 'эр';
      if (next === 'ү' || next === 'э' || next === 'ө') return 'эм';
      return 'эр';
    }
    if (NEUTRAL_CYRILLIC.has(ch)) {
      hasNeutral = true;
    }
  }

  return hasNeutral ? 'саармаг' : 'эм';
}

/**
 * Дагавар нөхцөл сонгоход ашиглах бодит хүйс ('эр' | 'эм')
 * Саармаг эгшигтэй (зөвхөн и) үгс эм нөхцөл авна.
 */
export function getEffectiveHarmony(word) {
  const h = detectCyrillicHarmony(word);
  return h === 'эр' ? 'эр' : 'эм';
}

/**
 * Монгол бичгийн үгийн эгшгийн хүйс ('эр' | 'эм' | 'саармаг')
 */
export function detectTraditionalHarmony(tradWord) {
  if (!tradWord) return 'эм';
  let hasNeutral = false;
  for (const ch of tradWord) {
    if (MASC_TRAD.has(ch)) return 'эр';
    if (FEM_TRAD.has(ch)) return 'эм';
    if (ch === '\u1822') hasNeutral = true; // ᠢ
  }
  return hasNeutral ? 'саармаг' : 'эм';
}

/**
 * Кирилл бичгийн уруулын ба нарийн эгшиг зохицол (а / э / о / ө)
 * Үндэсний бичгээс кирилл рүү нөхцөл сэргээхэд ашиглана.
 */
export function getCyrillicVowelRow(cyrillicStem) {
  if (!cyrillicStem) return 'э';
  const lower = cyrillicStem.toLowerCase();
  const vowels = [];
  for (const ch of lower) {
    if ('аэоөуүяёею'.includes(ch)) {
      vowels.push(ch);
    }
  }
  if (vowels.length === 0) return 'э';

  const first = vowels[0];
  if (first === 'о' || first === 'ё') {
    // эхний үе о/ё бол а-аар сэлгэдэггүй тохиолдолд о зохицно (у орсон бол а)
    if (vowels.includes('у')) return 'а';
    return 'о';
  }
  if (first === 'ө') {
    if (vowels.includes('ү')) return 'э';
    return 'ө';
  }
  if (first === 'а' || first === 'у' || first === 'я') return 'а';
  return 'э';
}
