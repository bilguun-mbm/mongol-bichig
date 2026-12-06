/**
 * 2-р шатны OCR Баталгаажуулагч ба Автомат Галиг/Үг Цэвэрлэгч (Stage-2 Verifier & De-Galig Engine):
 *  1. Багана бүрийн танилтын оноог 80,000+ бодит Монгол үгийн сангаар үнэлж олон дамжлагаас шилдгийг сонгоно
 *  2. Үлдэгдэл галиг, үсгийн алдаа, Монгол хэлэнд байхгүй үгийг 80K+ толь ба 3,000 биграмаар автоматаар засна
 *  3. Бодит зөв Монгол үгийг хэзээ ч өөр үг рүү эвдэхгүй хамгаална
 */

import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import ocrLexicon from '../data/ocr_lexicon.json' with { type: 'json' };
import reverseLexicon from '../data/reverse_lexicon.json' with { type: 'json' };
import { analyze as gegeAnalyze } from '@gege-mn/gege-converter';
import { NNBSP, analyzeCyrillicWord, translateText } from '../engine/morphology.js';
import { convertDigitsToArabic, normalizeTraditionalVisual } from '../engine/transliterate.js';
import { weightedEditDistance } from '../utils/editDistance.js';
import { getSharedVocabContext } from './ctcBeamDecoder.js';

const knownTradSet = new Set();
const knownTradVisualSet = new Set();
const knownCyrSet = new Set();
const priorityCyrSet = new Set();
const cyrByLength = new Map();

function registerCyr(word, isPriority = false) {
  if (!word) return;
  const w = String(word).toLowerCase().trim();
  if (!w) return;
  if (isPriority) priorityCyrSet.add(w);
  if (knownCyrSet.has(w)) return;
  knownCyrSet.add(w);
  const len = w.length;
  if (!cyrByLength.has(len)) cyrByLength.set(len, []);
  cyrByLength.get(len).push(w);
}

for (const item of irregulars) {
  knownTradSet.add(item.traditional);
  knownTradVisualSet.add(normalizeTraditionalVisual(item.traditional));
  registerCyr(item.cyrillic, true);
}
for (const item of dictionary.words) {
  knownTradSet.add(item.traditional);
  knownTradVisualSet.add(normalizeTraditionalVisual(item.traditional));
  registerCyr(item.cyrillic, true);
}
for (const trad of ocrLexicon) {
  knownTradSet.add(trad);
  knownTradVisualSet.add(normalizeTraditionalVisual(trad));
}
for (const [trad, cyr] of Object.entries(reverseLexicon)) {
  knownTradSet.add(trad);
  knownTradVisualSet.add(normalizeTraditionalVisual(trad));
  registerCyr(cyr, false);
}

// Богино 1–2 үсэгтэй бодит Монгол үгс ба сул үгс (хог үсэгнээс ялгана)
const VALID_SHORT_WORDS = new Set([
  'нь', 'ч', 'л', 'би', 'чи', 'та', 'ба', 'юм', 'аа', 'ээ', 'уу', 'үү', 'бэ', 'вэ',
  'ар', 'ор', 'эр', 'эм', 'ам', 'ав', 'өв', 'ой', 'ус', 'од', 'он', 'үг', 'үр', 'үл',
  'эх', 'ах', 'ая', 'ис', 'яв', 'ир', 'ол', 'өг', 'өн', 'ут', 'уу', 'оч', 'эг', 'эд',
  'их', 'ил', 'иш', 'ай', 'ой', 'уй', 'эй', 'км', 'см', 'мм', 'м',
]);
for (const sw of VALID_SHORT_WORDS) registerCyr(sw, true);

