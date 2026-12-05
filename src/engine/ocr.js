import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import { MVS, NNBSP, translateText } from './morphology.js';

export const BLUR_ERROR_MESSAGE =
  'Арай бүрсгэр байна. Илүү чанартай эсвэл дижитал зураг явуулна уу.';

export const UNSUPPORTED_FONT_MESSAGE =
  'Энэ фонт эсвэл уран бичлэгийн хэв одоогоор дэмжигдэхгүй байна. Дэмжигддэг фонтууд: Noto Sans Mongolian, Mongolian Baiti эсвэл Тод хэвлэмэл хэвээр бичсэн зураг оруулна уу.';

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
    id: 'bold_print',
    label: 'Тод хэвлэмэл (Сурах бичиг)',
    fontCss: "700 40px 'Noto Sans Mongolian', 'Mongolian Baiti', sans-serif",
  },
];

// Юникод үсэг бүрийн бүтцийн шинж: [шүд, гэдэс(O), шилбэ, цэг]
const CHAR_STROKE_SPEC = {
  '\u1820': [1, 0, 0, 0], // ᠠ а (эхэнд 2, дунд 1)
  '\u1821': [1, 0, 0, 0], // ᠡ э
  '\u1822': [0, 0, 1, 0], // ᠢ и
  '\u1823': [0, 1, 0, 0], // ᠣ о
  '\u1824': [0, 1, 0, 0], // ᠤ у
  '\u1825': [0, 1, 1, 0], // ᠥ ө
  '\u1826': [0, 1, 1, 0], // ᠦ ү
  '\u1827': [1, 0, 0, 0], // ᠧ
  '\u1828': [1, 0, 0, 1], // ᠨ н (1 цэг)
  '\u1829': [1, 1, 0, 0], // ᠩ нг
  '\u182A': [0, 1, 0, 0], // ᠪ б
  '\u182B': [0, 1, 0, 0], // ᠫ п
  '\u182C': [2, 0, 0, 0], // ᠬ х
  '\u182D': [2, 0, 0, 2], // ᠭ г (эр үгэнд 2 цэг)
  '\u182E': [1, 0, 1, 0], // ᠮ м
  '\u182F': [0, 0, 1, 0], // л
  '\u1830': [1, 0, 0, 0], // ᠰ с
  '\u1831': [1, 0, 0, 2], // ᠱ ш (2 цэг)
  '\u1832': [0, 1, 1, 0], // ᠲ т
  '\u1833': [0, 1, 1, 0], // ᠳ д
  '\u1834': [0, 0, 1, 0], // ᠴ ч
  '\u1835': [0, 0, 1, 0], // ᠵ ж
  '\u1836': [0, 0, 1, 0], // ᠶ й
  '\u1837': [1, 0, 1, 0], // ᠷ р
  '\u1838': [0, 1, 0, 0], // ᠸ в
};

const FEATURE_W = 16;
const FEATURE_H = 32;

let cachedLexiconBank = null;

/**
 * Юникод үгийн онолын бүтцийн тооцоо (шүд, гэдэс/O, шилбэ, цэг)
 */
export function computeTheoreticalStrokeSpec(tradWord) {
  const clean = tradWord.replace(/[\u180B-\u180D\u180F\u202F]/g, '');
  let teeth = 0;
  let loops = 0;
  let shilbe = 0;
  let dots = 0;
  let hasOrkhits = clean.includes(MVS);

  const letters = [...clean].filter((c) => c >= '\u1820' && c <= '\u1842');
  for (let i = 0; i < letters.length; i++) {
    const ch = letters[i];
    const spec = CHAR_STROKE_SPEC[ch] || [1, 0, 0, 0];
    teeth += spec[0];
    loops += spec[1];
    shilbe += spec[2];
    dots += spec[3];

    // Эхний 'а/э' нэмэлт титим шүдтэй
    if (i === 0 && (ch === '\u1820' || ch === '\u1821')) {
      teeth += 1;
    }
    // Дунд болон эцсийн эм 'г' цэггүй, төгсгөлийн 'н' цэггүй байдаг
    if (i === letters.length - 1 && (ch === '\u1828' || ch === '\u182D')) {
      dots = Math.max(0, dots - spec[3]);
    }
  }

  return {
    teeth,
    loops,
    shilbe,
    dots,
    hasOrkhits,
    letterCount: letters.length,
  };
}

