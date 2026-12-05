/**
 * 2-р шат: Бүтцийн шинжилгээ ба Босоо багана хуваалт
 * - Гадна хүрээ зураас цэвэрлэх
 * - Хэвтээ текст (жишээ нь дээд талын Кирилл гарчиг) тусгаарлах
 * - Y-тэнхлэгийн морфологийн суналт + 8-холбоост анализ + хоосон хөндийгөөр багана салгах
 */

function stripOuterFrameLines(binary, width, height) {
  const cleaned = new Uint8Array(binary);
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
 * Босоо багануудыг Y-тэнхлэгийн суналт + X-проекцийн хөндийгөөр зүүнээс баруун хуваах
 */
export function segmentVerticalColumns(verticalBinary, width, height) {
  // 1. Y-тэнхлэгийн дагуу морфологийн суналт (нэг баганын үгсийг босоогоор холбоно, хэвтээ баганыг нийлүүлэхгүй)
  const dilateHalfY = Math.max(6, Math.min(18, Math.round(height * 0.028)));
  const dilated = new Uint8Array(width * height);

  for (let x = 0; x < width; x++) {
    let activeRun = 0;
    for (let y = 0; y < height; y++) {
      if (verticalBinary[y * width + x]) activeRun = dilateHalfY * 2 + 1;
      if (activeRun > 0) {
        const ty = Math.max(0, y - dilateHalfY);
        dilated[ty * width + x] = 1;
        activeRun--;
      }
    }
  }

  // 2. Сунгасан дээрээс анхны том баганын хүрээг олох
  const rawBlobs = findConnectedComponents(dilated, width, height).filter(
    (c) => c.h >= Math.max(18, height * 0.05) && c.w >= 4
  );

  // Баганын медиан өргөнийг олно
  const widths = rawBlobs.map((b) => b.w).sort((a, b) => a - b);
  const medianW = widths.length > 0 ? widths[Math.floor(widths.length * 0.45)] : 28;

  // Хэт өргөн (уран бичлэгийн сүүл шүргэлцэж нийлсэн) баганыг X-проекцийн доод цэгээр салгана
  const splitBoxes = [];
  for (const blob of rawBlobs) {
    if (blob.w <= Math.max(medianW * 1.85, 42)) {
      splitBoxes.push(blob);
      continue;
    }

    const colProj = new Int32Array(blob.w);
    for (let lx = 0; lx < blob.w; lx++) {
      let c = 0;
      const x = blob.x + lx;
      for (let y = blob.y; y < blob.y + blob.h; y++) {
        c += verticalBinary[y * width + x];
      }
      colProj[lx] = c;
    }

    // Доод хөндийгүүд (valleys) хайх
    const splitXs = [0];
    const minStep = Math.max(12, Math.round(medianW * 0.72));
    let lastSplit = 0;

    for (let lx = minStep; lx < blob.w - minStep; lx++) {
      if (lx - lastSplit < minStep) continue;
      const v = colProj[lx];
      const leftAvg = (colProj[lx - 2] + colProj[lx - 1]) * 0.5;
      const rightAvg = (colProj[lx + 1] + colProj[lx + 2]) * 0.5;
      if (v <= 2 || (v <= 4 && v < leftAvg * 0.4 && v < rightAvg * 0.4)) {
        // Хамгийн бага утгатай хөндий рүү шилжинэ
        let bestLx = lx;
        for (let k = lx; k < Math.min(blob.w - 4, lx + 6); k++) {
          if (colProj[k] < colProj[bestLx]) bestLx = k;
        }
        splitXs.push(bestLx);
        lastSplit = bestLx;
        lx = bestLx + minStep - 1;
      }
    }
    splitXs.push(blob.w);

    for (let i = 0; i < splitXs.length - 1; i++) {
      const sx0 = blob.x + splitXs[i];
      const sx1 = blob.x + splitXs[i + 1] - 1;
      if (sx1 - sx0 + 1 >= 4) {
        splitBoxes.push({ x: sx0, y: blob.y, w: sx1 - sx0 + 1, h: blob.h });
      }
    }
  }

  // Зүүнээс баруун эрэмбэлнэ
  splitBoxes.sort((a, b) => a.x - b.x);

  // 3. Жинхэнэ бэхний хүрээг (сүүл таслахгүйгээр) сэргээж, багана тус бүрийн үгсийг ялгана
  const origComps = findConnectedComponents(verticalBinary, width, height);
  const columns = [];

  for (let i = 0; i < splitBoxes.length; i++) {
    const sb = splitBoxes[i];
    const centerLimitLeft = i > 0 ? (splitBoxes[i - 1].x + splitBoxes[i - 1].w + sb.x) / 2 : 0;
    const centerLimitRight =
      i + 1 < splitBoxes.length ? (sb.x + sb.w + splitBoxes[i + 1].x) / 2 : width;

    const assigned = origComps.filter(
      (c) =>
        c.cx >= centerLimitLeft &&
        c.cx <= centerLimitRight &&
        c.y + c.h >= sb.y - 6 &&
        c.y <= sb.y + sb.h + 6
    );
    if (assigned.length === 0) continue;

    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let inkTotal = 0;
    for (const c of assigned) {
      if (c.x < minX) minX = c.x;
      if (c.x + c.w > maxX) maxX = c.x + c.w;
      if (c.y < minY) minY = c.y;
      if (c.y + c.h > maxY) maxY = c.y + c.h;
      inkTotal += c.area;
    }

    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;
    if (inkTotal < 18 || ch < 12) continue;

    // Багана доторх үгсийг Y-проекцоор дээрээс доош хуваах
    const words = segmentWordsInColumn(verticalBinary, width, { x: minX, y: minY, w: cw, h: ch });
    if (words.length === 0) continue;

    columns.push({
      columnIndex: columns.length + 1,
      x: minX,
      y: minY,
      w: cw,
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
