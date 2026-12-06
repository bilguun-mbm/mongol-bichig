/**
 * 3-р шат: Чиглэл, өнгө/контраст, зураасны зузаан ба биеийн өндөр жигдрүүлэлт (Orientation & Stroke Normalization)
 * - Босоо багана бүрийг 90° цагийн зүүний эсрэг эргүүлнэ (хөтөч ба Node.js аль алинд ажиллана)
 * - Цэвэр хар-цагаан зургийн жинхэнэ саарлыг эвдэлгүйгээр зөвхөн бүдэг/өнгөт бичгийн контрастыг тэгшилнэ
 * - Баганын эхлэл/төгсгөлд 4px цагаан зах (padColY=4) нэмж эхний/сүүлийн үсэг тасрахаас хамгаална
 * - Хуудасны дундаж баганын өргөн (medianColW)-тэй харьцуулж:
 *   • Өргөн сүүлтэй бичмэл багана -> core_trim (q04..q96) нэмэлт хувилбар
 *   • Нарийн багана -> padded (padColX=2, padY=1) нэмэлт хувилбар
 *   • Зузаан тод хэвлэмэл -> thin хувилбар; нарийн/бүдэг бичмэл -> darken (gamma=1.35) хувилбар
 */

const TARGET_HEIGHT = 32;

function resizeBilinearGray(src, sw, sh, dw, dh) {
  const dst = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const sy = ((y + 0.5) * sh) / dh - 0.5;
    const y0 = Math.max(0, Math.min(sh - 1, Math.floor(sy)));
    const y1 = Math.max(0, Math.min(sh - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, sy - y0));
    const r0 = y0 * sw;
    const r1 = y1 * sw;
    const dRow = y * dw;
    for (let x = 0; x < dw; x++) {
      const sx = ((x + 0.5) * sw) / dw - 0.5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(sx)));
      const x1 = Math.max(0, Math.min(sw - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, sx - x0));
      dst[dRow + x] =
        (src[r0 + x0] * (1 - fx) + src[r0 + x1] * fx) * (1 - fy) +
        (src[r1 + x0] * (1 - fx) + src[r1 + x1] * fx) * fy;
    }
  }
  return dst;
}

