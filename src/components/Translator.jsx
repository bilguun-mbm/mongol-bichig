import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Eraser, Keyboard, Sparkles } from 'lucide-react';
import { translateText } from '../engine/morphology.js';
import MorphologicalXRay from './MorphologicalXRay.jsx';
import { UlziiDivider } from './TraditionalPatternsSVG.jsx';

const QUICK_EXAMPLES = [
  { group: 'Уламжлалт', items: ['дээл', 'түүх', 'уул', 'хаан', 'нүүр', 'сүү', 'баатар', 'ерөөл'] },
  { group: 'Олон нөхцөлт', items: ['сургуулиудаасаа', 'ямааныхаа', 'модноосоо', 'дээлтэйгээ', 'сурагчдадаа', 'ажилчдын'] },
  { group: 'Ижил бичлэг', items: ['хар', 'хана', 'эр'] },
];

const QUICK_SENTENCE = 'Монгол улсын түүх, соёл, уламжлалт бичиг ба баатарлаг ард түмэн';

const TRAD_PALETTE = [
  'ᠠ', 'ᠡ', 'ᠢ', 'ᠣ', 'ᠤ', 'ᠥ', 'ᠦ',
  'ᠨ', 'ᠩ', 'ᠪ', 'ᠫ', 'ᠬ', 'ᠭ', 'ᠮ',
  'ᠯ', 'ᠰ', 'ᠱ', 'ᠲ', 'ᠳ', 'ᠴ', 'ᠵ',
  'ᠶ', 'ᠷ', 'ᠸ', '᠎', ' ',
];

