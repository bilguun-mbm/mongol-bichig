import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import ocrLexicon from '../data/ocr_lexicon.json' with { type: 'json' };
import { NNBSP, translateText } from '../engine/morphology.js';
import { normalizeTraditionalVisual } from '../engine/transliterate.js';

const canonicalByVisual = new Map();
const canonicalExactSet = new Set();
const canonicalRoots = [];

function registerCanonical(tradWord, harmony, meaning) {
  if (!tradWord || tradWord.includes(NNBSP)) return;
  canonicalExactSet.add(tradWord);
  const vk = normalizeTraditionalVisual(tradWord);
  if (!canonicalByVisual.has(vk)) {
    canonicalByVisual.set(vk, { traditional: tradWord, harmony, meaning });
    canonicalRoots.push({ traditional: tradWord, vk, harmony, meaning });
  }
}

for (const item of irregulars) {
  registerCanonical(item.traditional, item.harmony, item.meaning);
  if (item.obliqueTraditional) {
    registerCanonical(item.obliqueTraditional, item.harmony, item.meaning);
  }
}

for (const item of dictionary.words) {
  registerCanonical(item.traditional, item.harmony, item.meaning);
  if (item.obliqueTraditional) {
    registerCanonical(item.obliqueTraditional, item.harmony, item.meaning);
  }
}

for (const word of ocrLexicon) {
  registerCanonical(word, 'толь', 'Корпус толь бичгийн үг');
}

// Цэг болон дүрсийн хувьд ойролцоо үсгүүдийн залруулах хослол (ж: ᠭ↔ᠬ, ᠨ↔ᠠ/ᠡ, ᠱ↔ᠰ, ᠰ↔ᠬ, ᠯ↔ᠬ, ᠭ↔ᠩ, ᠳ↔ᠲ)
const CONFUSABLE_PAIRS = [
  ['\u182D', '\u182C'], // ᠭ ↔ ᠬ (2 цэгтэй г / цэггүй х)
  ['\u182C', '\u182D'],
  ['\u1828', '\u1820'], // ᠨ ↔ ᠠ (1 цэгтэй н / а)
  ['\u1820', '\u1828'],
  ['\u1828', '\u1821'], // ᠨ ↔ ᠡ (1 цэгтэй н / э)
  ['\u1821', '\u1828'],
  ['\u1831', '\u1830'], // ᠱ ↔ ᠰ (2 цэгтэй ш / с)
  ['\u1830', '\u1831'],
  ['\u1830', '\u182C'], // ᠰ ↔ ᠬ (с / х андуурал)
  ['\u182C', '\u1830'],
  ['\u182F', '\u182C'], // л ↔ х (шилбэ / х)
  ['\u182C', '\u182F'],
  ['\u182D', '\u1829'], // ᠭ ↔ ᠩ (нг / г андуурал)
  ['\u1829', '\u182D'],
  ['\u1833', '\u1832'], // ᠳ ↔ ᠲ
  ['\u1832', '\u1833'],
  ['\u1823', '\u1824'], // ᠣ ↔ ᠤ
  ['\u1824', '\u1823'],
  ['\u1825', '\u1826'], // ᠥ ↔ ᠦ
  ['\u1826', '\u1825'],
];

const CONFUSABLE_MAP = new Map();
for (const [a, b] of CONFUSABLE_PAIRS) {
  if (!CONFUSABLE_MAP.has(a)) CONFUSABLE_MAP.set(a, []);
  CONFUSABLE_MAP.get(a).push(b);
}

/**
 * Ганц тэмдэгт эсвэл цэг/с-х андуурлаар толины үндэстэй таарах эсэхийг шалгах
 */
function findConfusableRootMatch(rootTrad) {
  if (!rootTrad || rootTrad.length < 3) return null;
  const vk = normalizeTraditionalVisual(rootTrad);
  if (canonicalByVisual.has(vk)) return canonicalByVisual.get(vk);

  const chars = [...rootTrad];
  for (let i = 0; i < chars.length; i++) {
    const alts = CONFUSABLE_MAP.get(chars[i]);
    if (!alts) continue;
    for (const altCh of alts) {
      const trial = chars.slice(0, i).join('') + altCh + chars.slice(i + 1).join('');
      if (canonicalExactSet.has(trial)) {
        return canonicalByVisual.get(normalizeTraditionalVisual(trial));
      }
      const trialVk = normalizeTraditionalVisual(trial);
      if (canonicalByVisual.has(trialVk)) {
        return canonicalByVisual.get(trialVk);
      }
    }
  }
  return null;
}

