export const BLUR_ERROR_MESSAGE =
  'Арай бүрсгэр байна. Илүү чанартай эсвэл дижитал зураг явуулна уу.';

/**
 * Өнгөт болон хар бичгийг хоёуланг нь тод хадгалах саарал хөрвүүлэлт:
 * Цэнхэр, улаан, ногоон гарчиг (жишээ нь R=20,G=80,B=210) стандарт luma-аас илүү бараан
 * болж адаптив босгонд цэвэрхэн үлдэнэ.
 */
export function toColorAwareGrayscale(imageData) {
  const { width, height, data } = imageData;
  const total = width * height;
  const gray = new Float32Array(total);
  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const minChan = Math.min(r, g, b);
    const val = 0.45 * luma + 0.55 * minChan;
    gray[i] = val;
    if (val < minLum) minLum = val;
    if (val > maxLum) maxLum = val;
  }

  return { gray, width, height, minLum, maxLum, contrastRange: maxLum - minLum };
}

/**
 * Олонх пиксел (цаас/дэвсгэр > 55%)-ийн дундаж гэрэлтүүлгийг Оцу босгоор тооцох:
 * Зургийн гадна хүрээнд хар зураас байсан ч (ж.нь img2_anthem.jpg) дэвсгэрийг зөв тодорхойлно.
 */
export function estimateBackgroundLuminance(gray, width, height) {
  const otsuT = computeOtsuThreshold(gray, width, height);
  let lightSum = 0;
  let lightCnt = 0;
  let darkSum = 0;
  let darkCnt = 0;

  // Зургийн дотоод 80% хэсгээс түүвэрлэнэ (хүрээний хар зураасаас зайлсхийнэ)
  const x0 = Math.floor(width * 0.08);
  const x1 = Math.ceil(width * 0.92);
  const y0 = Math.floor(height * 0.08);
  const y1 = Math.ceil(height * 0.92);

  for (let y = y0; y < y1; y++) {
    const row = y * width;
    for (let x = x0; x < x1; x++) {
      const v = gray[row + x];
      if (v >= otsuT) {
        lightSum += v;
        lightCnt++;
      } else {
        darkSum += v;
        darkCnt++;
      }
    }
  }

  if (lightCnt >= darkCnt) {
    return lightCnt > 0 ? lightSum / lightCnt : 245;
  }
  return darkCnt > 0 ? darkSum / darkCnt : 20;
}

/**
 * Лапласиан дисперс + ирмэгийн градиентаар бүрсгэр зургийг шүүх
 */
export function checkImageSharpness(grayInfo) {
  const { gray, width, height, contrastRange } = grayInfo;
  if (width < 40 || height < 40 || contrastRange < 26) {
    return { ok: false, isBlurry: true, sharpnessScore: 0, message: BLUR_ERROR_MESSAGE };
  }

  const bgLum = estimateBackgroundLuminance(gray, width, height);
  const inkThresh = Math.max(18, contrastRange * 0.16);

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

  const isBlurry = normalizedLap < 250 || normalizedGrad < 6.8 || sharpnessScore < 16;
  if (isBlurry) {
    return {
      ok: false,
      isBlurry: true,
      sharpnessScore,
      message: BLUR_ERROR_MESSAGE,
    };
  }

  return { ok: true, isBlurry: false, sharpnessScore };
}

/**
 * Оцу дэлхийн босго тооцох
 */
export function computeOtsuThreshold(gray, width, height) {
  const total = width * height;
  const hist = new Int32Array(256);
  for (let i = 0; i < total; i++) {
    const v = Math.max(0, Math.min(255, Math.round(gray[i])));
    hist[v]++;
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
  return threshold;
}

/**
 * O(W*H) 2D Интеграл зураг ашигласан Sauvola локал адаптив босго + Оцу хослол:
 * Хар бичиг ба цэнхэр гарчгийг жигд бус гэрэлтүүлэг дээр ч цэвэр ялгана.
 */
export function adaptiveSauvolaThreshold(gray, width, height) {
  const bgLum = estimateBackgroundLuminance(gray, width, height);
  const otsuT = computeOtsuThreshold(gray, width, height);
  const darkOnLight = bgLum >= otsuT;

  // Хэрэв цайвар дээр бараан бичиг биш бол саарлыг урвуу болгоно (цагаан дээр хар тексттэй ижил болгоно)
  const normGray = new Float32Array(width * height);
  for (let i = 0; i < normGray.length; i++) {
    normGray[i] = darkOnLight ? gray[i] : 255 - gray[i];
  }

  const effectiveOtsu = darkOnLight ? otsuT : 255 - otsuT;
  const effectiveBg = darkOnLight ? bgLum : 255 - bgLum;

  // Интеграл зураг (s ба s^2)
  const iw = width + 1;
  const ih = height + 1;
  const integ = new Float64Array(iw * ih);
  const integSq = new Float64Array(iw * ih);

  for (let y = 1; y <= height; y++) {
    const srcRow = (y - 1) * width;
    const row = y * iw;
    const prevRow = (y - 1) * iw;
    let rowSum = 0;
    let rowSqSum = 0;
    for (let x = 1; x <= width; x++) {
      const v = normGray[srcRow + x - 1];
      rowSum += v;
      rowSqSum += v * v;
      integ[row + x] = integ[prevRow + x] + rowSum;
      integSq[row + x] = integSq[prevRow + x] + rowSqSum;
    }
  }

  const halfWin = Math.max(8, Math.min(20, Math.round(Math.min(width, height) * 0.035)));
  const k = 0.24;
  const R = 128;
  const binary = new Uint8Array(width * height);

  // Цэвэр цагаан/цэлмэг хэсэгт хуурамч цэг гарахаас сэргийлэх суурь ялгаа
  const minBgDelta = Math.max(18, (effectiveBg - effectiveOtsu) * 0.28);

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - halfWin);
    const y1 = Math.min(height - 1, y + halfWin);
    const row = y * width;

    for (let x = 0; x < width; x++) {
      const v = normGray[row + x];
      if (effectiveBg - v < minBgDelta) {
        binary[row + x] = 0;
        continue;
      }

      const x0 = Math.max(0, x - halfWin);
      const y0i = y0 * iw;
      const y1i = (y1 + 1) * iw;
      const x1 = Math.min(width - 1, x + halfWin);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1);

      const sum =
        integ[y1i + x1 + 1] -
        integ[y0i + x1 + 1] -
        integ[y1i + x0] +
        integ[y0i + x0];
      const sqSum =
        integSq[y1i + x1 + 1] -
        integSq[y0i + x1 + 1] -
        integSq[y1i + x0] +
        integSq[y0i + x0];

      const mean = sum / count;
      const variance = Math.max(0, sqSum / count - mean * mean);
      const std = Math.sqrt(variance);
      const sauvolaT = mean * (1 + k * (std / R - 1));
      const finalT = Math.max(sauvolaT, effectiveOtsu * 0.85);

      binary[row + x] = v < finalT ? 1 : 0;
    }
  }

  return { binary, normGray, width, height };
}