/**
 * 1. Зургийн тод байдал шалгах (Variance of Laplacian + Градиент)
 */
export function checkImageSharpness(imageData) {
  const { width, height, data } = imageData;
  if (width < 40 || height < 40) {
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

  const bgLum = estimateBackgroundLuminance(gray, width, height);
  const inkThresh = Math.max(20, contrastRange * 0.18);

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

      if (
        Math.abs(c - bgLum) <= inkThresh &&
        Math.abs(l - bgLum) <= inkThresh &&
        Math.abs(r - bgLum) <= inkThresh &&
        Math.abs(u - bgLum) <= inkThresh &&
        Math.abs(d - bgLum) <= inkThresh
      ) {
        continue;
      }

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

  const normalizedLap = lapVariance / Math.max(1, (contrastRange / 200) ** 2);
  const normalizedGrad = meanGrad / Math.max(1, contrastRange / 255);
  const sharpnessScore = Math.round(
    Math.min(100, (normalizedLap / 3200) * 60 + (normalizedGrad / 42) * 40)
  );

  // Жинхэнэ бүрсгэр зургийг (<20% тод байдал) шүүж, уран бичлэгийн бага нягтралтай зургийг фонт шалгалт руу оруулна
  const isBlurry = normalizedLap < 280 || normalizedGrad < 7.2 || sharpnessScore < 18;
  if (isBlurry) {
    return {
      ok: false,
      isBlurry: true,
      sharpnessScore,
      message: BLUR_ERROR_MESSAGE,
    };
  }

  return {
    ok: true,
    isBlurry: false,
    sharpnessScore,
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
 * Оцу хоёрчилсон бэхний матриц (1 = бэх, 0 = дэвсгэр)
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

/**
 * Зургийн гаднах хар хүрээ болон дээд хэвтээ гарчгийн мөрийг цэвэрлэх
 */
function cleanBordersAndHeaderBanner(binary, width, height) {
  const cleaned = new Uint8Array(binary);

  // Дээд/доод тасралтгүй зураас (жишээ: хүрээ шугам) цэвэрлэх
  for (let y = 0; y < height; y++) {
    let rowInk = 0;
    const row = y * width;
    for (let x = 0; x < width; x++) rowInk += cleaned[row + x];
    if (rowInk > width * 0.72) {
      for (let x = 0; x < width; x++) cleaned[row + x] = 0;
    }
  }
  for (let x = 0; x < width; x++) {
    let colInk = 0;
    for (let y = 0; y < height; y++) colInk += cleaned[y * width + x];
    if (colInk > height * 0.72) {
      for (let y = 0; y < height; y++) cleaned[y * width + x] = 0;
    }
  }

  // Дээд 16% доторх хэвтээ кирилл гарчиг байвал (хоосон завсарласан богино мөр) тусгаарлана
  const searchLimit = Math.floor(height * 0.16);
  const rowCounts = new Int32Array(searchLimit);
  for (let y = 0; y < searchLimit; y++) {
    let c = 0;
    for (let x = 0; x < width; x++) c += cleaned[y * width + x];
    rowCounts[y] = c;
  }

  let blankRun = 0;
  let foundTopText = false;
  let bannerCutoffY = 0;
  for (let y = 0; y < searchLimit; y++) {
    if (rowCounts[y] > 2) {
      foundTopText = true;
      blankRun = 0;
    } else if (foundTopText) {
      blankRun++;
      if (blankRun >= 4 && y < searchLimit * 0.85) {
        // Дээд хэсгийн мөрийг тусдаа багана биш хэвтээ гарчиг гэж шалгах
        bannerCutoffY = y - blankRun + 1;
        break;
      }
    }
  }

  if (bannerCutoffY > 4 && bannerCutoffY < searchLimit) {
    // Хэвтээ гарчиг дотор жижиг олон тэмдэгт байвал цэвэрлэнэ
    let topInkRows = 0;
    for (let y = 0; y < bannerCutoffY; y++) {
      if (rowCounts[y] > 0) topInkRows++;
    }
    if (topInkRows > 4 && topInkRows <= 26) {
      for (let y = 0; y <= bannerCutoffY; y++) {
        for (let x = 0; x < width; x++) cleaned[y * width + x] = 0;
      }
    }
  }

  return cleaned;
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
 * Босоо баганууд ба үгсийг таслах
 */
function segmentColumnsAndWords(binary, width, height) {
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
  const minColGap = Math.max(3, Math.round(width * 0.008));

  for (let x = 0; x < width; x++) {
    if (colCounts[x] > 1) {
      if (!inCol) {
        inCol = true;
        colStart = x;
      }
      gap = 0;
    } else if (inCol) {
      gap++;
      if (gap >= minColGap) {
        columns.push({ x0: colStart, x1: x - gap });
        inCol = false;
      }
    }
  }
  if (inCol) columns.push({ x0: colStart, x1: width - 1 });

  const words = [];
  const validColumns = [];

  for (let cIdx = 0; cIdx < columns.length; cIdx++) {
    const col = columns[cIdx];
    const colWidth = col.x1 - col.x0 + 1;
    if (colWidth < 4) continue;

    // Баганын хэт нарийн эсвэл хэт өргөн хоосон шугамыг шүүнэ
    let colInk = 0;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = col.x0; x <= col.x1; x++) colInk += binary[row + x];
    }
    if (colInk < 18) continue;

    validColumns.push(col);
    const colIdx = validColumns.length - 1;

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
    const minWordGap = Math.max(4, Math.round(colWidth * 0.24));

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
          if (box && box.w >= 3 && box.h >= 5) {
            words.push({ ...box, columnIndex: colIdx, colWidth });
          }
          inWord = false;
        }
      }
    }
    if (inWord) {
      const box = findInkBounds(binary, width, height, col.x0, wStart, col.x1, height - 1);
      if (box && box.w >= 3 && box.h >= 5) {
        words.push({ ...box, columnIndex: colIdx, colWidth });
      }
    }
  }

  return { columns: validColumns, words };
}

