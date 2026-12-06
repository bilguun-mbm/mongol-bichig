/**
 * Мэдрэлийн CTC Prefix Beam Search + Монгол бичгийн толийн үнэлгээ + Али-Гали/Тод хог дарагч.
 * - ONNX CRNN-ийн [T, B, C] / [B, T, C] логитоос зөвхөн argmax биш шилдэг K=10 замыг хадгална
 * - Үгийн зааг бүр дээр 92,000+ уламжлалт үгийн сан болон зөвшөөрөгдөх нөхцөлөөр оноо нэмнэ
 * - Бичмэл дээр гаж гараад байдаг Манж/Сибэ/Тод (U+1843..U+18AA) ба ховор галиг (ᠹᠺᠫᠼᠽᠾᠧ) тэмдэгтүүдийг
 *   өндөр магадлалгүй үед даран жинхэнэ Монгол үсгийг сэргээнэ.
 */
import { normalizeTraditionalVisual } from '../engine/transliterate.js';

const NNBSP = '\u202F';

const VALID_POST_NNBSP_SUFFIXES = new Set([
  'ᠤᠨ', 'ᠦᠨ', 'ᠶᠢᠨ', 'ᠢᠨ', 'ᠤ', 'ᠦ', 'ᠢ', 'ᠶᠢ',
  'ᠳᠤ', 'ᠳᠦ', 'ᠲᠤ', 'ᠲᠦ', 'ᠠᠴᠠ', 'ᠡᠴᠡ',
  'ᠪᠠᠷ', 'ᠪᠡᠷ', 'ᠢᠶᠠᠷ', 'ᠢᠶᠡᠷ', 'ᠲᠠᠢ', 'ᠲᠡᠢ',
  'ᠪᠠᠨ', 'ᠪᠡᠨ', 'ᠢᠶᠠᠨ', 'ᠢᠶᠡᠨ', 'ᠤᠳ', 'ᠦᠳ',
  'ᠨᠤᠭᠤᠳ', 'ᠨᠦᠭᠦᠳ', 'ᠨᠢ', 'ᠴᠤ', 'ᠴᠦ', 'ᠬᠢ',
  'ᠮᠢᠨᠢ', 'ᠴᠢᠨᠢ', 'ᠤᠤ', 'ᠦᠦ', 'ᠪᠡ', 'ᠳᠠ', 'ᠳᠡ',
]);

const BOUNDARY_CHARS = new Set([' ', NNBSP, '\u1802', '\u1803']);
const RARE_FOREIGN_GALIG = new Set(['\u1827', '\u182B', '\u1838', '\u1839', '\u183A', '\u183B', '\u183C', '\u183D', '\u183E', '\u183F']);

let sharedVocabCtx = null;

export function getSharedVocabContext() {
  return sharedVocabCtx;
}

export function setSharedVocabContext(ctx) {
  sharedVocabCtx = ctx;
}

/**
 * public/models/ocr_vocab.json-оос хурдан санах ойн индекс (tradFreqMap, tradVisualFreqMap, cyrValidSet, cyrBigramSet) үүсгэнэ
 */
export function createOcrVocabContext(vocabJson) {
  const tradFreqMap = new Map();
  const tradVisualFreqMap = new Map();
  const cyrValidSet = new Set();
  const cyrBigramSet = new Set();

  if (vocabJson?.tradBuckets) {
    for (const [tierStr, rawWords] of Object.entries(vocabJson.tradBuckets)) {
      const tier = Number(tierStr) || 2;
      const list = Array.isArray(rawWords)
        ? rawWords
        : typeof rawWords === 'string'
          ? rawWords.split(' ')
          : [];
      for (let i = 0; i < list.length; i++) {
        const w = list[i];
        if (!w) continue;
        const prev = tradFreqMap.get(w) || 0;
        if (tier > prev) tradFreqMap.set(w, tier);
        const vk = normalizeTraditionalVisual(w);
        const prevVk = tradVisualFreqMap.get(vk) || 0;
        if (tier > prevVk) tradVisualFreqMap.set(vk, tier);
      }
    }
  }

  if (vocabJson?.cyrValid) {
    const list = Array.isArray(vocabJson.cyrValid)
      ? vocabJson.cyrValid
      : typeof vocabJson.cyrValid === 'string'
        ? vocabJson.cyrValid.split(' ')
        : [];
    for (let i = 0; i < list.length; i++) {
      if (list[i]) cyrValidSet.add(list[i]);
    }
  }

  if (Array.isArray(vocabJson?.cyrBigrams)) {
    for (let i = 0; i < vocabJson.cyrBigrams.length; i++) {
      if (vocabJson.cyrBigrams[i]) cyrBigramSet.add(vocabJson.cyrBigrams[i]);
    }
  }

  return {
    tradFreqMap,
    tradVisualFreqMap,
    cyrValidSet,
    cyrBigramSet,
  };
}

