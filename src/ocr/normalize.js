/**
 * 3-р шат: Чиглэл ба контраст жигдрүүлэлт (Orientation Normalization)
 * Босоо монгол бичгийн багана бүрийг цагийн зүүний эсрэг 90° (-90°) эргүүлж,
 * цэг ба жижиг зураасыг алдахгүй 64px өндөртэй цэвэр хэвтээ CRNN оролт болгоно.
 */

const TARGET_HEIGHT = 64;

/**
 * Багана бүрийн дүрсийг 90° цагийн зүүний эсрэг эргүүлж:
 *  - previewDataUrl (UI-ийн шалгалтад)
 *  - tensorData: Float32Array [1, 1, 64, targetW] (ONNX CRNN оролтод)
 * буцаана.
 */
export function normalizeColumnOrientations(normGray, imgWidth, imgHeight, columns) {
  const normalizedColumns = [];

  for (const col of columns) {
    const pad = 6;
    const x0 = Math.max(0, col.x - pad);
    const y0 = Math.max(0, col.y - pad);
    const x1 = Math.min(imgWidth - 1, col.x + col.w - 1 + pad);
    const y1 = Math.min(imgHeight - 1, col.y + col.h - 1 + pad);

    const cropW = x1 - x0 + 1;
    const cropH = y1 - y0 + 1;

    // 90° цагийн зүүний эсрэг эргүүлэхэд: шинэ өргөн = cropH, шинэ өндөр = cropW
    const rotW = cropH;
    const rotH = cropW;

    const canvas = document.createElement('canvas');
    canvas.width = rotW;
    canvas.height = rotH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const outImg = ctx.createImageData(rotW, rotH);

    // Бэхний яг нягт хүрээ (цэгүүдийг багтаана) болон min/max тод байдлыг олно
    let inkMinX = rotW;
    let inkMaxX = -1;
    let inkMinY = rotH;
    let inkMaxY = -1;
    let minLum = 255;

    for (let sy = 0; sy < cropH; sy++) {
      const srcRow = (y0 + sy) * imgWidth;
      for (let sx = 0; sx < cropW; sx++) {
        const lum = Math.max(0, Math.min(255, Math.round(normGray[srcRow + x0 + sx])));
        const nx = sy;
        const ny = cropW - 1 - sx;
        const dIdx = (ny * rotW + nx) * 4;
        outImg.data[dIdx] = lum;
        outImg.data[dIdx + 1] = lum;
        outImg.data[dIdx + 2] = lum;
        outImg.data[dIdx + 3] = 255;

        if (lum < 228) {
          if (nx < inkMinX) inkMinX = nx;
          if (nx > inkMaxX) inkMaxX = nx;
          if (ny < inkMinY) inkMinY = ny;
          if (ny > inkMaxY) inkMaxY = ny;
          if (lum < minLum) minLum = lum;
        }
      }
    }
    ctx.putImageData(outImg, 0, 0);
    const previewDataUrl = canvas.toDataURL('image/png');

    if (inkMaxX < inkMinX || inkMaxY < inkMinY) {
      inkMinX = 0;
      inkMaxX = rotW - 1;
      inkMinY = 0;
      inkMaxY = rotH - 1;
      minLum = 0;
    }

    const inkW = inkMaxX - inkMinX + 1;
    const inkH = inkMaxY - inkMinY + 1;

    // 20%-ийн жигд цагаан зай (синтетик өгөгдөлтэй яг ижил пропорцтой, цэгийг ирмэгт наахгүй)
    const padX = Math.max(6, Math.round(inkH * 0.2));
    const padY = Math.max(4, Math.round(inkH * 0.2));

    const paddedW = inkW + padX * 2;
    const paddedH = inkH + padY * 2;

    const scaledW = Math.max(48, Math.round((paddedW / Math.max(1, paddedH)) * TARGET_HEIGHT));
    const targetW = Math.min(1536, Math.ceil(scaledW / 4) * 4);

    const tCanvas = document.createElement('canvas');
    tCanvas.width = targetW;
    tCanvas.height = TARGET_HEIGHT;
    const tCtx = tCanvas.getContext('2d', { willReadFrequently: true });
    tCtx.fillStyle = '#FFFFFF';
    tCtx.fillRect(0, 0, targetW, TARGET_HEIGHT);

    const drawYPad = Math.round((padY / paddedH) * TARGET_HEIGHT);
    const drawXPad = Math.round((padX / paddedW) * Math.min(targetW, scaledW));
    const drawInkW = Math.max(8, Math.min(targetW, scaledW) - drawXPad * 2);
    const drawInkH = Math.max(8, TARGET_HEIGHT - drawYPad * 2);

    tCtx.imageSmoothingEnabled = true;
    tCtx.imageSmoothingQuality = 'high';
    tCtx.drawImage(canvas, inkMinX, inkMinY, inkW, inkH, drawXPad, drawYPad, drawInkW, drawInkH);

    // Дэвсгэрийг цэвэр цагаан (255), бэхийг тод хар (~15) болгон контраст жигдрүүлэлт хийнэ
    const tData = tCtx.getImageData(0, 0, targetW, TARGET_HEIGHT).data;
    const tensorData = new Float32Array(TARGET_HEIGHT * targetW);
    const low = Math.min(minLum + 10, 120);
    const span = Math.max(40, 240 - low);
    for (let i = 0; i < tensorData.length; i++) {
      const raw = tData[i * 4];
      const stretched = raw >= 240 ? 255 : Math.max(0, Math.min(255, ((raw - low) / span) * 255));
      tensorData[i] = (stretched / 127.5) - 1.0;
    }

    normalizedColumns.push({
      columnIndex: col.columnIndex,
      box: { x: col.x, y: col.y, w: col.w, h: col.h },
      previewDataUrl,
      tensorData,
      tensorShape: [1, 1, TARGET_HEIGHT, targetW],
      words: col.words,
    });
  }

  return normalizedColumns;
}