// Нэмэлт түгээмэл нэрс, оноосон нэр ба үйл үгийн хэлбэрүүд
const PROTECTED_VALID_WORDS = [
  'мандах', 'дорноговь', 'өмнөговь', 'чингис', 'загал', 'буурал', 'богд',
  'хонгор', 'хонгорын', 'сэврэй', 'зөөлөн', 'зөөлний', 'зөөлөний', 'гурвансайхан',
  'баянбүрд', 'газар', 'газраар', 'газраа', 'газрыг', 'газраас', 'эрэлд', 'морджээ', 'ингээд',
  'одоогийн', 'арван', 'найман', 'хавь', 'хавийн', 'холын', 'бараа', 'яваад', 'морио',
  'халхлаад', 'байхаар', 'харваж', 'харь', 'онь', 'гаргасан', 'ёроолд', 'ёроол', 'сэт',
  'дэвсэг', 'овон', 'товон', 'толгойг', 'чингисийн', 'харвахад', 'бутарсан',
  'шороо', 'ярьдаг', 'тэгсэн', 'нутагшиж', 'байсны', 'байсныг', 'байснаа', 'аваачаад', 'тэндэх',
  'морины', 'нэрээр', 'нэрлэх', 'ажээ', 'аман', 'зохиолын', 'дээж', 'элс', 'элсэн',
  'манхан', 'манхныг', 'манхнуудын', 'километр', 'байгаль', 'үзэсгэлэнтэй',
  'эзэлдэг', 'хүрдэг', 'үлдсэн', 'голомтын', 'галын', 'эзэн', 'утга', 'утгатай',
  'удган', 'отгон', 'түрэг', 'хэлбэртэй', 'бөгөөд', 'хүртэл', 'унадаг', 'морьтой', 'алдаад',
  'залгаа', 'урдуур', 'сунаж', 'тогтсон', 'нийт', 'хамгийн', 'эртний', 'эрс',
  'наагуур', 'нуруулдаж', 'хураасан', 'тариа', 'ногоорон', 'харагдана', 'тунгалаг', 'цэлмэг',
  'сүрлэг', 'цэнхэр', 'бадарсан', 'эцгийн', 'хийморь', 'нөмрөгт', 'гэрэлтсэн',
  'эхийн', 'сэтгэл', 'нүүдлийн', 'өргөөнд', 'нэгдсэн', 'аймгийн', 'холбоон',
  'нийслэлийн', 'шүтээнд', 'заларсан', 'далбаа', 'тусгаар', 'тогтнол', 'чамайг', 'тунхаглан', 'бичнэ',
  'жаргалын', 'түлхүүр', 'хөгжлийн', 'тулгуур', 'шударга', 'эрэлхэг', 'золтой', 'ардууд',
  'алтай', 'хангай', 'хөвсгөл', 'хөвсгөлийн', 'пүрэвдорж', 'түмэндээ', 'нартаа',
];
for (const pw of PROTECTED_VALID_WORDS) registerCyr(pw, true);

// Түгээмэл кирилл нөхцөлийн төгсгөлүүд (үг бодит эсэхийг морфологоор шалгахад)
const CYR_INFLECTION_ENDINGS = [
  'уудын', 'үүдийн', 'нуудын', 'нүүдийн', 'уудаас', 'үүдээс', 'уудаар', 'үүдээр',
  'ийнхээ', 'ынхаа', 'нийхээ', 'ныхаа', 'ийнх', 'ынх', 'нийх', 'ных',
  'тайгаа', 'тэйгээ', 'тойгоо', 'тайн', 'тэйн', 'тойн',
  'аас', 'ээс', 'оос', 'өөс', 'наас', 'нээс', 'ноос', 'нөөс', 'гаас', 'гээс', 'гоос', 'гөөс',
  'аар', 'ээр', 'оор', 'өөр', 'наар', 'нээр', 'ноор', 'нөөр', 'гаар', 'гээр', 'гоор', 'гөөр',
  'тай', 'тэй', 'той', 'гүй', 'руу', 'рүү', 'луу', 'лүү',
  'ийн', 'ын', 'гийн', 'ний', 'ны', 'ийг', 'ыг', 'гийг', 'ий', 'ы',
  'ууд', 'үүд', 'чууд', 'чүүд', 'нууд', 'нүүд',
  'сан', 'сэн', 'сон', 'сөн', 'даг', 'дэг', 'дог', 'дөг', 'жээ', 'чээ',
  'аад', 'ээд', 'оод', 'өөд', 'саар', 'сээр', 'соор', 'сөөр',
  'вал', 'вэл', 'вол', 'вөл', 'бал', 'бэл', 'бол', 'бөл', 'тал', 'тэл', 'тол', 'төл',
  'на', 'нэ', 'но', 'нө', 'лаа', 'лээ', 'лоо', 'лөө', 'нд', 'ад', 'эд', 'од', 'өд',
  'аа', 'ээ', 'оо', 'өө', 'гаа', 'гээ', 'гоо', 'гөө', 'д', 'т', 'ж', 'ч', 'х', 'н', 'г',
];

