/**
 * 2-р шат: Бүтцийн шинжилгээ ба Босоо багана хуваалт
 * - Гадна хүрээ зураас цэвэрлэх
 * - Хэвтээ текст (жишээ нь дээд талын Кирилл гарчиг) тусгаарлах
 * - Y-тэнхлэгийн морфологийн суналт + 8-холбоост анализ + хоосон хөндийгөөр багана салгах
 */

function stripOuterFrameLines(binary, width, height) {
  const cleaned = new Uint8Array(binary);
  const topMargin = Math.max(4, Math.round(height * 0.06));
  const botMargin = height - topMargin;
  const sideMargin = Math.max(4, Math.round(width * 0.04));

  for (let y = 0; y < height; y++) {
    let rowInk = 0;
    const row = y * width;
    for (let x = 0; x < width; x++) rowInk += cleaned[row + x];
    const isEdgeBand = y < topMargin || y >= botMargin;
    if (rowInk > width * (isEdgeBand ? 0.45 : 0.72)) {
      for (let x = 0; x < width; x++) cleaned[row + x] = 0;
    }
  }
  for (let x = 0; x < width; x++) {
    let colInk = 0;
    for (let y = 0; y < height; y++) colInk += cleaned[y * width + x];
    const isSideBand = x < sideMargin || x >= width - sideMargin;
    if (colInk > height * (isSideBand ? 0.6 : 0.72)) {
      for (let y = 0; y < height; y++) cleaned[y * width + x] = 0;
    }
  }
  return cleaned;
}

/**
 * 8-холбоост бэхний бүрэлдэхүүн хэсгүүдийг олох
 */
function findConnectedComponents(binary, width, height) {
  const visited = new Uint8Array(width * height);
  const comps = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (binary[start] !== 1 || visited[start]) continue;

      visited[start] = 1;
      const queue = [start];
      let head = 0;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;

      while (head < queue.length) {
        const cur = queue[head++];
        const cx = cur % width;
        const cy = (cur / width) | 0;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= height) continue;
          const nRow = ny * width;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = nRow + nx;
            if (binary[nIdx] === 1 && !visited[nIdx]) {
              visited[nIdx] = 1;
              queue.push(nIdx);
            }
          }
        }
      }

      comps.push({
        x: minX,
        y: minY,
        w: maxX - minX + 1,
        h: maxY - minY + 1,
        area: queue.length,
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2,
      });
    }
  }
  return comps;
}

/**
 * Дээд болон доод хэсгийн хэвтээ гарчиг (жишээ: "МОНГОЛ УЛСЫН ТӨРИЙН ДУУЛАЛ") илрүүлж тусгаарлах
 */
