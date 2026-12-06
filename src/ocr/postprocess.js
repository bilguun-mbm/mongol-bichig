import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import ocrLexicon from '../data/ocr_lexicon.json' with { type: 'json' };
import reverseLexicon from '../data/reverse_lexicon.json' with { type: 'json' };
import { NNBSP, translateText } from '../engine/morphology.js';
import { detectTraditionalHarmony } from '../engine/harmony.js';
import { normalizeTraditionalVisual } from '../engine/transliterate.js';
import { computeTheoreticalStrokeSpec } from './onnxEngine.js';
import { isValidMongolianCyrillicWord, verifyAndDeGaligOcr } from './ocrVerifier.js';
import { weightedEditDistance } from '../utils/editDistance.js';

const canonicalByVisual = new Map();
const canonicalExactSet = new Set();
const canonicalRoots = [];
const canonicalByLength = new Map();

function registerCanonical(tradWord, harmony, meaning) {
  if (!tradWord || tradWord.includes(NNBSP)) return;
  canonicalExactSet.add(tradWord);
  const vk = normalizeTraditionalVisual(tradWord);
  if (!canonicalByVisual.has(vk)) {
    const entry = { traditional: tradWord, vk, harmony, meaning, spec: computeTheoreticalStrokeSpec(tradWord) };
    canonicalByVisual.set(vk, entry);
    canonicalRoots.push(entry);
    const len = [...tradWord].length;
    if (!canonicalByLength.has(len)) canonicalByLength.set(len, []);
    canonicalByLength.get(len).push(entry);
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

// Цэг болон дүрсийн хувьд ойролцоо үсгүүдийн залруулах хослол (ж: ᠴ↔ᠵ, ᠳ↔ᠲ, ᠭ↔ᠬ, ᠨ↔ᠠ/ᠡ, ᠱ↔ᠰ, ᠰ↔ᠬ, ᠯ↔ᠬ, ᠭ↔ᠩ)
const CONFUSABLE_PAIRS = [
  ['\u1834', '\u1835'], // ᠴ ↔ ᠵ (ч / ж — газар ᠭᠠᠵᠠᠷ-ыг хацар-тай андуурахаас түрүүлнэ)
  ['\u1835', '\u1834'],
  ['\u1833', '\u1832'], // ᠳ ↔ ᠲ
  ['\u1832', '\u1833'],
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
  ['\u1820', '\u1822'], // шүд (а/э/н) ↔ шилбэ (и/л/ж/я)
  ['\u1822', '\u1820'],
  ['\u1821', '\u1822'],
  ['\u1822', '\u1821'],
  ['\u1828', '\u182F'], // н ↔ л
  ['\u182F', '\u1828'],
  ['\u182E', '\u1828'], // м ↔ н
  ['\u1828', '\u182E'],
  ['\u1822', '\u1835'], // и ↔ ж
  ['\u1835', '\u1822'],
  ['\u1822', '\u1836'], // и ↔ я/й
  ['\u1836', '\u1822'],
  ['\u1835', '\u1833'], // ж ↔ д
  ['\u1833', '\u1835'],
  ['\u1835', '\u1834'], // ж ↔ ч
  ['\u1834', '\u1835'],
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

  // Хэрэв одоогийн үг нь өөрөө зөв Монгол үг бол (ж: мандах ᠮᠠᠨᠳᠠᠬᠤ) өөр үг рүү өөрчлөхгүй
  const directCyr = translateText(rootTrad, 'trad-to-cyr').outputText;
  if (isValidMongolianCyrillicWord(directCyr)) return null;

  const chars = [...rootTrad];
  let corpusFallback = null;
  for (let i = 0; i < chars.length; i++) {
    const alts = CONFUSABLE_MAP.get(chars[i]);
    if (!alts) continue;
    for (const altCh of alts) {
      const trial = chars.slice(0, i).join('') + altCh + chars.slice(i + 1).join('');
      let found = null;
      if (canonicalExactSet.has(trial)) {
        found = canonicalByVisual.get(normalizeTraditionalVisual(trial));
      } else {
        const trialVk = normalizeTraditionalVisual(trial);
        if (canonicalByVisual.has(trialVk)) {
          found = canonicalByVisual.get(trialVk);
        }
      }
      if (found) {
        // ЗӨВХӨН бодит Монгол кирилл үг рүү орчуулагддаг хувилбарыг л зөвшөөрнө (барахай/гэхинэ-ээс хамгаална)
        const candCyr = translateText(found.traditional, 'trad-to-cyr').outputText;
        if (!isValidMongolianCyrillicWord(candCyr)) continue;
        // Үндсэн толь/уламжлалт үг (ж: газар ᠭᠠᠵᠠᠷ)-ийг ховор корпусын үгээс (хацар) түрүүлж сонгоно
        if (found.harmony !== 'толь') return found;
        if (!corpusFallback) corpusFallback = found;
      }
    }
  }
  return corpusFallback;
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
  // CRNN-ийн түгээмэл -ᠭᠯᠬᠠᠨ/-ᠭᠰᠬᠠᠨ -> -ᠭᠰᠠᠨ нөхцөлийн гажиг болон дан ᠮ хашилтын хог цэвэрлэх,
  // болон MVS/зайтай нөхцөлийг NNBSP (U+202F) болгох
  out = out
    .replace(/\u1888/g, '\u182C')
    .replace(/\u1889/g, '\u182D')
    .replace(/[\u1800\u1801\u1804-\u180A\u1843-\u1877\u1880-\u1887\u188A-\u18AA]/g, ' ')
    .replace(/([\u180B-\u180D\u180F]){2,}/g, '$1')
    .replace(/(^|[\s\u1802\u1803.,?!:;])\u182E(?=[ \u202F][\u1820-\u1842]{2,})/g, '$1')
    .replace(/([\u1820-\u1842]{2,})[ \t]+(\u1834\u1824|\u1834\u1826)(?=[ \u1802\u1803\n\r]|$)/g, `$1${NNBSP}$2`)
    .replace(/([\u1820-\u1842]{2,}\u182C[\u1824\u1826])[ \t]+\u1835\u1822(?=[ \u1802\u1803\n\r]|$)/g, `$1${NNBSP}\u1836\u1822`)
    .replace(/([\u1820-\u1842]{2,})\u182D(?:\u182F\u182C|\u1830\u182C)\u1820\u1828(?=[ \u1802\u1803\u202F\n\r]|$)/g, '$1\u182D\u1830\u1820\u1828')
    .replace(/([\u1820-\u1842]{2,})\u182D(?:\u182F\u182C|\u1830\u182C)\u1821\u1828(?=[ \u1802\u1803\u202F\n\r]|$)/g, '$1\u182D\u1830\u1821\u1828')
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

const SEASON_ZUN_MODIFIERS = new Set([
  '᠎ᠡᠨᠡ', 'ᠡᠨᠡ', // энэ зун
  'ᠥᠩᠭᠡᠷᠡᠭᠰᠡᠨ', // өнгөрсөн зун
  'ᠢᠷᠡᠬᠦ', // ирэх зун
  'ᠰᠠᠶᠢᠬᠠᠨ', // сайхан зун
  'ᠬᠠᠯᠠᠭᠤᠨ', // халуун зун
  'ᠳᠤᠯᠠᠭᠠᠨ', // дулаан зун
  'ᠤᠷᠲᠤ', // урт зун
  'ᠰᠡᠷᠢᠭᠦᠨ', // сэрүүн зун
  'ᠬᠤᠷ᠎ᠠ', // хур зун
]);

const STANDALONE_DETACHED_SUFFIXES = new Set([
  'ᠤᠨ', 'ᠦᠨ', 'ᠣᠨ', 'ᠥᠨ', 'ᠶᠢᠨ', 'ᠢᠨ',
  'ᠤ', 'ᠦ', 'ᠢ', 'ᠶᠢ',
  'ᠳᠤ', 'ᠳᠦ', 'ᠲᠤ', 'ᠲᠦ',
  'ᠠᠴᠠ', 'ᠡᠴᠡ',
  'ᠪᠠᠷ', 'ᠪᠡᠷ', 'ᠢᠶᠠᠷ', 'ᠢᠶᠡᠷ',
  'ᠲᠠᠢ', 'ᠲᠡᠢ',
  'ᠪᠠᠨ', 'ᠪᠡᠨ', 'ᠢᠶᠠᠨ', 'ᠢᠶᠡᠨ',
  'ᠤᠳ', 'ᠦᠳ', 'ᠨᠢ',
]);

/**
 * Харьяалахын тийн ялгалын ( ᠤᠨ /  ᠦᠨ) салангид бичлэгийг «ᠵᠤᠨ» (зун)-тай андуурсныг
 * болон хоосон зайгаар салсан тийн ялгалуудыг шүд/шилбэ ба өгүүлбэрийн бүтцээр сэргээнэ.
 */
export function fixMisreadCaseSuffixes(tradText, wordStrokes = []) {
  if (!tradText) return '';
  const tokens = String(tradText).split(/([ \t\r\n]+)/);

  // Жишээ нь: "ᠬᠣᠩᠭᠤᠷ ᠵᠤᠨ ᠡᠯᠡᠰᠦ" -> "ᠬᠣᠩᠭᠤᠷ ᠤᠨ ᠡᠯᠡᠰᠦ"
  const out = [];
  let wordIdx = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok) continue;
    if (/^[ \t\r\n]+$/.test(tok)) {
      out.push(tok);
      continue;
    }

    const stroke = wordStrokes[wordIdx] || null;
    wordIdx++;

    const cleanTok = tok.replace(/^[\u1802-\u1805.,?!:;]+|[\u1802-\u1805.,?!:;]+$/g, '');
    const leadP = tok.match(/^[\u1802-\u1805.,?!:;]*/)?.[0] || '';
    const trailP = tok.match(/[\u1802-\u1805.,?!:;]*$/)?.[0] || '';

    // Өмнөх бодит үгтэй залгаж бичих ёстой салангид нөхцөл эсэхийг шалгах
    const prevIdx = out.length - 1;
    const hasSpaceBefore = prevIdx >= 1 && /^[ \t]+$/.test(out[prevIdx]);
    const prevWord = hasSpaceBefore ? out[prevIdx - 1] : '';
    const prevClean = prevWord.replace(/[\u1802-\u1805.,?!:;]/g, '').split(NNBSP)[0];

    if (hasSpaceBefore && prevClean.length >= 2 && !/[\u1802-\u1805.,?!:;]$/.test(prevWord)) {
      const prevAlreadyHasCase =
        prevWord.includes(NNBSP) &&
        /\u202F(?:ᠤᠨ|ᠦᠨ|ᠶᠢᠨ|ᠢᠨ|ᠤ|ᠦ|ᠢ|ᠶᠢ|ᠳᠤ|ᠳᠦ|ᠲᠤ|ᠲᠦ|ᠠᠴᠠ|ᠡᠴᠡ|ᠪᠠᠷ|ᠪᠡᠷ|ᠢᠶᠠᠷ|ᠢᠶᠡᠷ|ᠲᠠᠢ|ᠲᠡᠢ)$/.test(
          prevWord
        );

      // Дараагийн токен нь бодит Монгол үг мөн эсэх (жишээ: "Хонгороо элс" -> "Хонгорын элс")
      let nextRealWord = '';
      for (let j = i + 1; j < tokens.length; j++) {
        if (tokens[j] && !/^[ \t\r\n]+$/.test(tokens[j])) {
          nextRealWord = tokens[j].replace(/[\u1802-\u1805.,?!:;]/g, '');
          break;
        }
      }

      // 1. "ᠵᠤᠨ" (зун) эсвэл 2 нэр үгийн хоорондох "ᠪᠠᠨ/ᠪᠡᠨ/ᠠᠠ" нь үнэндээ харьяалахын тийн ялгал ( ᠤᠨ/ ᠦᠨ) мөн эсэх
      const isZunMisread =
        (cleanTok === 'ᠵᠤᠨ' || cleanTok === 'ᠵᠣᠨ' || cleanTok === 'ᠵᠦᠨ') &&
        ((stroke && stroke.hasInitialShilbe === false) ||
          (!SEASON_ZUN_MODIFIERS.has(prevClean) && !leadP));

      const isGenitiveMisreadAsReflexive =
        !prevAlreadyHasCase &&
        !leadP &&
        !trailP &&
        nextRealWord.length >= 2 &&
        (cleanTok === 'ᠪᠠᠨ' || cleanTok === 'ᠪᠡᠨ' || cleanTok === 'ᠠᠠ' || cleanTok === 'ᠣᠣ') &&
        (!stroke || stroke.teethCount <= 1);

      if ((isZunMisread || isGenitiveMisreadAsReflexive) && !prevAlreadyHasCase) {
        const harmony = detectTraditionalHarmony(prevClean);
        const fixedSuffix = harmony === 'эм' ? 'ᠦᠨ' : 'ᠤᠨ';
        out.pop(); // зайг авч хаяна
        out[out.length - 1] = `${prevWord}${NNBSP}${fixedSuffix}${trailP}`;
        continue;
      }

      // 2. Салангид танигдсан тийн ялгалуудыг NNBSP-ээр наах — гэхдээ өмнө нь тийн ялгалтай үг дээр давхарлахгүй (газараасаар-аас хамгаална)
      if (STANDALONE_DETACHED_SUFFIXES.has(cleanTok) && !leadP) {
        const isReflexiveOrParticle =
          cleanTok === 'ᠪᠠᠨ' ||
          cleanTok === 'ᠪᠡᠨ' ||
          cleanTok === 'ᠢᠶᠠᠨ' ||
          cleanTok === 'ᠢᠶᠡᠨ' ||
          cleanTok === 'ᠨᠢ';
        if (prevAlreadyHasCase && !isReflexiveOrParticle) {
          // Давхар тийн ялгал (ж: газар ача + бар -> газараасаар) залгахаас сэргийлж зай болон давхар нөхцөлийг алгасна
          out.pop();
          continue;
        }
        let fixedSuffix = cleanTok;
        if (cleanTok === 'ᠣᠨ') fixedSuffix = 'ᠤᠨ';
        else if (cleanTok === 'ᠥᠨ') fixedSuffix = 'ᠦᠨ';
        out.pop();
        out[out.length - 1] = `${prevWord}${NNBSP}${fixedSuffix}${trailP}`;
        continue;
      }
    }

    out.push(tok);
  }

  return out.join('');
}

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
  if (gibCount / cyrWords.length >= 0.8 && cyrWords.length >= 3) return true;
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
  const { continuous = true, confidence = 100, wordStrokes = [], columnDetails = [] } = options;
  const normalized = normalizeMongolianUnicode(rawTradText);
  const lineMerged = continuous ? mergeContinuousTraditionalLines(normalized) : normalized;
  const workingText = fixMisreadCaseSuffixes(lineMerged, wordStrokes);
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
  const sanitizedCyr = sanitizeCyrillicOcrOutput(rawCyrillic, continuous);

  let cyrillicText = sanitizedCyr;
  let verificationAudit = null;
  if (continuous && (sanitizedCyr.includes(' ') || columnDetails.length > 0)) {
    const verified = verifyAndDeGaligOcr({
      traditionalText: finalTrad,
      cyrillicText: sanitizedCyr,
      columnDetails,
    });
    cyrillicText = sanitizeCyrillicOcrOutput(verified.verifiedCyrillic, true);
    verificationAudit = verified.audit;
  }

  const legibility = assessOcrLegibility(normalized, finalTrad, cyrillicText, confidence);

  return {
    traditionalText: finalTrad,
    cyrillicText,
    corrections,
    legibility,
    verificationAudit,
  };
}

