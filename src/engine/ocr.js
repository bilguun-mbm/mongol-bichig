import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import { NNBSP, translateText } from './morphology.js';

export const BLUR_ERROR_MESSAGE =
  'Арай бүрсгэр байна. Илүү чанартай эсвэл дижитал зураг явуулна уу.';

export const OCR_FONT_PROFILES = [
  {
    id: 'noto',
    label: 'Noto Sans Mongolian (Хэвлэмэл)',
    fontCss: "40px 'Noto Sans Mongolian', sans-serif",
  },
  {
    id: 'baiti',
    label: 'Mongolian Baiti (Сонгодог)',
    fontCss: "42px 'Mongolian Baiti', 'Noto Sans Mongolian', serif",
  },
  {
    id: 'brush',
    label: 'Бийрийн бичлэг (Калиграф)',
    fontCss: "700 42px 'Mongolian Baiti', 'Noto Sans Mongolian', serif",
  },
];

const FEATURE_W = 16;
const FEATURE_H = 32;

let cachedTemplateBank = null;

/**
 * Зургийн тод байдал (Variance of Laplacian + ирмэгийн градиент)-ийг шалгах
 */
export function checkImageSharpness(imageData) {
  const { width, height, data } = imageData;
  if (width < 36 || height < 36) {
    return { ok: false, isBlurry: true, sharpnessScore: 0, message: BLUR_ERROR_MESSAGE };
  }

  const total = width * height;
  const gray = new Float32Array(total);
  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const y = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    gray[i] = y;
    if (y < minLum) minLum = y;
    if (y > maxLum) maxLum = y;
  }

  const contrastRange = maxLum - minLum;
  if (contrastRange < 28) {
    return { ok: false, isBlurry: true, sharpnessScore: 0, message: BLUR_ERROR_MESSAGE };
  }

  // Зургийн арын дэвсгэр цайвар уу, бараан уу гэдгийг тогтооно
  const bgLum = estimateBackgroundLuminance(gray, width, height);
  const inkThresh = Math.max(22, contrastRange * 0.2);

  let lapSum = 0;
  let lapSqSum = 0;
  let edgeGradSum = 0;
  let activeCount = 0;

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      const c = gray[i];
      const l = gray[i - 1];
      const r = gray[i + 1];
      const u = gray[i - width];
      const d = gray[i + width];

      const isNearInk =
        Math.abs(c - bgLum) > inkThresh ||
        Math.abs(l - bgLum) > inkThresh ||
        Math.abs(r - bgLum) > inkThresh ||
        Math.abs(u - bgLum) > inkThresh ||
        Math.abs(d - bgLum) > inkThresh;

      if (!isNearInk) continue;

      const lap = 4 * c - l - r - u - d;
      const grad = (Math.abs(r - c) + Math.abs(d - c)) * 0.5;
      lapSum += lap;
      lapSqSum += lap * lap;
      edgeGradSum += grad;
      activeCount++;
    }
  }

  if (activeCount < 25) {
    return { ok: false, isBlurry: true, sharpnessScore: 0, message: BLUR_ERROR_MESSAGE };
  }

  const meanLap = lapSum / activeCount;
  const lapVariance = lapSqSum / activeCount - meanLap * meanLap;
  const meanGrad = edgeGradSum / activeCount;

  // Контрастаар жигнэсэн тод байдлын оноо (0..100+)
  const normalizedLap = lapVariance / Math.max(1, (contrastRange / 200) ** 2);
  const normalizedGrad = meanGrad / Math.max(1, contrastRange / 255);
  const sharpnessScore = Math.round(Math.min(100, (normalizedLap / 3600) * 65 + (normalizedGrad / 45) * 35));

  // Бүрсгэр зураг шүүх босго
  const isBlurry = normalizedLap < 850 || normalizedGrad < 14;
  if (isBlurry) {
    return {
      ok: false,
      isBlurry: true,
      sharpnessScore,
      lapVariance: Math.round(normalizedLap),
      message: BLUR_ERROR_MESSAGE,
    };
  }

  return {
    ok: true,
    isBlurry: false,
    sharpnessScore,
    lapVariance: Math.round(normalizedLap),
  };
}

