import React, { useState } from 'react';
import { GripVertical, Layers, Sparkles } from 'lucide-react';
import lettersData from '../data/letters.json' with { type: 'json' };
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const POSITIONS = [
  { id: 'initial', label: 'Эхэн', desc: 'Үгийн эхэнд орсон хэлбэр' },
  { id: 'medial', label: 'Дунд', desc: 'Үгийн дунд холбогдох хэлбэр' },
  { id: 'final', label: 'Адгийн', desc: 'Үгийн төгсгөлд орсон хэлбэр' },
];

const STROKE_COLORS = {
  титим: 'border-[var(--accent-lapis)]/50 bg-[var(--accent-lapis)]/10 text-[var(--accent-lapis)]',
  шүд: 'border-[var(--accent-gold)]/55 bg-[var(--accent-gold)]/12 text-[var(--accent-gold)]',
  шилбэ: 'border-[var(--accent-jade)]/50 bg-[var(--accent-jade)]/10 text-[var(--accent-jade)]',
  гэдэс: 'border-[var(--accent-seal)]/50 bg-[var(--accent-seal)]/10 text-[var(--accent-seal)]',
  нум: 'border-[var(--accent-lapis)]/45 bg-[var(--accent-lapis)]/8 text-[var(--accent-lapis)]',
  сүүл: 'border-[var(--accent-jade)]/45 bg-[var(--accent-jade)]/8 text-[var(--accent-jade)]',
  орхиц: 'border-[var(--accent-seal)]/45 bg-[var(--accent-seal)]/8 text-[var(--accent-seal)]',
  эвэр: 'border-[var(--accent-gold)]/45 bg-[var(--accent-gold)]/10 text-[var(--accent-gold)]',
  завж: 'border-[var(--accent-lapis)]/45 bg-[var(--accent-lapis)]/10 text-[var(--accent-lapis)]',
  цэг: 'border-[var(--line-strong)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]',
};