function logSumExp(a, b) {
  if (a === -Infinity) return b;
  if (b === -Infinity) return a;
  if (a > b) return a + Math.log1p(Math.exp(b - a));
  return b + Math.log1p(Math.exp(a - b));
}

function buildClassPriorPenalties(charset) {
  const len = charset?.length || 0;
  const penalties = new Float32Array(len);
  const hardSuppressThreshold = new Float32Array(len); // raw prob threshold to bypass penalty

  for (let c = 0; c < len; c++) {
    const ch = charset[c];
    if (!ch || ch === '<blank>') continue;
    const code = ch.charCodeAt(0);
    // Тод/Сибэ/Манж (U+1843..U+18AA) болон гоёлын тэмдэг (᠀, ᠁, ᠄..᠊) — энгийн Монгол бичигт бараг гарахгүй
    if (
      (code >= 0x1843 && code <= 0x18aa) ||
      code === 0x1800 ||
      code === 0x1801 ||
      (code >= 0x1804 && code <= 0x180a)
    ) {
      penalties[c] = -2.6;
      hardSuppressThreshold[c] = 0.94;
    } else if (RARE_FOREIGN_GALIG.has(ch)) {
      // Ховор гадаад галиг (ᠹ, ᠺ, ᠫ, ᠼ, ᠽ, ᠾ, ᠧ, ᠸ) — CRNN итгэлгүй үед бичмэлд андуурч гардаг
      penalties[c] = -0.95;
      hardSuppressThreshold[c] = 0.86;
    }
  }
  return { penalties, hardSuppressThreshold };
}

function scoreCompletedToken(prefix, delimChar, vocabCtx) {
  if (!vocabCtx || !prefix) return 0;
  // Сүүлийн дууссан үгийг (зай, NNBSP, эсвэл цэг таслалаас хойших) авна
  let start = prefix.length - 1;
  while (start >= 0 && !BOUNDARY_CHARS.has(prefix[start])) start--;
  const sepBefore = start >= 0 ? prefix[start] : '';
  const token = prefix.slice(start + 1).replace(/[\u180B-\u180D\u180F]/g, '');
  if (!token) return 0;

  if (sepBefore === NNBSP) {
    return VALID_POST_NNBSP_SUFFIXES.has(token) ? 0.95 : -0.5;
  }

  if (token.length < 2) return 0;
  const exactTier = vocabCtx.tradFreqMap.get(token);
  if (exactTier) {
    return exactTier >= 7 ? 1.55 : exactTier >= 4 ? 1.15 : 0.7;
  }
  const visTier = vocabCtx.tradVisualFreqMap.get(normalizeTraditionalVisual(token));
  if (visTier) {
    return visTier >= 7 ? 1.15 : visTier >= 4 ? 0.85 : 0.45;
  }
  // NNBSP-гүйгээр салж танигдсан нөхцөл байж болно
  if (VALID_POST_NNBSP_SUFFIXES.has(token)) {
    return 0.45;
  }
  return token.length >= 3 ? -0.45 : -0.15;
}

/**
 * CTC Prefix Beam Search ([T, B=1, C] эсвэл [B=1, T, C])
 */
