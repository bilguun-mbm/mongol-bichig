/**
 * 3-р шат: Чиглэл ба контраст жигдрүүлэлт (Orientation Normalization)
 * Босоо монгол бичгийн багана бүрийг цагийн зүүний эсрэг 90° (-90°) эргүүлж,
 * хөрш баганын бэх давхцуулахгүйгээр tugstugi/image2bichig CRNN-ийн яг 32px [0.0, 1.0] оролт болгоно.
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

  for (let cIdx = 0; cIdx < columns.length; cIdx++) {
    const col = columns[cIdx];
    const leftLimit =
      cIdx > 0 ? Math.floor((columns[cIdx - 1].x + columns[cIdx - 1].w + col.x) / 2) : 0;
    const rightLimit =
      cIdx + 1 < columns.length
        ? Math.ceil((col.x + col.w + columns[cIdx + 1].x) / 2) - 1
        : imgWidth - 1;

    const x0 = Math.max(leftLimit, col.x - 1);
    const x1 = Math.min(rightLimit, col.x + col.w);
    const y0 = Math.max(0, col.y - 3);
    const y1 = Math.min(imgHeight - 1, col.y + col.h + 2);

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

    // tugstugi/image2bichig/ocr.py-тэй яг ижил 32px өндөр, нэмэлт хоосон зайгүй [0.0, 1.0] масштаблалт
    const targetW = Math.min(
      1536,
      Math.max(32, Math.round(rotW * (TARGET_HEIGHT / Math.max(1, rotH))))
    );

    const tCanvas = document.createElement('canvas');
    tCanvas.width = targetW;
    tCanvas.height = TARGET_HEIGHT;
    const tCtx = tCanvas.getContext('2d', { willReadFrequently: true });
    tCtx.fillStyle = '#FFFFFF';
    tCtx.fillRect(0, 0, targetW, TARGET_HEIGHT);
    tCtx.imageSmoothingEnabled = true;
    tCtx.imageSmoothingQuality = 'high';
    tCtx.drawImage(canvas, 0, 0, rotW, rotH, 0, 0, targetW, TARGET_HEIGHT);

    const tData = tCtx.getImageData(0, 0, targetW, TARGET_HEIGHT).data;
    const tensorData = new Float32Array(TARGET_HEIGHT * targetW);
    for (let i = 0; i < tensorData.length; i++) {
      tensorData[i] = tData[i * 4] / 255.0;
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
