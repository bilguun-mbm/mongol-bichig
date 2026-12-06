/**
 * 2-р шат: Бүтцийн шинжилгээ ба Босоо багана хуваалт
 * - Гадна хүрээ зураас ба богино өнгөт ирмэгийн зураас цэвэрлэх (binary болон normGray дээр)
 * - Хэвтээ текст (жишээ нь дээд талын Кирилл гарчиг) тусгаарлах
 * - Босоо нурууны автокорреляци (Vertical-Spine Autocorrelation) ашиглан шүргэлцсэн бичмэл багануудыг цэвэр салгах
 * - Хөрш баганын тасарсан сүүлийг багана бүрээс цэвэрлэх
 */

function stripOuterFrameLines(binary, width, height) {
  const cleaned = new Uint8Array(binary);
  const removedMask = new Uint8Array(width * height);
  const topMargin = Math.max(6, Math.round(height * 0.055));
  const botMargin = height - topMargin;
  const sideMargin = Math.max(4, Math.round(width * 0.04));

  for (let y = 0; y < height; y++) {
    let rowInk = 0;
    const row = y * width;
    for (let x = 0; x < width; x++) rowInk += cleaned[row + x];
    const isEdgeBand = y < topMargin || y >= botMargin;
    if (rowInk > width * (isEdgeBand ? 0.42 : 0.72)) {
      for (let x = 0; x < width; x++) {
        if (cleaned[row + x]) removedMask[row + x] = 1;
        cleaned[row + x] = 0;
      }
    }
  }
  for (let x = 0; x < width; x++) {
    let colInk = 0;
    for (let y = 0; y < height; y++) colInk += cleaned[y * width + x];
    const isSideBand = x < sideMargin || x >= width - sideMargin;
    if (colInk > height * (isSideBand ? 0.58 : 0.72)) {
      for (let y = 0; y < height; y++) {
        if (cleaned[y * width + x]) removedMask[y * width + x] = 1;
        cleaned[y * width + x] = 0;
      }
    }
  }

  // Дээд болон доод 5.5% ирмэг доторх богино хэвтээ гоёлын зураасыг (ж: ногоон/улбар шар доогуур зураас) цэвэрлэнэ
  const edgeComps = findConnectedComponentsInBands(cleaned, width, height, topMargin, botMargin);
  for (const c of edgeComps) {
    if (c.h <= 10 && c.w >= 20 && c.w / Math.max(1, c.h) >= 5.5) {
      for (let y = c.y; y < c.y + c.h; y++) {
        const row = y * width;
        for (let x = c.x; x < c.x + c.w; x++) {
          cleaned[row + x] = 0;
          removedMask[row + x] = 1;
        }
      }
    }
  }

  return { cleaned, removedMask };
}

function findConnectedComponentsInBands(binary, width, height, topMargin, botMargin) {
  const visited = new Uint8Array(width * height);
  const comps = [];
  const checkY = (y) => y < topMargin || y >= botMargin;

  for (let y = 0; y < height; y++) {
    if (!checkY(y)) continue;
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
          if (ny < 0 || ny >= height || !checkY(ny)) continue;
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
      comps.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, area: queue.length });
    }
  }
  return comps;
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
    if (bandH < 6 || bandH > Math.min(36, height * 0.14)) continue;

    const bandComps = allComps.filter(
      (c) => c.y >= band.y0 - 1 && c.y + c.h <= band.y1 + 1 && c.area >= 4
    );
    if (bandComps.length < 5) continue;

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
    if (compactCount >= Math.max(5, bandComps.length * 0.65) && spanW > bandH * 3.2) {
      horizontalRegions.push({
        x: minX,
        y: band.y0,
        w: spanW,
        h: bandH,
        label: 'Хэвтээ гарчиг',
      });
      for (let y = Math.max(0, band.y0 - 2); y <= Math.min(height - 1, band.y1 + 2); y++) {
        const row = y * width;
        for (let x = Math.max(0, minX - 2); x <= Math.min(width - 1, maxX + 2); x++) {
          maskedBinary[row + x] = 0;
        }
      }
    }
  }

  return { horizontalRegions, verticalBinary: maskedBinary };
}

/**
 * Нэг баганын доторх хөрш баганын тасарсан сүүлийг (зөвхөн x0/x1 захад хүрч нуруу руу орохгүй хэсгийг) цэвэрлэх маск
 */
