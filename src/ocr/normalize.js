/**
 * 3-р шат: Чиглэл жигдрүүлэлт (Orientation Normalization)
 * Босоо монгол бичгийн багана бүрийг цагийн зүүний эсрэг 90° (-90°) эргүүлж
 * зүүнээс баруун уншигдах хэвтээ CRNN/TrOCR оролтын мөр болгоно.
 */

const TARGET_HEIGHT = 32;

/**
 * Багана бүрийн дүрсийг 90° цагийн зүүний эсрэг эргүүлж:
 *  - previewDataUrl (UI-ийн шалгалтад)
 *  - tensorData: Float32Array [1, 1, 32, targetW] (ONNX CRNN оролтод)
 * буцаана.
 */
export function normalizeColumnOrientations(normGray, imgWidth, imgHeight, columns) {
  const normalizedColumns = [];

  for (const col of columns) {
    const pad = 4;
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

    for (let sy = 0; sy < cropH; sy++) {
      const srcRow = (y0 + sy) * imgWidth;
      for (let sx = 0; sx < cropW; sx++) {
        const lum = Math.max(0, Math.min(255, Math.round(normGray[srcRow + x0 + sx])));
        // 90° CCW эргүүлэлт: nx = sy, ny = cropW - 1 - sx
        const nx = sy;
        const ny = cropW - 1 - sx;
        const dIdx = (ny * rotW + nx) * 4;
        outImg.data[dIdx] = lum;
        outImg.data[dIdx + 1] = lum;
        outImg.data[dIdx + 2] = lum;
        outImg.data[dIdx + 3] = 255;
      }
    }
    ctx.putImageData(outImg, 0, 0);
    const previewDataUrl = canvas.toDataURL('image/png');

    // CRNN тензор бэлтгэх: өндөр = 32, өргөн 4-д хуваагддаг тоо хүртэл тэгшлэнэ
    const scaledW = Math.max(32, Math.round((rotW / Math.max(1, rotH)) * TARGET_HEIGHT));
    const targetW = Math.min(1024, Math.ceil(scaledW / 4) * 4);

    const tCanvas = document.createElement('canvas');
    tCanvas.width = targetW;
    tCanvas.height = TARGET_HEIGHT;
    const tCtx = tCanvas.getContext('2d', { willReadFrequently: true });
    tCtx.fillStyle = '#FFFFFF';
    tCtx.fillRect(0, 0, targetW, TARGET_HEIGHT);
    tCtx.drawImage(canvas, 0, 0, Math.min(targetW, scaledW), TARGET_HEIGHT);

    const tData = tCtx.getImageData(0, 0, targetW, TARGET_HEIGHT).data;
    const tensorData = new Float32Array(TARGET_HEIGHT * targetW);
    for (let i = 0; i < tensorData.length; i++) {
      // [-1, 1] муж руу нормчилно (0 = саарал, 1 = цагаан, -1 = хар бэх)
      tensorData[i] = (tData[i * 4] / 127.5) - 1.0;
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