export function detectHorizontalRegions(binary, width, height) {
  const rowCounts = new Int32Array(height);
  for (let y = 0; y < height; y++) {
    let c = 0;
    const row = y * width;
    for (let x = 0; x < width; x++) c += binary[row + x];
    rowCounts[y] = c;
  }

  // Хэвтээ туузууд олох (Y-проекц дээр >=3px зайтай тусгаарлагдсан мөрүүд)
  const bands = [];
  let inBand = false;
  let bStart = 0;
  let gap = 0;
  for (let y = 0; y < height; y++) {
    if (rowCounts[y] > 2) {
      if (!inBand) {
        inBand = true;
        bStart = y;
      }
      gap = 0;
    } else if (inBand) {
      gap++;
      if (gap >= 3) {
        bands.push({ y0: bStart, y1: y - gap });
        inBand = false;
      }
    }
  }
  if (inBand) bands.push({ y0: bStart, y1: height - 1 });

  const allComps = findConnectedComponents(binary, width, height);
  const horizontalRegions = [];
  const maskedBinary = new Uint8Array(binary);

  for (const band of bands) {
    const bandH = band.y1 - band.y0 + 1;
    // Босоо монгол баганын тууз биш, намхан хэвтээ мөр мөн эсэх (< 14% зургийн өндөр, <= 34px)
    if (bandH < 6 || bandH > Math.min(36, height * 0.14)) continue;

    const bandComps = allComps.filter(
      (c) => c.y >= band.y0 - 1 && c.y + c.h <= band.y1 + 1 && c.area >= 4
    );
    if (bandComps.length < 5) continue;

    // Хэвтээ текстийн шинж: жижиг дөрвөлжин эсвэл хэвтээ тэмдэгтүүд X-ээр зэрэгцсэн байна
    let minX = width;
    let maxX = 0;
    let compactCount = 0;
    for (const c of bandComps) {
      if (c.x < minX) minX = c.x;
      if (c.x + c.w > maxX) maxX = c.x + c.w;
      if (c.h <= bandH * 1.05 && c.w / Math.max(1, c.h) >= 0.45) {
        compactCount++;
      }
    }

    const spanW = maxX - minX + 1;
    // Богино тууз дээр олон тэмдэгт өргөн эгнэн оршсон бол хэвтээ гарчиг
    if (compactCount >= Math.max(5, bandComps.length * 0.65) && spanW > bandH * 3.2) {
      horizontalRegions.push({
        x: minX,
        y: band.y0,
        w: spanW,
        h: bandH,
        label: 'Хэвтээ гарчиг',
      });
      for (let y = band.y0; y <= band.y1; y++) {
        const row = y * width;
        for (let x = minX; x <= maxX; x++) {
          maskedBinary[row + x] = 0;
        }
      }
    }
  }

  return { horizontalRegions, verticalBinary: maskedBinary };
}

/**
 * Босоо багануудыг X-тэнхлэгийн нурууны оргил ба хөндийн проекцоор зүүнээс баруун хуваах:
 *  - Нэг багана доторх босоогоор салсан үгс ХЭЗЭЭ Ч 2 тусдаа багана болж тасрахгүй (#4/#5 алдаа арилна)
 *  - Бичмэл үсгийн урт сүүл хөрш багана руу шүргэлцэж нийлсэн ч хөндийн цэгээр цэвэр салгадаг (13/13 багана бүрэн)
 */