export default function Translator({
  inputText,
  setInputText,
  direction,
  setDirection,
  fontStyle,
}) {
  const [copied, setCopied] = useState(false);
  const [textSize, setTextSize] = useState('lg'); // 'md' | 'lg' | 'xl'
  const [showPalette, setShowPalette] = useState(false);
  const [selectedHomographs, setSelectedHomographs] = useState({});

  const result = useMemo(() => translateText(inputText, direction), [inputText, direction]);

  // Хэрэв хэрэглэгч ижил бичлэгтэй үгийн хувилбар сонгосон бол гаралтын текстийг шинэчилнэ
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
      // meaningfulTokens дахь индексийг олох
      const meaningfulIndex = result.tokens
        .slice(0, mIdx + 1)
        .filter((t) => !t.isPunctuation && t.segments?.length > 0).length - 1;

      const choice = selectedHomographs[meaningfulIndex];
      if (choice && tok && !tok.isPunctuation) {
        const [, chosenTrad] = choice.split(':');
        const chosenCyr = choice.split(':')[0];
        out.push(direction === 'cyr-to-trad' ? chosenTrad.replace(/^\u202F/, '') : chosenCyr);
      } else {
        out.push(tok ? tok.output : part);
      }
      mIdx++;
    }
    return out.join('');
  }, [inputText, direction, result, selectedHomographs]);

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
  const fontClass = fontStyle === 'brush' ? 'mongol-font-brush' : 'mongol-font-print';

  return (
    <div className="space-y-6">
      {/* Дээд удирдлагын самбар: Чиглэл солих ба Түргэн жишээ */}
      <div className="bg-white rounded-2xl border border-[#E5DEC9] p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 bg-[#F8F5EE] p-1.5 rounded-xl border border-[#E5DEC9]">
            <button
              type="button"
              onClick={() => {
                setDirection('cyr-to-trad');
                setSelectedHomographs({});
              }}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                direction === 'cyr-to-trad'
                  ? 'bg-[#1D4E89] text-white shadow-sm'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Кирилл → Үндэсний бичиг
            </button>
            <button
              type="button"
              onClick={handleSwapDirection}
              title="Чиглэл солих"
              aria-label="Орчуулах чиглэл солих"
              className="p-2 rounded-lg text-[#57534E] hover:bg-white hover:text-[#1D4E89] transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('trad-to-cyr');
                setSelectedHomographs({});
              }}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                direction === 'trad-to-cyr'
                  ? 'bg-[#1D4E89] text-white shadow-sm'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Үндэсний бичиг → Кирилл
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleExampleClick(QUICK_SENTENCE)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[#FBF8F1] border border-[#E5DEC9] text-[#8F5D0B] hover:border-[#C2831A] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Жишээ өгүүлбэр турших
          </button>
        </div>

        {/* Түргэн жишээ үгс */}
        <div className="space-y-2 pt-1">
          {QUICK_EXAMPLES.map((group) => (
            <div key={group.group} className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#786B59] min-w-[96px]">
                {group.group}:
              </span>
              {group.items.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => handleExampleClick(word)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    inputText.trim() === word
                      ? 'bg-[#1D4E89] text-white border-[#1D4E89]'
                      : 'bg-[#F8F5EE] text-[#44403C] border-[#E5DEC9] hover:bg-white hover:border-[#1D4E89]/40'
                  }`}
                >
                  {word}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Орчуулагчийн хоёр багана (Bento Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Оролтын талбар */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E5DEC9] shadow-sm flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-[#FBF8F1] border-b border-[#E5DEC9] flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#1C1917]">
              {direction === 'cyr-to-trad' ? 'Кирилл монгол бичвэр' : 'Үндэсний бичиг (Босоо / Юникод)'}
            </span>
            <div className="flex items-center gap-1.5">
              {direction === 'trad-to-cyr' && (
                <button
                  type="button"
                  onClick={() => setShowPalette((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                    showPalette
                      ? 'bg-[#1D4E89] text-white border-[#1D4E89]'
                      : 'bg-white text-[#44403C] border-[#E5DEC9]'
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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-white text-[#57534E] border border-[#E5DEC9] hover:text-[#B91C1C] cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                Цэвэрлэх
              </button>
            </div>
          </div>

          {direction === 'trad-to-cyr' && showPalette && (
            <div className="p-3 bg-[#F8F5EE] border-b border-[#E5DEC9] flex flex-wrap gap-1.5">
              {TRAD_PALETTE.map((ch, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setInputText((prev) => prev + ch)}
                  title={ch === ' ' ? 'Салж бичих зай (U+202F)' : ch === '᠎' ? 'Орхиц (U+180E)' : ch}
                  className="w-8 h-9 rounded-lg bg-white border border-[#E5DEC9] hover:border-[#1D4E89] flex items-center justify-center mongol-inline text-lg cursor-pointer"
                >
                  {ch === ' ' ? '⎵' : ch === '᠎' ? '◌' : ch}
                </button>
              ))}
            </div>
          )}

          <div className="p-4 flex-1 flex flex-col">
            <textarea
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                setSelectedHomographs({});
              }}
              rows={7}
              placeholder={
                direction === 'cyr-to-trad'
                  ? 'Орчуулах үг эсвэл өгүүлбэрээ энд бичнэ үү (жишээ нь: сургуулиудаасаа, дээл, түүх)...'
                  : 'Үндэсний бичгийн үгээ энд оруулна уу (жишээ нь: ᠳᠡᠪᠡᠯ, ᠮᠣᠳᠤᠨ ᠤ)...'
              }
              className={`w-full flex-1 min-h-[210px] resize-y bg-transparent focus:outline-none text-[#1C1917] placeholder:text-[#A8A29E] leading-relaxed ${
                direction === 'trad-to-cyr' ? 'mongol-inline text-2xl' : 'text-base sm:text-lg'
              }`}
            />
          </div>
        </div>

        {/* Гаралтын талбар (Босоо бичиг эсвэл Кирилл) */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#E5DEC9] shadow-sm flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-[#FBF8F1] border-b border-[#E5DEC9] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#1C1917]">
              {direction === 'cyr-to-trad' ? 'Босоо бичиг (Үндэсний бичиг)' : 'Кирилл хөрвүүлэлт'}
            </span>

            <div className="flex items-center gap-2">
              {direction === 'cyr-to-trad' && (
                <div className="flex items-center gap-1 bg-white rounded-lg border border-[#E5DEC9] p-0.5 text-[11px]">
                  {[
                    { id: 'md', label: 'А' },
                    { id: 'lg', label: 'А+' },
                    { id: 'xl', label: 'А++' },
                  ].map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => setTextSize(sz.id)}
                      className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                        textSize === sz.id ? 'bg-[#1D4E89] text-white' : 'text-[#57534E]'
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
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-[#1D4E89] text-white hover:bg-[#163C6B] transition-colors cursor-pointer disabled:opacity-40"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Хуулагдлаа' : 'Хуулах'}
              </button>
            </div>
          </div>

          <div
            className={`p-5 flex-1 min-h-[245px] max-h-[340px] overflow-x-auto overflow-y-hidden scroll-parchment ${
              direction === 'cyr-to-trad' && fontStyle === 'brush' ? 'calligraphy-paper' : 'bg-[#FFFDF9]'
            }`}
          >
            {effectiveOutput.trim() ? (
              direction === 'cyr-to-trad' ? (
                <div
                  className={`mongol-vertical h-full min-h-[205px] max-h-[295px] py-1 ${sizeClass} ${fontClass} select-text`}
                >
                  {effectiveOutput}
                </div>
              ) : (
                <div className="text-lg sm:text-xl font-medium text-[#1C1917] leading-relaxed whitespace-pre-wrap">
                  {effectiveOutput}
                </div>
              )
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[#A8A29E]">
                Орчуулгын үр дүн энд харагдана.
              </div>
            )}
          </div>
        </div>
      </div>

      <UlziiDivider label="Үгийн бүтцийн задлал" />

      {/* Морфологийн X-Ray бүрэлдэхүүн */}
      <MorphologicalXRay
        tokens={result.tokens}
        fontStyle={fontStyle}
        selectedHomographs={selectedHomographs}
        onSelectHomograph={handleSelectHomograph}
      />
    </div>
  );
}
