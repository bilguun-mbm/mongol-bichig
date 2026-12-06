import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import { MVS, NNBSP } from '../engine/morphology.js';
import {
  createOcrVocabContext,
  decodeCtcBeamSearch,
  getSharedVocabContext,
  setSharedVocabContext,
} from './ctcBeamDecoder.js';
import { renderTensorFromRotatedGray } from './normalize.js';

export const OCR_FONT_PROFILES = [
  {
    id: 'noto',
    label: 'Хэвлэмэл (Mongolian White)',
    fontCss: "40px 'Mongolian White', 'Mongolian Baiti', sans-serif",
  },
  {
    id: 'brush',
    label: 'Бийр (Mongolian Writing)',
    fontCss: "42px 'Mongolian Writing', 'Mongolian Baiti', cursive",
  },
  {
    id: 'baiti',
    label: 'Mongolian Baiti (Сонгодог)',
    fontCss: "42px 'Mongolian Baiti', 'Mongolian White', serif",
  },
  {
    id: 'bold_print',
    label: 'Тод хэвлэмэл (Сурах бичиг)',
    fontCss: "700 40px 'Mongolian White', 'Mongolian Baiti', sans-serif",
  },
];

// Юникод үсэг бүрийн бүтцийн шинж: [шүд, гэдэс(O), шилбэ, цэг]
const CHAR_STROKE_SPEC = {
  '\u1820': [1, 0, 0, 0],
  '\u1821': [1, 0, 0, 0],
  '\u1822': [0, 0, 1, 0],
  '\u1823': [0, 1, 0, 0],
  '\u1824': [0, 1, 0, 0],
  '\u1825': [0, 1, 1, 0],
  '\u1826': [0, 1, 1, 0],
  '\u1827': [1, 0, 0, 0],
  '\u1828': [1, 0, 0, 1],
  '\u1829': [1, 1, 0, 0],
  '\u182A': [0, 1, 0, 0],
  '\u182B': [0, 1, 0, 0],
  '\u182C': [2, 0, 0, 0],
  '\u182D': [2, 0, 0, 2],
  '\u182E': [1, 0, 1, 0],
  '\u182F': [0, 0, 1, 0],
  '\u1830': [1, 0, 0, 0],
  '\u1831': [1, 0, 0, 2],
  '\u1832': [0, 1, 1, 0],
  '\u1833': [0, 1, 1, 0],
  '\u1834': [0, 0, 1, 0],
  '\u1835': [0, 0, 1, 0],
  '\u1836': [0, 0, 1, 0],
  '\u1837': [1, 0, 1, 0],
  '\u1838': [0, 1, 0, 0],
};

const FEATURE_W = 16;
const FEATURE_H = 32;

let cachedLexiconBank = null;
let ortModuleCache = null;
let cachedDefaultOnnxModel = null;
let inFlightDefaultOnnxPromise = null;

async function getOrt() {
  if (ortModuleCache) return ortModuleCache;
  const ort = await import('onnxruntime-web');
  ort.env.wasm.numThreads = 1;
  ortModuleCache = ort;
  return ort;
}

/**
 * Хэрэглэгчийн оруулсан .onnx CRNN/TrOCR загварыг локал хөтөч дээр ачаалах
 */
export async function loadOnnxModelFromFile(file, customCharset = null) {
  const ort = await getOrt();
  const buf = await file.arrayBuffer();
  const session = await ort.InferenceSession.create(buf, {
    executionProviders: ['wasm'],
  });
  let charset = customCharset;
  if (!charset) {
    try {
      const res = await fetch('./models/charset.json');
      if (res.ok) charset = await res.json();
    } catch {
      charset = null;
    }
  }
  return {
    session,
    modelName: file.name,
    inputName: session.inputNames[0],
    outputName: session.outputNames[0],
    charset,
  };
}