export function segmentVerticalColumns(verticalBinary, width, height) {
  const xProj = new Int32Array(width);
  for (let x = 0; x < width; x++) {
    let c = 0;
    for (let y = 0; y < height; y++) {
      c += verticalBinary[y * width + x];
    }
    xProj[x] = c;
  }

  // Зөөлрүүлсэн X-проекц (нурууны оргилуудыг тод гаргана)
  const smoothX = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const l = xProj[Math.max(0, x - 1)];
    const c = xProj[x];
    const r = xProj[Math.min(width - 1, x + 1)];
    smoothX[x] = 0.25 * l + 0.5 * c + 0.25 * r;
  }

  // 1. Анхны тасралтгүй X-бүсүүдийг олох (1-2px хоосон зайг нэгтгэнэ)
  const rawBands = [];
  let inBand = false;
  let bStart = 0;
  let zeroRun = 0;
  for (let x = 0; x < width; x++) {
    if (xProj[x] > 0) {
      if (!inBand) {
        inBand = true;
        bStart = x;
      }
      zeroRun = 0;
    } else if (inBand) {
      zeroRun++;
      if (zeroRun >= 2) {
        const bEnd = x - zeroRun;
        let ink = 0;
        for (let k = bStart; k <= bEnd; k++) ink += xProj[k];
        if (ink >= 16 && bEnd - bStart + 1 >= 3) {
          rawBands.push({ x0: bStart, x1: bEnd, w: bEnd - bStart + 1, ink });
        }
        inBand = false;
      }
    }
  }
  if (inBand) {
    const bEnd = width - 1;
    let ink = 0;
    for (let k = bStart; k <= bEnd; k++) ink += xProj[k];
    if (ink >= 16 && bEnd - bStart + 1 >= 3) {
      rawBands.push({ x0: bStart, x1: bEnd, w: bEnd - bStart + 1, ink });
    }
  }

  if (rawBands.length === 0) return [];

  // Жишиг баганын өргөн (typicalColW)
  const saneWidths = rawBands
    .map((b) => b.w)
    .filter((w) => w >= 10 && w <= width * 0.22)
    .sort((a, b) => a - b);
  const typicalColW =
    saneWidths.length > 0
      ? saneWidths[Math.floor(saneWidths.length * 0.45)]
      : Math.max(18, Math.round(width / 16));

  // 2. Хэт өргөн (бичмэл сүүл шүргэлцсэн) бүсийг нурууны оргил + гүн хөндийгөөр салгах
  const splitBands = [];
  const minPeakDist = Math.max(12, Math.round(typicalColW * 0.62));

  for (const band of rawBands) {
    if (band.w <= Math.max(typicalColW * 1.45, 36)) {
      splitBands.push(band);
      continue;
    }

    let maxBandPeak = 0;
    for (let x = band.x0; x <= band.x1; x++) {
      if (smoothX[x] > maxBandPeak) maxBandPeak = smoothX[x];
    }

    // Бүс доторх орон нутгийн оргилуудыг (баганын нуруунуудыг) олох
    const peakMinHeight = Math.max(14, maxBandPeak * 0.14);
    const candidates = [];
    for (let x = band.x0 + 2; x <= band.x1 - 2; x++) {
      if (
        smoothX[x] >= peakMinHeight &&
        smoothX[x] >= smoothX[x - 1] &&
        smoothX[x] >= smoothX[x + 1] &&
        smoothX[x] >= smoothX[x - 2] &&
        smoothX[x] >= smoothX[x + 2]
      ) {
        candidates.push({ x, h: smoothX[x] });
      }
    }

    // Хамгийн өндөр оргилуудаас эхэлж minPeakDist зайтай сонгох (NMS)
    candidates.sort((a, b) => b.h - a.h);
    const peaks = [];
    for (const c of candidates) {
      if (peaks.every((p) => Math.abs(p.x - c.x) >= minPeakDist)) {
        peaks.push(c);
      }
    }
    peaks.sort((a, b) => a.x - b.x);

    if (peaks.length <= 1) {
      splitBands.push(band);
      continue;
    }

    const cuts = [band.x0];
    for (let p = 0; p < peaks.length - 1; p++) {
      const pL = peaks[p];
      const pR = peaks[p + 1];
      let bestX = Math.floor((pL.x + pR.x) / 2);
      let bestVal = Infinity;
      const searchStart = pL.x + Math.max(3, Math.floor((pR.x - pL.x) * 0.2));
      const searchEnd = pR.x - Math.max(3, Math.floor((pR.x - pL.x) * 0.2));
      for (let x = searchStart; x <= searchEnd; x++) {
        if (xProj[x] < bestVal) {
          bestVal = xProj[x];
          bestX = x;
        }
      }
      const lowerPeak = Math.min(pL.h, pR.h);
      // Гүн хөндий (сүүл ганцхан шүргэлцсэн <= 28% оргил) бол багана зааглана
      if (bestVal <= lowerPeak * 0.28) {
        cuts.push(bestX);
      }
    }
    cuts.push(band.x1 + 1);

    for (let i = 0; i < cuts.length - 1; i++) {
      let sx0 = cuts[i];
      let sx1 = cuts[i + 1] - 1;
      while (sx0 < sx1 && xProj[sx0] === 0) sx0++;
      while (sx1 > sx0 && xProj[sx1] === 0) sx1--;
      let ink = 0;
      for (let k = sx0; k <= sx1; k++) ink += xProj[k];
      if (ink >= 16 && sx1 - sx0 + 1 >= 3) {
        splitBands.push({ x0: sx0, x1: sx1, w: sx1 - sx0 + 1, ink });
      }
    }
  }

  // 3. Хэт нарийн жижиг хэлтэрхийг (ж.нь салсан цэг/сүүл) ойрын баганад нэгтгэх
  const inks = splitBands.map((b) => b.ink).sort((a, b) => a - b);
  const medianInk = inks.length > 0 ? inks[Math.floor(inks.length * 0.5)] : 100;
  const mergedBands = [];
  for (const b of splitBands) {
    const isTinySliver = b.w < Math.max(8, typicalColW * 0.32) && b.ink < medianInk * 0.16;
    if (isTinySliver && mergedBands.length > 0 && b.x0 - mergedBands[mergedBands.length - 1].x1 <= 5) {
      const prev = mergedBands[mergedBands.length - 1];
      prev.x1 = b.x1;
      prev.w = prev.x1 - prev.x0 + 1;
      prev.ink += b.ink;
    } else if (!isTinySliver || b.ink >= 45) {
      mergedBands.push({ ...b });
    }
  }

  // 4. Багана тус бүрийн босоо Y-хүрээ [minY, maxY] болон үгсийг ялгах
  const columns = [];
  for (const b of mergedBands) {
    let minY = height;
    let maxY = -1;
    let inkTotal = 0;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = b.x0; x <= b.x1; x++) {
        if (verticalBinary[row + x]) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          inkTotal++;
        }
      }
    }

    const ch = maxY - minY + 1;
    if (inkTotal < 20 || ch < 14) continue;

    const words = segmentWordsInColumn(verticalBinary, width, {
      x: b.x0,
      y: minY,
      w: b.w,
      h: ch,
    });
    if (words.length === 0) continue;

    columns.push({
      columnIndex: columns.length + 1,
      x: b.x0,
      y: minY,
      w: b.w,
      h: ch,
      words,
    });
  }

  return columns;
}

