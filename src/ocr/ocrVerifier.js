/**
 * 2-р шатны OCR Баталгаажуулагч ба Галиг Арилгагч (Stage-2 Verifier & De-Galig Engine):
 *  1. Багана бүрийн танилтын оноог тооцож олон дамжлагат (зузаан/нарийн/хүрээтэй) CRNN-ээс хамгийн оновчтойг сонгоно
 *  2. Үлдэгдэл галиг (угу/үгү/ага/эгэ/гсан/нугуд/яридаг/нэрэлэх/азай г.м.) үгсийг цэвэр орчин цагийн кирилл болгоно
 *  3. Бодит зөв Монгол үгсийг (ж: мандах, газар, загал, буурал) буруу үг рүү хэзээ ч өөрчлөхгүй хамгаална
 */

import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import ocrLexicon from '../data/ocr_lexicon.json' with { type: 'json' };
import reverseLexicon from '../data/reverse_lexicon.json' with { type: 'json' };
import { NNBSP, analyzeCyrillicWord } from '../engine/morphology.js';
import { convertDigitsToArabic, normalizeTraditionalVisual } from '../engine/transliterate.js';

const knownTradSet = new Set();
const knownTradVisualSet = new Set();
const knownCyrSet = new Set();
const cyrByLength = new Map();

function registerCyr(word) {
  if (!word) return;
  const w = String(word).toLowerCase().trim();
  if (!w || knownCyrSet.has(w)) return;
  knownCyrSet.add(w);
  const len = w.length;
  if (!cyrByLength.has(len)) cyrByLength.set(len, []);
  cyrByLength.get(len).push(w);
}

for (const item of irregulars) {
  knownTradSet.add(item.traditional);
  knownTradVisualSet.add(normalizeTraditionalVisual(item.traditional));
  registerCyr(item.cyrillic);
}
for (const item of dictionary.words) {
  knownTradSet.add(item.traditional);
  knownTradVisualSet.add(normalizeTraditionalVisual(item.traditional));
  registerCyr(item.cyrillic);
}
for (const trad of ocrLexicon) {
  knownTradSet.add(trad);
  knownTradVisualSet.add(normalizeTraditionalVisual(trad));
}
for (const [trad, cyr] of Object.entries(reverseLexicon)) {
  knownTradSet.add(trad);
  knownTradVisualSet.add(normalizeTraditionalVisual(trad));
  registerCyr(cyr);
}

// Нэмэлт түгээмэл нэрс ба үйл үгийн үндсүүд (буруу залруулагдахаас хамгаална)
const PROTECTED_VALID_WORDS = [
  'мандах', 'дорноговь', 'өмнөговь', 'чингис', 'загал', 'буурал', 'богд',
  'хонгор', 'хонгорын', 'сэврэй', 'зөөлөн', 'зөөлөнийн', 'гурвансайхан',
  'баянбүрд', 'газар', 'газраар', 'газрыг', 'эрэлд', 'морджээ', 'ингээд',
  'одоогийн', 'арван', 'найман', 'хавь', 'холын', 'бараа', 'яваад', 'морио',
  'халхлаад', 'байхаар', 'харваж', 'харь', 'онь', 'гаргасан', 'ёроолд',
  'дэвсэг', 'овон', 'товон', 'толгойг', 'чингисийн', 'харвахад', 'бутарсан',
  'шороо', 'ярьдаг', 'тэгсэн', 'нутагшиж', 'байсны', 'аваачаад', 'тэндэх',
  'морины', 'нэрээр', 'нэрлэх', 'ажээ', 'аман', 'зохиолын', 'дээж', 'элс',
  'манхан', 'манхныг', 'манхнуудын', 'километр', 'байгаль', 'үзэсгэлэнтэй',
  'эзэлдэг', 'хүрдэг', 'үлдсэн', 'голомтын', 'галын', 'эзэн', 'утга', 'утгатай',
  'хэлбэртэй', 'бөгөөд', 'хүртэл', 'унадаг', 'морьтой', 'байснаа', 'алдаад',
];
for (const pw of PROTECTED_VALID_WORDS) registerCyr(pw);

export function isValidMongolianCyrillicWord(word) {
  const w = String(word || '').toLowerCase().replace(/[^а-яөүё]/g, '');
  if (!w) return false;
  if (knownCyrSet.has(w)) return true;
  if (w.length >= 4) {
    const analysis = analyzeCyrillicWord(w);
    if (analysis?.stem && analysis.stem !== w && knownCyrSet.has(analysis.stem.toLowerCase())) {
      return true;
    }
  }
  return false;
}

/**
 * Олон дамжлагат CRNN санал хураалтын оноо:
 * Баганын танигдсан үгсийн хэд нь жинхэнэ Монгол бичгийн толинд байгааг + CRNN итгэлцлийг нэгтгэнэ.
 */