// Хурдан AI хэл зүйн цэвэрлэгч: Кирилл корпусын үгийн сан ба түгээмэл OCR алдааны залруулга
const cyrLexiconSet = new Set();
for (const item of irregulars) cyrLexiconSet.add(item.cyrillic.toLowerCase());
for (const item of dictionary.words) cyrLexiconSet.add(item.cyrillic.toLowerCase());
for (const cyr of Object.values(reverseLexicon)) cyrLexiconSet.add(cyr.toLowerCase());

const CYR_OCR_FIX_RULES = [
  [/([аэоөуү])и(н|г|д|с|т|р|л|м|в|х)?$/i, '$1й$2'],
  [/([аоу])и([а-яөү])/gi, '$1й$2'],
  [/([эөү])и([а-яөү])/gi, '$1й$2'],
  [/эжэл/gi, 'эзэл'],
  [/үжэлэхүл/gi, 'үзэсгэл'],
  [/үжэсгэл/gi, 'үзэсгэл'],
  [/киломэтэр/gi, 'километр'],
  [/аимаг/gi, 'аймаг'],
  [/баигаль/gi, 'байгаль'],
  [/элэмү/gi, 'элс'],
  [/элэмэүэ/gi, 'элс'],
  [/хөрдөг/gi, 'хүрдэг'],
];

