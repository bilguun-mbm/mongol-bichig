/**
 * 3-р шат: Чиглэл, өнгө/контраст, зураасны зузаан ба биеийн өндөр жигдрүүлэлт (Orientation & Stroke Normalization)
 * - Босоо монгол бичгийн багана бүрийг 90° цагийн зүүний эсрэг эргүүлнэ
 * - Цэнхэр, ногоон, бүдэг, хар бүх өнгийг жигд хар-цагаан контраст руу татна
 * - Хэт зузаан хэвлэмэл (нарийсгах хувилбар) ба хэт нарийн бичмэл (тодруулах + сүүл хязгаарлах хувилбар)
 *   бэлтгэж CRNN олон дамжлагат санал хураалтад өгнө.
 */

const TARGET_HEIGHT = 32;

function renderTensorFromRotatedGray(rotGray, rotW, rotH, options = {}) {
  const { gamma = 1.0, padY = 0, morph = 'none' } = options;
  let working = rotGray;

  // Хэт зузаан хэвлэмэл -> 1px нарийсгах (dilation of white / erosion of dark ink)
  // Хэт нарийн бичмэл -> 1px зөөлөн тодруулах (soft erosion of white / dilation of dark ink)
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
          // 4 хөршийн хамгийн цайврыг 65% хольж зузаан зураасыг нарийсган гэдэс (O) онгойлгоно
          const maxN = Math.max(c, l, r, u, d);
          out[row + x] = c * 0.35 + maxN * 0.65;
        } else {
          // 4 хөршийн хамгийн барааныг 50% хольж нарийн бичмэл зураасыг тодруулна
          const minN = Math.min(c, l, r, u, d);
          out[row + x] = c * 0.5 + minN * 0.5;
        }
      }
    }
    working = out;
  }

  const canvas = document.createElement('canvas');
  canvas.width = rotW;
  canvas.height = rotH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(rotW, rotH);
  for (let i = 0; i < working.length; i++) {
    let v = working[i] / 255;
    if (gamma !== 1.0) v = Math.pow(Math.max(0, Math.min(1, v)), gamma);
    const lum = Math.max(0, Math.min(255, Math.round(v * 255)));
    const p = i * 4;
    img.data[p] = lum;
    img.data[p + 1] = lum;
    img.data[p + 2] = lum;
    img.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const innerH = Math.max(18, TARGET_HEIGHT - padY * 2);
  const targetW = Math.min(
    1536,
    Math.max(32, Math.round(rotW * (innerH / Math.max(1, rotH))))
  );

  const tCanvas = document.createElement('canvas');
  tCanvas.width = targetW;
  tCanvas.height = TARGET_HEIGHT;
  const tCtx = tCanvas.getContext('2d', { willReadFrequently: true });
  tCtx.fillStyle = '#FFFFFF';
  tCtx.fillRect(0, 0, targetW, TARGET_HEIGHT);
  tCtx.imageSmoothingEnabled = true;
  tCtx.imageSmoothingQuality = 'high';
  tCtx.drawImage(canvas, 0, 0, rotW, rotH, 0, padY, targetW, innerH);

  const tData = tCtx.getImageData(0, 0, targetW, TARGET_HEIGHT).data;
  const tensorData = new Float32Array(TARGET_HEIGHT * targetW);
  for (let i = 0; i < tensorData.length; i++) {
    tensorData[i] = tData[i * 4] / 255.0;
  }

  return {
    canvas,
    tensorData,
    tensorShape: [1, 1, TARGET_HEIGHT, targetW],
  };
}