/**
 * 2. Дэмжигддэг 3 фонт болон Дэмжигдээгүй уран бичлэг/фонтыг ангилах
 */
function classifyMongolianFont(binary, width, height, columns, words) {
  if (columns.length === 0 || words.length === 0) {
    return { supported: false, reason: 'no_columns' };
  }

  let spineSum = 0;
  let wideSweepSum = 0;
  let strokeWidthRatioSum = 0;
  let colStatsCount = 0;

  for (const col of columns) {
    const colW = col.x1 - col.x0 + 1;
    if (colW < 6) continue;

    // Баганын гол нурууны (3px өргөн) бэхний тасралтгүй байдал
    const xCounts = new Int32Array(colW);
    const rowSpans = [];
    let inkRows = 0;

    for (let y = 0; y < height; y++) {
      const row = y * width;
      let minX = colW;
      let maxX = -1;
      let rSum = 0;
      for (let x = col.x0; x <= col.x1; x++) {
        if (binary[row + x]) {
          const lx = x - col.x0;
          xCounts[lx]++;
          if (lx < minX) minX = lx;
          if (lx > maxX) maxX = lx;
          rSum++;
        }
      }
      if (rSum > 0) {
        inkRows++;
        rowSpans.push((maxX - minX + 1) / colW);
      }
    }

    if (inkRows < 10) continue;

    // Гол нуруу орчмын 3px зурваст хэчнээн хувь нь дайрч өнгөрч буйг олно
    let bestBand = 0;
    for (let lx = 0; lx < colW; lx++) {
      const band =
        xCounts[lx] +
        (lx > 0 ? xCounts[lx - 1] : 0) +
        (lx + 1 < colW ? xCounts[lx + 1] : 0);
      if (band > bestBand) bestBand = band;
    }

    // Дундаж бэхтэй мөрөн дээрх өргөн ба хэт сунасан уран бичлэгийн сүүлний эзлэх хувь
    let sweepRows = 0;
    let avgSpan = 0;
    for (const sp of rowSpans) {
      avgSpan += sp;
      if (sp > 0.72) sweepRows++;
    }
    avgSpan /= rowSpans.length;

    const spineContinuity = Math.min(1, bestBand / Math.max(1, inkRows * 1.4));
    const wideSweepFraction = sweepRows / rowSpans.length;

    spineSum += spineContinuity;
    wideSweepSum += wideSweepFraction;
    strokeWidthRatioSum += avgSpan;
    colStatsCount++;
  }

  if (colStatsCount === 0) {
    return { supported: false, reason: 'no_valid_columns' };
  }

  const avgSpine = spineSum / colStatsCount;
  const avgSweep = wideSweepSum / colStatsCount;
  const avgStrokeSpan = strokeWidthRatioSum / colStatsCount;

  // Уран бичлэг (Төрийн дуулал шиг өргөн татлага, муруй сүүлтэй фонт) эсэхийг ялгана
  if (avgSpine < 0.34 || (avgSweep > 0.16 && avgSpine < 0.56)) {
    return {
      supported: false,
      detectedStyle: 'Уран бичлэг / Дэмжигдээгүй фонт',
      metrics: { avgSpine, avgSweep, avgStrokeSpan },
    };
  }

  // Дэмжигддэг 3 хэвлэлийн фонтыг ялгана
  let detectedFont = OCR_FONT_PROFILES[0].label;
  if (avgStrokeSpan >= 0.31) {
    detectedFont = OCR_FONT_PROFILES[2].label; // Тод хэвлэмэл
  } else if (avgSpine >= 0.62) {
    detectedFont = OCR_FONT_PROFILES[1].label; // Mongolian Baiti
  }

  return {
    supported: true,
    detectedFont,
    metrics: { avgSpine, avgSweep, avgStrokeSpan },
  };
}

