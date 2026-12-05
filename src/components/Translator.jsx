import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Eraser, Keyboard, Settings, Sparkles } from 'lucide-react';
import { translateText } from '../engine/morphology.js';
import { traditionalToGalig } from '../engine/transliterate.js';
import MorphologicalXRay from './MorphologicalXRay.jsx';
import { UlziiDivider } from './TraditionalPatternsSVG.jsx';
import ElasticWaterSurface from './ElasticWaterSurface.jsx';

const QUICK_EXAMPLES = [
  { group: 'Уламжлалт', items: ['монгол', 'дээл', 'түүх', 'уул', 'хаан', 'нүүр', 'сүү', 'баатар', 'ерөөл'] },
  { group: 'Олон нөхцөлт', items: ['сургуулиудаасаа', 'ямааныхаа', 'модноосоо', 'дээлтэйгээ', 'сурагчдадаа', 'ажилчдын'] },
  { group: 'Ижил бичлэг', items: ['хар', 'хана', 'эр'] },
];

const KIMO_SAMPLE = 'Монголын ард түмэн сэргэг байг ээ.';
const QUICK_PARAGRAPH =
  'Монгол улсын түүх, соёл, уламжлалт бичиг ба баатарлаг ард түмэн.\nӨвөг дээдэс маань эрдэм мэдлэг, төрөлх хэл бичгээ нандигнан хадгалж ирсэн билээ.';

const TRAD_PALETTE = [
  'ᠠ', 'ᠡ', 'ᠢ', 'ᠣ', 'ᠤ', 'ᠥ', 'ᠦ',
  'ᠨ', 'ᠩ', 'ᠪ', 'ᠫ', 'ᠬ', 'ᠭ', 'ᠮ',
  'ᠯ', 'ᠰ', 'ᠱ', 'ᠲ', 'ᠳ', 'ᠴ', 'ᠵ',
  'ᠶ', 'ᠷ', 'ᠸ', '᠂', '᠃', '᠎', ' ',
];