function estimateBackgroundLuminance(gray, width, height) {
  let sum = 0;
  let cnt = 0;
  for (let x = 0; x < width; x++) {
    sum += gray[x] + gray[(height - 1) * width + x];
    cnt += 2;
  }
  for (let y = 0; y < height; y++) {
    sum += gray[y * width] + gray[y * width + width - 1];
    cnt += 2;
  }
  return sum / Math.max(1, cnt);
}

/**
 * Оцу (Otsu) аргаар хоёрчилсон бэхний матриц (1 = бэх, 0 = дэвсгэр)
 */
function binarizeImageData(imageData) {
  const { width, height, data } = imageData;
  const total = width * height;
  const gray = new Uint8Array(total);
  const hist = new Int32Array(256);

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const y = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
    gray[i] = y;
    hist[y]++;
  }

  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxBetween = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxBetween) {
      maxBetween = between;
      threshold = t;
    }
  }

  const bgLum = estimateBackgroundLuminance(gray, width, height);
  const darkInk = bgLum >= threshold;
  const binary = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    binary[i] = darkInk ? (gray[i] < threshold ? 1 : 0) : (gray[i] > threshold ? 1 : 0);
  }
  return { binary, width, height };
}

function findInkBounds(binary, width, height, x0 = 0, y0 = 0, x1 = width - 1, y1 = height - 1) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = y0; y <= y1; y++) {
    const row = y * width;
    for (let x = x0; x <= x1; x++) {
      if (binary[row + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * Хайрцагласан дүрсийг 16x32 шинж чанарын вектор болгон нормчлох
 */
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

  // Тэг дундаж, нэгж стандарт хазайлтаар нормчилно (NCC-д бэлэн)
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
  const { binary } = binarizeImageData(imgData);
  const box = findInkBounds(binary, canvas.width, canvas.height);
  if (!box) return null;
  return extractFeatureVector(binary, canvas.width, box);
}

function buildTemplateBank() {
  if (cachedTemplateBank) return cachedTemplateBank;

  const vocabSet = new Set();
  for (const item of irregulars) {
    vocabSet.add(item.traditional);
    if (item.obliqueTraditional) vocabSet.add(item.obliqueTraditional);
  }
  for (const item of dictionary.words) {
    vocabSet.add(item.traditional);
    if (item.obliqueTraditional) vocabSet.add(item.obliqueTraditional);
  }
  // Түгээмэл нөхцөлтэй үгс нэмэх
  const commonInflected = [
    `ᠤᠯᠤᠰ${NNBSP}ᠤᠨ`,
    `ᠮᠣᠩᠭᠣᠯ${NNBSP}ᠤᠨ`,
    `ᠮᠣᠳᠤᠨ${NNBSP}ᠤ`,
    `ᠢᠮᠠᠭᠠᠨ${NNBSP}ᠤ`,
    `ᠳᠡᠪᠡᠯ${NNBSP}ᠲᠡᠢ`,
    `ᠰᠤᠷᠭᠠᠭᠤᠯᠢ${NNBSP}ᠠᠴᠠ`,
    `ᠭᠡᠷ${NNBSP}ᠲᠦ`,
    `ᠨᠣᠮ${NNBSP}ᠳᠤ`,
  ];
  for (const w of commonInflected) vocabSet.add(w);

  const bank = [];
  for (const word of vocabSet) {
    for (const profile of OCR_FONT_PROFILES) {
      const feat = renderVerticalWordFeature(word, profile.fontCss);
      if (feat) {
        bank.push({
          word,
          fontId: profile.id,
          fontLabel: profile.label,
          vec: feat.vec,
          aspect: feat.aspect,
        });
      }
    }
  }
  cachedTemplateBank = bank;
  return bank;
}

/**
 * Босоо бичгийн баганууд (X тэнхлэгээр зүүнээс баруун) болон үгсийг (Y тэнхлэгээр дээрээс доош) таслах
 */
function segmentVerticalColumnsAndWords(binary, width, height) {
  const colCounts = new Int32Array(width);
  for (let x = 0; x < width; x++) {
    let c = 0;
    for (let y = 0; y < height; y++) c += binary[y * width + x];
    colCounts[x] = c;
  }

  const columns = [];
  let inCol = false;
  let colStart = 0;
  let gap = 0;

  for (let x = 0; x < width; x++) {
    if (colCounts[x] > 0) {
      if (!inCol) {
        inCol = true;
        colStart = x;
      }
      gap = 0;
    } else if (inCol) {
      gap++;
      if (gap >= 5) {
        columns.push({ x0: colStart, x1: x - gap });
        inCol = false;
      }
    }
  }
  if (inCol) columns.push({ x0: colStart, x1: width - 1 });

  const words = [];
  for (let cIdx = 0; cIdx < columns.length; cIdx++) {
    const col = columns[cIdx];
    const colWidth = col.x1 - col.x0 + 1;
    if (colWidth < 4) continue;

    const rowCounts = new Int32Array(height);
    for (let y = 0; y < height; y++) {
      let c = 0;
      const row = y * width;
      for (let x = col.x0; x <= col.x1; x++) c += binary[row + x];
      rowCounts[y] = c;
    }

    let inWord = false;
    let wStart = 0;
    let yGap = 0;
    const minWordGap = Math.max(7, Math.round(colWidth * 0.25));

    for (let y = 0; y < height; y++) {
      if (rowCounts[y] > 0) {
        if (!inWord) {
          inWord = true;
          wStart = y;
        }
        yGap = 0;
      } else if (inWord) {
        yGap++;
        if (yGap >= minWordGap) {
          const box = findInkBounds(binary, width, height, col.x0, wStart, col.x1, y - yGap);
          if (box && box.w >= 4 && box.h >= 6) {
            words.push({ ...box, columnIndex: cIdx });
          }
          inWord = false;
        }
      }
    }
    if (inWord) {
      const box = findInkBounds(binary, width, height, col.x0, wStart, col.x1, height - 1);
      if (box && box.w >= 4 && box.h >= 6) {
        words.push({ ...box, columnIndex: cIdx });
      }
    }
  }

  return words;
}

/**
 * Үндэсний бичгийн зураг таних (3 фонтын хэв дээр + бүрсгэр зураг шүүгч)
 */
export async function recognizeTraditionalImage(source) {
  if (typeof document === 'undefined') {
    return { ok: false, message: BLUR_ERROR_MESSAGE };
  }

  // Зургийг Canvas дээр унших
  const canvas = document.createElement('canvas');
  const maxDim = 1200;
  const srcW = source.naturalWidth || source.width;
  const srcH = source.naturalHeight || source.height;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  canvas.width = Math.max(1, Math.round(srcW * scale));
  canvas.height = Math.max(1, Math.round(srcH * scale));

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  // 1. Бүрсгэр эсэхийг шалгах
  const sharpness = checkImageSharpness(imageData);
  if (!sharpness.ok) {
    return {
      ok: false,
      isBlurry: true,
      sharpnessScore: sharpness.sharpnessScore,
      message: BLUR_ERROR_MESSAGE,
    };
  }

  // 2. Бинарчлал ба босоо үгсийн сегментчлэл
  const { binary, width, height } = binarizeImageData(imageData);
  const wordBoxes = segmentVerticalColumnsAndWords(binary, width, height);

  if (wordBoxes.length === 0) {
    return {
      ok: false,
      isBlurry: true,
      sharpnessScore: sharpness.sharpnessScore,
      message: BLUR_ERROR_MESSAGE,
    };
  }

  // 3. 3 фонтын загвар сантай тулгах
  const bank = buildTemplateBank();
  const fontVotes = new Map();
  const matchedWords = [];
  let confidenceSum = 0;

  for (const box of wordBoxes) {
    const feat = extractFeatureVector(binary, width, box);
    let best = null;
    let bestScore = -Infinity;

    for (const tpl of bank) {
      // Ижил төстэй өндөр-өргөний харьцаатай загваруудыг хурдан шүүнэ
      const aspectRatioDiff = Math.abs(feat.aspect - tpl.aspect) / Math.max(feat.aspect, tpl.aspect);
      if (aspectRatioDiff > 0.65) continue;

      let dot = 0;
      for (let i = 0; i < feat.vec.length; i++) {
        dot += feat.vec[i] * tpl.vec[i];
      }
      const combined = dot - aspectRatioDiff * 0.22;
      if (combined > bestScore) {
        bestScore = combined;
        best = tpl;
      }
    }

    if (best) {
      matchedWords.push({
        traditional: best.word,
        confidence: Math.max(0, Math.min(1, bestScore)),
        fontLabel: best.fontLabel,
        columnIndex: box.columnIndex,
      });
      confidenceSum += Math.max(0, Math.min(1, bestScore));
      fontVotes.set(best.fontLabel, (fontVotes.get(best.fontLabel) || 0) + 1);
    }
  }

  if (matchedWords.length === 0) {
    return {
      ok: false,
      isBlurry: true,
      sharpnessScore: sharpness.sharpnessScore,
      message: BLUR_ERROR_MESSAGE,
    };
  }

  // Баганаар нь мөр хуваан нэгтгэх
  const colGroups = new Map();
  for (const mw of matchedWords) {
    if (!colGroups.has(mw.columnIndex)) colGroups.set(mw.columnIndex, []);
    colGroups.get(mw.columnIndex).push(mw.traditional);
  }
  const traditionalText = Array.from(colGroups.values())
    .map((arr) => arr.join(' '))
    .join('\n');

  const cyrillicResult = translateText(traditionalText, 'trad-to-cyr');
  let detectedFont = OCR_FONT_PROFILES[0].label;
  let maxVotes = -1;
  for (const [label, count] of fontVotes.entries()) {
    if (count > maxVotes) {
      maxVotes = count;
      detectedFont = label;
    }
  }

  return {
    ok: true,
    isBlurry: false,
    sharpnessScore: sharpness.sharpnessScore,
    confidence: Math.round((confidenceSum / matchedWords.length) * 100),
    detectedFont,
    traditionalText,
    cyrillicText: cyrillicResult.outputText,
    wordCount: matchedWords.length,
    matchedWords,
  };
}

/**
 * Туршилтын зураг (3 фонт болон бүрсгэр зураг) үүсгэгч
 */
export function generateSampleOcrDataUrl(words, fontProfileId = 'noto', blurPx = 0) {
  const profile = OCR_FONT_PROFILES.find((p) => p.id === fontProfileId) || OCR_FONT_PROFILES[0];
  const lines = Array.isArray(words) ? words : [words];

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(240, 76 * lines.length + 70);
  canvas.height = 380;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FBF8F1';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (blurPx > 0) {
    ctx.filter = `blur(${blurPx}px)`;
  }

  ctx.fillStyle = '#1A1612';
  ctx.font = profile.fontCss;
  ctx.textBaseline = 'middle';

  lines.forEach((lineText, colIdx) => {
    const x = 58 + colIdx * 74;
    const tokens = lineText.split(' ');
    let yCursor = 26;
    for (const tok of tokens) {
      ctx.save();
      ctx.translate(x, yCursor);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(tok, 0, 0);
      const metrics = ctx.measureText(tok);
      ctx.restore();
      yCursor += Math.max(44, Math.ceil(metrics.width) + 26);
    }
  });

  ctx.filter = 'none';
  return canvas.toDataURL('image/png');
}