/**
 * Үндсэн зам дээр (./models/mongol_crnn.onnx) бэлэн загвар байвал автоматаар ачаалж санах ойд хадгална.
 * Хэзээ ч амжилтгүй үр дүнг (null) кэшлэхгүй тул дахин оролдоход шууд ачаалагдана.
 */
export async function tryLoadDefaultOnnxModel(
  url = './models/mongol_crnn.onnx',
  { forceRetry = false } = {}
) {
  if (cachedDefaultOnnxModel && !forceRetry) {
    return cachedDefaultOnnxModel;
  }
  if (inFlightDefaultOnnxPromise && !forceRetry) {
    return inFlightDefaultOnnxPromise;
  }

  const loadPromise = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength < 1024) return null;

      const ort = await getOrt();
      const session = await ort.InferenceSession.create(buf, {
        executionProviders: ['wasm'],
      });
      const [csRes, vocabRes] = await Promise.all([
        fetch('./models/charset.json').catch(() => null),
        fetch('./models/ocr_vocab.json').catch(() => null),
      ]);
      const charset = csRes && csRes.ok ? await csRes.json() : null;
      let vocabCtx = getSharedVocabContext();
      if (!vocabCtx && vocabRes && vocabRes.ok) {
        vocabCtx = createOcrVocabContext(await vocabRes.json());
        setSharedVocabContext(vocabCtx);
      }
      const loaded = {
        session,
        modelName: 'mongol_crnn.onnx',
        inputName: session.inputNames[0],
        outputName: session.outputNames[0],
        charset,
        vocabCtx,
      };
      cachedDefaultOnnxModel = loaded;
      return loaded;
    } catch {
      inFlightDefaultOnnxPromise = null;
      return null;
    }
  })();

  inFlightDefaultOnnxPromise = loadPromise;
  return loadPromise;
}

/**
 * CTC Greedy Decoder ([T, B, C] эсвэл [B, T, C] логитоос Юникод мөр гаргах)
 */
export function decodeCtcLogits(logitsData, dims, charset) {
  let timeSteps;
  let numClasses;
  let timeMajor = true;

  if (dims.length === 3) {
    if (dims[0] === 1 && dims[1] > 1) {
      // [B=1, T, C]
      timeSteps = dims[1];
      numClasses = dims[2];
      timeMajor = false;
    } else {
      // [T, B=1, C]
      timeSteps = dims[0];
      numClasses = dims[2];
      timeMajor = true;
    }
  } else {
    return { text: '', confidence: 0 };
  }

  let prevIdx = -1;
  const chars = [];
  let probSum = 0;
  let nonBlankCount = 0;

  for (let t = 0; t < timeSteps; t++) {
    const baseOffset = t * numClasses;
    let bestIdx = 0;
    let bestVal = -Infinity;
    for (let c = 0; c < numClasses; c++) {
      const val = logitsData[baseOffset + c];
      if (val > bestVal) {
        bestVal = val;
        bestIdx = c;
      }
    }

    if (bestIdx !== 0 && bestIdx !== prevIdx) {
      const ch = charset?.[bestIdx] ?? '';
      if (ch && ch !== '<blank>') {
        chars.push(ch);
      }
      // Softmax probability for this timestep
      let expSum = 0;
      for (let c = 0; c < numClasses; c++) {
        expSum += Math.exp(logitsData[baseOffset + c] - bestVal);
      }
      probSum += 1 / Math.max(1, expSum);
      nonBlankCount++;
    }
    prevIdx = bestIdx;
  }

  const confidence = nonBlankCount > 0 ? Math.round((probSum / nonBlankCount) * 100) : 0;
  return { text: chars.join(''), confidence };
}

/**
 * ONNX Runtime Web-ээр бүх баганыг (90° эргүүлсэн мөрөөр + CTC Beam Search + олон дамжлагат санал хураалтаар) унших
 */