function buildColumnCleanMask(verticalBinary, width, height, x0, x1, minY, maxY, spineX, pitch) {
  const cw = x1 - x0 + 1;
  const ch = maxY - minY + 1;
  const mask = new Uint8Array(cw * ch);
  for (let ry = 0; ry < ch; ry++) {
    const srcRow = (minY + ry) * width;
    const dstRow = ry * cw;
    for (let rx = 0; rx < cw; rx++) {
      mask[dstRow + rx] = verticalBinary[srcRow + x0 + rx];
    }
  }

  const localSpine = Math.max(0, Math.min(cw - 1, spineX - x0));
  const coreRadius = Math.max(6, Math.round(pitch * 0.36));
  const coreL = Math.max(0, localSpine - coreRadius);
  const coreR = Math.min(cw - 1, localSpine + coreRadius);

  const visited = new Uint8Array(cw * ch);
  for (let ry = 0; ry < ch; ry++) {
    for (let rx = 0; rx < cw; rx++) {
      const start = ry * cw + rx;
      if (mask[start] !== 1 || visited[start]) continue;
      visited[start] = 1;
      const q = [start];
      let head = 0;
      let cMinX = rx;
      let cMaxX = rx;
      while (head < q.length) {
        const cur = q[head++];
        const cx = cur % cw;
        const cy = (cur / cw) | 0;
        if (cx < cMinX) cMinX = cx;
        if (cx > cMaxX) cMaxX = cx;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= ch) continue;
          const nRow = ny * cw;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= cw) continue;
            const nIdx = nRow + nx;
            if (mask[nIdx] === 1 && !visited[nIdx]) {
              visited[nIdx] = 1;
              q.push(nIdx);
            }
          }
        }
      }
      // Хөрш баганын тасарсан сүүл: яг зүүн эсвэл баруун таслалтын ирмэгт хүрч, баганын үндсэн нурууны бүсэд ОГТ орохгүй
      const touchesEdge = cMinX === 0 || cMaxX === cw - 1;
      const entersCore = cMaxX >= coreL && cMinX <= coreR;
      if (touchesEdge && !entersCore && q.length >= 6) {
        for (let i = 0; i < q.length; i++) mask[q[i]] = 0;
      }
    }
  }
  return mask;
}

/**
 * Босоо багануудыг нурууны автокорреляци (Vertical-Spine Autocorrelation) ба хөндийн проекцоор хуваах:
 * - Бичмэл үсгийн хэвтээ сүүлнүүд нурууны проекцод (босоо урт >= 3px) орохгүй тул шүргэлцсэн баганууд цэвэр сална
 * - 1–2 баганатай цөөн баганатай зурагт энгийн хоосон зайгаар таслах горим руу аюулгүй шилжинэ
 */