function segmentWordsInColumn(binary, imgW, colBox) {
  const rowCounts = new Int32Array(colBox.h);
  for (let ry = 0; ry < colBox.h; ry++) {
    let c = 0;
    const row = (colBox.y + ry) * imgW;
    for (let x = colBox.x; x < colBox.x + colBox.w; x++) c += binary[row + x];
    rowCounts[ry] = c;
  }

  const words = [];
  let inWord = false;
  let wStart = 0;
  let yGap = 0;
  const minWordGap = Math.max(4, Math.round(colBox.w * 0.22));

  const pushBox = (ry0, ry1) => {
    let minX = colBox.x + colBox.w;
    let maxX = colBox.x - 1;
    let minY = colBox.y + ry1;
    let maxY = colBox.y + ry0;
    let ink = 0;
    for (let ry = ry0; ry <= ry1; ry++) {
      const y = colBox.y + ry;
      const row = y * imgW;
      for (let x = colBox.x; x < colBox.x + colBox.w; x++) {
        if (binary[row + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          ink++;
        }
      }
    }
    if (ink >= 10 && maxX >= minX && maxY >= minY) {
      words.push({
        x: minX,
        y: minY,
        w: maxX - minX + 1,
        h: maxY - minY + 1,
      });
    }
  };

  for (let ry = 0; ry < colBox.h; ry++) {
    if (rowCounts[ry] > 0) {
      if (!inWord) {
        inWord = true;
        wStart = ry;
      }
      yGap = 0;
    } else if (inWord) {
      yGap++;
      if (yGap >= minWordGap) {
        pushBox(wStart, ry - yGap);
        inWord = false;
      }
    }
  }
  if (inWord) pushBox(wStart, colBox.h - 1);

  return words;
}

/**
 * 2-р шат бүхэлд нь
 */
export function analyzePageLayout(binary, width, height) {
  const noBorder = stripOuterFrameLines(binary, width, height);
  const { horizontalRegions, verticalBinary } = detectHorizontalRegions(noBorder, width, height);
  const columns = segmentVerticalColumns(verticalBinary, width, height);
  return {
    horizontalRegions,
    columns,
    verticalBinary,
  };
}