export async function runOnnxColumnsInference(
  modelCtx,
  normalizedColumns,
  scoreCandidateFn = null
) {
  const ort = await getOrt();
  const lines = [];
  const columnDetails = [];
  let confTotal = 0;
  const vocabCtx = modelCtx.vocabCtx || getSharedVocabContext();

  const evalTensor = async (tensorData, tensorShape) => {
    const tensor = new ort.Tensor('float32', tensorData, tensorShape);
    const feeds = { [modelCtx.inputName]: tensor };
    const results = await modelCtx.session.run(feeds);
    const outTensor = results[modelCtx.outputName];
    return decodeCtcBeamSearch(outTensor.data, outTensor.dims, modelCtx.charset, vocabCtx);
  };

  for (const col of normalizedColumns) {
    let best = await evalTensor(col.tensorData, col.tensorShape);
    let bestScore = scoreCandidateFn
      ? scoreCandidateFn(best.text, best.confidence)
      : best.confidence / 100;
    let passUsed = 'primary';

    // Хэрэв эхний дамжлагын итгэлцэл эсвэл толийн оноо төгс биш бол core_trim / padded / thin / darken хувилбарыг туршина
    if (col.altTensors?.length > 0 && (best.confidence < 93 || bestScore < 0.85)) {
      for (const alt of col.altTensors) {
        const cand = await evalTensor(alt.tensorData, alt.tensorShape);
        const candScore = scoreCandidateFn
          ? scoreCandidateFn(cand.text, cand.confidence)
          : cand.confidence / 100;
        if (candScore > bestScore + 0.015) {
          best = cand;
          bestScore = candScore;
          passUsed = alt.label;
        }
      }
    }

    // Нийлсэн давхар багана илрүүлэлт (хэт өргөн бөгөөд танилт муу бол дундуур нь 2 хувааж дахин уншина)
    if (
      col.rotGray &&
      col.medianColW &&
      col.box?.w > col.medianColW * 1.55 &&
      bestScore < 0.62 &&
      col.rotH >= 36
    ) {
      const rW = col.rotW;
      const rH = col.rotH;
      const yStart = Math.floor(rH * 0.28);
      const yEnd = Math.ceil(rH * 0.72);
      let splitY = Math.floor(rH / 2);
      let minInk = Infinity;
      for (let y = yStart; y <= yEnd; y++) {
        let rowInk = 0;
        const row = y * rW;
        for (let x = 0; x < rW; x++) {
          if (col.rotGray[row + x] < 200) rowInk++;
        }
        if (rowInk < minInk) {
          minInk = rowInk;
          splitY = y;
        }
      }
      // rotGray дээр доод хагас = анхны зүүн багана, дээд хагас = анхны баруун багана (90° CCW эргүүлэлт)
      const leftH = rH - splitY;
      const rightH = splitY;
      if (leftH >= 14 && rightH >= 14) {
        const leftGray = col.rotGray.subarray(splitY * rW, rH * rW);
        const rightGray = col.rotGray.subarray(0, splitY * rW);
        const tL = renderTensorFromRotatedGray(leftGray, rW, leftH, { padY: 0 });
        const tR = renderTensorFromRotatedGray(rightGray, rW, rightH, { padY: 0 });
        const [decL, decR] = await Promise.all([
          evalTensor(tL.tensorData, tL.tensorShape),
          evalTensor(tR.tensorData, tR.tensorShape),
        ]);
        const sL = scoreCandidateFn ? scoreCandidateFn(decL.text, decL.confidence) : decL.confidence / 100;
        const sR = scoreCandidateFn ? scoreCandidateFn(decR.text, decR.confidence) : decR.confidence / 100;
        if ((sL + sR) / 2 > bestScore + 0.08) {
          lines.push(decL.text, decR.text);
          columnDetails.push(
            {
              columnIndex: col.columnIndex,
              text: decL.text,
              confidence: decL.confidence,
              score: Number(sL.toFixed(2)),
              passUsed: 'subsplit_L',
              strokeProfile: col.strokeProfile || 'normal',
            },
            {
              columnIndex: col.columnIndex,
              text: decR.text,
              confidence: decR.confidence,
              score: Number(sR.toFixed(2)),
              passUsed: 'subsplit_R',
              strokeProfile: col.strokeProfile || 'normal',
            }
          );
          confTotal += (decL.confidence + decR.confidence) / 2;
          continue;
        }
      }
    }

    lines.push(best.text);
    columnDetails.push({
      columnIndex: col.columnIndex,
      text: best.text,
      confidence: best.confidence,
      score: Number(bestScore.toFixed(2)),
      passUsed,
      strokeProfile: col.strokeProfile || 'normal',
    });
    confTotal += best.confidence;
  }

  return {
    engineLabel: `ONNX Runtime (WASM): ${modelCtx.modelName}`,
    traditionalText: lines.filter(Boolean).join('\n'),
    confidence: normalizedColumns.length > 0 ? Math.round(confTotal / normalizedColumns.length) : 0,
    columnTexts: lines,
    columnDetails,
  };
}