/**
 * Menksoft PUA (U+E234..U+E34F) болон бусад хуучин кодчилолыг цэвэр Юникод (U+1800-U+18AF) болгох
 */
export function normalizeMongolianUnicode(text) {
  if (!text) return '';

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

  // Тунгаамал (U+1888/U+1889), давхардсан FVS, хэрэгцээгүй Бирга/Али-Гали/Тод тэмдэгт цэвэрлэх,
  // болон MVS/зайтай нөхцөлийг NNBSP (U+202F) болгох
  out = out
    .replace(/\u1888/g, '\u182C')
    .replace(/\u1889/g, '\u182D')
    .replace(/[\u1800\u1801\u1804-\u180A\u1843-\u1877\u1880-\u1887\u188A-\u18AA]/g, ' ')
    .replace(/([\u180B-\u180D\u180F]){2,}/g, '$1')
    .replace(
      /\u180E(?=(?:ᠤᠨ|ᠦᠨ|ᠶᠢᠨ|ᠢᠨ|ᠤ|ᠦ|ᠢ|ᠶᠢ|ᠳᠤ|ᠳᠦ|ᠲᠤ|ᠲᠦ|ᠠᠴᠠ|ᠡᠴᠡ|ᠪᠠᠷ|ᠪᠡᠷ|ᠢᠶᠠᠷ|ᠢᠶᠡᠷ|ᠲᠠᠢ|ᠲᠡᠢ|ᠪᠠᠨ|ᠪᠡᠨ|ᠢᠶᠠᠨ|ᠢᠶᠡᠨ|ᠤᠳ|ᠦᠳ|ᠨᠤᠭᠤᠳ|ᠨᠦᠭᠦᠳ|ᠬᠢ|ᠨᠢ|ᠮᠢᠨᠢ|ᠴᠢᠨᠢ|ᠴᠤ|ᠴᠦ)(?:[\u180E\u202F]|$))/g,
      NNBSP
    )
    .replace(
      / (\u1824\u1828|\u1826\u1828|\u1836\u1822\u1828|\u1822\u1828|\u1824|\u1826|\u1833\u1824|\u1833\u1826|\u1832\u1824|\u1832\u1826|\u1820\u1834\u1820|\u1821\u1834\u1821|\u1832\u1820\u1822|\u1832\u1821\u1822|\u1824\u1833|\u1826\u1833|\u1828\u1822)(?=[ \u1802\u1803\n\r]|$)/g,
      `${NNBSP}$1`
    )
    .replace(/[ \t]{2,}/g, ' ');

  return out;
}

const DETACHED_LINE_HEAD_RE =
  /^\u202F?(?:ᠤᠨ|ᠦᠨ|ᠶᠢᠨ|ᠢᠨ|ᠤ|ᠦ|ᠢ|ᠶᠢ|ᠳᠤ|ᠳᠦ|ᠲᠤ|ᠲᠦ|ᠠᠴᠠ|ᠡᠴᠡ|ᠪᠠᠷ|ᠪᠡᠷ|ᠢᠶᠠᠷ|ᠢᠶᠡᠷ|ᠲᠠᠢ|ᠲᠡᠢ|ᠪᠠᠨ|ᠪᠡᠨ|ᠢᠶᠠᠨ|ᠢᠶᠡᠨ|ᠤᠳ|ᠦᠳ|ᠨᠢ|ᠮᠢᠨᠢ|ᠴᠢᠨᠢ|ᠴᠤ|ᠴᠦ|ᠤᠤ|ᠦᠦ|ᠪᠡ)(?=[\u1802\u1803\s]|$)/;

const UNSUPPORTED_OCR_MSG = 'This text format or handwriting is not supported.';