export function segmentVerticalColumns(verticalBinary, width, height) {
  const rawProj = new Int32Array(width);
  const spineProj = new Float32Array(width);

  for (let x = 0; x < width; x++) {
    let raw = 0;
    let run = 0;
    let sp = 0;
    for (let y = 0; y < height; y++) {
      if (verticalBinary[y * width + x]) {
        raw++;
        run++;
      } else {
        if (run >= 3) sp += run;
        run = 0;
      }
    }
    if (run >= 3) sp += run;
    rawProj[x] = raw;
    spineProj[x] = sp;
  }

  // Зөөлрүүлсэн нурууны проекц (Gaussian-like 5-tap)
  const sm = new Float32Array(width);
  let globalMax = 0;
  for (let x = 0; x < width; x++) {
    const v =
      0.1 * spineProj[Math.max(0, x - 2)] +
      0.22 * spineProj[Math.max(0, x - 1)] +
      0.36 * spineProj[x] +
      0.22 * spineProj[Math.min(width - 1, x + 1)] +
      0.1 * spineProj[Math.min(width - 1, x + 2)];
    sm[x] = v;
    if (v > globalMax) globalMax = v;
  }

  if (globalMax < 6) return { columns: [], pitch: 32 };

  // 1. Анхны тасралтгүй X-бүсүүд (цөөн 1–2 баганатай зурагт ашиглана)
  const rawBands = [];
  let inBand = false;
  let bStart = 0;
  let zeroRun = 0;
  for (let x = 0; x < width; x++) {
    if (rawProj[x] > 0) {
      if (!inBand) {
        inBand = true;
        bStart = x;
      }
      zeroRun = 0;
    } else if (inBand) {
      zeroRun++;
      if (zeroRun >= 3) {
        const bEnd = x - zeroRun;
        let ink = 0;
        for (let k = bStart; k <= bEnd; k++) ink += rawProj[k];
        if (ink >= 16 && bEnd - bStart + 1 >= 4) {
          rawBands.push({ x0: bStart, x1: bEnd, w: bEnd - bStart + 1, ink });
        }
        inBand = false;
      }
    }
  }
  if (inBand) {
    const bEnd = width - 1;
    let ink = 0;
    for (let k = bStart; k <= bEnd; k++) ink += rawProj[k];
    if (ink >= 16 && bEnd - bStart + 1 >= 4) {
      rawBands.push({ x0: bStart, x1: bEnd, w: bEnd - bStart + 1, ink });
    }
  }

  if (rawBands.length === 0) return { columns: [], pitch: 32 };

  // 2. Автокорреляцаар багана хоорондын жинхэнэ зай (pitch)-г олох
  const minLag = Math.max(14, Math.round(width * 0.03));
  const maxLag = Math.min(Math.round(width * 0.28), 115);
  const corrs = new Float32Array(maxLag + 1);
  let bestCorr = -1;
  let bestLag = Math.max(24, Math.round(width / Math.max(1, rawBands.length)));
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let x = 0; x < width - lag; x++) corr += sm[x] * sm[x + lag];
    corrs[lag] = corr;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  // 2x гармоник дээр гацахаас сэргийлж эхний хүчтэй локал оргилыг (>= 65% max) сонгоно
  let pitch = bestLag;
  for (let lag = minLag + 2; lag <= maxLag - 2; lag++) {
    if (
      corrs[lag] >= bestCorr * 0.65 &&
      corrs[lag] >= corrs[lag - 1] &&
      corrs[lag] >= corrs[lag + 1] &&
      corrs[lag] >= corrs[lag - 2] &&
      corrs[lag] >= corrs[lag + 2]
    ) {
      pitch = lag;
      break;
    }
  }

  // 3. Бүх хуудасны нурууны оргилуудыг NMS-ээр олох (сүүлийн 1 үгтэй богино баганыг алдахгүй 8% босго)
  const minPeakH = Math.max(8, globalMax * 0.08);
  const cands = [];
  for (let x = 2; x < width - 2; x++) {
    if (
      sm[x] >= minPeakH &&
      sm[x] >= sm[x - 1] &&
      sm[x] >= sm[x + 1] &&
      sm[x] >= sm[x - 2] &&
      sm[x] >= sm[x + 2]
    ) {
      cands.push({ x, h: sm[x] });
    }
  }
  cands.sort((a, b) => b.h - a.h);
  const nmsDist = Math.max(12, Math.round(pitch * 0.56));
  const peaks = [];
  for (const c of cands) {
    if (peaks.every((p) => Math.abs(p.x - c.x) >= nmsDist)) {
      peaks.push(c);
    }
  }
  peaks.sort((a, b) => a.x - b.x);

  // Баганын интервал [x0, x1, spineX] жагсаалт бүрдүүлэх
  const colSpans = [];
  if (peaks.length >= 3) {
    for (let i = 0; i < peaks.length; i++) {
      let x0 = i === 0 ? Math.max(0, peaks[i].x - Math.round(pitch * 0.58)) : 0;
      let x1 =
        i === peaks.length - 1
          ? Math.min(width - 1, peaks[i].x + Math.round(pitch * 0.58))
          : width - 1;

      if (i > 0) {
        const pL = peaks[i - 1].x;
        const pR = peaks[i].x;
        let bx = Math.floor((pL + pR) / 2);
        let bv = Infinity;
        const s0 = pL + Math.max(3, Math.floor((pR - pL) * 0.2));
        const s1 = pR - Math.max(3, Math.floor((pR - pL) * 0.2));
        for (let x = s0; x <= s1; x++) {
          const v = spineProj[x] * 2 + rawProj[x];
          if (v < bv) {
            bv = v;
            bx = x;
          }
        }
        x0 = bx;
      }
      if (i < peaks.length - 1) {
        const pL = peaks[i].x;
        const pR = peaks[i + 1].x;
        let bx = Math.floor((pL + pR) / 2);
        let bv = Infinity;
        const s0 = pL + Math.max(3, Math.floor((pR - pL) * 0.2));
        const s1 = pR - Math.max(3, Math.floor((pR - pL) * 0.2));
        for (let x = s0; x <= s1; x++) {
          const v = spineProj[x] * 2 + rawProj[x];
          if (v < bv) {
            bv = v;
            bx = x;
          }
        }
        x1 = bx - 1;
      }

      while (x0 < x1 && rawProj[x0] === 0) x0++;
      while (x1 > x0 && rawProj[x1] === 0) x1--;
      if (x1 - x0 + 1 >= 4) {
        colSpans.push({ x0, x1, spineX: peaks[i].x });
      }
    }
  } else {
    // 1–2 баганатай энгийн зураг
    for (const b of rawBands) {
      let bestX = Math.floor((b.x0 + b.x1) / 2);
      let bestV = -1;
      for (let x = b.x0; x <= b.x1; x++) {
        if (sm[x] > bestV) {
          bestV = sm[x];
          bestX = x;
        }
      }
      colSpans.push({ x0: b.x0, x1: b.x1, spineX: bestX });
    }
  }

  // 4. Багана бүрийн босоо хүрээ, хөрш сүүлний маск болон үгсийг ялгах
  const columns = [];
  for (const sp of colSpans) {
    let minY = height;
    let maxY = -1;
    let inkTotal = 0;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = sp.x0; x <= sp.x1; x++) {
        if (verticalBinary[row + x]) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          inkTotal++;
        }
      }
    }

    const ch = maxY - minY + 1;
    if (inkTotal < 20 || ch < 14) continue;

    // Хөрш баганын тасарсан сүүлийг цэвэрлээд баганын жинхэнэ X-хүрээг дахин нягтлана
    const cleanMask =
      colSpans.length >= 3
        ? buildColumnCleanMask(verticalBinary, width, height, sp.x0, sp.x1, minY, maxY, sp.spineX, pitch)
        : null;

    let effX0 = sp.x0;
    let effX1 = sp.x1;
    let effMinY = minY;
    let effMaxY = maxY;
    if (cleanMask) {
      const cw = sp.x1 - sp.x0 + 1;
      let lx0 = cw;
      let lx1 = -1;
      let ly0 = ch;
      let ly1 = -1;
      for (let ry = 0; ry < ch; ry++) {
        const r = ry * cw;
        for (let rx = 0; rx < cw; rx++) {
          if (cleanMask[r + rx]) {
            if (rx < lx0) lx0 = rx;
            if (rx > lx1) lx1 = rx;
            if (ry < ly0) ly0 = ry;
            if (ry > ly1) ly1 = ry;
          }
        }
      }
      if (lx1 >= lx0 && ly1 >= ly0) {
        effX0 = sp.x0 + lx0;
        effX1 = sp.x0 + lx1;
        effMinY = minY + ly0;
        effMaxY = minY + ly1;
      }
    }

    const effW = effX1 - effX0 + 1;
    const effH = effMaxY - effMinY + 1;
    if (effW < 4 || effH < 14) continue;

    const words = segmentWordsInColumn(verticalBinary, width, {
      x: effX0,
      y: effMinY,
      w: effW,
      h: effH,
    });
    if (words.length === 0) continue;

    columns.push({
      columnIndex: columns.length + 1,
      x: effX0,
      y: effMinY,
      w: effW,
      h: effH,
      spineX: sp.spineX,
      pitch,
      cleanMask,
      maskOrigin: { x: sp.x0, y: minY, w: sp.x1 - sp.x0 + 1, h: ch },
      words,
    });
  }

  return { columns, pitch };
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
 * 2-р шат бүхэлд нь: Хүрээ зураас ба хэвтээ гарчгийг binary болон normGray дээр аль алинд нь цэвэрлэнэ
 */