/* ============================================================================
   Локал бүтцийн шинжилгээ ба дараалал тааруулагч (Fallback Engine — Cloud API-гүй)
   ============================================================================ */

export function computeTheoreticalStrokeSpec(tradWord) {
  const clean = tradWord.replace(/[\u180B-\u180D\u180F\u202F]/g, '');
  let teeth = 0;
  let loops = 0;
  let shilbe = 0;
  let dots = 0;
  const hasOrkhits = clean.includes(MVS);

  const letters = [...clean].filter((c) => c >= '\u1820' && c <= '\u1842');
  for (let i = 0; i < letters.length; i++) {
    const ch = letters[i];
    const spec = CHAR_STROKE_SPEC[ch] || [1, 0, 0, 0];
    teeth += spec[0];
    loops += spec[1];
    shilbe += spec[2];
    dots += spec[3];

    if (i === 0 && (ch === '\u1820' || ch === '\u1821')) teeth += 1;
    if (i === letters.length - 1 && (ch === '\u1828' || ch === '\u182D')) {
      dots = Math.max(0, dots - spec[3]);
    }
  }

  return { teeth, loops, shilbe, dots, hasOrkhits, letterCount: letters.length };
}

function extractFeatureVector(binary, imgW, box) {
  const vec = new Float32Array(FEATURE_W * FEATURE_H);
  for (let fy = 0; fy < FEATURE_H; fy++) {
    const sy0 = box.y + Math.floor((fy * box.h) / FEATURE_H);
    const sy1 = Math.max(sy0 + 1, box.y + Math.floor(((fy + 1) * box.h) / FEATURE_H));
    for (let fx = 0; fx < FEATURE_W; fx++) {
      const sx0 = box.x + Math.floor((fx * box.w) / FEATURE_W);
      const sx1 = Math.max(sx0 + 1, box.x + Math.floor(((fx + 1) * box.w) / FEATURE_W));
      let sum = 0;
      let cnt = 0;
      for (let py = sy0; py < sy1; py++) {
        const row = py * imgW;
        for (let px = sx0; px < sx1; px++) {
          sum += binary[row + px];
          cnt++;
        }
      }
      vec[fy * FEATURE_W + fx] = cnt > 0 ? sum / cnt : 0;
    }
  }

  let mean = 0;
  for (let i = 0; i < vec.length; i++) mean += vec[i];
  mean /= vec.length;
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    vec[i] -= mean;
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < vec.length; i++) vec[i] /= norm;

  return { vec, aspect: box.w / Math.max(1, box.h) };
}