function buildRotatedCrop(normGray, imgWidth, x0, x1, y0, y1) {
  const cropW = x1 - x0 + 1;
  const cropH = y1 - y0 + 1;

  // Багана бүрийн контрастыг цэвэр цагаан(255) - тод хар(8) болгож сунгана (цэнхэр/ногоон/бүдэг бичиг ижил болно)
  const samples = [];
  for (let sy = 0; sy < cropH; sy += 2) {
    const srcRow = (y0 + sy) * imgWidth;
    for (let sx = 0; sx < cropW; sx++) {
      samples.push(normGray[srcRow + x0 + sx]);
    }
  }
  samples.sort((a, b) => a - b);
  const p05 = samples.length > 0 ? samples[Math.floor(samples.length * 0.03)] : 20;
  const p90 = samples.length > 0 ? samples[Math.floor(samples.length * 0.88)] : 245;
  const span = Math.max(24, p90 - p05);

  // 90° цагийн зүүний эсрэг эргүүлэхэд: шинэ өргөн = cropH, шинэ өндөр = cropW
  const rotW = cropH;
  const rotH = cropW;
  const rotGray = new Float32Array(rotW * rotH);

  for (let sy = 0; sy < cropH; sy++) {
    const srcRow = (y0 + sy) * imgWidth;
    for (let sx = 0; sx < cropW; sx++) {
      const raw = normGray[srcRow + x0 + sx];
      const stretched = ((raw - p05) / span) * 247 + 8;
      const lum = Math.max(0, Math.min(255, stretched));
      const nx = sy;
      const ny = cropW - 1 - sx;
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
 *  - tensorData + altTensors (Олон дамжлагат CRNN танилтад)
 *  - strokeProfile ('thick' | 'thin' | 'normal')
 * буцаана.
 */
export function normalizeColumnOrientations(
  normGray,
  imgWidth,
  imgHeight,
  columns,
  verticalBinary = null
) {
  const normalizedColumns = [];

  for (let cIdx = 0; cIdx < columns.length; cIdx++) {
    const col = columns[cIdx];
    const x0 = Math.max(0, col.x);
    const x1 = Math.min(imgWidth - 1, col.x + col.w - 1);
    const y0 = Math.max(0, col.y - 2);
    const y1 = Math.min(imgHeight - 1, col.y + col.h + 1);
    const cropW = x1 - x0 + 1;
    const cropH = y1 - y0 + 1;

    // 1. Зураасны зузааныг хэмжих
    const medianStrokePx = measureColumnStrokeWidth(normGray, imgWidth, x0, x1, y0, y1);
    const scaledStroke = Number((medianStrokePx * (TARGET_HEIGHT / Math.max(1, cropW))).toFixed(2));
    const strokeProfile =
      scaledStroke > 2.65 ? 'thick' : scaledStroke < 1.45 ? 'thin' : 'normal';

    // 2. Бичмэл урт сүүл хэт өргөсгөсөн эсэхийг шалгах (94%-ийн үндсэн их биеийн өргөн)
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

    let coreX0 = x0;
    let coreX1 = x1;
    let hasSweepingTail = false;
    if (totalInk > 20) {
      let acc = 0;
      let q03 = 0;
      let q97 = cropW - 1;
      for (let sx = 0; sx < cropW; sx++) {
        acc += xInk[sx];
        if (acc <= totalInk * 0.03) q03 = sx;
        if (acc <= totalInk * 0.97) q97 = sx;
      }
      const coreW = q97 - q03 + 1;
      if (coreW >= 10 && cropW > coreW * 1.42) {
        hasSweepingTail = true;
        coreX0 = Math.max(x0, x0 + q03 - 3);
        coreX1 = Math.min(x1, x0 + q97 + 3);
      }
    }

    const fullRot = buildRotatedCrop(normGray, imgWidth, x0, x1, y0, y1);
    const coreRot = hasSweepingTail
      ? buildRotatedCrop(normGray, imgWidth, coreX0, coreX1, y0, y1)
      : fullRot;

    // Үндсэн тензор ба нэмэлт (олон дамжлагат) хувилбарууд
    let primary;
    const altTensors = [];

    if (strokeProfile === 'thick') {
      primary = renderTensorFromRotatedGray(fullRot.rotGray, fullRot.rotW, fullRot.rotH, {
        gamma: 1.0,
        padY: 1,
        morph: 'none',
      });
      const thinned = renderTensorFromRotatedGray(fullRot.rotGray, fullRot.rotW, fullRot.rotH, {
        gamma: 0.9,
        padY: 2,
        morph: 'thin',
      });
      const padded = renderTensorFromRotatedGray(fullRot.rotGray, fullRot.rotW, fullRot.rotH, {
        gamma: 0.95,
        padY: 3,
        morph: 'none',
      });
      altTensors.push(
        { label: 'thin', tensorData: thinned.tensorData, tensorShape: thinned.tensorShape },
        { label: 'padded', tensorData: padded.tensorData, tensorShape: padded.tensorShape }
      );
    } else if (strokeProfile === 'thin' || hasSweepingTail) {
      primary = renderTensorFromRotatedGray(coreRot.rotGray, coreRot.rotW, coreRot.rotH, {
        gamma: 1.35,
        padY: 0,
        morph: 'none',
      });
      const thickened = renderTensorFromRotatedGray(coreRot.rotGray, coreRot.rotW, coreRot.rotH, {
        gamma: 1.75,
        padY: 1,
        morph: 'thicken',
      });
      altTensors.push({
        label: 'thicken',
        tensorData: thickened.tensorData,
        tensorShape: thickened.tensorShape,
      });
      if (hasSweepingTail) {
        const fullPass = renderTensorFromRotatedGray(fullRot.rotGray, fullRot.rotW, fullRot.rotH, {
          gamma: 1.45,
          padY: 0,
          morph: 'none',
        });
        altTensors.push({
          label: 'full_width',
          tensorData: fullPass.tensorData,
          tensorShape: fullPass.tensorShape,
        });
      }
    } else {
      primary = renderTensorFromRotatedGray(fullRot.rotGray, fullRot.rotW, fullRot.rotH, {
        gamma: 1.0,
        padY: 0,
        morph: 'none',
      });
      const padded = renderTensorFromRotatedGray(fullRot.rotGray, fullRot.rotW, fullRot.rotH, {
        gamma: 1.15,
        padY: 2,
        morph: 'none',
      });
      altTensors.push({
        label: 'padded',
        tensorData: padded.tensorData,
        tensorShape: padded.tensorShape,
      });
    }

    const previewDataUrl = primary.canvas.toDataURL('image/png');

    normalizedColumns.push({
      columnIndex: col.columnIndex,
      box: { x: col.x, y: col.y, w: col.w, h: col.h },
      previewDataUrl,
      tensorData: primary.tensorData,
      tensorShape: primary.tensorShape,
      altTensors,
      strokeProfile,
      scaledStroke,
      words: col.words,
    });
  }

  return normalizedColumns;
}