function findBestVisualLexiconMatch(rootTrad, strokeSpec = null) {
  const chars = [...rootTrad];
  const len = chars.length;
  if (len < 3) return null;

  let best = null;
  let bestScore = 1.05;
  const tail2 = len >= 3 ? rootTrad.slice(-2) : '';

  for (let l = Math.max(2, len - 1); l <= len + 1; l++) {
    const bucket = canonicalByLength.get(l);
    if (!bucket) continue;
    for (let k = 0; k < bucket.length; k++) {
      const cand = bucket[k];
      const candChars = [...cand.traditional];
      // Эхний үсэг таарах/ойролцоо ЭСВЭЛ сүүлийн 2 үсэг ижил (эхний үсэг гээгдсэн ж: ᠷᠢᠯ->ᠡᠷᠢᠯ, ᠤᠶᠠᠷ->ᠬᠣᠶᠠᠷ)
      const headOk =
        candChars[0] === chars[0] ||
        Boolean(CONFUSABLE_MAP.get(chars[0])?.includes(candChars[0]));
      const tailOk = tail2 && cand.traditional.endsWith(tail2);
      if (!headOk && !tailOk) continue;

      const dist = weightedEditDistance(chars, candChars, CONFUSABLE_MAP, 0.35, 2);
      if (dist > 1.05) continue;
      let penalty = dist;
      if (cand.harmony !== 'толь') penalty -= 0.15;
      if (strokeSpec && cand.spec) {
        penalty += Math.abs(strokeSpec.shilbeCount - cand.spec.shilbe) * 0.1;
        penalty += Math.abs(strokeSpec.loopCount - cand.spec.loops) * 0.12;
      }
      if (penalty < bestScore) {
        // ЗӨВХӨН бодит Монгол кирилл үг рүү орчуулагддаг хувилбарыг л зөвшөөрнө
        const candCyr = translateText(cand.traditional, 'trad-to-cyr').outputText;
        if (!isValidMongolianCyrillicWord(candCyr)) continue;
        bestScore = penalty;
        best = cand;
      }
    }
  }
  return best;
}