export function extractWordStrokeStructure(binary, imgW, box) {
  const { x: bx, y: by, w, h } = box;
  const crop = new Uint8Array(w * h);
  const colCounts = new Int32Array(w);

  for (let ry = 0; ry < h; ry++) {
    const srcRow = (by + ry) * imgW;
    const dstRow = ry * w;
    for (let rx = 0; rx < w; rx++) {
      const val = binary[srcRow + bx + rx];
      crop[dstRow + rx] = val;
      colCounts[rx] += val;
    }
  }

  let spineX = Math.floor(w / 2);
  let maxCol = -1;
  for (let rx = 0; rx < w; rx++) {
    if (colCounts[rx] > maxCol) {
      maxCol = colCounts[rx];
      spineX = rx;
    }
  }

  // BFS exterior flood fill -> битүү гэдэс (O-loops)
  const pw = w + 2;
  const ph = h + 2;
  const visited = new Uint8Array(pw * ph);
  const queue = new Int32Array(pw * ph);
  let qHead = 0;
  let qTail = 0;
  visited[0] = 1;
  queue[qTail++] = 0;

  const isBg = (px, py) => {
    if (px === 0 || py === 0 || px === pw - 1 || py === ph - 1) return true;
    return crop[(py - 1) * w + (px - 1)] === 0;
  };

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const px = cur % pw;
    const py = (cur / pw) | 0;
    const dirs = [
      [px - 1, py],
      [px + 1, py],
      [px, py - 1],
      [px, py + 1],
    ];
    for (const [nx, ny] of dirs) {
      if (nx < 0 || ny < 0 || nx >= pw || ny >= ph) continue;
      const nIdx = ny * pw + nx;
      if (!visited[nIdx] && isBg(nx, ny)) {
        visited[nIdx] = 1;
        queue[qTail++] = nIdx;
      }
    }
  }

  const loops = [];
  for (let ry = 0; ry < h; ry++) {
    for (let rx = 0; rx < w; rx++) {
      const pIdx = (ry + 1) * pw + (rx + 1);
      if (crop[ry * w + rx] === 0 && !visited[pIdx]) {
        const compQueue = [[rx, ry]];
        let lHead = 0;
        visited[pIdx] = 1;
        let sumX = 0;
        let sumY = 0;
        while (lHead < compQueue.length) {
          const [cx, cy] = compQueue[lHead++];
          sumX += cx;
          sumY += cy;
          const dirs = [
            [cx - 1, cy],
            [cx + 1, cy],
            [cx, cy - 1],
            [cx, cy + 1],
          ];
          for (const [nx, ny] of dirs) {
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const np = (ny + 1) * pw + (nx + 1);
            if (crop[ny * w + nx] === 0 && !visited[np]) {
              visited[np] = 1;
              compQueue.push([nx, ny]);
            }
          }
        }
        if (compQueue.length >= 3) {
          loops.push({
            x: bx + sumX / compQueue.length,
            y: by + sumY / compQueue.length,
            area: compQueue.length,
          });
        }
      }
    }
  }

  // Цэг (dots) ба орхиц
  const compVisited = new Uint8Array(w * h);
  const fgComponents = [];
  for (let ry = 0; ry < h; ry++) {
    for (let rx = 0; rx < w; rx++) {
      const idx = ry * w + rx;
      if (crop[idx] === 1 && !compVisited[idx]) {
        compVisited[idx] = 1;
        const q = [[rx, ry]];
        let head = 0;
        let sumX = 0;
        let sumY = 0;
        while (head < q.length) {
          const [cx, cy] = q[head++];
          sumX += cx;
          sumY += cy;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = cx + dx;
              const ny = cy + dy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
              const nIdx = ny * w + nx;
              if (crop[nIdx] === 1 && !compVisited[nIdx]) {
                compVisited[nIdx] = 1;
                q.push([nx, ny]);
              }
            }
          }
        }
        fgComponents.push({ area: q.length, cx: sumX / q.length, cy: sumY / q.length });
      }
    }
  }
  fgComponents.sort((a, b) => b.area - a.area);
  const mainArea = fgComponents[0]?.area || 1;
  const dots = [];
  let hasOrkhits = false;
  for (let i = 1; i < fgComponents.length; i++) {
    const comp = fgComponents[i];
    if (comp.cy > h * 0.78 && comp.area >= mainArea * 0.05) hasOrkhits = true;
    else if (comp.area >= 2 && comp.area <= Math.max(24, mainArea * 0.16)) {
      dots.push({ x: bx + comp.cx, y: by + comp.cy });
    }
  }

  // Нурууны босоо зузаан (spineThickness) — шүд болон шилбэний уртыг харьцуулах жишиг
  const runWidths = [];
  for (let ry = 0; ry < h; ry++) {
    const row = ry * w;
    if (!crop[row + spineX]) continue;
    let l = spineX;
    let r = spineX;
    while (l > 0 && crop[row + l - 1]) l--;
    while (r < w - 1 && crop[row + r + 1]) r++;
    runWidths.push(r - l + 1);
  }
  runWidths.sort((a, b) => a - b);
  const spineThickness =
    runWidths.length > 0 ? runWidths[Math.floor(runWidths.length * 0.45)] : 2;

  // Зүүн талын шүд (богино) ба шилбэ (урт) — оргил бүрийн уртыг пикселээр хэмжинэ
  const leftReach = new Float32Array(h);
  for (let ry = 0; ry < h; ry++) {
    const row = ry * w;
    let maxL = 0;
    for (let rx = 0; rx <= spineX; rx++) {
      if (crop[row + rx]) {
        maxL = spineX - rx;
        break;
      }
    }
    leftReach[ry] = maxL;
  }

  const smooth = new Float32Array(h);
  for (let ry = 0; ry < h; ry++) {
    smooth[ry] =
      (leftReach[Math.max(0, ry - 1)] +
        leftReach[ry] +
        leftReach[Math.min(h - 1, ry + 1)]) /
      3;
  }

  const rawPeaks = [];
  const leftSideMax = Math.max(2, spineX);
  let lastPeakY = -4;

  for (let ry = 1; ry < h - 1; ry++) {
    if (smooth[ry] >= smooth[ry - 1] && smooth[ry] > smooth[ry + 1] && smooth[ry] >= 1.5) {
      if (ry - lastPeakY >= 3) {
        const absY = by + ry;
        const insideLoop = loops.some((lp) => Math.abs(lp.y - absY) < Math.max(4, h * 0.08));
        if (!insideLoop) {
          const actualLen = Math.max(
            leftReach[Math.max(0, ry - 1)],
            leftReach[ry],
            leftReach[Math.min(h - 1, ry + 1)]
          );
          rawPeaks.push({
            x: Math.max(bx, bx + spineX - Math.round(actualLen)),
            y: absY,
            relY: ry / Math.max(1, h),
            ry,
            lenPx: Number(actualLen.toFixed(1)),
          });
          lastPeakY = ry;
        }
      }
    }
  }

  const sortedLens = rawPeaks.map((p) => p.lenPx).sort((a, b) => a - b);
  const baseShudLen = Math.max(
    1.8,
    spineThickness * 0.9,
    sortedLens.length > 0 ? sortedLens[Math.floor(sortedLens.length * 0.35)] : 2.0
  );
  const shilbeThreshold = Math.max(
    baseShudLen * 1.48,
    leftSideMax * 0.62,
    spineThickness * 2.15
  );

  const shudPeaks = [];
  const shilbePeaks = [];
  for (const pk of rawPeaks) {
    if (pk.lenPx >= shilbeThreshold && pk.ry > 1) {
      shilbePeaks.push(pk);
    } else {
      shudPeaks.push(pk);
    }
  }

  const teethCount = shudPeaks.length;
  const shilbeCount = shilbePeaks.length;
  const avgShudLen =
    shudPeaks.length > 0
      ? Number((shudPeaks.reduce((s, p) => s + p.lenPx, 0) / shudPeaks.length).toFixed(1))
      : 0;
  const avgShilbeLen =
    shilbePeaks.length > 0
      ? Number((shilbePeaks.reduce((s, p) => s + p.lenPx, 0) / shilbePeaks.length).toFixed(1))
      : 0;
  const shilbeToShudRatio =
    avgShudLen > 0 && avgShilbeLen > 0 ? Number((avgShilbeLen / avgShudLen).toFixed(2)) : 0;
  const hasInitialShilbe = shilbePeaks.some((p) => p.relY <= 0.34);

  return {
    box,
    spineX: bx + spineX,
    spineThickness,
    loops,
    loopCount: loops.length,
    dots,
    dotCount: dots.length,
    teethCount,
    shilbeCount,
    shudPeaks,
    shilbePeaks,
    avgShudLen,
    avgShilbeLen,
    shilbeToShudRatio,
    hasInitialShilbe,
    hasOrkhits,
    feat: extractFeatureVector(binary, imgW, box),
  };
}