/**
 * 3. Ганц босоо үгийн бүтэц задлагч:
 *    - Гол нуруу (spineX)
 *    - Битүү гэдэс / O (exterior BFS flood-fill)
 *    - Цэг (цэгүүд) ба тусдаа орхиц (8-connected components)
 *    - Шүд (teeth) ба шилбэ (shilbe)
 */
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

  // Гол нуруу (spineX)
  let spineX = Math.floor(w / 2);
  let maxCol = -1;
  for (let rx = 0; rx < w; rx++) {
    if (colCounts[rx] > maxCol) {
      maxCol = colCounts[rx];
      spineX = rx;
    }
  }

  // Гаднаас BFS хийж битүү гэдэс (O-loops) олох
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
    const neighbors = [
      [px - 1, py],
      [px + 1, py],
      [px, py - 1],
      [px, py + 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || ny < 0 || nx >= pw || ny >= ph) continue;
      const nIdx = ny * pw + nx;
      if (!visited[nIdx] && isBg(nx, ny)) {
        visited[nIdx] = 1;
        queue[qTail++] = nIdx;
      }
    }
  }

  // Дотоод битүү гэдэснүүдийг тоолох
  const loops = [];
  for (let ry = 0; ry < h; ry++) {
    for (let rx = 0; rx < w; rx++) {
      const pIdx = (ry + 1) * pw + (rx + 1);
      if (crop[ry * w + rx] === 0 && !visited[pIdx]) {
        // BFS for this enclosed cavity
        let lHead = 0;
        let lTail = 0;
        const compQueue = [];
        visited[pIdx] = 1;
        compQueue.push([rx, ry]);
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
          lTail++;
        }
        if (lTail >= 3) {
          const meanX = sumX / lTail;
          loops.push({
            x: bx + meanX,
            y: by + sumY / lTail,
            area: lTail,
            side: meanX <= spineX + 1 ? 'left' : 'right',
          });
        }
      }
    }
  }

  // 8-холбоост бэхний бүрэлдэхүүн хэсгүүдээр цэг (dots) ба орхиц олох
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
        let minY = ry;
        let maxY = ry;
        while (head < q.length) {
          const [cx, cy] = q[head++];
          sumX += cx;
          sumY += cy;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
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
        fgComponents.push({
          area: q.length,
          cx: sumX / q.length,
          cy: sumY / q.length,
          minY,
          maxY,
        });
      }
    }
  }

  fgComponents.sort((a, b) => b.area - a.area);
  const mainArea = fgComponents[0]?.area || 1;
  const dots = [];
  let hasOrkhits = false;

  for (let i = 1; i < fgComponents.length; i++) {
    const comp = fgComponents[i];
    if (comp.cy > h * 0.78 && comp.area >= mainArea * 0.05) {
      hasOrkhits = true;
    } else if (comp.area >= 2 && comp.area <= Math.max(24, mainArea * 0.16)) {
      dots.push({
        x: bx + comp.cx,
        y: by + comp.cy,
        side: comp.cx < spineX ? 'left' : 'right',
      });
    }
  }

  // Зүүн талын шүд (teeth) ба шилбэ (shilbe) олох: нуруунаас зүүн тийш цухуйлтын орой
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

  // Жигдрүүлэх
  const smooth = new Float32Array(h);
  for (let ry = 0; ry < h; ry++) {
    const a = leftReach[Math.max(0, ry - 1)];
    const b = leftReach[ry];
    const c = leftReach[Math.min(h - 1, ry + 1)];
    smooth[ry] = (a + b + c) / 3;
  }

  let teethCount = 0;
  let shilbeCount = 0;
  const teethPeaks = [];
  const leftSideMax = Math.max(2, spineX);
  let lastPeakY = -4;

  for (let ry = 1; ry < h - 1; ry++) {
    if (smooth[ry] >= smooth[ry - 1] && smooth[ry] > smooth[ry + 1] && smooth[ry] >= 1.5) {
      if (ry - lastPeakY >= 3) {
        // Гэдэсний бүс биш бол шүд/шилбэ гэж тооцно
        const absY = by + ry;
        const insideLoop = loops.some((lp) => Math.abs(lp.y - absY) < Math.max(4, h * 0.08));
        if (!insideLoop) {
          if (smooth[ry] >= leftSideMax * 0.68 && ry > 2) {
            shilbeCount++;
          } else {
            teethCount++;
          }
          teethPeaks.push({ x: bx + spineX - smooth[ry], y: absY });
          lastPeakY = ry;
        }
      }
    }
  }

  // Доод сүүлний чиглэл
  let tailLeft = 0;
  let tailRight = 0;
  for (let ry = Math.floor(h * 0.78); ry < h; ry++) {
    const row = ry * w;
    for (let rx = 0; rx < spineX; rx++) tailLeft += crop[row + rx];
    for (let rx = spineX + 1; rx < w; rx++) tailRight += crop[row + rx];
  }
  const tailDirection = tailRight > tailLeft * 1.25 ? 'Баруун сүүл' : tailLeft > tailRight * 1.25 ? 'Зүүн сүүл' : 'Шулуун';

  return {
    box,
    spineX: bx + spineX,
    loops,
    loopCount: loops.length,
    dots,
    dotCount: dots.length,
    teethCount,
    shilbeCount,
    teethPeaks,
    hasOrkhits,
    tailDirection,
    feat: extractFeatureVector(binary, imgW, box),
  };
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
    `ᠮᠣᠩᠭᠣᠯ${NNBSP}ᠤᠨ`,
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
  ];
  for (const w of commonInflected) vocabSet.add(w);

  const bank = [];
  for (const word of vocabSet) {
    const spec = computeTheoreticalStrokeSpec(word);
    // Энэ үгийн төгсгөлгүй богино дүрслэл + 3 фонт дээрх загвар
    for (const profile of OCR_FONT_PROFILES) {
      const feat = renderVerticalWordFeature(word, profile.fontCss);
      if (feat) {
        bank.push({
          word,
          fontId: profile.id,
          fontLabel: profile.label,
          vec: feat.vec,
          aspect: feat.aspect,
          spec,
        });
      }
    }
  }
  cachedLexiconBank = bank;
  return bank;
}

