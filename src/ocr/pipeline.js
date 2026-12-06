import { preprocessImageForOcr, BLUR_ERROR_MESSAGE } from './preprocess.js';
import { analyzePageLayout } from './layout.js';
import { normalizeColumnOrientations } from './normalize.js';
import {
  OCR_FONT_PROFILES,
  loadOnnxModelFromFile,
  runFallbackColumnRecognizer,
  runOnnxColumnsInference,
  tryLoadDefaultOnnxModel,
} from './onnxEngine.js';
import { cleanOcrWithLinguisticAi, postprocessMongolianText } from './postprocess.js';
import { scoreOcrColumnCandidate } from './ocrVerifier.js';
import { translateText } from '../engine/morphology.js';

export {
  BLUR_ERROR_MESSAGE,
  OCR_FONT_PROFILES,
  loadOnnxModelFromFile,
  tryLoadDefaultOnnxModel,
};

/**
 * 5 шатлалт бүрэн дотоод OCR урсгал (Cloud AI API-гүй):
 *  1. Pre-processing (өнгөт бичиг хадгалсан саарал, Sauvola адаптив босго, шүүлтүүр, deskew)
 *  2. Layout Analysis (хэвтээ гарчиг салгаж, босоо багануудыг зүүнээс баруун хуваах)
 *  3. Orientation Normalization (багана бүрийг 90° цагийн зүүний эсрэг эргүүлэх)
 *  4. Local Recognition (ONNX Runtime Web CRNN эсвэл дотоод бүтцийн хөдөлгүүр)
 *  5. Post-processing (U+1800..U+18AF Юникод жигдрүүлэлт ба эгшиг зохицлын засал)
 */
export async function runMongolianOcrPipeline(source, options = {}) {
  const { onnxModel = null } = options;

  // 1-р шат
  const prep = preprocessImageForOcr(source);
  if (!prep.ok) {
    return {
      ok: false,
      errorType: 'blurry',
      isBlurry: true,
      sharpnessScore: prep.sharpness.sharpnessScore,
      message: BLUR_ERROR_MESSAGE,
    };
  }

  // 2-р шат (хүрээ зураас ба хэвтээ гарчгийг binary болон normGray дээр аль алинд нь цэвэрлэнэ)
  const layout = analyzePageLayout(prep.binary, prep.width, prep.height, prep.normGray);
  if (layout.columns.length === 0) {
    return {
      ok: false,
      errorType: 'no_columns',
      isBlurry: false,
      sharpnessScore: prep.sharpness.sharpnessScore,
      message: 'Босоо монгол бичгийн багана илэрсэнгүй. Тод бичигтэй зураг оруулна уу.',
    };
  }

  // 3-р шат: Багана бүрийг 90° цагийн зүүний эсрэг эргүүлж зузаан/нарийн/бичмэл хувилбар бэлдэх
  const normalizedColumns = normalizeColumnOrientations(
    layout.cleanedNormGray || prep.normGray,
    prep.width,
    prep.height,
    layout.columns,
    layout.verticalBinary
  );

  // 4-р шат: Локал танилт (ONNX CRNN олон дамжлагат санал хураалт эсвэл бүтцийн хөдөлгүүр)
  let rawRecog;
  let matchedWords = [];
  if (onnxModel?.session) {
    rawRecog = await runOnnxColumnsInference(onnxModel, normalizedColumns, scoreOcrColumnCandidate);
    // Мөн үг бүрийн бүтцийг давхар харуулахын тулд бүтцийн мэдээллийг бэлдэнэ
    const fb = runFallbackColumnRecognizer(layout.verticalBinary, prep.width, layout.columns);
    matchedWords = fb.matchedWords;
  } else {
    rawRecog = runFallbackColumnRecognizer(layout.verticalBinary, prep.width, layout.columns);
    matchedWords = rawRecog.matchedWords;
  }

  // 5-р шат: Юникод, үргэлжилсэн өгүүлбэр, 2-р шатны галиг арилгалт ба АВТОМАТ AI хэл зүйн цэвэрлэгч
  const post = postprocessMongolianText(rawRecog.traditionalText, {
    continuous: true,
    confidence: rawRecog.confidence,
    wordStrokes: matchedWords,
    columnDetails: rawRecog.columnDetails || [],
  });

  if (post.legibility && !post.legibility.supported) {
    return {
      ok: false,
      errorType: 'unsupported',
      isBlurry: false,
      sharpnessScore: prep.sharpness.sharpnessScore,
      message: post.legibility.unsupportedMessage,
    };
  }

  // Автомат AI цэвэрлэгч (хэрэглэгч товч дарах шаардлагагүй — шууд бодит Монгол үгийн сангаар шүүж засна)
  const autoClean = cleanOcrWithLinguisticAi(post.traditionalText, matchedWords, {
    columnDetails: rawRecog.columnDetails || [],
  });

  const finalTrad = autoClean.ok && autoClean.traditionalText ? autoClean.traditionalText : post.traditionalText;
  const finalCyr = autoClean.ok && autoClean.cyrillicText ? autoClean.cyrillicText : post.cyrillicText;
  const finalAudit = autoClean.verificationAudit || post.verificationAudit;

  const wordsWithCyr = matchedWords.map((mw) => ({
    ...mw,
    cyrillic: translateText(mw.traditional, 'trad-to-cyr').outputText,
  }));

  return {
    ok: true,
    isBlurry: false,
    sharpnessScore: prep.sharpness.sharpnessScore,
    deskewAngle: prep.deskewAngle,
    engineLabel: rawRecog.engineLabel,
    confidence: rawRecog.confidence,
    horizontalRegions: layout.horizontalRegions,
    columns: layout.columns,
    normalizedColumns,
    traditionalText: finalTrad,
    cyrillicText: finalCyr,
    corrections: post.corrections,
    verificationAudit: finalAudit,
    aiCleanMeta: {
      automatic: true,
      fixCount: autoClean.fixCount || 0,
      durationMs: autoClean.durationMs || 1,
      validWordRatio: finalAudit?.validWordRatio ?? 100,
      unknownWords: finalAudit?.unknownWords || [],
      engineLabel: autoClean.engineLabel,
    },
    wordCount: wordsWithCyr.length || layout.columns.reduce((s, c) => s + c.words.length, 0),
    matchedWords: wordsWithCyr,
    imageDimensions: { width: prep.width, height: prep.height },
  };
}