export function decodeCtcBeamSearch(logitsData, dims, charset, vocabCtx = null, options = {}) {
  const { beamWidth = 10, topKPerStep = 5 } = options;
  let timeSteps;
  let numClasses;

  if (dims.length === 3) {
    if (dims[0] === 1 && dims[1] > 1) {
      timeSteps = dims[1];
      numClasses = dims[2];
    } else {
      timeSteps = dims[0];
      numClasses = dims[2];
    }
  } else {
    return { text: '', confidence: 0, topBeams: [] };
  }

  const activeVocab = vocabCtx || sharedVocabCtx;
  const { penalties, hardSuppressThreshold } = buildClassPriorPenalties(charset);

  // Beam state: prefix -> { pBlank, pNonBlank, lmBonus, lastIdx }
  let beams = new Map();
  beams.set('', { pBlank: 0, pNonBlank: -Infinity, lmBonus: 0, lastIdx: 0 });

  let greedyProbSum = 0;
  let greedyNonBlank = 0;
  let prevGreedy = -1;

  const logProbs = new Float32Array(numClasses);
  const topIndices = new Int32Array(topKPerStep);
  const topVals = new Float32Array(topKPerStep);

  for (let t = 0; t < timeSteps; t++) {
    const base = t * numClasses;
    // 1. Log-softmax
    let maxVal = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      const v = logitsData[base + c];
      if (v > maxVal) maxVal = v;
    }
    let expSum = 0;
    for (let c = 0; c < numClasses; c++) {
      expSum += Math.exp(logitsData[base + c] - maxVal);
    }
    const logDenom = maxVal + Math.log(Math.max(1e-12, expSum));

    // Greedy confidence tracking (unpenalized)
    let gBest = 0;
    let gBestLp = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      const lp = logitsData[base + c] - logDenom;
      if (lp > gBestLp) {
        gBestLp = lp;
        gBest = c;
      }
      // Apply Ali-Gali / Tod suppression unless raw probability exceeds bypass threshold
      let adjLp = lp;
      if (penalties[c] < 0) {
        const rawProb = Math.exp(lp);
        if (rawProb < hardSuppressThreshold[c]) {
          adjLp = lp + penalties[c];
        }
      }
      logProbs[c] = adjLp;
    }
    if (gBest !== 0 && gBest !== prevGreedy) {
      greedyProbSum += Math.exp(gBestLp);
      greedyNonBlank++;
    }
    prevGreedy = gBest;

    // 2. Find top-K classes (always include blank=0)
    topVals.fill(-Infinity);
    topIndices.fill(-1);
    for (let c = 0; c < numClasses; c++) {
      const v = logProbs[c];
      if (v > topVals[topKPerStep - 1]) {
        let pos = topKPerStep - 1;
        while (pos > 0 && v > topVals[pos - 1]) {
          topVals[pos] = topVals[pos - 1];
          topIndices[pos] = topIndices[pos - 1];
          pos--;
        }
        topVals[pos] = v;
        topIndices[pos] = c;
      }
    }

    let hasBlank = false;
    for (let k = 0; k < topKPerStep; k++) {
      if (topIndices[k] === 0) hasBlank = true;
    }
    const candCount = hasBlank ? topKPerStep : topKPerStep + 1;

    // 3. Expand beams
    const nextBeams = new Map();
    const getOrCreate = (key, lmBonus, lastIdx) => {
      let b = nextBeams.get(key);
      if (!b) {
        b = { pBlank: -Infinity, pNonBlank: -Infinity, lmBonus, lastIdx };
        nextBeams.set(key, b);
      } else if (lmBonus > b.lmBonus) {
        b.lmBonus = lmBonus;
      }
      return b;
    };

    for (const [prefix, st] of beams.entries()) {
      const totalP = logSumExp(st.pBlank, st.pNonBlank);

      for (let k = 0; k < candCount; k++) {
        const c = k < topKPerStep ? topIndices[k] : 0;
        if (c < 0) continue;
        const lp = logProbs[c];
        if (lp < -8.5 && c !== 0) continue;

        if (c === 0) {
          const nb = getOrCreate(prefix, st.lmBonus, st.lastIdx);
          nb.pBlank = logSumExp(nb.pBlank, totalP + lp);
          continue;
        }

        const ch = charset?.[c] ?? '';
        if (!ch || ch === '<blank>') continue;

        if (c === st.lastIdx && st.pNonBlank > -Infinity) {
          // Repeat same character without blank -> stays same prefix
          const same = getOrCreate(prefix, st.lmBonus, c);
          same.pNonBlank = logSumExp(same.pNonBlank, st.pNonBlank + lp);
          // Repeat same character after blank -> appends new char
          if (st.pBlank > -Infinity) {
            const newPrefix = prefix + ch;
            const bonus = BOUNDARY_CHARS.has(ch)
              ? scoreCompletedToken(prefix, ch, activeVocab)
              : 0;
            const ext = getOrCreate(newPrefix, st.lmBonus + bonus, c);
            ext.pNonBlank = logSumExp(ext.pNonBlank, st.pBlank + lp);
          }
        } else {
          const newPrefix = prefix + ch;
          const bonus = BOUNDARY_CHARS.has(ch)
            ? scoreCompletedToken(prefix, ch, activeVocab)
            : 0;
          const ext = getOrCreate(newPrefix, st.lmBonus + bonus, c);
          ext.pNonBlank = logSumExp(ext.pNonBlank, totalP + lp);
        }
      }
    }

    // 4. Prune to beamWidth
    const scored = [];
    for (const [prefix, st] of nextBeams.entries()) {
      const score = logSumExp(st.pBlank, st.pNonBlank) + st.lmBonus;
      scored.push([prefix, st, score]);
    }
    scored.sort((a, b) => b[2] - a[2]);
    beams = new Map();
    const keep = Math.min(beamWidth, scored.length);
    for (let i = 0; i < keep; i++) {
      beams.set(scored[i][0], scored[i][1]);
    }
  }

  // Finalize last token score at end-of-line
  const finalRanked = [];
  for (const [prefix, st] of beams.entries()) {
    const endBonus = scoreCompletedToken(prefix, ' ', activeVocab);
    const totalScore = logSumExp(st.pBlank, st.pNonBlank) + st.lmBonus + endBonus;
    finalRanked.push({ text: prefix, score: totalScore });
  }
  finalRanked.sort((a, b) => b.score - a.score);

  const bestText = finalRanked[0]?.text || '';
  const confidence =
    greedyNonBlank > 0 ? Math.round((greedyProbSum / greedyNonBlank) * 100) : 0;

  return {
    text: bestText,
    confidence,
    topBeams: finalRanked.slice(0, 3).map((b) => b.text),
  };
}