export default function Translator({
  inputText,
  setInputText,
  direction,
  setDirection,
  fontStyle,
}) {
  const [copied, setCopied] = useState(false);
  const [copiedGalig, setCopiedGalig] = useState(false);
  const [textSize, setTextSize] = useState('lg');
  const [showPalette, setShowPalette] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showGalig, setShowGalig] = useState(true);
  const [convertNumbers, setConvertNumbers] = useState(false);
  const [selectedHomographs, setSelectedHomographs] = useState({});

  const result = useMemo(
    () => translateText(inputText, direction, { convertNumbers }),
    [inputText, direction, convertNumbers]
  );

  const effectiveOutput = useMemo(() => {
    const chosenKeys = Object.keys(selectedHomographs);
    if (chosenKeys.length === 0) return result.outputText;

    const rawParts = inputText.split(/([ \t\r\n]+)/);
    let mIdx = 0;
    const out = [];
    for (const part of rawParts) {
      if (!part) continue;
      if (/^[ \t\r\n]+$/.test(part)) {
        out.push(part);
        continue;
      }
      const tok = result.tokens[mIdx];
      const meaningfulIndex =
        result.tokens
          .slice(0, mIdx + 1)
          .filter((t) => !t.isPunctuation && t.segments?.length > 0).length - 1;

      const choice = selectedHomographs[meaningfulIndex];
      if (choice && tok && !tok.isPunctuation) {
        const [chosenCyr, chosenTrad] = choice.split(':');
        out.push(direction === 'cyr-to-trad' ? chosenTrad.replace(/^\u202F/, '') : chosenCyr);
      } else {
        out.push(tok ? tok.output : part);
      }
      mIdx++;
    }
    return out.join('');
  }, [inputText, direction, result, selectedHomographs]);

  const effectiveGalig = useMemo(() => {
    if (!inputText.trim()) return '';
    if (Object.keys(selectedHomographs).length === 0) return result.galigText || '';
    return direction === 'cyr-to-trad' ? traditionalToGalig(effectiveOutput) : result.galigText || '';
  }, [inputText, direction, result.galigText, effectiveOutput, selectedHomographs]);

  function handleSwapDirection() {
    const nextDir = direction === 'cyr-to-trad' ? 'trad-to-cyr' : 'cyr-to-trad';
    setDirection(nextDir);
    setSelectedHomographs({});
    if (effectiveOutput.trim()) {
      setInputText(effectiveOutput);
    }
  }

  async function handleCopy() {
    if (!effectiveOutput) return;
    try {
      await navigator.clipboard.writeText(effectiveOutput);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Зөвшөөрөлгүй үед алдаа шидэхгүй
    }
  }

  async function handleCopyGalig() {
    if (!effectiveGalig) return;
    try {
      await navigator.clipboard.writeText(effectiveGalig);
      setCopiedGalig(true);
      setTimeout(() => setCopiedGalig(false), 1800);
    } catch {
      // Зөвшөөрөлгүй үед алдаа шидэхгүй
    }
  }

  function handleSelectHomograph(tokenIdx, variant) {
    setSelectedHomographs((prev) => ({
      ...prev,
      [tokenIdx]: `${variant.cyrillic}:${variant.traditional}`,
    }));
  }

  function handleExampleClick(word) {
    setDirection('cyr-to-trad');
    setSelectedHomographs({});
    setInputText(word);
  }

  const sizeClass =
    textSize === 'xl' ? 'text-4xl' : textSize === 'lg' ? 'text-3xl' : 'text-2xl';
  const fontClass =
    fontStyle === 'brush'
      ? 'mongol-font-brush'
      : fontStyle === 'classic'
      ? 'mongol-font-classic'
      : 'mongol-font-print';

  return (
    <div className="space-y-6">
      {/* Сонгодог удирдлагын зурвас (Уян чирэгддэг ус шиг хөдөлгөөнтэй) */}
      <ElasticWaterSurface className="border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] px-4 sm:px-5 py-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center border border-[var(--line-hairline)] bg-[var(--bg-canvas)] divide-x divide-[var(--line-hairline)]">
            <button
              type="button"
              onClick={() => {
                setDirection('cyr-to-trad');
                setSelectedHomographs({});
              }}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                direction === 'cyr-to-trad'
                  ? 'bg-[var(--accent-lapis)] text-white'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Кирилл → Үндэсний бичиг
            </button>
            <button
              type="button"
              onClick={handleSwapDirection}
              title="Чиглэл солих"
              aria-label="Орчуулах чиглэл солих"
              className="px-2.5 py-2 text-[var(--ink-muted)] hover:text-[var(--accent-lapis)] transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('trad-to-cyr');
                setSelectedHomographs({});
              }}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                direction === 'trad-to-cyr'
                  ? 'bg-[var(--accent-lapis)] text-white'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Үндэсний бичиг → Кирилл
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExampleClick(KIMO_SAMPLE)}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--accent-lapis)]/40 bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--accent-lapis)] hover:bg-[var(--accent-lapis)]/10 transition-colors cursor-pointer"
            >
              Жишээ өгүүлбэр (Галиг)
            </button>
            <button
              type="button"
              onClick={() => handleExampleClick(QUICK_PARAGRAPH)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[var(--accent-gold)]/50 bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/10 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Цогцолбор өгүүлбэр турших
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              title="Хөрвүүлэлтийн тохиргоо"
              aria-expanded={showSettings}
              className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-semibold transition-colors cursor-pointer ${
                showSettings
                  ? 'bg-[var(--accent-lapis)] text-white border-transparent'
                  : 'border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Тохиргоо
            </button>
          </div>
        </div>

        {/* Тохиргооны самбар */}
        {showSettings && (
          <div className="p-3 border border-[var(--line-hairline)] bg-[var(--bg-canvas)]/80 flex flex-wrap items-center gap-5 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ink-primary)] select-none">
              <input
                type="checkbox"
                checked={showGalig}
                onChange={(e) => setShowGalig(e.target.checked)}
                className="accent-[var(--accent-lapis)] w-4 h-4 cursor-pointer"
              />
              <span className="font-medium">Галиг харуулах (үсэгчилсэн галиглал)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ink-primary)] select-none">
              <input
                type="checkbox"
                checked={convertNumbers}
                onChange={(e) => setConvertNumbers(e.target.checked)}
                className="accent-[var(--accent-lapis)] w-4 h-4 cursor-pointer"
              />
              <span className="font-medium">Тоог монгол тоонд хөрвүүлэх (0–9 → ᠐–᠙)</span>
            </label>
          </div>
        )}

        {/* Түргэн жишээ үгс */}
        <div className="space-y-1.5 pt-1 border-t border-[var(--line-hairline)]/60">
          {QUICK_EXAMPLES.map((group) => (
            <div key={group.group} className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-[var(--ink-muted)] min-w-[96px]">
                {group.group}:
              </span>
              {group.items.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => handleExampleClick(word)}
                  className={`px-2 py-0.5 text-xs border-b-2 transition-colors cursor-pointer ${
                    inputText.trim() === word
                      ? 'border-[var(--accent-lapis)] text-[var(--accent-lapis)] font-bold'
                      : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {word}
                </button>
              ))}
            </div>
          ))}
        </div>
        </div>
      </ElasticWaterSurface>

      {/* Сонгодог хоёр хуудас шиг залгагдсан талбар (Ирмэггүй нэгдмэл хүрээ) */}
      <ElasticWaterSurface className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)]">
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--line-hairline)]">
        {/* Оролтын талбар */}
        <div className="lg:col-span-6 flex flex-col">
          <div className="px-4 py-2.5 border-b border-[var(--line-hairline)] bg-[var(--bg-subtle)]/40 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--ink-primary)]">
              {direction === 'cyr-to-trad' ? 'Кирилл монгол бичвэр' : 'Үндэсний бичиг (Босоо / Юникод)'}
            </span>
            <div className="flex items-center gap-2">
              {direction === 'trad-to-cyr' && (
                <button
                  type="button"
                  onClick={() => setShowPalette((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border cursor-pointer ${
                    showPalette
                      ? 'bg-[var(--accent-lapis)] text-white border-transparent'
                      : 'bg-[var(--bg-canvas)] text-[var(--ink-secondary)] border-[var(--line-hairline)]'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  Үсгийн самбар
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setInputText('');
                  setSelectedHomographs({});
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[var(--bg-canvas)] text-[var(--ink-muted)] border border-[var(--line-hairline)] hover:text-[var(--accent-seal)] cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                Цэвэрлэх
              </button>
            </div>
          </div>

          {direction === 'trad-to-cyr' && showPalette && (
            <div className="p-3 bg-[var(--bg-canvas)] border-b border-[var(--line-hairline)] flex flex-wrap gap-1">
              {TRAD_PALETTE.map((ch, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setInputText((prev) => prev + ch)}
                  title={ch === ' ' ? 'Салж бичих зай (U+202F)' : ch === '᠎' ? 'Орхиц (U+180E)' : ch}
                  className="w-8 h-9 bg-[var(--bg-surface)] border border-[var(--line-hairline)] hover:border-[var(--accent-lapis)] flex items-center justify-center mongol-inline text-lg cursor-pointer text-[var(--ink-primary)]"
                >
                  {ch === ' ' ? '⎵' : ch === '᠎' ? '◌' : ch}
                </button>
              ))}
            </div>
          )}

          <div className="p-5 flex-1 flex flex-col">
            <textarea
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                setSelectedHomographs({});
              }}
              rows={8}
              placeholder={
                direction === 'cyr-to-trad'
                  ? 'Орчуулах үг, өгүүлбэр эсвэл цогцолбороо энд бичнэ үү...'
                  : 'Үндэсний бичгийн өгүүлбэрээ энд оруулна уу...'
              }
              className={`w-full flex-1 min-h-[240px] resize-y bg-transparent focus:outline-none text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/70 leading-relaxed ${
                direction === 'trad-to-cyr' ? 'mongol-inline text-2xl' : 'text-base sm:text-lg'
              }`}
            />
          </div>
        </div>

        {/* Гаралтын талбар (Холбоотой босоо бичиг эсвэл Кирилл) */}
        <div className="lg:col-span-6 flex flex-col">
          <div className="px-4 py-2.5 border-b border-[var(--line-hairline)] bg-[var(--bg-subtle)]/40 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--ink-primary)]">
              {direction === 'cyr-to-trad' ? 'Босоо бичиг (Үндэсний бичиг)' : 'Кирилл хөрвүүлэлт'}
            </span>

            <div className="flex items-center gap-2">
              {direction === 'cyr-to-trad' && (
                <div className="flex items-center border border-[var(--line-hairline)] bg-[var(--bg-canvas)] divide-x divide-[var(--line-hairline)] text-[11px]">
                  {[
                    { id: 'md', label: 'А' },
                    { id: 'lg', label: 'А+' },
                    { id: 'xl', label: 'А++' },
                  ].map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => setTextSize(sz.id)}
                      className={`px-2 py-1 font-medium cursor-pointer ${
                        textSize === sz.id
                          ? 'bg-[var(--accent-lapis)] text-white'
                          : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={handleCopy}
                disabled={!effectiveOutput}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[var(--accent-lapis)] text-white hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Хуулагдлаа' : 'Хуулах'}
              </button>
            </div>
          </div>

          <div
            className={`p-5 flex-1 min-h-[260px] max-h-[380px] overflow-x-auto overflow-y-hidden scroll-parchment ${
              direction === 'cyr-to-trad' && fontStyle === 'brush' ? 'calligraphy-paper' : 'bg-[var(--bg-canvas)]/55'
            }`}
          >
            {effectiveOutput.trim() ? (
              direction === 'cyr-to-trad' ? (
                <div
                  className={`mongol-vertical h-full min-h-[220px] max-h-[330px] py-1 ${sizeClass} ${fontClass} select-text`}
                >
                  {effectiveOutput}
                </div>
              ) : (
                <div className="text-lg sm:text-xl font-medium text-[var(--ink-primary)] leading-relaxed whitespace-pre-wrap">
                  {effectiveOutput}
                </div>
              )
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[var(--ink-muted)]">
                Орчуулгын үр дүн энд харагдана.
              </div>
            )}
          </div>

          {showGalig && effectiveGalig.trim() && (
            <div className="px-4 py-2.5 border-t border-[var(--line-hairline)] bg-[var(--bg-subtle)]/35 flex items-start justify-between gap-3">
              <div className="text-xs leading-relaxed">
                <span className="font-bold text-[var(--accent-lapis)] mr-2">Галиг:</span>
                <span className="text-[var(--ink-primary)] font-medium select-text whitespace-pre-wrap">
                  {effectiveGalig}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyGalig}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] shrink-0 cursor-pointer"
              >
                {copiedGalig ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copiedGalig ? 'Хууллаа' : 'Галиг хуулах'}
              </button>
            </div>
          )}
        </div>
      </div>
      </ElasticWaterSurface>

      <UlziiDivider label="Үгийн бүтцийн задлал" />

      <MorphologicalXRay
        tokens={result.tokens}
        fontStyle={fontClass}
        selectedHomographs={selectedHomographs}
        onSelectHomograph={handleSelectHomograph}
      />
    </div>
  );
}
