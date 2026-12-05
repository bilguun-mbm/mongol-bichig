import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileImage,
  ScanText,
  Upload,
} from 'lucide-react';
import {
  OCR_FONT_PROFILES,
  generateSampleOcrDataUrl,
  recognizeTraditionalImage,
} from '../engine/ocr.js';
import { UlziiLoader } from './TraditionalPatternsSVG.jsx';
import ElasticWaterSurface from './ElasticWaterSurface.jsx';

const SAMPLE_COLUMNS = ['ᠮᠣᠩᠭᠣᠯ ᠤᠯᠤᠰ ᠤᠨ', 'ᠲᠡᠦᠬᠡ ᠪᠠ ᠰᠣᠶᠣᠯ'];

export default function OcrReader({ fontStyle, onSendToTranslator }) {
  const fileInputRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [showOverlay, setShowOverlay] = useState(true);

  const fontClass =
    fontStyle === 'brush'
      ? 'mongol-font-brush'
      : fontStyle === 'classic'
      ? 'mongol-font-classic'
      : 'mongol-font-print';

  async function processImageSrc(srcUrl) {
    setPreviewUrl(srcUrl);
    setLoading(true);
    setOcrResult(null);

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = srcUrl;
      });
      const res = await recognizeTraditionalImage(img);
      setOcrResult(res);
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

  // Бүтцийн задлал (Нуруу, Шүд, Гэдэс/O, Цэг) давхар зурж харуулах
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas || !ocrResult?.ok || !ocrResult.imageDimensions || !showOverlay) return;
    const { width, height } = ocrResult.imageDimensions;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    for (const mw of ocrResult.matchedWords) {
      const { x, y, w, h } = mw.box;
      ctx.strokeStyle = 'rgba(27, 73, 126, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);

      // Гол нуруу
      ctx.strokeStyle = 'rgba(184, 122, 20, 0.65)';
      ctx.beginPath();
      ctx.moveTo(mw.spineX, y);
      ctx.lineTo(mw.spineX, y + h);
      ctx.stroke();

      // Илрүүлсэн гэдэс (O)
      ctx.strokeStyle = '#0D6E52';
      ctx.lineWidth = 1.6;
      for (const lp of mw.loops) {
        ctx.beginPath();
        ctx.arc(lp.x, lp.y, 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Цэгүүд
      ctx.fillStyle = '#A91D1D';
      for (const dt of mw.dots) {
        ctx.beginPath();
        ctx.arc(dt.x, dt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [ocrResult, showOverlay]);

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

  function handleSample(mode, blurPx = 0) {
    const dataUrl = generateSampleOcrDataUrl(SAMPLE_COLUMNS, mode, blurPx);
    processImageSrc(dataUrl);
  }

  return (
    <div className="space-y-7">
      <ElasticWaterSurface className="mongol-corner-frame border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] py-5 px-4 sm:px-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--accent-lapis)]">
              <ScanText className="w-4 h-4" />
              Шүд, Гэдэс (O), Шилбэ, Цэг шинжилгээт зураг уншигч
            </div>
            <h2 className="font-serif-mn text-xl sm:text-2xl font-bold text-[var(--ink-primary)]">
              Үндэсний бичгийн зураг уншигч ба кирилл хөрвүүлэлт
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              Үгийн нуруу, шүдний тоо, битүү гэдэс (о/у/ө/ү/б), шилбэ болон цэгийг тоолон 3 хэвлэмэл фонтыг танина. Бүрсгэр эсвэл уран бичлэгийн дэмжигдээгүй фонт бол тус бүрд нь анхааруулна.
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
              onClick={() => handleSample('unsupported_calligraphy', 0)}
              className="px-3 py-1.5 text-xs font-medium border border-[var(--accent-gold)]/55 bg-[var(--bg-canvas)] text-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/10 cursor-pointer transition-colors"
            >
              Уран бичлэг турших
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
      </ElasticWaterSurface>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Зүүн багана */}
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
              Дэмжигдэх фонт: Noto Sans Mongolian, Mongolian Baiti, Тод хэвлэмэл.
            </p>
          </div>

          {previewUrl && (
            <div className="border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <FileImage className="w-3.5 h-3.5" />
                  Оруулсан зураг
                </span>
                <div className="flex items-center gap-3">
                  {ocrResult?.ok && (
                    <button
                      type="button"
                      onClick={() => setShowOverlay((v) => !v)}
                      className="text-[11px] font-semibold text-[var(--accent-lapis)] underline cursor-pointer"
                    >
                      {showOverlay ? 'Шинжилгээний зураас нуух' : 'Шүд/О зураас харах'}
                    </button>
                  )}
                  {ocrResult?.sharpnessScore !== undefined && (
                    <span>Тод байдал: {ocrResult.sharpnessScore}%</span>
                  )}
                </div>
              </div>
              <div className="relative border border-[var(--line-hairline)] bg-[var(--bg-canvas)] p-2 flex justify-center">
                <div className="relative inline-block">
                  <img
                    src={previewUrl}
                    alt="Таних үндэсний бичгийн зураг"
                    className="max-h-80 object-contain block"
                  />
                  {ocrResult?.ok && showOverlay && (
                    <canvas
                      ref={overlayCanvasRef}
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    />
                  )}
                </div>
              </div>
              {ocrResult?.ok && showOverlay && (
                <div className="flex flex-wrap gap-3 text-[10px] text-[var(--ink-muted)]">
                  <span className="text-[var(--accent-gold)] font-semibold">■ Нуруу</span>
                  <span className="text-[var(--accent-jade)] font-semibold">○ Гэдэс (O)</span>
                  <span className="text-[var(--accent-seal)] font-semibold">● Цэг</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Баруун багана */}
        <div className="lg:col-span-7 border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 flex flex-col justify-between space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <UlziiLoader label="Үгийн нуруу, шүд, гэдэс ба тод байдлыг шинжилж байна..." />
            </div>
          ) : !ocrResult ? (
            <div className="py-16 text-center space-y-2 text-[var(--ink-muted)]">
              <Eye className="w-8 h-8 mx-auto opacity-60" />
              <p className="text-sm">
                Зургаа оруулах эсвэл дээрх туршилтын товч дээр дарж шүд, гэдэс (О), цэгийн задлалтай танилтыг шалгана уу.
              </p>
            </div>
          ) : !ocrResult.ok ? (
            <div
              className={`py-10 px-5 text-center space-y-3 border ${
                ocrResult.errorType === 'unsupported_font'
                  ? 'border-[var(--accent-gold)]/55 bg-[var(--accent-gold)]/8'
                  : 'border-[var(--accent-seal)]/45 bg-[var(--accent-seal)]/8'
              }`}
            >
              <AlertTriangle
                className={`w-10 h-10 mx-auto ${
                  ocrResult.errorType === 'unsupported_font'
                    ? 'text-[var(--accent-gold)]'
                    : 'text-[var(--accent-seal)]'
                }`}
              />
              <h3
                className={`font-serif-mn text-lg font-bold ${
                  ocrResult.errorType === 'unsupported_font'
                    ? 'text-[var(--accent-gold)]'
                    : 'text-[var(--accent-seal)]'
                }`}
              >
                {ocrResult.message}
              </h3>
              <p className="text-xs text-[var(--ink-secondary)]">
                {ocrResult.errorType === 'unsupported_font'
                  ? `Илэрсэн хэв: ${ocrResult.detectedStyle} (Тод байдал: ${ocrResult.sharpnessScore}%). Уран бичлэгийн муруй татлагатай зургийн оронд хэвлэмэл бичигтэй зураг сонгоно уу.`
                  : `Хэмжсэн тод байдлын оноо: ${ocrResult.sharpnessScore ?? 0}%. Ирмэг тод, дижитал эсвэл сайн фокустай зураг илгээнэ үү.`}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line-hairline)]">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--accent-jade)]">
                  <CheckCircle2 className="w-4 h-4" />
                  Амжилттай танигдлаа ({ocrResult.wordCount} үг)
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-[var(--ink-muted)]">
                  <span>
                    Фонт: <strong className="text-[var(--ink-primary)]">{ocrResult.detectedFont}</strong>
                  </span>
                  <span>
                    Тод байдал: <strong className="text-[var(--ink-primary)]">{ocrResult.sharpnessScore}%</strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[var(--ink-muted)]">
                    Танигдсан Үндэсний бичиг:
                  </div>
                  <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] min-h-[175px] overflow-x-auto scroll-parchment">
                    <div className={`mongol-vertical text-2xl h-40 ${fontClass}`}>
                      {ocrResult.traditionalText}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 flex flex-col">
                  <div className="text-xs font-semibold text-[var(--ink-muted)]">
                    Кирилл хөрвүүлэлт:
                  </div>
                  <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] flex-1 text-base font-medium text-[var(--ink-primary)] whitespace-pre-wrap leading-relaxed">
                    {ocrResult.cyrillicText}
                  </div>
                </div>
              </div>

              {/* Үг бүрийн шүд, гэдэс (O), шилбэ, цэгийн бүтцийн хүснэгт */}
              <div className="border border-[var(--line-hairline)] bg-[var(--bg-canvas)]/70 overflow-x-auto">
                <div className="px-3.5 py-2 border-b border-[var(--line-hairline)] text-xs font-bold text-[var(--ink-primary)]">
                  Илрүүлсэн үсгийн махбодын тооцоо (Шүд · Гэдэс O · Шилбэ · Цэг)
                </div>
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--line-hairline)] text-[var(--ink-muted)]">
                      <th className="py-2 px-3">Үндэсний бичиг</th>
                      <th className="py-2 px-3">Кирилл</th>
                      <th className="py-2 px-3">Шүд</th>
                      <th className="py-2 px-3">Гэдэс (O)</th>
                      <th className="py-2 px-3">Шилбэ</th>
                      <th className="py-2 px-3">Цэг</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-hairline)]">
                    {ocrResult.matchedWords.slice(0, 14).map((mw, idx) => (
                      <tr key={idx}>
                        <td className={`py-2 px-3 mongol-inline text-base text-[var(--accent-lapis)] ${fontClass}`}>
                          {mw.traditional}
                        </td>
                        <td className="py-2 px-3 font-semibold text-[var(--ink-primary)]">{mw.cyrillic}</td>
                        <td className="py-2 px-3">{mw.teethCount}</td>
                        <td className="py-2 px-3">{mw.loopCount}</td>
                        <td className="py-2 px-3">{mw.shilbeCount}</td>
                        <td className="py-2 px-3">{mw.dotCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {onSendToTranslator && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onSendToTranslator(ocrResult.traditionalText, 'trad-to-cyr')}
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