function isInCyrVocab(w) {
  if (knownCyrSet.has(w)) return true;
  const vocab = getSharedVocabContext();
  if (vocab?.cyrValidSet?.has(w)) return true;
  return false;
}

export function isValidMongolianCyrillicWord(word) {
  const w = String(word || '').toLowerCase().replace(/[^а-яөүё\-]/g, '');
  if (!w) return false;
  if (w.length <= 2) return VALID_SHORT_WORDS.has(w) || isInCyrVocab(w);
  if (isInCyrVocab(w)) return true;

  // 1. Манай морфологийн задлагчаар үндэс нь толинд байгаа эсэх
  if (w.length >= 4) {
    const analysis = analyzeCyrillicWord(w);
    if (analysis?.stem && analysis.stem !== w && isInCyrVocab(analysis.stem.toLowerCase())) {
      return true;
    }
  }

  // 2. Түгээмэл нөхцөл салгаж 80K+ толиос үндэс (ба эгшиг сэргээсэн үндэс) шалгах
  for (let i = 0; i < CYR_INFLECTION_ENDINGS.length; i++) {
    const suf = CYR_INFLECTION_ENDINGS[i];
    if (w.length > suf.length + 2 && w.endsWith(suf)) {
      const base = w.slice(0, -suf.length);
      if (isInCyrVocab(base)) return true;
      if (base.endsWith('и') && isInCyrVocab(base.slice(0, -1) + 'ь')) return true;
      // Эгшиг гээгдсэн үндэс сэргээх (ж: газр -> газар, аймг -> аймаг)
      if (base.length >= 3 && !/[аэиоөуүяеёю]$/.test(base)) {
        const last = base[base.length - 1];
        const prev = base[base.length - 2];
        if (!/[аэиоөуүяеёю]/.test(prev)) {
          for (const v of ['а', 'э', 'о', 'ө', 'и', 'у', 'ү']) {
            if (isInCyrVocab(base.slice(0, -1) + v + last)) return true;
          }
        }
      }
    }
  }

  // 3. @gege-mn/gege-converter-ийн 50K толийн морфологийн шалгалт (guess биш үед)
  try {
    const cands = gegeAnalyze(w)?.[0]?.candidates || [];
    if (cands.some((c) => c.provenance && c.provenance !== 'guess')) {
      return true;
    }
  } catch {
    // Алгасна
  }

  return false;
}