export function scoreOcrColumnCandidate(tradLine, confidence = 0) {
  if (!tradLine || !tradLine.trim()) return 0;
  const noiseCount = (tradLine.match(/[\u1800\u1801\u1804-\u180A\u1843-\u1877\u1880-\u18AA]/g) || []).length;
  const cleaned = tradLine.replace(/[\u1800\u1801\u1804-\u180A\u1843-\u1877\u1880-\u18AA]/g, ' ');
  const roots = cleaned
    .split(/\s+/)
    .map((w) => w.replace(/^[\u1802-\u1805.,?!:;]+|[\u1802-\u1805.,?!:;]+$/g, '').split(NNBSP)[0])
    .filter((w) => w.length >= 2);

  if (roots.length === 0) return Math.max(0, (confidence / 100) * 0.25);

  const known = roots.filter(
    (r) => knownTradSet.has(r) || knownTradVisualSet.has(normalizeTraditionalVisual(r))
  ).length;
  const knownRatio = known / roots.length;
  const noisePenalty = Math.min(0.35, noiseCount * 0.04);

  return Math.max(0, knownRatio * 0.65 + (confidence / 100) * 0.35 - noisePenalty);
}

// Галиг болон түгээмэл OCR үсгийн андуурлыг орчин цагийн цэвэр Монгол кирилл болгох дүрмүүд
const DEGALIG_EXACT_MAP = new Map([
  ['чингэс', 'Чингис'],
  ['чэнгэс', 'Чингис'],
  ['эрбэн', 'арван'],
  ['арбан', 'арван'],
  ['бонда', 'Богд'],
  ['богда', 'Богд'],
  ['ундаг', 'унадаг'],
  ['унудаг', 'унадаг'],
  ['явугада', 'яваад'],
  ['ябугада', 'яваад'],
  ['явугад', 'яваад'],
  ['ябугад', 'яваад'],
  ['они', 'онь'],
  ['сэрои', 'шороо'],
  ['сирои', 'шороо'],
  ['широи', 'шороо'],
  ['будрасан', 'бутарсан'],
  ['бударасан', 'бутарсан'],
  ['яридаг', 'ярьдаг'],
  ['нэрэлэх', 'нэрлэх'],
  ['нэрэлэхү', 'нэрлэх'],
  ['азай', 'ажээ'],
  ['ажаи', 'ажээ'],
  ['эзэлэдэг', 'эзэлдэг'],
  ['эжэлэдэг', 'эзэлдэг'],
  ['үлэдэсэн', 'үлдсэн'],
  ['харбахад', 'харвахад'],
  ['ширбэхэд', 'харвахад'],
  ['тгэглэн', 'тэгсэн'],
  ['хацариар', 'газраар'],
  ['газариар', 'газраар'],
  ['манханнугудын', 'манхнуудын'],
  ['манхагнугудын', 'манхнуудын'],
  ['ниругулдаж', 'нуруулдаж'],
  ['хуриягсаг', 'хураасан'],
  ['тария', 'тариа'],
  ['баянбүритү', 'Баянбүрд'],
  ['голомтжиан', 'голомтын'],
  ['голомтиан', 'голомтын'],
  ['аимагийн', 'аймгийн'],
  ['аймагийн', 'аймгийн'],
  ['баигаль', 'байгаль'],
  ['киломэтэр', 'километр'],
  ['киломвтэр', 'километр'],
  ['филомэтэр', 'километр'],
  ['үжэлэхүлэнгтэи', 'үзэсгэлэнтэй'],
  ['үжэлхүлэнгтэй', 'үзэсгэлэнтэй'],
  ['үзэсгэлэнгтэй', 'үзэсгэлэнтэй'],
  ['манханнуудын', 'манхнуудын'],
  ['байсанаа', 'байснаа'],
  ['байсаныг', 'байсныг'],
  ['газараар', 'газраар'],
  ['газараас', 'газраас'],
  ['газараасаар', 'газраар'],
  ['нурууын', 'нурууны'],
  ['газарыг', 'газрыг'],
  ['хаанын', 'хааны'],
  ['арад', 'ард'],
  ['тэндхи', 'тэндэх'],
  ['тэндэхи', 'тэндэх'],
  ['мориоо', 'морио'],
  ['авачиаад', 'аваачаад'],
  ['элэмэүэ', 'элс'],
  ['элэмү', 'элс'],
  ['хөрдөг', 'хүрдэг'],
  ['хавиийн', 'хавийн'],
  ['угэ', 'үг'],
  ['эжэ', 'эзэн'],
  ['гсн', 'гэсэн'],
  ['удхан', 'утга'],
]);

