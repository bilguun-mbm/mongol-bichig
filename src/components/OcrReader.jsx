import React, { useRef, useState } from 'react';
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

const SAMPLE_COLUMNS = [
  'ᠮᠣᠩᠭᠣᠯ ᠤᠯᠤᠰ ᠤᠨ',
  'ᠲᠡᠦᠬᠡ ᠪᠠ ᠰᠣᠶᠣᠯ',
];

export default function OcrReader({ fontStyle, onSendToTranslator }) {
  const fileInputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);
  const [dragActive, setDragActive] = useState(false);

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
        isBlurry: true,
        message: 'Зургийг уншихад алдаа гарлаа. Өөр зураг сонгоно уу.',
      });
    } finally {
      setLoading(false);
    }
  }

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

  function handleSample(fontProfileId, blurPx = 0) {
    const dataUrl = generateSampleOcrDataUrl(SAMPLE_COLUMNS, fontProfileId, blurPx);
    processImageSrc(dataUrl);
  }

  return (
    <div className="space-y-8">
      {/* Тайлбар ба 3 фонтын дэмжлэг */}
      <section className="mongol-corner-frame border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] py-5 px-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--accent-lapis)]">
            <ScanText className="w-4 h-4" />
            Зургаас үндэсний бичиг таних технологи
          </div>
          <h2 className="font-serif-mn text-xl sm:text-2xl font-bold text-[var(--ink-primary)]">
            Үндэсний бичгийн зураг уншигч ба кирилл хөрвүүлэлт
          </h2>
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
            Дараах 3 үндсэн фонтын хэвээр бичсэн зургийг уншина. Хэрэв зураг бүрсгэр бол чанарын шүүлтүүр шууд анхааруулна.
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
              Турших: {fp.label.split(' ')[0]}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleSample('noto', 4.5)}
            className="px-3 py-1.5 text-xs font-medium border border-[var(--accent-seal)]/50 bg-[var(--bg-canvas)] text-[var(--accent-seal)] hover:bg-[var(--accent-seal)]/10 cursor-pointer transition-colors"
          >
            Бүрсгэр зураг турших
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Зүүн багана: Зураг оруулах ба Урьдчилан харах */}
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
              Цагаан эсвэл цайвар дэвсгэртэй дижитал зураг хамгийн өндөр нарийвчлалтай танигдана.
            </p>
          </div>

          {previewUrl && (
            <div className="border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <FileImage className="w-3.5 h-3.5" />
                  Оруулсан зураг
                </span>
                {ocrResult?.sharpnessScore !== undefined && (
                  <span>Тод байдал: {ocrResult.sharpnessScore}%</span>
                )}
              </div>
              <div className="border border-[var(--line-hairline)] bg-[var(--bg-canvas)] p-3 flex justify-center">
                <img
                  src={previewUrl}
                  alt="Таних үндэсний бичгийн зураг"
                  className="max-h-72 object-contain"
                />
              </div>
            </div>
          )}
        </div>

        {/* Баруун багана: Танилтын үр дүн */}
        <div className="lg:col-span-7 border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 flex flex-col justify-between space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <UlziiLoader label="Үсгийн зурлага болон тод байдлыг шинжилж байна..." />
            </div>
          ) : !ocrResult ? (
            <div className="py-16 text-center space-y-2 text-[var(--ink-muted)]">
              <Eye className="w-8 h-8 mx-auto opacity-60" />
              <p className="text-sm">
                Дээрх туршилтын товч дээр дарах эсвэл өөрийн үндэсний бичгийн зургийг оруулна уу.
              </p>
            </div>
          ) : !ocrResult.ok ? (
            <div className="py-12 px-4 text-center space-y-3 border border-[var(--accent-seal)]/40 bg-[var(--accent-seal)]/5">
              <AlertTriangle className="w-10 h-10 mx-auto text-[var(--accent-seal)]" />
              <h3 className="font-serif-mn text-lg font-bold text-[var(--accent-seal)]">
                {ocrResult.message}
              </h3>
              <p className="text-xs text-[var(--ink-secondary)]">
                Хэмжсэн тод байдлын оноо: <strong>{ocrResult.sharpnessScore ?? 0}%</strong>. Текст тод, ирмэг цэвэрхэн зураг дахин илгээнэ үү.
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
                  <span>Фонт: <strong className="text-[var(--ink-primary)]">{ocrResult.detectedFont}</strong></span>
                  <span>Тод байдал: <strong className="text-[var(--ink-primary)]">{ocrResult.sharpnessScore}%</strong></span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--ink-muted)]">
                    Танигдсан Үндэсний бичиг:
                  </div>
                  <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] min-h-[190px] overflow-x-auto scroll-parchment">
                    <div className={`mongol-vertical text-2xl h-44 ${fontClass}`}>
                      {ocrResult.traditionalText}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 flex flex-col">
                  <div className="text-xs font-semibold text-[var(--ink-muted)]">
                    Кирилл хөрвүүлэлт:
                  </div>
                  <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] flex-1 text-base font-medium text-[var(--ink-primary)] whitespace-pre-wrap leading-relaxed">
                    {ocrResult.cyrillicText}
                  </div>
                </div>
              </div>

              {onSendToTranslator && (
                <div className="flex justify-end pt-2">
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