/**
 * Үг тольд олдохгүй үед илрүүлсэн шүд, гэдэс, шилбэ, цэгийн дарааллаар бичгийн хэлбэр сэргээх
 */
function reconstructFromStrokes(struct) {
  let out = '';
  const nTeeth = Math.min(6, Math.max(0, struct.teethCount));
  const nLoops = Math.min(4, Math.max(0, struct.loopCount));
  const nShilbe = Math.min(4, Math.max(0, struct.shilbeCount));

  if (nTeeth > 0) out += '\u1820'; // ᠠ титим
  for (let i = 0; i < Math.min(nLoops, 2); i++) out += '\u1823'; // ᠣ гэдэс
  if (struct.dotCount >= 1) out += '\u1828'; // ᠨ цэгтэй
  for (let i = 0; i < nShilbe; i++) out += '\u182F'; // л/и шилбэ
  for (let i = 1; i < nTeeth; i++) out += '\u1821';
  if (struct.hasOrkhits) out += `${MVS}\u1820`;
  return out || '\u1820';
}

/**
 * Үндсэн зураг таних хөдөлгүүр (Бүрсгэр шүүлтүүр + Фонт ялгалт + Бүтцийн анализ)
 */
export async function recognizeTraditionalImage(source) {
  if (typeof document === 'undefined') {
    return { ok: false, errorType: 'blurry', message: BLUR_ERROR_MESSAGE };
  }

  const canvas = document.createElement('canvas');
  const maxDim = 1100;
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
      errorType: 'blurry',
      isBlurry: true,
      sharpnessScore: sharpness.sharpnessScore,
      message: BLUR_ERROR_MESSAGE,
    };
  }

  // 2. Бинарчлал ба хүрээ/гарчиг цэвэрлэх
  const { binary: rawBinary, width, height } = binarizeImageData(imageData);
  const binary = cleanBordersAndHeaderBanner(rawBinary, width, height);
  const { columns, words: wordBoxes } = segmentColumnsAndWords(binary, width, height);

  if (wordBoxes.length === 0) {
    return {
      ok: false,
      errorType: 'blurry',
      isBlurry: true,
      sharpnessScore: sharpness.sharpnessScore,
      message: BLUR_ERROR_MESSAGE,
    };
  }

  // 3. Фонтын дэмжлэг шалгах (Цэвэр хэвлэмэл 3 фонт vs Уран бичлэг)
  const fontCheck = classifyMongolianFont(binary, width, height, columns, wordBoxes);
  if (!fontCheck.supported) {
    return {
      ok: false,
      errorType: 'unsupported_font',
      isBlurry: false,
      sharpnessScore: sharpness.sharpnessScore,
      detectedStyle: fontCheck.detectedStyle || 'Дэмжигдээгүй фонт',
      message: UNSUPPORTED_FONT_MESSAGE,
    };
  }

  // 4. Үг тус бүрийн шүд, гэдэс (O), шилбэ, цэг тоолж таних
  const bank = buildLexiconBank();
  const matchedWords = [];
  let confidenceSum = 0;

  for (const box of wordBoxes) {
    // Жижиг цэг таслал (жишээ: . буюу ᠂) алгасах эсвэл тусад нь ялгах
    if (box.w <= 7 && box.h <= 8) {
      continue;
    }

    const struct = extractWordStrokeStructure(binary, width, box);
    let best = null;
    let bestScore = -Infinity;

    for (const tpl of bank) {
      const aspectRatioDiff =
        Math.abs(struct.feat.aspect - tpl.aspect) / Math.max(struct.feat.aspect, tpl.aspect);
      if (aspectRatioDiff > 0.72) continue;

      let dot = 0;
      for (let i = 0; i < struct.feat.vec.length; i++) {
        dot += struct.feat.vec[i] * tpl.vec[i];
      }

      // Бүтцийн таарцын оноо (гэдэс/O ба шүд ба цэг)
      const loopPenalty = Math.abs(struct.loopCount - tpl.spec.loops) * 0.08;
      const teethPenalty = Math.abs(struct.teethCount - tpl.spec.teeth) * 0.035;
      const dotPenalty = Math.abs(struct.dotCount - tpl.spec.dots) * 0.04;

      const combined = dot - aspectRatioDiff * 0.18 - loopPenalty - teethPenalty - dotPenalty;
      if (combined > bestScore) {
        bestScore = combined;
        best = tpl;
      }
    }

    const chosenTrad =
      best && bestScore > 0.15 ? best.word : reconstructFromStrokes(struct);
    const cyr = translateText(chosenTrad, 'trad-to-cyr').outputText;
    const conf = best ? Math.max(0.2, Math.min(1, bestScore + 0.15)) : 0.35;

    matchedWords.push({
      traditional: chosenTrad,
      cyrillic: cyr,
      confidence: Math.round(conf * 100),
      columnIndex: box.columnIndex,
      box,
      spineX: struct.spineX,
      loops: struct.loops,
      dots: struct.dots,
      teethPeaks: struct.teethPeaks,
      teethCount: struct.teethCount,
      loopCount: struct.loopCount,
      shilbeCount: struct.shilbeCount,
      dotCount: struct.dotCount,
      tailDirection: struct.tailDirection,
    });
    confidenceSum += conf;
  }

  if (matchedWords.length === 0) {
    return {
      ok: false,
      errorType: 'blurry',
      isBlurry: true,
      sharpnessScore: sharpness.sharpnessScore,
      message: BLUR_ERROR_MESSAGE,
    };
  }

  const colGroups = new Map();
  for (const mw of matchedWords) {
    if (!colGroups.has(mw.columnIndex)) colGroups.set(mw.columnIndex, []);
    colGroups.get(mw.columnIndex).push(mw.traditional);
  }
  const traditionalText = Array.from(colGroups.values())
    .map((arr) => arr.join(' '))
    .join('\n');

  const cyrillicResult = translateText(traditionalText, 'trad-to-cyr');

  return {
    ok: true,
    isBlurry: false,
    sharpnessScore: sharpness.sharpnessScore,
    confidence: Math.round((confidenceSum / matchedWords.length) * 100),
    detectedFont: fontCheck.detectedFont,
    traditionalText,
    cyrillicText: cyrillicResult.outputText,
    wordCount: matchedWords.length,
    matchedWords,
    imageDimensions: { width, height },
  };
}