export default function LetterLab({ fontStyle }) {
  const vowels = lettersData.letters.filter((l) => l.category === 'vowel');
  const consonants = lettersData.letters.filter((l) => l.category === 'consonant');
  const [selectedId, setSelectedId] = useState(lettersData.letters[0].id);
  const [position, setPosition] = useState('initial');
  const [selectedStroke, setSelectedStroke] = useState(null);
  const [dragOverPos, setDragOverPos] = useState(null);

  const letter = lettersData.letters.find((l) => l.id === selectedId) || lettersData.letters[0];
  const activeStrokes = letter.strokes[position] || [];
  const currentExample = letter.examples[position];
  const fontClass = getMongolFontClass(fontStyle);

  function handleSelectLetter(id) {
    setSelectedId(id);
    setSelectedStroke(null);
  }

  function handleSelectPosition(posId) {
    setPosition(posId);
    setSelectedStroke(null);
  }

  return (
    <div className="space-y-6">
      {/* Цагаан толгойн сонголт */}
      <div className="border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">
              Үсэг судлал ба байрлалын хувирал
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Үсэг сонгоод «Эхэн / Дунд / Адгийн» байрлал руу дарж эсвэл чирж оруулан зурлага бүрийг шинжилнэ үү.
            </p>
          </div>
          <span className="text-xs px-3 py-1 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]">
            Нийт {lettersData.letters.length} үсэг
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[var(--accent-lapis)]">Үндсэн 7 эгшиг:</div>
          <div className="flex flex-wrap gap-1.5">
            {vowels.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectLetter(item.id)}
                className={`px-3 py-1.5 border text-left transition-colors cursor-pointer flex items-center gap-2 ${
                  item.id === letter.id
                    ? 'bg-[var(--accent-lapis)] text-white border-transparent'
                    : 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] border-[var(--line-hairline)] hover:border-[var(--accent-lapis)]'
                }`}
              >
                <span className="font-bold text-sm">{item.cyrillic}</span>
                <span className="mongol-inline text-lg">{item.traditional}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[var(--accent-gold)]">Гийгүүлэгч үсгүүд:</div>
          <div className="flex flex-wrap gap-1.5">
            {consonants.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectLetter(item.id)}
                className={`px-2.5 py-1.5 border text-left transition-colors cursor-pointer flex items-center gap-1.5 ${
                  item.id === letter.id
                    ? 'bg-[var(--accent-lapis)] text-white border-transparent'
                    : 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] border-[var(--line-hairline)] hover:border-[var(--accent-lapis)]'
                }`}
              >
                <span className="font-bold text-xs">{item.cyrillic}</span>
                <span className="mongol-inline text-base">{item.traditional}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Интерактив хуудас */}
      <div className="mongol-corner-frame grid grid-cols-1 lg:grid-cols-12 border border-[var(--line-hairline)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--line-hairline)]">
        {/* Зүүн тал */}
        <div className="lg:col-span-5 p-5 flex flex-col justify-between space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold px-2.5 py-0.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]">
                {letter.category === 'vowel' ? 'Эгшиг үсэг' : 'Гийгүүлэгч'} • {letter.harmony}
              </span>
              <h3 className="font-serif-mn text-2xl font-bold text-[var(--ink-primary)] mt-2">
                {letter.name} ({letter.cyrillic})
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">Юникод код: {letter.codepoint}</p>
            </div>

            <div
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', letter.id);
              }}
              title="Эхэн / Дунд / Адгийн байрлал руу чирч оруулна уу"
              className="px-3.5 py-2.5 bg-[var(--bg-canvas)] border-2 border-dashed border-[var(--accent-gold)]/60 flex items-center gap-2 cursor-grab active:cursor-grabbing hover:border-[var(--accent-lapis)]"
            >
              <GripVertical className="w-4 h-4 text-[var(--accent-gold)]" />
              <span className={`mongol-vertical text-3xl ${fontClass}`}>
                {formatMongolForDisplay(letter.forms.isolated, fontStyle)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 border border-[var(--line-hairline)] divide-x divide-[var(--line-hairline)]">
            {POSITIONS.map((pos) => {
              const isSelected = position === pos.id;
              const isDragTarget = dragOverPos === pos.id;
              return (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => handleSelectPosition(pos.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverPos(pos.id);
                  }}
                  onDragLeave={() => setDragOverPos(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverPos(null);
                    handleSelectPosition(pos.id);
                  }}
                  className={`p-3 text-center transition-colors cursor-pointer flex flex-col items-center justify-center gap-2 min-h-[115px] ${
                    isSelected
                      ? 'bg-[var(--accent-lapis)]/10 border-b-2 border-b-[var(--accent-lapis)]'
                      : isDragTarget
                      ? 'bg-[var(--accent-gold)]/15'
                      : 'bg-[var(--bg-canvas)]/50 hover:bg-[var(--bg-canvas)]'
                  }`}
                >
                  <span className="text-xs font-bold text-[var(--ink-primary)]">{pos.label}</span>
                  <div className={`mongol-vertical text-3xl py-1 ${fontClass}`}>
                    {formatMongolForDisplay(letter.forms[pos.id], fontStyle)}
                  </div>
                </button>
              );
            })}
          </div>

          {currentExample && (
            <div className="p-4 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[var(--ink-muted)]">
                  {POSITIONS.find((p) => p.id === position)?.label} байрлалын жишээ үг:
                </div>
                <div className="text-lg font-bold text-[var(--ink-primary)] mt-0.5">
                  {currentExample.cyrillic}
                </div>
                <div className="text-xs text-[var(--ink-secondary)]">Утга: {currentExample.meaning}</div>
              </div>
              <div className={`mongol-vertical text-3xl px-3 py-2 bg-[var(--bg-surface)] border border-[var(--line-hairline)] min-h-[78px] flex items-center ${fontClass}`}>
                {formatMongolForDisplay(currentExample.traditional, fontStyle)}
              </div>
            </div>
          )}
        </div>

        {/* Баруун тал */}
        <div className="lg:col-span-7 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[var(--accent-seal)]" />
              <h4 className="font-serif-mn font-bold text-base text-[var(--ink-primary)]">
                Зурлагын махбод ба бичлэгийн онцлог
              </h4>
            </div>
            <span className="text-xs font-semibold px-3 py-1 border border-[var(--accent-lapis)]/40 bg-[var(--accent-lapis)]/10 text-[var(--accent-lapis)]">
              {POSITIONS.find((p) => p.id === position)?.label} байрлал
            </span>
          </div>

            <div className={`border border-[var(--line-hairline)] p-6 flex flex-col sm:flex-row items-center gap-6 ${fontStyle === 'brush' || fontStyle === 'dashtseden' ? 'calligraphy-paper' : 'bg-[var(--bg-canvas)]/55'}`}>
              <div className="w-28 h-36 bg-[var(--bg-surface)] border border-[var(--line-hairline)] flex items-center justify-center shrink-0">
                <div className={`mongol-vertical text-6xl ${fontClass}`}>
                  {formatMongolForDisplay(letter.forms[position], fontStyle)}
                </div>
              </div>
            <div className="space-y-3 flex-1">
              <div className="text-xs font-semibold text-[var(--ink-muted)]">
                Энэ байрлалд орсон махбодууд (дарж тайлбар харна уу):
              </div>
              <div className="flex flex-wrap gap-2">
                {activeStrokes.map((st) => {
                  const colorCls = STROKE_COLORS[st] || 'border-[var(--line-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]';
                  const isActive = selectedStroke === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSelectedStroke(isActive ? null : st)}
                      className={`px-3.5 py-1.5 border text-xs font-bold transition-all cursor-pointer ${colorCls} ${
                        isActive ? 'ring-1 ring-[var(--accent-lapis)]' : ''
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                {letter.strokeNotes[position]}
              </p>
            </div>
          </div>

          <div className="p-4 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
              <Sparkles className="w-4 h-4 text-[var(--accent-gold)]" />
              {selectedStroke
                ? `«${selectedStroke}» махбодын тайлбар`
                : 'Үсгийн махбодуудын ерөнхий тайлбар'}
            </div>
            {selectedStroke ? (
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                {lettersData.strokeGlossary[selectedStroke]}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {Object.entries(lettersData.strokeGlossary).map(([name, desc]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSelectedStroke(name)}
                    className="p-2.5 bg-[var(--bg-surface)] border border-[var(--line-hairline)] text-left hover:border-[var(--accent-lapis)] cursor-pointer"
                  >
                    <span className="font-bold text-[var(--accent-lapis)]">{name}:</span>{' '}
                    <span className="text-[var(--ink-secondary)]">{desc}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