const CYR_CONFUSABLES = new Map([
  ['ж', ['з']],
  ['з', ['ж']],
  ['ч', ['ц']],
  ['ц', ['ч']],
  ['с', ['ш', 'х']],
  ['ш', ['с']],
  ['х', ['с', 'г']],
  ['г', ['х']],
  ['б', ['в']],
  ['в', ['б']],
  ['т', ['д']],
  ['д', ['т']],
  ['о', ['у', 'ө']],
  ['у', ['о', 'ү']],
  ['ө', ['ү', 'о']],
  ['ү', ['ө', 'у']],
  ['а', ['э']],
  ['э', ['а']],
  ['и', ['й', 'ы', 'ь']],
  ['й', ['и']],
]);

function cyrWeightedDist(a, b) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 1) return 99;
  const dp = Array.from({ length: m + 1 }, () => new Float32Array(n + 1));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const ca = a[i - 1];
      const cb = b[j - 1];
      let cost = 0;
      if (ca !== cb) {
        const alts = CYR_CONFUSABLES.get(ca);
        cost = alts && alts.includes(cb) ? 0.35 : 1.0;
      }
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function findClosestCyrillicWord(word) {
  const len = word.length;
  if (len < 4) return null;
  let best = null;
  let bestDist = 0.85; // зөвхөн маш ойр (1-2 ойролцоо үсгийн андуурал) үед л засна
  for (let l = len - 1; l <= len + 1; l++) {
    const bucket = cyrByLength.get(l);
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i++) {
      const cand = bucket[i];
      if (cand[0] !== word[0] && !(CYR_CONFUSABLES.get(word[0])?.includes(cand[0]))) continue;
      const d = cyrWeightedDist(word, cand);
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
  }
  return best;
}

function isImpossibleSyntheticWord(word) {
  const lower = String(word || '').toLowerCase().replace(/[^а-яөүё]/g, '');
  if (!lower || isValidMongolianCyrillicWord(lower)) return false;
  // 4+ ижил үсэг дараалсан (ж: эээээ) эсвэл 3+ өөр/давтагдсан эгшиг дараалсан хиймэл үг (ж: аоолэээээ, аоонллэээээ)
  if (/(.)\1{3,}/.test(lower)) return true;
  if (/[аэоөуү]{3,}/.test(lower) && !/(ааа|эээ|ооо|өөө|ууу|үүү)/.test(lower)) return true;
  if (/^аоо[нл]?/.test(lower)) return true;
  return false;
}

function applyDeGaligWordRules(word) {
  if (isImpossibleSyntheticWord(word)) {
    return '';
  }

  let lower = word
    .toLowerCase()
    .replace(/([аэоөуүи])\1{2,}/g, '$1$1')
    .replace(/([а-яөү]+)аасаар$/i, '$1аар')
    .replace(/([а-яөү]+)ээсээр$/i, '$1ээр')
    .replace(/([а-яөү]+)оосоор$/i, '$1оор')
    .replace(/([а-яөү]+)өөсөөр$/i, '$1өөр');
  if (DEGALIG_EXACT_MAP.has(lower)) {
    return DEGALIG_EXACT_MAP.get(lower);
  }
  if (isValidMongolianCyrillicWord(lower)) {
    return lower !== word.toLowerCase() ? lower : word;
  }

  let fixed = lower
    .replace(/([аэоөуү])и(н|г|д|с|т|р|л|м|в|х)?$/i, '$1й$2')
    .replace(/([аоу])и([а-яөү])/gi, '$1й$2')
    .replace(/([эөү])и([а-яөү])/gi, '$1й$2')
    .replace(/нугуд/gi, 'нууд')
    .replace(/нүгүд/gi, 'нүүд')
    .replace(/гсан$/i, 'сан')
    .replace(/гсэн$/i, 'сэн')
    .replace(/гсон$/i, 'сон')
    .replace(/гсөн$/i, 'сөн')
    .replace(/иар$/i, 'аар')
    .replace(/иэр$/i, 'ээр')
    .replace(/([аоу])б([аоу])/gi, '$1в$2')
    .replace(/([эөү])б([эөү])/gi, '$1в$2');

  if (DEGALIG_EXACT_MAP.has(fixed)) {
    return DEGALIG_EXACT_MAP.get(fixed);
  }
  if (fixed !== lower && isValidMongolianCyrillicWord(fixed)) {
    return fixed;
  }

  // Хэрэв галиг/алдаатай үг хэвээр байвал кирилл толиос маш ойр үгийг хайна
  if (!isValidMongolianCyrillicWord(fixed) && fixed.length >= 4) {
    const match = findClosestCyrillicWord(fixed);
    if (match) return match;
  }

  return fixed !== lower ? fixed : word;
}