function renderVerticalWordFeature(wordText, fontCss) {
  const canvas = document.createElement('canvas');
  canvas.width = 110;
  canvas.height = 380;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(64, 16);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#000000';
  ctx.font = fontCss;
  ctx.textBaseline = 'middle';
  ctx.fillText(wordText, 0, 0);
  ctx.restore();

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data, width, height } = imgData;
  const binary = new Uint8Array(width * height);
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (data[idx] < 160) {
        binary[y * width + x] = 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return extractFeatureVector(binary, width, {
    x: minX,
    y: minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
  });
}

function buildLexiconBank() {
  if (cachedLexiconBank) return cachedLexiconBank;
  const vocabSet = new Set();
  for (const item of irregulars) {
    vocabSet.add(item.traditional);
    if (item.obliqueTraditional) vocabSet.add(item.obliqueTraditional);
  }
  for (const item of dictionary.words) {
    vocabSet.add(item.traditional);
    if (item.obliqueTraditional) vocabSet.add(item.obliqueTraditional);
  }
  const commonInflected = [
    `ᠤᠯᠤᠰ${NNBSP}ᠤᠨ`,
    `ᠮᠣᠩᠭᠤᠯ${NNBSP}ᠤᠨ`,
    `ᠮᠣᠳᠤᠨ${NNBSP}ᠤ`,
    `ᠢᠮᠠᠭᠠᠨ${NNBSP}ᠤ`,
    `ᠳᠡᠪᠡᠯ${NNBSP}ᠲᠡᠢ`,
    `ᠰᠤᠷᠭᠠᠭᠤᠯᠢ${NNBSP}ᠠᠴᠠ`,
    `ᠭᠡᠷ${NNBSP}ᠲᠦ`,
    `ᠨᠣᠮ${NNBSP}ᠳᠤ`,
    `ᠲᠡᠦᠬᠡ${NNBSP}ᠶᠢᠨ`,
    `ᠪᠢᠴᠢᠭ${NNBSP}ᠦᠨ`,
    `ᠦᠨᠳᠦᠰᠦᠨ${NNBSP}ᠦ`,
    `ᠡᠷᠳᠡᠮ${NNBSP}ᠦᠨ`,
    '\u1824\u1828', // -ун (харьяалахын тийн ялгал — зун/бан-тай андуурахаас хамгаална)
    '\u1826\u1828', // -үн
    '\u1836\u1822\u1828', // -йин
    '\u1824', // -у
    '\u1826', // -ү
    '\u1833\u1824', // -ду
    '\u1833\u1826', // -дү
    '\u1832\u1824', // -ту
    '\u1832\u1826', // -тү
    '\u1832\u1820\u1822', // -тай
    '\u1832\u1821\u1822', // -тэй
    '\u1828\u1822', // -ни
  ];
  for (const w of commonInflected) vocabSet.add(w);

  const bank = [];
  for (const word of vocabSet) {
    const spec = computeTheoreticalStrokeSpec(word);
    for (const profile of OCR_FONT_PROFILES) {
      const feat = renderVerticalWordFeature(word, profile.fontCss);
      if (feat) {
        bank.push({ word, vec: feat.vec, aspect: feat.aspect, spec });
      }
    }
  }
  cachedLexiconBank = bank;
  return bank;
}