/**
 * Хөнгөн шүүлтүүр: 1px тусгаарлагдсан чимээг цэвэрлэж, >=2x2 цэгийг (н, г, ш) хадгална
 */
export function denoiseBinaryLight(binary, width, height) {
  const out = new Uint8Array(binary);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      if (binary[row + x] === 0) continue;
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          neighbors += binary[(y + dy) * width + (x + dx)];
        }
      }
      if (neighbors === 0) {
        out[row + x] = 0;
      }
    }
  }
  return out;
}

/**
 * Налууг автоматаар тэгшлэх (-6°..+6° хүрээнд X-тэнхлэгийн проекцийн дисперсээр)
 */
export function autoDeskew(binary, normGray, width, height) {
  const step = Math.max(1, Math.floor(Math.max(width, height) / 360));
  const points = [];
  for (let y = 0; y < height; y += step) {
    const row = y * width;
    for (let x = 0; x < width; x += step) {
      if (binary[row + x]) {
        points.push([x - width / 2, y - height / 2]);
      }
    }
  }

  if (points.length < 40) {
    return { binary, normGray, angleDeg: 0 };
  }

  const scoreAngle = (deg) => {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const bins = new Int32Array(width + 40);
    const offset = Math.floor(width / 2) + 20;

    for (let i = 0; i < points.length; i++) {
      const rx = Math.round(points[i][0] * cos - points[i][1] * sin) + offset;
      if (rx >= 0 && rx < bins.length) bins[rx]++;
    }

    let sumSq = 0;
    for (let i = 0; i < bins.length; i++) {
      sumSq += bins[i] * bins[i];
    }
    return sumSq;
  };

  let bestAngle = 0;
  let bestScore = scoreAngle(0);

  for (let deg = -6; deg <= 6; deg += 0.5) {
    const sc = scoreAngle(deg);
    if (sc > bestScore) {
      bestScore = sc;
      bestAngle = deg;
    }
  }

  // Нарийвчилсан хайлт
  for (let deg = bestAngle - 0.5; deg <= bestAngle + 0.5; deg += 0.25) {
    const sc = scoreAngle(deg);
    if (sc > bestScore) {
      bestScore = sc;
      bestAngle = deg;
    }
  }

  if (Math.abs(bestAngle) < 0.45) {
    return { binary, normGray, angleDeg: 0 };
  }

  const rad = (bestAngle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = width / 2;
  const cy = height / 2;

  const rotBinary = new Uint8Array(width * height);
  const rotGray = new Float32Array(width * height);
  rotGray.fill(255);

  for (let y = 0; y < height; y++) {
    const dy = y - cy;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const sx = Math.round(dx * cos + dy * sin + cx);
      const sy = Math.round(-dx * sin + dy * cos + cy);
      if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
        const sIdx = sy * width + sx;
        rotBinary[row + x] = binary[sIdx];
        rotGray[row + x] = normGray[sIdx];
      }
    }
  }

  return {
    binary: rotBinary,
    normGray: rotGray,
    angleDeg: Number(bestAngle.toFixed(2)),
  };
}

/**
 * 1-р шат бүхэлд нь: Зурагнаас Цэвэрлэсэн ба Тэгшилсэн хоёрчилсон + саарал матриц гаргах
 */
export function preprocessImageForOcr(source) {
  const canvas = document.createElement('canvas');
  const maxDim = 1280;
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
  const grayInfo = toColorAwareGrayscale(imageData);
  const sharpness = checkImageSharpness(grayInfo);

  if (!sharpness.ok) {
    return { ok: false, sharpness };
  }

  const { binary: rawBin, normGray, width, height } = adaptiveSauvolaThreshold(
    grayInfo.gray,
    grayInfo.width,
    grayInfo.height
  );
  const cleanBin = denoiseBinaryLight(rawBin, width, height);
  const deskewed = autoDeskew(cleanBin, normGray, width, height);

  return {
    ok: true,
    sharpness,
    width,
    height,
    binary: deskewed.binary,
    normGray: deskewed.normGray,
    deskewAngle: deskewed.angleDeg,
  };
}