/**
 * Туршилтын зураг үүсгэгч (3 фонт + өнгөт цэнхэр гарчиг + бүрсгэр зураг)
 */
export function generateSampleOcrDataUrl(words, mode = 'noto', blurPx = 0) {
  const lines = Array.isArray(words) ? words : [words];
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(300, 92 * lines.length + 80);
  canvas.height = 420;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FBF8F1';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (blurPx > 0) {
    ctx.filter = `blur(${blurPx}px)`;
  }

  if (mode === 'blue_mixed') {
    // Холимог загвар: дээрээ хэвтээ кирилл гарчиг + цэнхэр ба хар босоо баганууд
    ctx.fillStyle = '#1D4E89';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('МОНГОЛ БИЧГИЙН ЖИШЭЭ', canvas.width / 2, 26);
    ctx.textAlign = 'left';
  }

  const profile = OCR_FONT_PROFILES.find((p) => p.id === mode) || OCR_FONT_PROFILES[0];
  ctx.font = profile.fontCss;
  ctx.textBaseline = 'middle';

  lines.forEach((lineText, colIdx) => {
    ctx.fillStyle = mode === 'blue_mixed' && colIdx === 0 ? '#1D4E89' : '#1A1612';
    const x = 70 + colIdx * 92;
    const tokens = lineText.split(' ');
    let yCursor = mode === 'blue_mixed' ? 54 : 28;
    for (const tok of tokens) {
      ctx.save();
      ctx.translate(x, yCursor);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(tok, 0, 0);
      const metrics = ctx.measureText(tok);
      ctx.restore();
      yCursor += Math.max(32, Math.ceil(metrics.width) + 12);
    }
  });

  ctx.filter = 'none';
  return canvas.toDataURL('image/png');
}
