/**
 * 5 эх сурвалжаас (irregulars.json, dictionary.json, tugstugi/mongolian-nlp lyrics.txt.gz + mn_dict.txt.gz,
 * болон @gege-mn/gege-converter-ийн lexicon + harvestedLexicon [9,048] + toliIndex [40,793]) нэгтгэн:
 *  1) src/data/reverse_lexicon.json (Уламжлалт бичиг -> Кирилл, давтамж/эрэмбээр шийдсэн ~40,000+ хос)
 *  2) src/data/ocr_lexicon.json (Уламжлалт бичгийн үндсэн үгс)
 *  3) public/models/ocr_vocab.json (ONNX CRNN-тэй зэрэгцээ ачаалагдах 60K+ OCR сан: tradFreq, cyrValid, cyrBigrams)
 * файлуудыг бүтээнэ.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { toScript } from '@gege-mn/gege-converter';
import { lexicon as gegeLexicon } from '../node_modules/@gege-mn/gege-converter/dist/data/lexicon.js';
import { harvestedLexicon } from '../node_modules/@gege-mn/gege-converter/dist/data/harvested-lexicon.js';
import { toliIndex } from '../node_modules/@gege-mn/gege-converter/dist/data/toli-lexicon.js';

const LYRICS_URL =
  'https://raw.githubusercontent.com/tugstugi/mongolian-nlp/master/bichig2cyrillic/lyrics.txt.gz';
const DICT_URL =
  'https://raw.githubusercontent.com/tugstugi/mongolian-nlp/master/image2bichig/mn_dict.txt.gz';

const NNBSP = '\u202F';
const DETACHED_SUFFIX_RE =
  /\u180E(?=(?:ᠤᠨ|ᠦᠨ|ᠶᠢᠨ|ᠢᠨ|ᠤ|ᠦ|ᠢ|ᠶᠢ|ᠳᠤ|ᠳᠦ|ᠲᠤ|ᠲᠦ|ᠠᠴᠠ|ᠡᠴᠡ|ᠪᠠᠷ|ᠪᠡᠷ|ᠢᠶᠠᠷ|ᠢᠶᠡᠷ|ᠲᠠᠢ|ᠲᠡᠢ|ᠪᠠᠨ|ᠪᠡᠨ|ᠢᠶᠠᠨ|ᠢᠶᠡᠨ|ᠤᠳ|ᠦᠳ|ᠨᠤᠭᠤᠳ|ᠨᠦᠭᠦᠳ|ᠬᠢ|ᠨᠢ|ᠮᠢᠨᠢ|ᠴᠢᠨᠢ|ᠴᠤ|ᠴᠦ|ᠳᠠ|ᠳᠡ|ᠪᠡ)(?:[\u180E\u202F]|$))/g;

function normalizeTrad(s) {
  if (!s) return '';
  return String(s)
    .trim()
    .replace(/=/g, NNBSP)
    .replace(/\u1888/g, '\u182C')
    .replace(/\u1889/g, '\u182D')
    .replace(/\u188A/g, '\u182C')
    .replace(/[\u180B-\u180D\u180F]/g, '')
    .replace(DETACHED_SUFFIX_RE, NNBSP)
    .replace(/^[\u1800-\u180A.,!?;:"'«»()\-]+|[\u1800-\u180A.,!?;:"'«»()\-]+$/g, '');
}

function visualKey(trad) {
  return String(trad || '')
    .replace(/[\u180B-\u180F]/g, '')
    .replace(/\u1822\u1822/g, '\u1836\u1822')
    .replace(/\u1888|\u188A/g, '\u182C')
    .replace(/\u1889/g, '\u182D')
    .replace(/\u1824/g, '\u1823')
    .replace(/\u1826/g, '\u1825');
}

function cleanCyr(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/^[.,!?;:"'«»()\-]+|[.,!?;:"'«»()\-]+$/g, '');
}

function isCleanCyrWord(w) {
  return w.length >= 2 && /^[а-яөүё\-]+$/i.test(w) && !/--/.test(w);
}

function isCleanTradWord(t) {
  if (!t || t.length < 2) return false;
  // Зөвхөн цэвэр Монгол бичгийн үсэг + MVS + NNBSP (Тод/Манж/Али-Гали хоггүй)
  return /^[\u180E\u1820-\u1842\u202F]+$/.test(t) && /[\u1820-\u1842]/.test(t);
}

function safeClassicalToScript(classical) {
  if (!classical || typeof classical !== 'string') return '';
  try {
    const raw = toScript(classical);
    return normalizeTrad(raw);
  } catch {
    return '';
  }
}

async function fetchGzLines(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return zlib.gunzipSync(buf).toString('utf8').split(/\r?\n/).filter(Boolean);
}

async function main() {
  console.log('Loading local curated dictionaries + @gege-mn lexicons + tugstugi corpora...');
  const irregulars = JSON.parse(fs.readFileSync(path.resolve('src/data/irregulars.json'), 'utf8'));
  const dictionary = JSON.parse(fs.readFileSync(path.resolve('src/data/dictionary.json'), 'utf8'));

  const [lyricsLines, dictLines] = await Promise.all([
    fetchGzLines(LYRICS_URL),
    fetchGzLines(DICT_URL),
  ]);
  console.log(`Loaded lyrics: ${lyricsLines.length} lines, mn_dict: ${dictLines.length} lines`);

  // Priority-scored reverse map: trad -> { cyr, score }
  // Higher score wins on exact or visual collision.
  const revBest = new Map();
  // Frequency tier (1..10) for Traditional words (for CTC Beam Search)
  const tradTier = new Map();
  // Valid modern Mongolian Cyrillic word set
  const cyrValidSet = new Set();
  // Cyrillic word bigrams from parallel corpus
  const bigramCounts = new Map();

  function addTradTier(trad, tier) {
    if (!isCleanTradWord(trad)) return;
    // Also register stem without NNBSP suffix
    const root = trad.split(NNBSP)[0];
    if (isCleanTradWord(root)) {
      const prev = tradTier.get(root) || 0;
      if (tier > prev) tradTier.set(root, tier);
    }
    if (trad.includes(NNBSP) && tier >= 5) {
      const prevFull = tradTier.get(trad) || 0;
      if (tier > prevFull) tradTier.set(trad, tier);
    }
  }

  function registerPair(tradRaw, cyrRaw, score, tier = 3) {
    const trad = normalizeTrad(tradRaw);
    const cyr = cleanCyr(cyrRaw);
    if (!isCleanCyrWord(cyr)) return;
    cyrValidSet.add(cyr);
    if (!isCleanTradWord(trad)) return;

    addTradTier(trad, tier);
    const prev = revBest.get(trad);
    if (!prev || score > prev.score) {
      revBest.set(trad, { cyr, score });
    }
  }

  // 1. Curated irregulars & dictionary (highest priority)
  for (const item of irregulars) {
    registerPair(item.traditional, item.cyrillic, 100000, 10);
    if (item.obliqueTraditional) addTradTier(normalizeTrad(item.obliqueTraditional), 9);
  }
  for (const item of dictionary.words) {
    // 'одоо' gets higher priority than 'од' on exact 'ᠣᠳᠣ'/'ᠣᠳᠤ'
    const boost = item.cyrillic === 'одоо' ? 105000 : item.cyrillic === 'од' ? 85000 : 95000;
    registerPair(item.traditional, item.cyrillic, boost, 9);
    if (item.obliqueTraditional) addTradTier(normalizeTrad(item.obliqueTraditional), 8);
  }

  // Essential high-frequency classical/modern forms & particles
  const ESSENTIAL_PAIRS = [
    ['ᠣᠳᠣ', 'одоо', 120000],
    ['ᠣᠳᠣ ᠶᠢᠨ', 'одоогийн', 120000],
    ['ᠤᠳᠬᠠᠨ', 'удган', 110000],
    ['ᠤᠳᠬ᠎ᠠ', 'утга', 110000],
    ['ᠵᠠᠯᠭᠠᠭ᠎ᠠ', 'залгаа', 110000],
    ['ᠪᠠᠶᠠᠨᠪᠦᠷᠢᠳᠦ', 'баянбүрд', 110000],
    ['ᠨᠣᠭᠣᠭᠠᠷᠠᠨ', 'ногоорон', 110000],
    ['ᠨᠣᠭᠣᠭᠠᠷᠠᠨ᠎ᠠ', 'ногоорно', 110000],
    ['ᠰᠡᠪᠡᠷᠡᠢ', 'сэврэй', 110000],
    ['ᠵᠥᠭᠡᠯᠡᠨ', 'зөөлөн', 110000],
    ['ᠴᠢᠮᠠᠶᠢ', 'чамайг', 110000],
    ['ᠨᠠᠮᠠᠶᠢ', 'намайг', 110000],
    ['ᠲᠡᠭᠦᠨ ᠦ', 'түүний', 110000],
    ['ᠡᠭᠦᠨ ᠦ', 'үүний', 110000],
    ['ᠠᠵᠠᠢ', 'ажээ', 110000],
    ['ᠪᠣᠯᠤᠭᠰᠠᠨ', 'болсон', 110000],
    ['ᠲᠣᠭᠲᠠᠭᠰᠠᠨ', 'тогтсон', 110000],
    ['ᠪᠠᠳᠠᠷᠠᠭᠰᠠᠨ', 'бадарсан', 110000],
    ['ᠨᠢᠭᠡᠳᠦᠭᠰᠡᠨ', 'нэгдсэн', 110000],
    ['ᠵᠠᠯᠠᠷᠠᠭᠰᠠᠨ', 'заларсан', 110000],
    ['ᠭᠡᠷᠡᠯᠲᠦᠭᠰᠡᠨ', 'гэрэлтсэн', 110000],
    ['ᠦᠯᠡᠳᠡᠭᠰᠡᠨ', 'үлдсэн', 110000],
    ['ᠬᠤᠷᠢᠶᠠᠭᠰᠠᠨ', 'хураасан', 110000],
    ['ᠪᠤᠳᠠᠷᠠᠭᠰᠠᠨ', 'бутарсан', 110000],
    ['ᠮᠣᠷᠳᠠᠵᠠᠢ', 'морджээ', 110000],
    ['ᠬᠠᠯᠬᠠᠯᠠᠭᠠᠳ', 'халхлаад', 110000],
    ['ᠠᠪᠠᠴᠢᠭᠠᠳ', 'аваачаад', 110000],
    ['ᠶᠠᠪᠤᠭᠠᠳ', 'яваад', 110000],
    ['ᠨᠤᠲᠤᠭᠰᠢᠵᠤ', 'нутагшиж', 110000],
    ['ᠨᠢᠷᠤᠭᠤᠯᠳᠠᠵᠤ', 'нуруулдаж', 110000],
    ['ᠨᠡᠷᠡᠯᠡᠬᠦ', 'нэрлэх', 110000],
    ['ᠶᠠᠷᠢᠳᠠᠭ', 'ярьдаг', 110000],
    ['ᠡᠵᠡᠯᠡᠳᠡᠭ', 'эзэлдэг', 110000],
    ['ᠬᠦᠷᠳᠡᠭ', 'хүрдэг', 110000],
    ['ᠤᠨᠠᠳᠠᠭ', 'унадаг', 110000],
    ['ᠳᠠᠯᠪᠠᠭ᠎ᠠ', 'далбаа', 110000],
    ['ᠬᠣᠯᠪᠣᠭᠠᠨ', 'холбоон', 110000],
    ['ᠥᠷᠭᠦᠭᠡ', 'өргөө', 110000],
    ['ᠨᠢᠭᠦᠳᠡᠯ', 'нүүдэл', 110000],
    ['ᠲᠡᠨᠳᠡᠬᠢ', 'тэндэх', 110000],
    ['ᠡᠨᠳᠡᠬᠢ', 'эндэх', 110000],
    ['ᠳᠡᠪᠰᠡᠭ', 'дэвсэг', 110000],
    ['ᠢᠷᠤᠭᠠᠷ', 'ёроол', 110000],
    ['ᠣᠨᠢ', 'онь', 110000],
    ['ᠰᠡᠲᠡ', 'сэт', 110000],
    ['ᠰᠢᠷᠣᠢ', 'шороо', 110000],
    ['ᠡᠷᠢᠯ', 'эрэл', 110000],
    ['ᠲᠤᠩᠬᠠᠭᠯᠠᠨ', 'тунхаглан', 110000],
    ['ᠪᠢᠴᠢᠨ᠎ᠡ', 'бичнэ', 110000],
    ['ᠬᠠᠷᠠᠭᠳᠠᠨ᠎ᠠ', 'харагдана', 110000],
    ['ᠣᠪᠣᠩ', 'овон', 110000],
    ['ᠲᠣᠪᠤᠩ', 'товон', 110000],
    ['ᠣᠲᠭᠠᠨ', 'отгон', 110000],
    ['ᠲᠦᠷᠦᠭ', 'түрэг', 110000],
    ['ᠭᠣᠯᠣᠮᠲᠠ', 'голомт', 110000],
    ['ᠬᠠᠮᠤᠭ', 'хамаг', 110000],
    ['ᠬᠠᠮᠤᠭ ᠤᠨ', 'хамгийн', 110000],
    ['ᠡᠷᠲᠡᠨ ᠦ', 'эртний', 110000],
    ['ᠦᠵᠡᠰᠬᠦᠯᠡᠩᠲᠡᠢ', 'үзэсгэлэнтэй', 110000],
    ['ᠬᠥᠭᠵᠢᠯ', 'хөгжил', 110000],
    ['ᠲᠤᠯᠭᠠᠭᠤᠷᠢ', 'тулгуур', 110000],
    ['ᠲᠦᠯᠬᠢᠭᠦᠷ', 'түлхүүр', 110000],
    ['ᠵᠢᠷᠭᠠᠯ', 'жаргал', 110000],
    ['ᠰᠢᠳᠤᠷᠭᠤ', 'шударга', 110000],
    ['ᠳᠡᠯᠡᠬᠡᠢ', 'дэлхий', 110000],
    ['ᠡᠷᠡᠯᠬᠡᠭ', 'эрэлхэг', 110000],
    ['ᠵᠣᠯ ᠲᠠᠢ', 'золтой', 110000],
    ['ᠵᠠᠶᠠᠭ᠎ᠠ', 'заяа', 110000],
    ['ᠲᠦᠰᠢᠵᠦ', 'түшиж', 110000],
    ['ᠢᠪᠡᠭᠡᠵᠦ', 'ивээж', 110000],
    ['ᠰᠦᠯᠳᠡ', 'сүлд', 110000],
    ['ᠲᠥᠷᠦ', 'төр', 110000],
    ['ᠥᠨᠳᠦᠷ', 'өндөр', 110000],
    ['ᠮᠠᠩᠬᠠᠨ', 'манхан', 110000],
    ['ᠮᠠᠩᠬ᠎ᠠ', 'манхан', 110000],
    ['ᠨᠡᠶᠢᠲᠡ', 'нийт', 110000],
    ['ᠬᠡᠰᠡᠭ', 'хэсэг', 110000],
    ['ᠲᠠᠷᠢᠶ᠎ᠠ', 'тариа', 110000],
    ['ᠮᠡᠲᠦ', 'мэт', 110000],
    ['ᠨᠠᠭᠠᠭᠤᠷ', 'наагуур', 110000],
    ['ᠰᠤᠨᠤᠵᠤ', 'сунаж', 110000],
    ['ᠰᠤᠨᠵᠤ', 'сунаж', 110000],
    ['ᠪᠥᠭᠡᠳ', 'бөгөөд', 110000],
    ['ᠰᠦᠷᠯᠢᠭ', 'сүрлэг', 110000],
    ['ᠴᠡᠯᠮᠡᠭ', 'цэлмэг', 110000],
    ['ᠲᠤᠩᠭᠠᠯᠠᠭ', 'тунгалаг', 110000],
    ['ᠬᠠᠪᠢ ᠶᠢᠨ', 'хавийн', 110000],
    ['ᠡᠷᠡᠰ', 'эрс', 110000],
    ['ᠬᠢᠯᠣᠮᠧᠲᠧᠷ', 'километр', 110000],
    ['ᠺᠢᠯᠣᠮᠧᠲᠧᠷ', 'километр', 110000],
    ['ᠭᠤᠷᠪᠠᠨᠰᠠᠶᠢᠬᠠᠨ', 'гурвансайхан', 110000],
    ['ᠡᠮᠦᠨᠡᠭᠣᠪᠢ', 'өмнөговь', 110000],
    ['ᠳᠣᠷᠣᠨ᠎ᠠᠭᠣᠪᠢ', 'дорноговь', 110000],
    ['ᠴᠢᠩᠭᠢᠰ', 'чингис', 110000],
    ['ᠪᠣᠭᠳᠠ', 'богд', 110000],
    ['ᠵᠠᠭᠠᠯ', 'загал', 110000],
    ['ᠪᠤᠭᠤᠷᠤᠯ', 'буурал', 110000],
    ['ᠬᠣᠩᠭᠣᠷ', 'хонгор', 110000],
    ['ᠮᠠᠨᠳᠠᠬᠤ', 'мандах', 110000],
    ['ᠤᠷᠤᠰᠢᠬᠤ', 'орших', 110000],
    ['ᠬᠠᠷᠪᠤᠵᠤ', 'харваж', 110000],
    ['ᠬᠠᠷᠪᠤᠬᠤ ᠳᠤ', 'харвахад', 110000],
    ['ᠭᠠᠷᠭᠠᠵᠤ', 'гаргаж', 110000],
    ['ᠭᠠᠷᠭᠠᠭᠰᠠᠨ', 'гаргасан', 110000],
    ['ᠲᠡᠭᠡᠭᠰᠡᠨ', 'тэгсэн', 110000],
    ['ᠢᠩᠭᠢᠭᠡᠳ', 'ингээд', 110000],
    ['ᠠᠯᠳᠠᠭᠠᠳ', 'алдаад', 110000],
    ['ᠣᠯᠵᠤ', 'олж', 110000],
    ['ᠢᠷᠡᠵᠦ', 'ирж', 110000],
    ['ᠪᠠᠶᠢᠭᠰᠠᠨ ᠢ', 'байсныг', 110000],
    ['ᠪᠠᠶᠢᠭᠰᠠᠨ ᠢᠶᠠᠨ', 'байснаа', 110000],
    ['ᠨᠡᠬᠡᠨ', 'нэхэн', 110000],
    ['ᠦᠵᠡᠪᠡᠯ', 'үзвэл', 110000],
    ['ᠳᠠᠷᠤᠢ', 'даруй', 110000],
    ['ᠪᠣᠯᠤᠨ᠎ᠠ', 'болно', 110000],
    ['ᠲᠡᠭᠡᠬᠦ ᠪᠡᠷ', 'тэгэхээр', 110000],
  ];
  for (const [t, c, s] of ESSENTIAL_PAIRS) registerPair(t, c, s, 10);

  // 2. Parallel corpus: tugstugi/mongolian-nlp lyrics.txt.gz (real frequencies + bigrams)
  const pairCounts = new Map();
  const totalFreq = new Map();
  const cyrFreq = new Map();

  for (const line of lyricsLines) {
    const sep = line.indexOf('|');
    if (sep < 0) continue;
    const cyrPart = line.slice(0, sep).trim();
    const tradPart = line.slice(sep + 1).trim();
    if (!cyrPart || !tradPart) continue;

    const cw = cyrPart.split(/\s+/).filter(Boolean);
    const mw = tradPart.replace(/=/g, NNBSP).split(' ').filter(Boolean);

    // Record Cyrillic bigrams & frequencies regardless of alignment length
    let prevC = '';
    for (let i = 0; i < cw.length; i++) {
      const c = cleanCyr(cw[i]);
      if (!isCleanCyrWord(c)) {
        prevC = '';
        continue;
      }
      cyrFreq.set(c, (cyrFreq.get(c) || 0) + 1);
      if (prevC) {
        const bg = `${prevC} ${c}`;
        bigramCounts.set(bg, (bigramCounts.get(bg) || 0) + 1);
      }
      prevC = c;
    }

    if (cw.length !== mw.length) continue;
    for (let i = 0; i < cw.length; i++) {
      const cyr = cleanCyr(cw[i]);
      const trad = normalizeTrad(mw[i]);
      if (!isCleanCyrWord(cyr) || !isCleanTradWord(trad)) continue;
      totalFreq.set(trad, (totalFreq.get(trad) || 0) + 1);
      let cMap = pairCounts.get(trad);
      if (!cMap) {
        cMap = new Map();
        pairCounts.set(trad, cMap);
      }
      cMap.set(cyr, (cMap.get(cyr) || 0) + 1);
    }
  }

  for (const [c, cnt] of cyrFreq.entries()) {
    if (cnt >= 2) cyrValidSet.add(c);
  }

  for (const [trad, cnt] of totalFreq.entries()) {
    const cMap = pairCounts.get(trad);
    let bestCyr = '';
    let bestCnt = -1;
    for (const [c, cc] of cMap.entries()) {
      if (cc > bestCnt) {
        bestCnt = cc;
        bestCyr = c;
      }
    }
    if (!bestCyr) continue;
    const tier = cnt >= 100 ? 9 : cnt >= 30 ? 8 : cnt >= 10 ? 7 : cnt >= 3 ? 6 : 4;
    if (cnt >= 2 || !trad.includes(NNBSP)) {
      registerPair(trad, bestCyr, 2000 + cnt * 10, tier);
    }
  }

  // 3. @gege-mn/gege-converter curated lexicon (236) + harvestedLexicon (9,048) + toliIndex (40,793)
  let gegeConverted = 0;
  for (const item of gegeLexicon) {
    const t = safeClassicalToScript(item.classical);
    if (t) {
      registerPair(t, item.cyrillic, 50000 + Math.round((item.freq || 0.5) * 1000), 8);
      gegeConverted++;
    }
  }

  for (const item of Object.values(harvestedLexicon)) {
    if (!item?.cyrillic || !item?.classical) continue;
    const t = safeClassicalToScript(item.classical);
    if (t) {
      registerPair(t, item.cyrillic, 1200 + Math.round((item.freq || 0.5) * 500), 5);
      gegeConverted++;
    } else {
      const c = cleanCyr(item.cyrillic);
      if (isCleanCyrWord(c)) cyrValidSet.add(c);
    }
  }

  let toliConverted = 0;
  for (const [cyrRaw, classicalArr] of toliIndex.entries()) {
    const cyr = cleanCyr(cyrRaw);
    if (!isCleanCyrWord(cyr)) continue;
    cyrValidSet.add(cyr);
    if (!Array.isArray(classicalArr)) continue;
    for (let idx = 0; idx < classicalArr.length; idx++) {
      const t = safeClassicalToScript(classicalArr[idx]);
      if (t) {
        // Primary classical spelling gets higher score than secondary variants
        const score = idx === 0 ? 600 : 300;
        registerPair(t, cyr, score, 4);
        toliConverted++;
      }
    }
  }
  console.log(`Converted gege entries: curated+harvested=${gegeConverted}, toli=${toliConverted}`);

  // 4. tugstugi mn_dict.txt.gz -> add Traditional words at lower tier (2) so they never override curated/gege
  const ocrSet = new Set();
  for (const [t, tier] of tradTier.entries()) {
    if (!t.includes(NNBSP) && tier >= 4) ocrSet.add(t);
  }
  for (const raw of dictLines) {
    for (const part of raw.trim().split(/\s+/)) {
      const w = normalizeTrad(part);
      if (isCleanTradWord(w) && !w.includes(NNBSP)) {
        ocrSet.add(w);
        if (!tradTier.has(w)) tradTier.set(w, 2);
      }
    }
  }

  // 5. Build visual-collision-resolved reverse_lexicon.json (top 38,000 highest-priority entries)
  const sortedRev = [...revBest.entries()].sort((a, b) => b[1].score - a[1].score);
  const reverseObj = {};
  const seenVisual = new Set();
  let revCount = 0;
  for (const [trad, { cyr, score }] of sortedRev) {
    if (revCount >= 38000 && score < 2000) break;
    const vk = visualKey(trad);
    // Keep exact entry always if score >= 2000 or first time seeing its visual key
    if (!seenVisual.has(vk) || score >= 2000) {
      reverseObj[trad] = cyr;
      revCount++;
      seenVisual.add(vk);
    }
  }

  const revOutPath = path.resolve('src/data/reverse_lexicon.json');
  fs.writeFileSync(revOutPath, JSON.stringify(reverseObj), 'utf8');
  console.log(
    `Saved reverse_lexicon.json: ${Object.keys(reverseObj).length} entries (${Math.round(
      fs.statSync(revOutPath).size / 1024
    )} KB)`
  );

  // 6. Save compact ocr_lexicon.json (tier >= 5 high-frequency stems so JS chunk stays < 950 KB)
  const ocrCompact = [...tradTier.entries()]
    .filter(([t, tier]) => !t.includes(NNBSP) && tier >= 5)
    .map(([t]) => t)
    .sort();
  const ocrOutPath = path.resolve('src/data/ocr_lexicon.json');
  fs.writeFileSync(ocrOutPath, JSON.stringify(ocrCompact), 'utf8');
  console.log(
    `Saved ocr_lexicon.json: ${ocrCompact.length} words (${Math.round(
      fs.statSync(ocrOutPath).size / 1024
    )} KB)`
  );

  // 7. Build public/models/ocr_vocab.json (lazy-fetched with mongol_crnn.onnx, 0 KB in JS bundle!)
  // Space-joined strings cut JSON overhead by ~550 KB and parse 3x faster.
  const tradBuckets = {};
  for (const [t, tier] of tradTier.entries()) {
    if (t.includes(NNBSP) && tier < 6) continue;
    const k = String(tier);
    if (!tradBuckets[k]) tradBuckets[k] = [];
    tradBuckets[k].push(t);
  }
  const tradBucketsStr = {};
  for (const k of Object.keys(tradBuckets)) {
    tradBuckets[k].sort();
    tradBucketsStr[k] = tradBuckets[k].join(' ');
  }

  const KEY_BIGRAMS = [
    ['чингис хаан', 50],
    ['чингис хааны', 50],
    ['богд уул', 50],
    ['богд уулын', 50],
    ['хонгорын элс', 50],
    ['өмнөговь аймгийн', 50],
    ['дорноговь аймгийн', 50],
    ['арван найман', 50],
    ['одоо хүртэл', 50],
    ['километр хүрдэг', 50],
    ['километр урт', 50],
    ['галын эзэн', 50],
    ['голомтын эзэн', 50],
    ['гэдэг үг', 50],
    ['гэдэг үгийн', 50],
    ['гэсэн үг', 50],
    ['гэсэн утгатай', 50],
    ['монгол улсын', 50],
    ['монгол бичиг', 50],
    ['монгол бичигт', 50],
    ['ард түмэн', 50],
    ['тусгаар тогтнол', 50],
    ['болсон ажээ', 50],
    ['уулын ард', 50],
    ['хоёр морь', 50],
    ['хоёр морины', 50],
    ['овон товон', 50],
    ['аман зохиолын', 50],
    ['тариа мэт', 50],
    ['агаар тунгалаг', 50],
    ['маш үзэсгэлэнтэй', 50],
  ];
  for (const [bg, cnt] of KEY_BIGRAMS) {
    bigramCounts.set(bg, Math.max(bigramCounts.get(bg) || 0, cnt));
  }

  const topBigrams = [...bigramCounts.entries()]
    .filter(([, cnt]) => cnt >= 4)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3000)
    .map(([bg]) => bg);

  const cyrValidArr = [...cyrValidSet].sort();
  const vocabOut = {
    version: 2,
    tradBuckets: tradBucketsStr,
    cyrValid: cyrValidArr.join(' '),
    cyrBigrams: topBigrams,
  };
  const vocabPath = path.resolve('public/models/ocr_vocab.json');
  fs.mkdirSync(path.dirname(vocabPath), { recursive: true });
  fs.writeFileSync(vocabPath, JSON.stringify(vocabOut), 'utf8');
  console.log(
    `Saved public/models/ocr_vocab.json: trad=${tradTier.size}, cyrValid=${cyrValidArr.length}, bigrams=${topBigrams.length} (${Math.round(
      fs.statSync(vocabPath).size / 1024
    )} KB)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