/**
 * Туршилтын зураг үүсгэгч (3 дэмжигддэг фонт + бүрсгэр + дэмжигдээгүй уран бичлэг)
 */
export function generateSampleOcrDataUrl(words, mode = 'noto', blurPx = 0) {
  const lines = Array.isArray(words) ? words : [words];
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(260, 78 * lines.length + 70);
  canvas.height = 380;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FBF8F1';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (blurPx > 0) {
    ctx.filter = `blur(${blurPx}px)`;
  }

  if (mode === 'unsupported_calligraphy') {
    // Уран бичлэг шиг их муруй, тасархай сүүлтэй дүрс үүсгэнэ
    ctx.strokeStyle = '#1A1612';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let c = 0; c < 3; c++) {
      const baseX = 62 + c * 74;
      ctx.beginPath();
      ctx.moveTo(baseX - 24, 30);
      ctx.bezierCurveTo(baseX + 34, 90, baseX - 36, 170, baseX + 32, 240);
      ctx.bezierCurveTo(baseX - 38, 290, baseX + 34, 330, baseX - 28, 355);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(baseX + 28, 55);
      ctx.quadraticCurveTo(baseX - 34, 120, baseX + 26, 195);
      ctx.stroke();
    }
    return canvas.toDataURL('image/png');
  }

  const profile = OCR_FONT_PROFILES.find((p) => p.id === mode) || OCR_FONT_PROFILES[0];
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
      yCursor += Math.max(46, Math.ceil(metrics.width) + 26);
    }
  });

  ctx.filter = 'none';
  return canvas.toDataURL('image/png');
}