export function analyzePageLayout(binary, width, height, normGray = null) {
  const { cleaned: noBorder, removedMask } = stripOuterFrameLines(binary, width, height);
  const { horizontalRegions, verticalBinary } = detectHorizontalRegions(noBorder, width, height);

  let cleanedNormGray = normGray;
  if (normGray) {
    cleanedNormGray = new Float32Array(normGray);
    // Хүрээний зураас болон түүний 1px анти-алиас хүрээг цагаан (255) болгоно
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        if (removedMask[row + x]) {
          cleanedNormGray[row + x] = 255;
          if (x > 0) cleanedNormGray[row + x - 1] = Math.max(cleanedNormGray[row + x - 1], 245);
          if (x < width - 1) cleanedNormGray[row + x + 1] = Math.max(cleanedNormGray[row + x + 1], 245);
          if (y > 0) cleanedNormGray[(y - 1) * width + x] = Math.max(cleanedNormGray[(y - 1) * width + x], 245);
          if (y < height - 1) cleanedNormGray[(y + 1) * width + x] = Math.max(cleanedNormGray[(y + 1) * width + x], 245);
        }
      }
    }
    // Илрүүлсэн хэвтээ гарчгийн хэсгийг normGray дээр мөн цагаан болгоно
    for (const hr of horizontalRegions) {
      const y0 = Math.max(0, hr.y - 3);
      const y1 = Math.min(height - 1, hr.y + hr.h + 3);
      const x0 = Math.max(0, hr.x - 3);
      const x1 = Math.min(width - 1, hr.x + hr.w + 3);
      for (let y = y0; y <= y1; y++) {
        const row = y * width;
        for (let x = x0; x <= x1; x++) {
          cleanedNormGray[row + x] = 255;
        }
      }
    }
  }

  const { columns, pitch } = segmentVerticalColumns(verticalBinary, width, height);
  return {
    horizontalRegions,
    columns,
    pitch,
    verticalBinary,
    cleanedNormGray,
  };
}