function isGibberishCyrillicWord(word) {
  const w = String(word || '').toLowerCase().replace(/[^а-яөүё]/g, '');
  if (!w) return false;
  if (/[бвгджзйклмнпрстфхцчшщ]{4,}/.test(w)) return true;
  if (/(.)\1{3,}/.test(w)) return true;
  if (w.length >= 4 && !/[аэоөуүиыяеёю]/.test(w)) return true;
  return false;
}

function isNoiseOcrLine(tradLine, cyrLine) {
  const tradWords = tradLine
    .split(/\s+/)
    .map((w) => w.replace(/^[\u1802-\u1805.,?!:;]+|[\u1802-\u1805.,?!:;]+$/g, '').split(NNBSP)[0])
    .filter((w) => w.length >= 2);

  const knownCount = tradWords.filter(
    (w) => canonicalExactSet.has(w) || canonicalByVisual.has(normalizeTraditionalVisual(w))
  ).length;

  const cyrWords = (cyrLine || '')
    .split(/\s+/)
    .map((w) => w.replace(/[^а-яөүё]/gi, ''))
    .filter((w) => w.length >= 2);

  if (cyrWords.length === 0) return true;
  if (knownCount > 0) return false;

  const gibCount = cyrWords.filter(isGibberishCyrillicWord).length;
  if (gibCount / cyrWords.length >= 0.5) return true;
  if (/(?:хах|хэх|гаг|ахх){3,}/i.test(cyrLine.replace(/\s+/g, ''))) return true;
  return false;
}

/**
 * 1-р дүрэм: Зөвхөн цэвэр Монгол кирилл (Ө, Ү, С, М багтсан) + цэг таслалын цэвэрлэгээ
 */