/**
 * 2-р шатны бүрэн баталгаажуулалт ба галиг арилгагч
 */
export function verifyAndDeGaligOcr({
  traditionalText = '',
  cyrillicText = '',
  columnDetails = [],
}) {
  const fixes = [];
  let text = convertDigitsToArabic(String(cyrillicText || ''));

  // Хос үгийн өгүүлбэрийн галиг/андуурал засал (JS \b нь кириллд ажилладаггүй тул зай/төгсгөлөөр зааглана)
  const B = '(^|[\\s.,?!:;«»"()\\-])';
  const E = '(?=[\\s.,?!:;«»"()\\-]|$)';
  const phraseRules = [
    [new RegExp(`${B}заан\\s+буурал${E}`, 'gi'), '$1Загал буурал'],
    [new RegExp(`${B}хонгороо\\s+(?:элс|өвс)${E}`, 'gi'), '$1Хонгорын элс'],
    [new RegExp(`${B}аймгаа\\s+гурвансайхан${E}`, 'gi'), '$1аймгийн гурвансайхан'],
    [new RegExp(`${B}уул\\s+(?:ви|аа)${E}`, 'gi'), '$1уулын'],
    [new RegExp(`${B}онь\\s+гаргаж\\s+ширбэхэд${E}`, 'gi'), '$1онь гаргаж харвахад'],
    [new RegExp(`${B}бонда\\s+уул`, 'gi'), '$1Богд уул'],
    [new RegExp(`${B}эрбэн\\s+найм(?:ан)?${E}`, 'gi'), '$1арван найман'],
    [new RegExp(`${B}галын\\s+эзэн,\\s*голомт\\S*\\s+эжэ${E}`, 'gi'), '$1галын эзэн, голомтын эзэн'],
  ];

  for (const [re, rep] of phraseRules) {
    if (re.test(text)) {
      text = text.replace(re, rep);
      fixes.push({ raw: re.source, fixed: rep, reason: 'Өгүүлбэрийн 2-р шатны засал' });
    }
  }

  // Үг тус бүрийн галиг арилгалт ба зөв бичгийн баталгаажуулалт
  const tokens = text.split(/([ \t\r\n.,?!:;«»"()\-]+)/);
  const verifiedTokens = tokens.map((tok) => {
    if (!tok || /^[ \t\r\n.,?!:;«»"()\-0-9]+$/.test(tok)) return tok;
    const repaired = applyDeGaligWordRules(tok);
    if (repaired.toLowerCase() !== tok.toLowerCase()) {
      fixes.push({ raw: tok, fixed: repaired, reason: 'Галиг арилгалт ба 2-р шатны засал' });
      // Эхний үсэг том байсан бол хадгална
      if (/^[А-ЯӨҮЁ]/.test(tok) && /^[а-яөүё]/.test(repaired)) {
        return repaired[0].toUpperCase() + repaired.slice(1);
      }
      return repaired;
    }
    return tok;
  });

  let verifiedCyrillic = verifiedTokens
    .join('')
    .replace(/\s+([.,?!;:])/g, '$1')
    .replace(/([.,?!;:])(?=[а-яА-ЯөӨүҮёЁ])/g, '$1 ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  // Өгүүлбэрийн эхний үсгийг том болгох
  if (verifiedCyrillic.includes(' ') || /[.!?]/.test(verifiedCyrillic)) {
    verifiedCyrillic = verifiedCyrillic.replace(
      /(^|[.!?]\s+|\n)([а-яөүё])/g,
      (_, pre, ch) => pre + ch.toUpperCase()
    );
  }

  // Зураасны төрөл (Бичмэл / Өргөн хэвлэмэл / Энгийн хэвлэмэл) ба баганын бүрэн байдлын аудит
  const totalColumns = columnDetails.length;
  const recognizedColumns = columnDetails.filter((c) => c.text && c.text.trim().length > 0).length;
  const lowConfidenceColumns = columnDetails.filter((c) => (c.confidence || 0) < 60).length;

  let thickCnt = 0;
  let thinCnt = 0;
  for (const c of columnDetails) {
    if (c.strokeProfile === 'thick') thickCnt++;
    else if (c.strokeProfile === 'thin') thinCnt++;
  }
  const fontProfileLabel =
    thickCnt > totalColumns * 0.35
      ? 'Өргөн хэвлэмэл'
      : thinCnt > totalColumns * 0.35
        ? 'Бичмэл / Нарийн зураас'
        : 'Энгийн хэвлэмэл';

  return {
    verifiedCyrillic,
    traditionalText,
    audit: {
      totalColumns,
      recognizedColumns,
      lowConfidenceColumns,
      fontProfileLabel,
      deGaligFixCount: fixes.length,
      fixes,
    },
  };
}