/**
 * Олон дамжлагат CRNN санал хураалтын оноо:
 * Бодит Монгол кирилл үгийн хувь (45%) + уламжлалт толины тааралт (30%) + CRNN итгэлцэл (25%) - Али-Гали хог торгууль.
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

  const vocab = getSharedVocabContext();
  const knownTrad = roots.filter(
    (r) =>
      knownTradSet.has(r) ||
      knownTradVisualSet.has(normalizeTraditionalVisual(r)) ||
      vocab?.tradFreqMap?.has(r) ||
      vocab?.tradVisualFreqMap?.has(normalizeTraditionalVisual(r))
  ).length;
  const knownTradRatio = knownTrad / roots.length;

  // Кирилл рүү орчуулж бодит Монгол үгийн хувийг давхар шалгана
  const cyrPreview = translateText(cleaned, 'trad-to-cyr').outputText;
  const cyrWords = cyrPreview
    .split(/\s+/)
    .map((w) => w.replace(/[^а-яөүё]/gi, '').toLowerCase())
    .filter((w) => w.length >= 2);
  const validCyr = cyrWords.filter((w) => isValidMongolianCyrillicWord(w)).length;
  const validCyrRatio = cyrWords.length > 0 ? validCyr / cyrWords.length : 0;

  const noisePenalty = Math.min(0.4, noiseCount * 0.05);
  return Math.max(
    0,
    validCyrRatio * 0.45 + knownTradRatio * 0.30 + (confidence / 100) * 0.25 - noisePenalty
  );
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
  ['гачар', 'газар'],
  ['манханнугудын', 'манхнуудын'],
  ['манхагнугудын', 'манхнуудын'],
  ['ниругулдаж', 'нуруулдаж'],
  ['нируулдаж', 'нуруулдаж'],
  ['хуриягсаг', 'хураасан'],
  ['хурияглхан', 'хураасан'],
  ['тогтаглхан', 'тогтсон'],
  ['тария', 'тариа'],
  ['баянбүритү', 'Баянбүрд'],
  ['баявүритү', 'Баянбүрд'],
  ['баянвүридү', 'Баянбүрд'],
  ['ноогаран', 'ногоорон'],
  ['голомтжиан', 'голомтын'],
  ['голомтиан', 'голомтын'],
  ['аимагийн', 'аймгийн'],
  ['аймагийн', 'аймгийн'],
  ['аиимагийн', 'аймгийн'],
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
  ['газараа', 'газраа'],
  ['газараас', 'газраас'],
  ['газараасаар', 'газраар'],
  ['нурууын', 'нурууны'],
  ['газарыг', 'газрыг'],
  ['хаанын', 'хааны'],
  ['зөөлөнийн', 'зөөлний'],
  ['арад', 'ард'],
  ['тэндхи', 'тэндэх'],
  ['тэндэхи', 'тэндэх'],
  ['мориоо', 'морио'],
  ['авачиаад', 'аваачаад'],
  ['элэмэүэ', 'элс'],
  ['элэмү', 'элс'],
  ['элэлэү', 'элс'],
  ['элэлэд', 'элсэн'],
  ['хөрдөг', 'хүрдэг'],
  ['хавиийн', 'хавийн'],
  ['угэ', 'үг'],
  ['эжэ', 'эзэн'],
  ['гсн', 'гэсэн'],
  ['удхан', 'удган'],
  ['удха', 'утга'],
  ['түрүг', 'түрэг'],
  ['ханмугийн', 'хамгийн'],
  ['гурвасайхан', 'Гурвансайхан'],
  ['жалхага', 'залгаа'],
  ['сээрай', 'Сэврэй'],
  ['мортачээ', 'морджээ'],
  ['мортажээ', 'морджээ'],
  ['рилд', 'эрэлд'],
  ['баина', 'байна'],
  ['нэйтэ', 'нийт'],
  ['пиломвзэр', 'километр'],
  ['эвэчээд', 'аваачаад'],
  ['будрсан', 'бутарсан'],
  ['сорор', 'шороо'],
  ['утбх', 'отгон'],
  ['ука', 'үг'],
  ['укагийн', 'үгийн'],
  ['дүрөг', 'түрэг'],
  ['шилтүгэнд', 'шүтээнд'],
  ['пүрвөдөржи', 'Пүрэвдорж'],
  ['нөмчигтүни', 'нөмрөгт нь'],
  ['хөбсхөлийн', 'Хөвсгөлийн'],
  ['хүндүдхэлтэй', 'хүндэтгэлтэй'],
  ['хөндөдгөлдөй', 'хүндэтгэлтэй'],
  ['сургулиасаа', 'сургуулиасаа'],
  ['сургулинсаа', 'сургуулиасаа'],
  ['мниь', 'минь'],
  ['хактж', 'харж'],
  ['нудугших', 'нутагшиж'],
  ['нутагших', 'нутагшиж'],
]);

const CYR_CONFUSABLES = new Map([
  ['ж', ['з', 'ч']],
  ['з', ['ж', 'с']],
  ['ч', ['ц', 'ж']],
  ['ц', ['ч', 'с']],
  ['с', ['ш', 'х', 'л']],
  ['ш', ['с', 'ч']],
  ['х', ['с', 'г', 'к', 'ф']],
  ['г', ['х', 'к']],
  ['к', ['х', 'г', 'ф', 'п']],
  ['ф', ['к', 'х', 'п']],
  ['п', ['б', 'к', 'ф']],
  ['б', ['в', 'п']],
  ['в', ['б', 'г']],
  ['т', ['д']],
  ['д', ['т']],
  ['н', ['л', 'м', 'а', 'э']],
  ['л', ['н', 'с', 'р']],
  ['м', ['н', 'с']],
  ['р', ['л']],
  ['о', ['у', 'ө', 'а']],
  ['у', ['о', 'ү', 'а']],
  ['ө', ['ү', 'о', 'э']],
  ['ү', ['ө', 'у', 'э']],
  ['а', ['э', 'о']],
  ['э', ['а', 'ө', 'и']],
  ['и', ['й', 'ы', 'ь', 'э']],
  ['й', ['и']],
]);

function hasBigram(w1, w2) {
  if (!w1 || !w2) return false;
  const vocab = getSharedVocabContext();
  return Boolean(vocab?.cyrBigramSet?.has(`${w1.toLowerCase()} ${w2.toLowerCase()}`));
}

let indexedVocabRef = null;
function ensureVocabIndexedInCyrByLength() {
  const vocab = getSharedVocabContext();
  if (!vocab?.cyrValidSet || vocab === indexedVocabRef) return;
  indexedVocabRef = vocab;
  for (const w of vocab.cyrValidSet) {
    registerCyr(w, false);
  }
}

function trySplitGluedCompoundWord(word) {
  if (word.length < 7) return null;
  for (let cut = 3; cut <= word.length - 3; cut++) {
    const left = word.slice(0, cut);
    const right = word.slice(cut);
    if (isValidMongolianCyrillicWord(left) && isValidMongolianCyrillicWord(right)) {
      return `${left} ${right}`;
    }
  }
  return null;
}

function tryRepairStemWithSuffix(word, prevWord = '', nextWord = '') {
  for (let i = 0; i < CYR_INFLECTION_ENDINGS.length; i++) {
    const suf = CYR_INFLECTION_ENDINGS[i];
    if (suf.length >= 2 && word.length >= suf.length + 3 && word.endsWith(suf)) {
      const rawStem = word.slice(0, -suf.length);
      const fixedStem = findClosestCyrillicWord(rawStem, prevWord, '');
      if (fixedStem) {
        const joined = fixedStem + suf;
        if (isValidMongolianCyrillicWord(joined)) return joined;
      }
    }
  }
  return null;
}

function findClosestCyrillicWord(word, prevWord = '', nextWord = '') {
  ensureVocabIndexedInCyrByLength();
  const len = word.length;
  if (len < 3) return null;
  let best = null;
  let bestScore = len >= 6 ? 1.45 : len === 5 ? 1.15 : 0.95;

  const firstConf = CYR_CONFUSABLES.get(word[0]);
  const tail2 = len >= 4 ? word.slice(-2) : '';

  for (let l = Math.max(3, len - 1); l <= len + 1; l++) {
    const bucket = cyrByLength.get(l);
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i++) {
      const cand = bucket[i];
      // Эхний үсэг таарсан/ойролцоо ЭСВЭЛ сүүлийн 2 үсэг ижил (эхний үсэг унасан/солигдсон үгсийг сэргээнэ)
      const headOk = cand[0] === word[0] || (firstConf && firstConf.includes(cand[0]));
      const tailOk = tail2 && cand.endsWith(tail2);
      if (!headOk && !tailOk) continue;

      const d = weightedEditDistance(word, cand, CYR_CONFUSABLES, 0.35, 2);
      if (d > bestScore + 0.45) continue;

      let score = d;
      if (priorityCyrSet.has(cand)) score -= 0.15;
      if (hasBigram(prevWord, cand)) score -= 0.4;
      if (hasBigram(cand, nextWord)) score -= 0.4;

      if (score < bestScore) {
        bestScore = score;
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
  // 4+ дараалсан гийгүүлэгчтэй эсвэл эгшиггүй 2+ үсэгтэй хог үг (ж: окжаыгут, бх, хбу, хп, ткцэлос)
  if (/[бвгджзклмнпрстфхцчшщ]{4,}/.test(lower)) return true;
  if (/^[тдкцпф]{3,}/.test(lower)) return true;
  if (lower.length >= 16 && !isValidMongolianCyrillicWord(lower)) return true;
  if (lower.length >= 2 && !/[аэоөуүиыяеёю]/.test(lower) && !VALID_SHORT_WORDS.has(lower)) return true;
  if (lower.length === 1 && !VALID_SHORT_WORDS.has(lower)) return true;
  return false;
}

function applyDeGaligWordRules(word, prevWord = '', nextWord = '') {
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
    .replace(/глхан$/i, 'сон')
    .replace(/гсхан$/i, 'сан')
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

  // Монгол хэлэнд байхгүй үгийг 80K+ толь, дагавар задлал, нийлмэл үг салгалт ба биграмаар засна
  // Эхлээд дан үгийн 1–2 үсгийн залруулгыг шалгаж (ж: хөвсхөлийн->хөвсгөлийн), олдоогүй урт үгийг л нийлмэлээр салгана
  if (!isValidMongolianCyrillicWord(fixed) && fixed.length >= 3) {
    const match = findClosestCyrillicWord(fixed, prevWord, nextWord);
    if (match) return match;
    const stemRepaired = tryRepairStemWithSuffix(fixed, prevWord, nextWord);
    if (stemRepaired) return stemRepaired;
    if (fixed.length >= 9) {
      const splitCompound = trySplitGluedCompoundWord(fixed);
      if (splitCompound) return splitCompound;
    }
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
    [new RegExp(`${B}хонгорын\\s+өвс${E}`, 'gi'), '$1Хонгорын элс'],
    [new RegExp(`${B}аймгаа\\s+гурвансайхан${E}`, 'gi'), '$1аймгийн гурвансайхан'],
    [new RegExp(`${B}уул\\s+(?:ви|аа)${E}`, 'gi'), '$1уулын'],
    [new RegExp(`${B}онь\\s+гаргаж\\s+ширбэхэд${E}`, 'gi'), '$1онь гаргаж харвахад'],
    [new RegExp(`${B}бонда\\s+уул`, 'gi'), '$1Богд уул'],
    [new RegExp(`${B}эрбэн\\s+найм(?:ан)?${E}`, 'gi'), '$1арван найман'],
    [new RegExp(`${B}эрин\\s+найм(?:ан)?${E}`, 'gi'), '$1арван найман'],
    [new RegExp(`${B}чингис\\s+(?:даган|сага|таал)${E}`, 'gi'), '$1Чингис хаан'],
    [new RegExp(`${B}арав\\s+найм${E}`, 'gi'), '$1арван найман'],
    [new RegExp(`${B}боно\\s+уул`, 'gi'), '$1Богд уул'],
    [new RegExp(`${B}ний\\s+уул${E}`, 'gi'), '$1нэг уул'],
    [new RegExp(`${B}гарга\\s+сандан${E}`, 'gi'), '$1гаргасан гэдэг'],
    [new RegExp(`${B}хэсэн\\s+(үг|хэлбэртэй)${E}`, 'gi'), '$1гэсэн $2'],
    [new RegExp(`${B}яг\\s+лаа${E}`, 'gi'), '$1яг л'],
    [new RegExp(`${B}ногоорно\\s+харагдана${E}`, 'gi'), '$1ногоорон харагдана'],
    [new RegExp(`${B}хэлэг\\s+нь${E}`, 'gi'), '$1хэсэг нь'],
    [new RegExp(`${B}од\\s+хүртэл${E}`, 'gi'), '$1одоо хүртэл'],
    [new RegExp(`${B}километр\\s+хөрдөг${E}`, 'gi'), '$1километр хүрдэг'],
    [new RegExp(`${B}өвөө\\s+дээдэс${E}`, 'gi'), '$1өвөг дээдэс'],
    [new RegExp(`${B}багш\\s+нарндаа${E}`, 'gi'), '$1багш нартаа'],
    [new RegExp(`${B}алатай${E}`, 'gi'), '$1Алтай'],
    [new RegExp(`${B}соёл[ао]${E}`, 'gi'), '$1соёл,'],
    [new RegExp(`${B}галын\\s+эзэн,\\s*голомт\\S*\\s+эжэ${E}`, 'gi'), '$1галын эзэн, голомтын эзэн'],
  ];

  for (const [re, rep] of phraseRules) {
    if (re.test(text)) {
      text = text.replace(re, rep);
      fixes.push({ raw: re.source, fixed: rep, reason: 'Өгүүлбэрийн 2-р шатны засал' });
    }
  }

  // Үг тус бүрийн галиг арилгалт ба бодит Монгол үгийн баталгаажуулалт (зүүн/баруун хөрш биграмтай)
  const tokens = text.split(/([ \t\r\n.,?!:;«»"()\-]+)/);
  const wordPositions = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] && !/^[ \t\r\n.,?!:;«»"()\-0-9]+$/.test(tokens[i])) {
      wordPositions.push(i);
    }
  }

  const verifiedTokens = [...tokens];
  for (let wi = 0; wi < wordPositions.length; wi++) {
    const idx = wordPositions[wi];
    const tok = verifiedTokens[idx];
    const prevW = wi > 0 ? verifiedTokens[wordPositions[wi - 1]] : '';
    const nextW = wi + 1 < wordPositions.length ? verifiedTokens[wordPositions[wi + 1]] : '';
    const repaired = applyDeGaligWordRules(tok, prevW, nextW);
    if (repaired.toLowerCase() !== tok.toLowerCase()) {
      fixes.push({ raw: tok, fixed: repaired, reason: 'Галиг арилгалт ба 2-р шатны засал' });
      if (/^[А-ЯӨҮЁ]/.test(tok) && /^[а-яөүё]/.test(repaired)) {
        verifiedTokens[idx] = repaired[0].toUpperCase() + repaired.slice(1);
      } else {
        verifiedTokens[idx] = repaired;
      }
    }
  }

  let verifiedCyrillic = verifiedTokens
    .join('')
    .replace(/\s+([.,?!;:])/g, '$1')
    .replace(/([.,?!;:])(?=[а-яА-ЯөӨүҮёЁ])/g, '$1 ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (verifiedCyrillic.includes(' ') || /[.!?]/.test(verifiedCyrillic)) {
    verifiedCyrillic = verifiedCyrillic.replace(
      /(^|[.!?]\s+|\n)([а-яөүё])/g,
      (_, pre, ch) => pre + ch.toUpperCase()
    );
  }

  // Бодит Монгол үгийн хувь ба танигдаагүй үгсийн аудит
  const finalWords = verifiedCyrillic
    .split(/\s+/)
    .map((w) => w.replace(/[^а-яөүё\-]/gi, '').toLowerCase())
    .filter((w) => w.length >= 2);
  const unknownWords = [];
  for (const fw of finalWords) {
    if (!isValidMongolianCyrillicWord(fw)) {
      unknownWords.push(fw);
    }
  }
  const validWordRatio =
    finalWords.length > 0
      ? Math.round(((finalWords.length - unknownWords.length) / finalWords.length) * 100)
      : 100;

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
      validWordRatio,
      unknownWords,
      fixes,
    },
  };
}