/**
 * Хурдан дотоод AI хэл зүйн цэвэрлэгч (< 80 мс):
 *  - Тийн ялгалын (зун ->  ᠤᠨ) ба цэг/шүд/шилбэний андуурлыг 34,000+ үгийн сангаар засна
 *  - Кирилл орчуулгын үсгийн алдааг цэвэрлэж, тасралтгүй зөв Монгол кирилл өгүүлбэр болгоно
 */
export function cleanOcrWithLinguisticAi(rawTraditional, wordStrokes = [], options = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const base = postprocessMongolianText(rawTraditional, {
    continuous: true,
    confidence: 100,
    wordStrokes,
  });

  const parts = base.traditionalText.split(/([ \t\r\n]+)/);
  const fixes = [...base.corrections];
  const cleanedParts = [];
  let wordIdx = 0;

  for (const part of parts) {
    if (!part || /^[ \t\r\n]+$/.test(part)) {
      cleanedParts.push(part);
      continue;
    }

    const stroke = wordStrokes[wordIdx] || null;
    wordIdx++;

    const pMatch = part.match(/^([\u1802-\u1805.,?!:;]*)(.+?)([\u1802-\u1805.,?!:;]*)$/);
    const leadP = pMatch ? pMatch[1] : '';
    const core = pMatch ? pMatch[2] : part;
    const trailP = pMatch ? pMatch[3] : '';
    const sub = core.split(NNBSP);
    const rootPart = sub[0];
    const suffixTail = sub.length > 1 ? NNBSP + sub.slice(1).join(NNBSP) : '';

    if (canonicalExactSet.has(rootPart) || canonicalByVisual.has(normalizeTraditionalVisual(rootPart))) {
      cleanedParts.push(part);
      continue;
    }

    // Бодит зөв Монгол үгийг (ж: мандах) хэзээ ч өөр үг рүү эвдэхгүй
    const currentRootCyr = translateText(rootPart, 'trad-to-cyr').outputText;
    if (isValidMongolianCyrillicWord(currentRootCyr)) {
      cleanedParts.push(part);
      continue;
    }

    const best = findBestVisualLexiconMatch(rootPart, stroke);
    if (best && best.traditional !== rootPart) {
      fixes.push({
        raw: rootPart,
        fixed: best.traditional,
        reason: 'AI шүд/шилбэ ба толийн ойролцоо зайгаар залруулав',
      });
      cleanedParts.push(leadP + best.traditional + suffixTail + trailP);
    } else {
      cleanedParts.push(part);
    }
  }

  const finalTrad = cleanedParts.join('').trim();
  let cyr = translateText(finalTrad, 'trad-to-cyr').outputText;

  // Кирилл үгсийн OCR гаралтай "и -> й", "ж <-> з" андуурлыг цэвэрлэх
  cyr = cyr
    .split(/([ \t\r\n.,?!:;]+)/)
    .map((tok) => {
      if (!tok || /^[ \t\r\n.,?!:;]+$/.test(tok)) return tok;
      const lower = tok.toLowerCase();
      if (cyrLexiconSet.has(lower)) return tok;
      let fixed = lower;
      for (const [re, rep] of CYR_OCR_FIX_RULES) {
        fixed = fixed.replace(re, rep);
      }
      if (fixed !== lower) {
        fixes.push({ raw: tok, fixed, reason: 'Кирилл зөв бичгийн AI засал' });
        return fixed;
      }
      return tok;
    })
    .join('');

  const verified = verifyAndDeGaligOcr({
    traditionalText: finalTrad,
    cyrillicText: sanitizeCyrillicOcrOutput(cyr, true),
    columnDetails: options.columnDetails || [],
  });
  const finalCyr = sanitizeCyrillicOcrOutput(verified.verifiedCyrillic, true);
  const allFixes = [...fixes, ...(verified.audit?.fixes || [])];
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    ok: true,
    traditionalText: finalTrad,
    cyrillicText: finalCyr,
    fixes: allFixes,
    fixCount: allFixes.length,
    verificationAudit: verified.audit,
    engineLabel: 'Галигтан AI хэл зүйн цэвэрлэгч',
    durationMs: Math.max(1, Math.round(t1 - t0)),
  };
}