export function runFallbackColumnRecognizer(verticalBinary, width, columns) {
  const bank = buildLexiconBank();
  const matchedWords = [];
  const columnTexts = [];
  const columnDetails = [];
  let confSum = 0;

  for (const col of columns) {
    const colWords = [];
    let colConfSum = 0;
    for (const wBox of col.words) {
      if (wBox.w <= 6 && wBox.h <= 7) continue;
      const struct = extractWordStrokeStructure(verticalBinary, width, wBox);
      let best = null;
      let bestScore = -Infinity;

      for (const tpl of bank) {
        const aspectDiff =
          Math.abs(struct.feat.aspect - tpl.aspect) / Math.max(struct.feat.aspect, tpl.aspect);
        if (aspectDiff > 0.72) continue;
        let dot = 0;
        for (let i = 0; i < struct.feat.vec.length; i++) dot += struct.feat.vec[i] * tpl.vec[i];

        const loopPenalty = Math.abs(struct.loopCount - tpl.spec.loops) * 0.08;
        const teethPenalty = Math.abs(struct.teethCount - tpl.spec.teeth) * 0.035;
        const shilbePenalty = Math.abs(struct.shilbeCount - tpl.spec.shilbe) * 0.06;
        const dotPenalty = Math.abs(struct.dotCount - tpl.spec.dots) * 0.04;
        const tplStartsShilbe = /^[\u1835\u1836\u1834\u182F\u1822]/.test(tpl.word);
        const initShilbePenalty = tplStartsShilbe !== struct.hasInitialShilbe ? 0.09 : 0;
        const combined =
          dot -
          aspectDiff * 0.18 -
          loopPenalty -
          teethPenalty -
          shilbePenalty -
          dotPenalty -
          initShilbePenalty;
        if (combined > bestScore) {
          bestScore = combined;
          best = tpl;
        }
      }

      // Хиймэл "аоонллэээээ" үүсгэхгүй — зөвхөн толийн бодит тааралттай үгийг авна
      if (!best || bestScore <= 0.08) continue;
      const trad = best.word;
      const conf = Math.max(0.25, Math.min(1, bestScore + 0.16));
      colWords.push(trad);
      matchedWords.push({
        traditional: trad,
        columnIndex: col.columnIndex,
        box: wBox,
        spineX: struct.spineX,
        loops: struct.loops,
        dots: struct.dots,
        shudPeaks: struct.shudPeaks,
        shilbePeaks: struct.shilbePeaks,
        teethCount: struct.teethCount,
        loopCount: struct.loopCount,
        shilbeCount: struct.shilbeCount,
        dotCount: struct.dotCount,
        avgShudLen: struct.avgShudLen,
        avgShilbeLen: struct.avgShilbeLen,
        shilbeToShudRatio: struct.shilbeToShudRatio,
        hasInitialShilbe: struct.hasInitialShilbe,
        confidence: Math.round(conf * 100),
      });
      confSum += conf;
      colConfSum += conf;
    }
    const lineText = colWords.join(' ');
    columnTexts.push(lineText);
    columnDetails.push({
      columnIndex: col.columnIndex,
      text: lineText,
      confidence: colWords.length > 0 ? Math.round((colConfSum / colWords.length) * 100) : 0,
      passUsed: 'fallback',
      strokeProfile: 'normal',
    });
  }

  return {
    engineLabel: 'Дотоод бүтцийн хөдөлгүүр (ONNX бэлэн суурь)',
    traditionalText: columnTexts.filter(Boolean).join('\n'),
    confidence: matchedWords.length > 0 ? Math.round((confSum / matchedWords.length) * 100) : 0,
    matchedWords,
    columnTexts,
    columnDetails,
  };
}