export function sanitizeCyrillicOcrOutput(cyrText, capitalizeSentences = true) {
  if (!cyrText) return '';
  let out = String(cyrText)
    .replace(/[\u1800-\u18AF\u202F]/g, ' ')
    .replace(/[^а-яА-ЯөӨүҮёЁ0-9\s.,?!:;«»"()\-]/g, ' ')
    .replace(/\s+([.,?!;:])/g, '$1')
    .replace(/([.,?!;:])(?=[а-яА-ЯөӨүҮёЁ])/g, '$1 ')
    .replace(/\.{2,}/g, '.')
    .replace(/,{2,}/g, ',')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();

  if (capitalizeSentences && (out.includes(' ') || /[.!?]/.test(out))) {
    out = out.replace(/(^|[.!?]\s+|\n)([а-яөүё])/g, (_, pre, ch) => pre + ch.toUpperCase());
  }
  return out;
}

/**
 * 2-р дүрэм: Мөр хооронд тасарсан нөхцөл/үгийг нэгтгэж үргэлжилсэн өгүүлбэр болгох
 */
function mergeContinuousTraditionalLines(normalizedText) {
  const rawLines = normalizedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length <= 1) return normalizedText.trim();

  const keptLines = [];
  for (const line of rawLines) {
    const cyrPreview = translateText(line, 'trad-to-cyr').outputText;
    if (isNoiseOcrLine(line, cyrPreview)) continue;
    keptLines.push(line);
  }

  if (keptLines.length === 0) return '';

  let merged = keptLines[0];
  for (let i = 1; i < keptLines.length; i++) {
    const next = keptLines[i];
    if (DETACHED_LINE_HEAD_RE.test(next)) {
      merged = `${merged}${NNBSP}${next.replace(/^\u202F/, '')}`;
    } else {
      merged = `${merged} ${next}`;
    }
  }
  return merged;
}

/**
 * 3-р дүрэм: Бичгийн уншигдах чадварыг үнэлэх (унших боломжгүй бол шууд зогсооно)
 */
function assessOcrLegibility(rawNormalized, cleanTrad, cleanCyr, confidence = 100) {
  const rawCyr = translateText(rawNormalized, 'trad-to-cyr').outputText;
  const rawCyrWords = rawCyr
    .split(/\s+/)
    .map((w) => w.replace(/[^а-яөүё]/gi, ''))
    .filter((w) => w.length >= 2);

  const rawTradRoots = rawNormalized
    .split(/\s+/)
    .map((w) => w.replace(/^[\u1802-\u1805.,?!:;]+|[\u1802-\u1805.,?!:;]+$/g, '').split(NNBSP)[0])
    .filter((w) => w.length >= 2);

  const knownCount = rawTradRoots.filter(
    (w) => canonicalExactSet.has(w) || canonicalByVisual.has(normalizeTraditionalVisual(w))
  ).length;
  const gibCount = rawCyrWords.filter(isGibberishCyrillicWord).length;

  const knownRatio = rawTradRoots.length > 0 ? knownCount / rawTradRoots.length : 0;
  const gibberishRatio = rawCyrWords.length > 0 ? gibCount / rawCyrWords.length : 0;
  const cleanLetterCount = cleanCyr.replace(/[^а-яөүё]/gi, '').length;

  const unsupported =
    cleanLetterCount < 2 ||
    (rawCyrWords.length >= 1 && knownRatio === 0 && gibberishRatio >= 0.8) ||
    (rawCyrWords.length >= 6 && knownRatio < 0.18 && gibberishRatio >= 0.45) ||
    (confidence > 0 && confidence < 35 && knownRatio < 0.22);

  return {
    supported: !unsupported,
    unsupportedMessage: unsupported ? UNSUPPORTED_OCR_MSG : '',
    knownRatio,
    gibberishRatio,
  };
}

/**
 * 5-р шат: Толь бичиг ба эгшиг зохицлоор ижил дүрст (a/e, o/u, t/d) ба цэг / с-х андуурлыг засах,
 * мөр хоорондын тасархайг нэгтгэх, цэвэр Монгол кирилл болгох
 */
export function postprocessMongolianText(rawTradText, options = {}) {
  const { continuous = true, confidence = 100 } = options;
  const normalized = normalizeMongolianUnicode(rawTradText);
  const workingText = continuous ? mergeContinuousTraditionalLines(normalized) : normalized;
  const parts = workingText.split(/([ \t\r\n]+)/);
  const corrections = [];
  const fixedParts = [];

  for (const part of parts) {
    if (!part || /^[ \t\r\n]+$/.test(part)) {
      fixedParts.push(part);
      continue;
    }

    // Цэг таслал ба NNBSP-ээр салсан нөхцөлийг түр салгаж үндсэн дээр нь засна
    const pMatch = part.match(/^([\u1802-\u1805.,?!:;]*)(.+?)([\u1802-\u1805.,?!:;]*)$/);
    const leadP = pMatch ? pMatch[1] : '';
    const core = pMatch ? pMatch[2] : part;
    const trailP = pMatch ? pMatch[3] : '';

    const sub = core.split(NNBSP);
    const rootPart = sub[0];
    const suffixTail = sub.length > 1 ? NNBSP + sub.slice(1).join(NNBSP) : '';

    if (canonicalExactSet.has(rootPart)) {
      fixedParts.push(part);
      continue;
    }

    const vk = normalizeTraditionalVisual(rootPart);
    const exactOrVisual = canonicalByVisual.get(vk);
    if (exactOrVisual) {
      if (exactOrVisual.traditional !== rootPart) {
        corrections.push({
          raw: rootPart,
          fixed: exactOrVisual.traditional,
          reason: `Эгшиг зохицол ба толиор залруулав (${exactOrVisual.harmony} үг)`,
        });
      }
      fixedParts.push(leadP + exactOrVisual.traditional + suffixTail + trailP);
    } else {
      const confMatch = findConfusableRootMatch(rootPart);
      if (confMatch && confMatch.traditional !== rootPart) {
        corrections.push({
          raw: rootPart,
          fixed: confMatch.traditional,
          reason: 'Цэг болон төстэй зурлага (с/х, г/х, н/а)-аар толиос залруулав',
        });
        fixedParts.push(leadP + confMatch.traditional + suffixTail + trailP);
      } else {
        fixedParts.push(part);
      }
    }
  }

  const finalTrad = fixedParts.join('').trim();
  const rawCyrillic = translateText(finalTrad, 'trad-to-cyr').outputText;
  const cyrillicText = sanitizeCyrillicOcrOutput(rawCyrillic, continuous);
  const legibility = assessOcrLegibility(normalized, finalTrad, cyrillicText, confidence);

  return {
    traditionalText: finalTrad,
    cyrillicText,
    corrections,
    legibility,
  };
}