export function renderTensorFromRotatedGray(rotGray, rotW, rotH, options = {}) {
  const { gamma = 1.0, padY = 0, morph = 'none', makePreview = false } = options;
  let working = rotGray;

  if (morph === 'thin' || morph === 'thicken') {
    const out = new Float32Array(rotW * rotH);
    for (let y = 0; y < rotH; y++) {
      const row = y * rotW;
      for (let x = 0; x < rotW; x++) {
        const c = rotGray[row + x];
        const l = rotGray[row + Math.max(0, x - 1)];
        const r = rotGray[row + Math.min(rotW - 1, x + 1)];
        const u = rotGray[Math.max(0, y - 1) * rotW + x];
        const d = rotGray[Math.min(rotH - 1, y + 1) * rotW + x];
        if (morph === 'thin') {
          const maxN = Math.max(c, l, r, u, d);
          out[row + x] = c * 0.4 + maxN * 0.6;
        } else {
          const minN = Math.min(c, l, r, u, d);
          out[row + x] = c * 0.55 + minN * 0.45;
        }
      }
    }
    working = out;
  }

  let processed = working;
  if (gamma !== 1.0) {
    processed = new Float32Array(working.length);
    for (let i = 0; i < working.length; i++) {
      const v = Math.max(0, Math.min(1, working[i] / 255));
      processed[i] = Math.pow(v, gamma) * 255;
    }
  }

  const innerH = Math.max(18, TARGET_HEIGHT - padY * 2);
  const targetW = Math.min(
    1536,
    Math.max(32, Math.round(rotW * (innerH / Math.max(1, rotH))))
  );

  // Хөтөч болон Node.js дээр 100% ижил үр дүн өгөх цэвэр билинейр масштаблалт
  const resized = resizeBilinearGray(processed, rotW, rotH, targetW, innerH);
  const tensorData = new Float32Array(TARGET_HEIGHT * targetW);
  tensorData.fill(1.0);
  for (let y = 0; y < innerH; y++) {
    const srcRow = y * targetW;
    const dstRow = (y + padY) * targetW;
    for (let x = 0; x < targetW; x++) {
      tensorData[dstRow + x] = Math.max(0, Math.min(1, resized[srcRow + x] / 255.0));
    }
  }

  let previewDataUrl = '';
  if (makePreview && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = rotW;
    canvas.height = rotH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.createImageData(rotW, rotH);
    for (let i = 0; i < processed.length; i++) {
      const lum = Math.max(0, Math.min(255, Math.round(processed[i])));
      const p = i * 4;
      img.data[p] = lum;
      img.data[p + 1] = lum;
      img.data[p + 2] = lum;
      img.data[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    previewDataUrl = canvas.toDataURL('image/png');
  }

  return {
    previewDataUrl,
    tensorData,
    tensorShape: [1, 1, TARGET_HEIGHT, targetW],
  };
}

function buildRotatedCrop(
  normGray,
  imgWidth,
  x0,
  x1,
  y0,
  y1,
  { padColX = 0, padColY = 4, col = null } = {}
) {
  const cropW = x1 - x0 + 1;
  const cropH = y1 - y0 + 1;

  // Зөвхөн бүдэг/өнгөт зурагт контраст сунгана; цэвэр хар-цагаан зургийг тэр чигээр нь (0..255) хадгална
  const samples = [];
  for (let sy = 0; sy < cropH; sy += 2) {
    const srcRow = (y0 + sy) * imgWidth;
    for (let sx = 0; sx < cropW; sx++) {
      samples.push(normGray[srcRow + x0 + sx]);
    }
  }
  samples.sort((a, b) => a - b);
  const p02 = samples.length > 0 ? samples[Math.floor(samples.length * 0.02)] : 0;
  const p88 = samples.length > 0 ? samples[Math.floor(samples.length * 0.88)] : 255;
  const needsStretch = p02 > 45 || p88 < 225;
  const span = Math.max(24, p88 - p02);

  // Хөрш баганын тасарсан сүүлийг цагаан болгох маск бэлдэх (cleanMask дотор 0 байвал хөрш сүүл эсэхийг шалгана)
  const cleanMask = col?.cleanMask || null;
  const maskOrig = col?.maskOrigin || null;

  // 90° цагийн зүүний эсрэг эргүүлэхэд: шинэ өргөн = cropH + 2*padColY, шинэ өндөр = cropW + 2*padColX
  const rotW = cropH + padColY * 2;
  const rotH = cropW + padColX * 2;
  const rotGray = new Float32Array(rotW * rotH);
  rotGray.fill(255);

  for (let sy = 0; sy < cropH; sy++) {
    const py = y0 + sy;
    const srcRow = py * imgWidth;
    for (let sx = 0; sx < cropW; sx++) {
      const px = x0 + sx;
      let lum = normGray[srcRow + px];

      // Хэрэв хөрш баганын тасарсан сүүл байвал (cleanMask=0 ба 1px дотор cleanMask=1 байхгүй бол) цагаан болгоно
      if (cleanMask && maskOrig && lum < 230) {
        const mx = px - maskOrig.x;
        const my = py - maskOrig.y;
        if (mx >= 0 && mx < maskOrig.w && my >= 0 && my < maskOrig.h) {
          let nearKept = cleanMask[my * maskOrig.w + mx] === 1;
          if (!nearKept) {
            outer: for (let dy = -1; dy <= 1; dy++) {
              const nmy = my + dy;
              if (nmy < 0 || nmy >= maskOrig.h) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const nmx = mx + dx;
                if (nmx < 0 || nmx >= maskOrig.w) continue;
                if (cleanMask[nmy * maskOrig.w + nmx] === 1) {
                  nearKept = true;
                  break outer;
                }
              }
            }
          }
          if (!nearKept) lum = 255;
        }
      }

      if (needsStretch && lum < 255) {
        lum = Math.max(0, Math.min(255, ((lum - p02) / span) * 255));
      }

      const nx = sy + padColY;
      const ny = cropW - 1 - sx + padColX;
      rotGray[ny * rotW + nx] = lum;
    }
  }

  return { rotGray, rotW, rotH };
}

function measureColumnStrokeWidth(normGray, imgWidth, x0, x1, y0, y1) {
  const cropW = x1 - x0 + 1;
  const cropH = y1 - y0 + 1;
  const runs = [];
  for (let sy = 0; sy < cropH; sy += 2) {
    const srcRow = (y0 + sy) * imgWidth;
    let run = 0;
    for (let sx = 0; sx < cropW; sx++) {
      if (normGray[srcRow + x0 + sx] < 180) {
        run++;
      } else if (run > 0) {
        if (run <= cropW * 0.75) runs.push(run);
        run = 0;
      }
    }
    if (run > 0 && run <= cropW * 0.75) runs.push(run);
  }
  if (runs.length === 0) return 2.0;
  runs.sort((a, b) => a - b);
  return runs[Math.floor(runs.length * 0.5)];
}

/**
 * Багана бүрийн дүрсийг 90° цагийн зүүний эсрэг эргүүлж:
 *  - previewDataUrl (UI-ийн шалгалтад)
 *  - tensorData + altTensors (Олон дамжлагат CRNN + CTC Beam Search танилтад)
 *  - strokeProfile ('thick' | 'thin' | 'normal')
 */
export function normalizeColumnOrientations(
  normGray,
  imgWidth,
  imgHeight,
  columns,
  verticalBinary = null
) {
  const normalizedColumns = [];
  const sortedWidths = columns.map((c) => c.w).sort((a, b) => a - b);
  const medianColW =
    sortedWidths.length > 0
      ? sortedWidths[Math.floor(sortedWidths.length * 0.5)]
      : 32;

  for (let cIdx = 0; cIdx < columns.length; cIdx++) {
    const col = columns[cIdx];
    const x0 = Math.max(0, col.x);
    const x1 = Math.min(imgWidth - 1, col.x + col.w - 1);
    const y0 = Math.max(0, col.y - 1);
    const y1 = Math.min(imgHeight - 1, col.y + col.h);
    const cropW = x1 - x0 + 1;
    const cropH = y1 - y0 + 1;

    const medianStrokePx = measureColumnStrokeWidth(normGray, imgWidth, x0, x1, y0, y1);
    const scaledStroke = Number((medianStrokePx * (TARGET_HEIGHT / Math.max(1, cropW))).toFixed(2));
    const strokeProfile =
      scaledStroke > 2.2 ? 'thick' : scaledStroke < 1.45 ? 'thin' : 'normal';

    const fullRot = buildRotatedCrop(normGray, imgWidth, x0, x1, y0, y1, {
      padColX: 0,
      padColY: 4,
      col,
    });

    // Үндсэн тензор (цэвэр 90° саарал, padY=0)
    const primary = renderTensorFromRotatedGray(fullRot.rotGray, fullRot.rotW, fullRot.rotH, {
      gamma: 1.0,
      padY: 0,
      morph: 'none',
      makePreview: true,
    });

    const altTensors = [];

    // 1. Өргөн сүүлтэй бичмэл багана (col.w > medianColW * 1.18): q04..q96 үндсэн их биеийг тайрч масштаблана
    if (cropW > medianColW * 1.18 && cropW >= 34) {
      const xInk = new Int32Array(cropW);
      let totalInk = 0;
      for (let sy = 0; sy < cropH; sy++) {
        const srcRow = (y0 + sy) * imgWidth;
        for (let sx = 0; sx < cropW; sx++) {
          const isInk = verticalBinary
            ? verticalBinary[srcRow + x0 + sx] === 1
            : normGray[srcRow + x0 + sx] < 185;
          if (isInk) {
            xInk[sx]++;
            totalInk++;
          }
        }
      }
      if (totalInk > 20) {
        let acc = 0;
        let q04 = 0;
        let q96 = cropW - 1;
        for (let sx = 0; sx < cropW; sx++) {
          acc += xInk[sx];
          if (acc <= totalInk * 0.04) q04 = sx;
          if (acc <= totalInk * 0.96) q96 = sx;
        }
        const coreW = q96 - q04 + 1;
        if (coreW >= 14 && cropW - coreW >= 6) {
          const coreRot = buildRotatedCrop(
            normGray,
            imgWidth,
            Math.max(x0, x0 + q04 - 2),
            Math.min(x1, x0 + q96 + 2),
            y0,
            y1,
            { padColX: 0, padColY: 4, col }
          );
          const coreT = renderTensorFromRotatedGray(coreRot.rotGray, coreRot.rotW, coreRot.rotH, {
            gamma: 1.0,
            padY: 0,
            morph: 'none',
          });
          altTensors.push({
            label: 'core_trim',
            tensorData: coreT.tensorData,
            tensorShape: coreT.tensorShape,
          });
        }
      }
    }

    // 2. Нарийн багана (col.w <= medianColW * 0.98, ж: гарчиг эсвэл богино багана): бага зэрэг зах нэмнэ
    if (cropW <= medianColW * 0.98 || columns.length <= 2) {
      const padRot = buildRotatedCrop(normGray, imgWidth, x0, x1, y0, y1, {
        padColX: 2,
        padColY: 5,
        col,
      });
      const padT = renderTensorFromRotatedGray(padRot.rotGray, padRot.rotW, padRot.rotH, {
        gamma: 1.0,
        padY: 1,
        morph: 'none',
      });
      altTensors.push({
        label: 'padded',
        tensorData: padT.tensorData,
        tensorShape: padT.tensorShape,
      });
    }

    // 3. Зузаан хэвлэмэл -> зөөлөн нарийсгах, Нарийн бичмэл -> зөөлөн тодруулах
    if (strokeProfile === 'thick') {
      const thinT = renderTensorFromRotatedGray(fullRot.rotGray, fullRot.rotW, fullRot.rotH, {
        gamma: 0.95,
        padY: 1,
        morph: 'thin',
      });
      altTensors.push({
        label: 'thin',
        tensorData: thinT.tensorData,
        tensorShape: thinT.tensorShape,
      });
    } else if (strokeProfile === 'thin') {
      const darkT = renderTensorFromRotatedGray(fullRot.rotGray, fullRot.rotW, fullRot.rotH, {
        gamma: 1.35,
        padY: 0,
        morph: 'none',
      });
      altTensors.push({
        label: 'darken',
        tensorData: darkT.tensorData,
        tensorShape: darkT.tensorShape,
      });
    }

    normalizedColumns.push({
      columnIndex: col.columnIndex,
      box: { x: col.x, y: col.y, w: col.w, h: col.h },
      previewDataUrl: primary.previewDataUrl,
      tensorData: primary.tensorData,
      tensorShape: primary.tensorShape,
      altTensors,
      rotGray: fullRot.rotGray,
      rotW: fullRot.rotW,
      rotH: fullRot.rotH,
      medianColW,
      strokeProfile,
      scaledStroke,
      words: col.words,
    });
  }

  return normalizedColumns;
}
