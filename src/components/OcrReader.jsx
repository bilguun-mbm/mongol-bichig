import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Eye,
  FileImage,
  FolderUp,
  RotateCcw,
  ScanText,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  OCR_FONT_PROFILES,
  generateSampleOcrDataUrl,
  loadOnnxModelFromFile,
  runMongolianOcrPipeline,
  tryLoadDefaultOnnxModel,
} from '../ocr/pipeline.js';
import { cleanOcrWithLinguisticAi, postprocessMongolianText } from '../ocr/postprocess.js';
import { listLocalOllamaModels, refineOcrWithAi } from '../services/localAiService.js';
import { UlziiLoader } from './TraditionalPatternsSVG.jsx';
import ElasticWaterSurface from './ElasticWaterSurface.jsx';
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const SAMPLE_COLUMNS = ['ᠮᠣᠩᠭᠤᠯ ᠤᠯᠤᠰ ᠤᠨ', 'ᠲᠡᠦᠬᠡ ᠪᠠ ᠰᠣᠶᠤᠯ'];

export default function OcrReader({ fontStyle, onSendToTranslator }) {
  const fileInputRef = useRef(null);
  const onnxInputRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const onnxLoadPromiseRef = useRef(null);

  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);
  const [editableTrad, setEditableTrad] = useState('');
  const [copiedUnicode, setCopiedUnicode] = useState(false);

  const [dragActive, setDragActive] = useState(false);
  const [showColBoxes, setShowColBoxes] = useState(true);
  const [showStrokeDetails, setShowStrokeDetails] = useState(false);
  const [showRotatedStrips, setShowRotatedStrips] = useState(true);

  const [onnxModel, setOnnxModel] = useState(null);
  const [onnxLoading, setOnnxLoading] = useState(true);
  const [modelStatusMsg, setModelStatusMsg] = useState('');
  const [aiRefinedCyr, setAiRefinedCyr] = useState('');
  const [aiRefining, setAiRefining] = useState(false);
  const [aiCleanStatus, setAiCleanStatus] = useState('');

  async function loadDefaultOnnx(forceRetry = false) {
    setOnnxLoading(true);
    try {
      const m = await tryLoadDefaultOnnxModel('./models/mongol_crnn.onnx', { forceRetry });
      if (m) {
        setOnnxModel(m);
        setModelStatusMsg('');
      }
      return m;
    } finally {
      setOnnxLoading(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    const p = loadDefaultOnnx(false).then((m) => {
      if (mounted && m) setOnnxModel(m);
      return m;
    });
    onnxLoadPromiseRef.current = p;
    return () => {
      mounted = false;
    };
  }, []);

  const fontClass = getMongolFontClass(fontStyle);

  async function processImageSrc(srcUrl, customModel = onnxModel) {
    setPreviewUrl(srcUrl);
    setLoading(true);
    setOcrResult(null);
    setAiRefinedCyr('');
    setAiCleanStatus('');

    try {
      let activeModel = customModel;
      if (!activeModel && onnxLoadPromiseRef.current) {
        activeModel = await onnxLoadPromiseRef.current;
      }
      if (!activeModel) {
        activeModel = await loadDefaultOnnx(false);
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = srcUrl;
      });
      const res = await runMongolianOcrPipeline(img, { onnxModel: activeModel });
      setOcrResult(res);
      if (res.ok) {
        setEditableTrad(res.traditionalText || '');
        setAiRefinedCyr(res.cyrillicText || '');
        if (res.aiCleanMeta) {
          setAiCleanStatus(
            `AI автоматаар цэвэрлэлээ · ${res.aiCleanMeta.fixCount} залруулга · ${res.aiCleanMeta.durationMs} мс · ${res.aiCleanMeta.validWordRatio}% бодит Монгол үг`
          );
        }
      }
    } catch {
      setOcrResult({
        ok: false,
        errorType: 'blurry',
        message: 'Зургийг уншихад алдаа гарлаа. Өөр зураг сонгоно уу.',
      });
    } finally {
      setLoading(false);
    }
  }

  // Харааны хяналтын зураас (Босоо баганууд 1..N, Хэвтээ гарчиг, Шүд/Гэдэс O/Цэг)
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas || !ocrResult?.ok || !ocrResult.imageDimensions) return;
    const { width, height } = ocrResult.imageDimensions;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    if (showColBoxes) {
      // Хэвтээ гарчиг (жишээ: дээд Кирилл гарчиг) — тасархай улаан хүрээ
      ctx.save();
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      for (const hr of ocrResult.horizontalRegions || []) {
        ctx.strokeRect(hr.x, hr.y, hr.w, hr.h);
      }
      ctx.restore();

      // Босоо баганууд зүүнээс баруун дугаарлалттай (1..N)
      ctx.font = 'bold 12px sans-serif';
      for (const col of ocrResult.columns || []) {
        ctx.strokeStyle = 'rgba(27, 73, 126, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(col.x, col.y, col.w, col.h);

        // Дугаарын шошго
        ctx.fillStyle = '#1B497E';
        ctx.fillRect(col.x, Math.max(0, col.y - 16), 20, 15);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(String(col.columnIndex), col.x + 4, Math.max(11, col.y - 4));
      }
    }

    if (showStrokeDetails) {
      for (const mw of ocrResult.matchedWords || []) {
        ctx.strokeStyle = 'rgba(184, 122, 20, 0.7)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(mw.spineX, mw.box.y);
        ctx.lineTo(mw.spineX, mw.box.y + mw.box.h);
        ctx.stroke();

        // Шүд (богино) — алтлаг зураас
        ctx.strokeStyle = '#B87A14';
        ctx.lineWidth = 1.5;
        for (const sp of mw.shudPeaks || []) {
          ctx.beginPath();
          ctx.moveTo(mw.spineX, sp.y);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();
        }

        // Шилбэ (урт) — улбар шар зураас
        ctx.strokeStyle = '#EA580C';
        ctx.lineWidth = 2.0;
        for (const sh of mw.shilbePeaks || []) {
          ctx.beginPath();
          ctx.moveTo(mw.spineX, sh.y);
          ctx.lineTo(sh.x, sh.y);
          ctx.stroke();
        }

        ctx.strokeStyle = '#0D6E52';
        ctx.lineWidth = 1.6;
        for (const lp of mw.loops || []) {
          ctx.beginPath();
          ctx.arc(lp.x, lp.y, 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = '#A91D1D';
        for (const dt of mw.dots || []) {
          ctx.beginPath();
          ctx.arc(dt.x, dt.y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }, [ocrResult, showColBoxes, showStrokeDetails]);

  function handleFileChange(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      if (typeof e.target?.result === 'string') {
        processImageSrc(e.target.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleLoadOnnxFile(file) {
    if (!file) return;
    setModelStatusMsg('ONNX загвар ачаалж байна...');
    try {
      const loaded = await loadOnnxModelFromFile(file);
      setOnnxModel(loaded);
      setModelStatusMsg(`Загвар идэвхжлээ: ${loaded.modelName}`);
      if (previewUrl) {
        processImageSrc(previewUrl, loaded);
      }
    } catch {
      setModelStatusMsg('ONNX загвар уншихад алдаа гарлаа.');
    }
  }

  function handleSample(mode, blurPx = 0) {
    const dataUrl = generateSampleOcrDataUrl(SAMPLE_COLUMNS, mode, blurPx);
    processImageSrc(dataUrl);
  }

  async function handleCopyUnicode() {
    if (!editableTrad) return;
    try {
      await navigator.clipboard.writeText(editableTrad);
      setCopiedUnicode(true);
      setTimeout(() => setCopiedUnicode(false), 1800);
    } catch {
      // Алгасна
    }
  }

  const liveCyrillic =
    aiRefinedCyr ||
    (editableTrad ? postprocessMongolianText(editableTrad, { continuous: true }).cyrillicText : '');

  async function handleAiRefine() {
    if (!editableTrad.trim() || aiRefining) return;
    setAiRefining(true);
    setAiCleanStatus('Шүд/шилбэ ба толиор AI цэвэрлэж байна...');
    try {
      // 1. Хурдан дотоод AI хэл зүйн цэвэрлэгч (< 80 мс, гацахгүй)
      const cleaned = cleanOcrWithLinguisticAi(editableTrad, ocrResult?.matchedWords || [], {
        columnDetails: ocrResult?.verificationAudit
          ? Array.from({ length: ocrResult.verificationAudit.totalColumns || 0 }, () => ({ text: 'x' }))
          : [],
      });
      if (cleaned.ok) {
        if (cleaned.traditionalText) setEditableTrad(cleaned.traditionalText);
        if (cleaned.cyrillicText) setAiRefinedCyr(cleaned.cyrillicText);
        const ratio = cleaned.verificationAudit?.validWordRatio ?? 100;
        setAiCleanStatus(
          `AI цэвэрлэлт дууслаа · ${cleaned.fixCount} залруулга · ${cleaned.durationMs} мс · ${ratio}% бодит Монгол үг`
        );
      }

      // 2. Хэрэв локал Ollama сервер асаалттай бол нэмэлтээр найруулгыг сайжруулна (1.5 сек хүлээнэ)
      const localModels = await listLocalOllamaModels();
      if (localModels.length > 0) {
        const res = await refineOcrWithAi({
          rawTraditional: cleaned.traditionalText || editableTrad,
          rawCyrillic: cleaned.cyrillicText || liveCyrillic,
          mode: 'ollama',
          model: localModels[0],
        });
        if (res.ok && res.response) {
          setAiRefinedCyr(res.response);
          setAiCleanStatus(`Ollama (${localModels[0]}) + Хэл зүйн AI цэвэрлэлт дууслаа`);
        }
      }
    } finally {
      setAiRefining(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 5 шатлалт локал хөдөлгүүрийн танилцуулга ба ONNX загвар ачаалагч */}
      <ElasticWaterSurface className="mongol-corner-frame border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] py-5 px-4 sm:px-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--accent-lapis)]">
              <ScanText className="w-4 h-4" />
              100% Дотоод боловсруулалт (Cloud API-гүй · ONNX Runtime Web бэлэн)
            </div>
            <h2 className="font-serif-mn text-xl sm:text-2xl font-bold text-[var(--ink-primary)]">
              Үндэсний бичгийн зураг уншигч (5 шатлалт OCR)
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              Адаптив босго (хар ба цэнхэр бичиг), налуу тэгшлэлт, хэвтээ гарчиг салгагч, босоо багана хуваалт, 90° эргүүлэлт болон ONNX CRNN / бүтцийн танилтаар Юникод руу буулгана.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {OCR_FONT_PROFILES.map((fp) => (
              <button
                key={fp.id}
                type="button"
                onClick={() => handleSample(fp.id, 0)}
                className="px-3 py-1.5 text-xs font-medium border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--accent-lapis)] cursor-pointer transition-colors"
              >
                {fp.label.split(' ')[0]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleSample('blue_mixed', 0)}
              className="px-3 py-1.5 text-xs font-medium border border-[var(--accent-lapis)]/50 bg-[var(--bg-canvas)] text-[var(--accent-lapis)] hover:bg-[var(--accent-lapis)]/10 cursor-pointer transition-colors"
            >
              Цэнхэр + Хэвтээ гарчиг
            </button>
            <button
              type="button"
              onClick={() => handleSample('noto', 4.5)}
              className="px-3 py-1.5 text-xs font-medium border border-[var(--accent-seal)]/50 bg-[var(--bg-canvas)] text-[var(--accent-seal)] hover:bg-[var(--accent-seal)]/10 cursor-pointer transition-colors"
            >
              Бүрсгэр зураг турших
            </button>
          </div>
        </div>

        {/* Локал ONNX загвар холбох мөр */}
        <div className="pt-3 border-t border-[var(--line-hairline)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[var(--ink-secondary)]">
            <Cpu className="w-4 h-4 text-[var(--accent-gold)]" />
            <span>
              Идэвхтэй хөдөлгүүр:{' '}
              <strong className="text-[var(--ink-primary)]">
                {onnxModel
                  ? `ONNX Runtime (WASM): ${onnxModel.modelName}`
                  : onnxLoading
                    ? 'ONNX CRNN загвар ачаалж байна...'
                    : 'Дотоод бүтцийн хөдөлгүүр (CRNN загвар ачаалагдаагүй)'}
              </strong>
            </span>
            {modelStatusMsg && (
              <span className="text-[var(--accent-jade)] font-semibold">· {modelStatusMsg}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!onnxModel && !onnxLoading && (
              <button
                type="button"
                onClick={async () => {
                  const loaded = await loadDefaultOnnx(true);
                  if (loaded) {
                    setModelStatusMsg('ONNX CRNN загвар амжилттай ачаалагдлаа');
                    if (previewUrl) processImageSrc(previewUrl, loaded);
                  } else {
                    setModelStatusMsg('Сервер эсвэл сүлжээний холболтоо шалгана уу');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--accent-gold)] text-white font-semibold hover:opacity-90 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                CRNN дахин ачаалах
              </button>
            )}
            <input
              ref={onnxInputRef}
              type="file"
              accept=".onnx"
              className="hidden"
              onChange={(e) => handleLoadOnnxFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => onnxInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] font-semibold hover:border-[var(--accent-gold)] cursor-pointer"
            >
              <FolderUp className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
              Локал .onnx загвар оруулах
            </button>
            {onnxModel && (
              <button
                type="button"
                onClick={() => {
                  setOnnxModel(null);
                  setModelStatusMsg('Дотоод бүтцийн хөдөлгүүр рүү шилжлээ');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--line-hairline)] text-[var(--ink-muted)] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Буцаах
              </button>
            )}
          </div>
        </div>
        {!onnxModel && !onnxLoading && (
          <div className="p-2.5 border border-[var(--accent-gold)]/55 bg-[var(--accent-gold)]/10 text-xs text-[var(--ink-primary)] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--accent-gold)] shrink-0" />
            <span>
              Мэдрэлийн CRNN загвар (mongol_crnn.onnx) ачаалагдаагүй тул энгийн горимоор ажиллаж байна. Бүрэн нарийвчлалтай уншихын тулд дээрх «CRNN дахин ачаалах» товчийг дарна уу.
            </span>
          </div>
        )}
      </ElasticWaterSurface>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Зүүн багана: Зураг оруулах ба Харааны хяналт (Баганууд + Хэвтээ гарчиг) */}
        <div className="lg:col-span-5 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFileChange(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
              dragActive
                ? 'border-[var(--accent-lapis)] bg-[var(--accent-lapis)]/5'
                : 'border-[var(--line-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-gold)]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
            <Upload className="w-8 h-8 mx-auto text-[var(--accent-gold)] mb-2" />
            <div className="text-sm font-bold text-[var(--ink-primary)]">
              Зураг чирж оруулах эсвэл дарж сонгоно уу
            </div>
            <p className="text-xs text-[var(--ink-muted)] mt-1">
              Хэвлэмэл, тод, уран бичлэг болон цэнхэр гарчигтай холимог зургийг дэмжинэ.
            </p>
          </div>

          {previewUrl && (
            <div className="border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <FileImage className="w-3.5 h-3.5" />
                  Багана таслалтын хяналт
                </span>
                {ocrResult?.ok && (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowColBoxes((v) => !v)}
                      className={`text-[11px] font-semibold underline cursor-pointer ${
                        showColBoxes ? 'text-[var(--accent-lapis)]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      Багана (1..N)
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowStrokeDetails((v) => !v)}
                      className={`text-[11px] font-semibold underline cursor-pointer ${
                        showStrokeDetails ? 'text-[var(--accent-jade)]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      Шүд / O / Цэг
                    </button>
                  </div>
                )}
              </div>

              <div className="relative border border-[var(--line-hairline)] bg-[var(--bg-canvas)] p-2 flex justify-center">
                <div className="relative inline-block">
                  <img
                    src={previewUrl}
                    alt="Таних үндэсний бичгийн зураг"
                    className="max-h-80 object-contain block"
                  />
                  {ocrResult?.ok && (
                    <canvas
                      ref={overlayCanvasRef}
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    />
                  )}
                </div>
              </div>

              {ocrResult?.ok && (
                <div className="flex flex-wrap gap-3 text-[10px] text-[var(--ink-muted)]">
                  <span className="text-[var(--accent-lapis)] font-semibold">□ Босоо багана (зүүн→баруун)</span>
                  {(ocrResult.horizontalRegions?.length || 0) > 0 && (
                    <span className="text-[#DC2626] font-semibold">┄ Хэвтээ гарчиг ({ocrResult.horizontalRegions.length})</span>
                  )}
                  <span>Налуу зассан: {ocrResult.deskewAngle}°</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Баруун багана: 90° эргүүлсэн мөрүүд, Засварлах Юникод талбар ба Хуулах товч */}
        <div className="lg:col-span-7 border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 flex flex-col justify-between space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <UlziiLoader label="1. Адаптив босго → 2. Багана хуваалт → 3. 90° эргүүлэлт → 4. Танилт хийж байна..." />
            </div>
          ) : !ocrResult ? (
            <div className="py-16 text-center space-y-2 text-[var(--ink-muted)]">
              <Eye className="w-8 h-8 mx-auto opacity-60" />
              <p className="text-sm">
                Зураг оруулсны дараа илрүүлсэн баганууд, 90° эргүүлсэн хэвтээ мөрүүд болон засварлах боломжтой Юникод бичвэр энд харагдана.
              </p>
            </div>
          ) : !ocrResult.ok ? (
            <div className="py-10 px-5 text-center space-y-3 border border-[var(--accent-seal)]/45 bg-[var(--accent-seal)]/8">
              <AlertTriangle className="w-10 h-10 mx-auto text-[var(--accent-seal)]" />
              <h3 className="font-serif-mn text-lg font-bold text-[var(--accent-seal)]">
                {ocrResult.message}
              </h3>
              {ocrResult.errorType !== 'unsupported' && (
                <p className="text-xs text-[var(--ink-secondary)]">
                  Тод байдлын оноо: {ocrResult.sharpnessScore ?? 0}%. Ирмэг тод, дижитал эсвэл сайн фокустай зураг илгээнэ үү.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Дээд төлөвийн зурвас */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line-hairline)]">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--accent-jade)]">
                  <CheckCircle2 className="w-4 h-4" />
                  {ocrResult.columns.length} багана · {ocrResult.wordCount} үг танигдлаа
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-[var(--ink-muted)]">
                  <span>Тод байдал: <strong className="text-[var(--ink-primary)]">{ocrResult.sharpnessScore}%</strong></span>
                  <span>Хөдөлгүүр: <strong className="text-[var(--ink-primary)]">{ocrResult.engineLabel.split(':')[0]}</strong></span>
                </div>
              </div>

              {/* 3-р шат: 90° цагийн зүүний эсрэг эргүүлсэн багануудын галерей */}
              {ocrResult.normalizedColumns?.length > 0 && (
                <div className="border border-[var(--line-hairline)] bg-[var(--bg-canvas)]/70 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--ink-primary)]">
                      3-р шат — 90° эргүүлсэн мөрүүд (CRNN оролтын хэвтээ хэлбэр)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRotatedStrips((v) => !v)}
                      className="text-[11px] font-semibold text-[var(--accent-lapis)] underline cursor-pointer"
                    >
                      {showRotatedStrips ? 'Хураах' : 'Харах'}
                    </button>
                  </div>
                  {showRotatedStrips && (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto scroll-parchment pr-1">
                      {ocrResult.normalizedColumns.map((nc) => (
                        <div
                          key={nc.columnIndex}
                          className="flex items-center gap-2 bg-white border border-[var(--line-hairline)] px-2 py-1"
                        >
                          <span className="text-[10px] font-bold text-[#1B497E] shrink-0">
                            #{nc.columnIndex}
                          </span>
                          <img
                            src={nc.previewDataUrl}
                            alt={`90 градус эргүүлсэн ${nc.columnIndex}-р багана`}
                            className="h-6 object-contain"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 5-р шат: Засварлах Юникод ба Босоо харагдац + Кирилл хөрвүүлэлт */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--ink-muted)]">
                      Босоо бичиг (U+1800–U+18AF):
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyUnicode}
                      disabled={!editableTrad}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-[var(--accent-lapis)] text-white text-[11px] font-semibold cursor-pointer hover:opacity-90"
                    >
                      {copiedUnicode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedUnicode ? 'Хуулагдлаа' : 'Юникод хуулах'}
                    </button>
                  </div>
                  <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] min-h-[170px] max-h-[240px] overflow-x-auto scroll-parchment">
                    <div className={`mongol-vertical text-2xl h-40 ${fontClass}`}>
                      {formatMongolForDisplay(editableTrad, fontStyle)}
                    </div>
                  </div>
                  <textarea
                    value={editableTrad}
                    onChange={(e) => {
                      setAiRefinedCyr('');
                      setEditableTrad(e.target.value);
                    }}
                    rows={3}
                    aria-label="Засварлах Юникод Монгол бичиг"
                    className="w-full p-2.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-sm mongol-inline text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-lapis)]"
                  />
                </div>

                <div className="space-y-2 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ink-muted)]">
                      Кирилл хөрвүүлэлт:
                    </span>
                    <button
                      type="button"
                      onClick={handleAiRefine}
                      disabled={!editableTrad || aiRefining}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--accent-jade)]/50 bg-[var(--bg-canvas)] text-[11px] font-semibold text-[var(--accent-jade)] hover:bg-[var(--accent-jade)]/10 disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      {aiRefining ? 'AI цэвэрлэж байна...' : 'Дахин AI цэвэрлэх'}
                    </button>
                  </div>
                  <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] flex-1 text-base font-medium text-[var(--ink-primary)] whitespace-pre-wrap leading-relaxed min-h-[170px]">
                    {liveCyrillic}
                  </div>
                  {aiCleanStatus && (
                    <div className="p-2 border border-[var(--accent-lapis)]/40 bg-[var(--accent-lapis)]/8 text-[11px] font-medium text-[var(--accent-lapis)]">
                      {aiCleanStatus}
                    </div>
                  )}
                  {ocrResult.verificationAudit && (
                    <div className="p-2 border border-[var(--accent-gold)]/40 bg-[var(--accent-gold)]/8 text-[11px] text-[var(--ink-secondary)]">
                      <strong className="text-[var(--accent-gold)]">2-р шатны баталгаажуулалт:</strong>{' '}
                      {ocrResult.verificationAudit.recognizedColumns}/{ocrResult.verificationAudit.totalColumns} багана бүрэн ·{' '}
                      {ocrResult.verificationAudit.fontProfileLabel} ·{' '}
                      {ocrResult.verificationAudit.deGaligFixCount} галиг/үсгийн засал
                    </div>
                  )}
                  {ocrResult.corrections?.length > 0 && (
                    <div className="p-2.5 border border-[var(--accent-jade)]/40 bg-[var(--accent-jade)]/8 text-[11px] text-[var(--ink-secondary)]">
                      <strong className="text-[var(--accent-jade)]">Эгшиг зохицлын засал:</strong>{' '}
                      {ocrResult.corrections.slice(0, 4).map((c) => `${c.raw}→${c.fixed}`).join(', ')}
                    </div>
                  )}
                </div>
              </div>

              {/* Үг бүрийн шүд, шилбэний урт, гэдэс (O), цэг тооцоо */}
              {ocrResult.matchedWords?.length > 0 && (
                <div className="border border-[var(--line-hairline)] bg-[var(--bg-canvas)]/70 overflow-x-auto">
                  <div className="px-3.5 py-2 border-b border-[var(--line-hairline)] text-xs font-bold text-[var(--ink-primary)]">
                    Илрүүлсэн үсгийн махбод (Шүд ба Шилбэний урт · Гэдэс O · Цэг)
                  </div>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--line-hairline)] text-[var(--ink-muted)]">
                        <th className="py-2 px-3">Багана</th>
                        <th className="py-2 px-3">Үндэсний бичиг</th>
                        <th className="py-2 px-3">Кирилл</th>
                        <th className="py-2 px-3">Шүд (px)</th>
                        <th className="py-2 px-3">Шилбэ (px)</th>
                        <th className="py-2 px-3">Шилбэ/Шүд</th>
                        <th className="py-2 px-3">Гэдэс (O)</th>
                        <th className="py-2 px-3">Цэг</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line-hairline)]">
                      {ocrResult.matchedWords.slice(0, 14).map((mw, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 text-[var(--ink-muted)]">#{mw.columnIndex}</td>
                          <td className={`py-2 px-3 mongol-inline text-base text-[var(--accent-lapis)] ${fontClass}`}>
                            {formatMongolForDisplay(mw.traditional, fontStyle)}
                          </td>
                          <td className="py-2 px-3 font-semibold text-[var(--ink-primary)]">{mw.cyrillic}</td>
                          <td className="py-2 px-3">
                            {mw.teethCount}
                            {mw.avgShudLen > 0 ? ` (${mw.avgShudLen})` : ''}
                          </td>
                          <td className="py-2 px-3 text-[#EA580C] font-semibold">
                            {mw.shilbeCount ?? 0}
                            {mw.avgShilbeLen > 0 ? ` (${mw.avgShilbeLen})` : ''}
                          </td>
                          <td className="py-2 px-3 text-[var(--ink-secondary)]">
                            {mw.shilbeToShudRatio > 0 ? `${mw.shilbeToShudRatio}x` : '—'}
                          </td>
                          <td className="py-2 px-3">{mw.loopCount}</td>
                          <td className="py-2 px-3">{mw.dotCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {onSendToTranslator && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onSendToTranslator(editableTrad, 'trad-to-cyr')}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--accent-lapis)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Орчуулагч руу илгээж задлах
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
