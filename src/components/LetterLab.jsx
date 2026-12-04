import React, { useState } from 'react';
import { GripVertical, Layers, Sparkles } from 'lucide-react';
import lettersData from '../data/letters.json' with { type: 'json' };

const POSITIONS = [
  { id: 'initial', label: 'Эхэн', desc: 'Үгийн эхэнд орсон хэлбэр' },
  { id: 'medial', label: 'Дунд', desc: 'Үгийн дунд холбогдох хэлбэр' },
  { id: 'final', label: 'Адгийн', desc: 'Үгийн төгсгөлд орсон хэлбэр' },
];

const STROKE_COLORS = {
  титим: 'bg-[#1D4E89]/10 text-[#1D4E89] border-[#1D4E89]/30',
  шүд: 'bg-[#C2831A]/12 text-[#8F5D0B] border-[#C2831A]/35',
  шилбэ: 'bg-[#047857]/10 text-[#047857] border-[#047857]/30',
  гэдэс: 'bg-[#B91C1C]/10 text-[#991B1B] border-[#B91C1C]/30',
  нум: 'bg-[#7C3AED]/10 text-[#5B21B6] border-[#7C3AED]/30',
  сүүл: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
  орхиц: 'bg-[#BE123C]/10 text-[#9F1239] border-[#BE123C]/30',
  эвэр: 'bg-[#B45309]/10 text-[#92400E] border-[#B45309]/30',
  завж: 'bg-[#4338CA]/10 text-[#3730A3] border-[#4338CA]/30',
  цэг: 'bg-[#1C1917]/10 text-[#1C1917] border-[#1C1917]/30',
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
  const fontClass = fontStyle === 'brush' ? 'mongol-font-brush' : 'mongol-font-print';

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
      <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-mn text-lg font-bold text-[#1C1917]">
              Үсэг судлал ба байрлалын хувирал
            </h2>
            <p className="text-xs text-[#57534E]">
              Үсэг сонгоод «Эхэн / Дунд / Адгийн» байрлал руу дарж эсвэл чирж оруулан зурлага бүрийг шинжилнэ үү.
            </p>
          </div>
          <span className="text-xs px-3 py-1 rounded-full bg-[#F8F5EE] border border-[#E5DEC9] text-[#57534E]">
            Нийт {lettersData.letters.length} үсэг
          </span>
        </div>

        {/* Эгшиг */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#1D4E89]">Үндсэн 7 эгшиг:</div>
          <div className="flex flex-wrap gap-1.5">
            {vowels.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectLetter(item.id)}
                className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                  item.id === letter.id
                    ? 'bg-[#1D4E89] text-white border-[#1D4E89] shadow-sm'
                    : 'bg-[#F8F5EE] text-[#1C1917] border-[#E5DEC9] hover:bg-white'
                }`}
              >
                <span className="font-bold text-sm">{item.cyrillic}</span>
                <span className={`mongol-inline text-lg ${item.id === letter.id ? 'text-white' : ''}`}>
                  {item.traditional}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Гийгүүлэгч */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#8F5D0B]">Гийгүүлэгч үсгүүд:</div>
          <div className="flex flex-wrap gap-1.5">
            {consonants.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectLetter(item.id)}
                className={`px-2.5 py-1.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-1.5 ${
                  item.id === letter.id
                    ? 'bg-[#1D4E89] text-white border-[#1D4E89] shadow-sm'
                    : 'bg-[#F8F5EE] text-[#1C1917] border-[#E5DEC9] hover:bg-white'
                }`}
              >
                <span className="font-bold text-xs">{item.cyrillic}</span>
                <span className={`mongol-inline text-base ${item.id === letter.id ? 'text-white' : ''}`}>
                  {item.traditional}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Интерактив "Prettyprint" үсгийн карт */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Зүүн карт: Үсэг чирэх ба хэлбэр хувирал */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E5DEC9] p-5 shadow-sm flex flex-col justify-between space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#EFE9DC] text-[#57534E]">
                {letter.category === 'vowel' ? 'Эгшиг үсэг' : 'Гийгүүлэгч'} • {letter.harmony}
              </span>
              <h3 className="font-serif-mn text-2xl font-bold text-[#1C1917] mt-2">
                {letter.name} ({letter.cyrillic})
              </h3>
              <p className="text-xs text-[#786B59] mt-0.5">Юникод код: {letter.codepoint}</p>
            </div>

            {/* Чирэх боломжтой үсгийн хайрцаг */}
            <div
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', letter.id);
              }}
              title="Эхэн / Дунд / Адгийн байрлал руу чирч оруулна уу"
              className="px-3.5 py-2.5 rounded-xl bg-[#FBF8F1] border-2 border-dashed border-[#C2831A]/60 flex items-center gap-2 cursor-grab active:cursor-grabbing hover:border-[#1D4E89]"
            >
              <GripVertical className="w-4 h-4 text-[#C2831A]" />
              <span className={`mongol-vertical text-3xl ${fontClass}`}>{letter.forms.isolated}</span>
            </div>
          </div>

          {/* 3 байрлалд хувирах интерактив товч + чирж тавих талбар */}
          <div className="grid grid-cols-3 gap-2">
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
                  className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 min-h-[115px] ${
                    isSelected
                      ? 'bg-[#1D4E89]/8 border-[#1D4E89] ring-2 ring-[#1D4E89]/25'
                      : isDragTarget
                      ? 'bg-[#C2831A]/15 border-[#C2831A]'
                      : 'bg-[#F8F5EE] border-[#E5DEC9] hover:bg-white'
                  }`}
                >
                  <span className="text-xs font-bold text-[#1C1917]">{pos.label}</span>
                  <div className={`mongol-vertical text-3xl py-1 ${fontClass}`}>
                    {letter.forms[pos.id]}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Жишээ үг */}
          {currentExample && (
            <div className="p-4 rounded-xl bg-[#FBF8F1] border border-[#E5DEC9] flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#786B59]">
                  {POSITIONS.find((p) => p.id === position)?.label} байрлалын жишээ үг:
                </div>
                <div className="text-lg font-bold text-[#1C1917] mt-0.5">
                  {currentExample.cyrillic}
                </div>
                <div className="text-xs text-[#57534E]">Утга: {currentExample.meaning}</div>
              </div>
              <div className={`mongol-vertical text-3xl px-3 py-2 rounded-xl bg-white border border-[#E5DEC9] min-h-[78px] flex items-center ${fontClass}`}>
                {currentExample.traditional}
              </div>
            </div>
          )}
        </div>

        {/* Баруун карт: Том харагдац ба Махбодын задлал */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5DEC9] p-5 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#B91C1C]" />
              <h4 className="font-serif-mn font-bold text-base text-[#1C1917]">
                Зурлагын махбод ба бичлэгийн онцлог
              </h4>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#1D4E89]/10 text-[#1D4E89]">
              {POSITIONS.find((p) => p.id === position)?.label} байрлал
            </span>
          </div>

          {/* Том босоо танилцуулга */}
          <div className={`rounded-2xl border border-[#E5DEC9] p-6 flex flex-col sm:flex-row items-center gap-6 ${fontStyle === 'brush' ? 'calligraphy-paper' : 'bg-[#FFFDF9]'}`}>
            <div className="w-28 h-36 rounded-2xl bg-white border border-[#E5DEC9] shadow-inner flex items-center justify-center shrink-0">
              <div className={`mongol-vertical text-6xl ${fontClass}`}>
                {letter.forms[position]}
              </div>
            </div>
            <div className="space-y-3 flex-1">
              <div className="text-xs font-semibold text-[#786B59]">
                Энэ байрлалд орсон махбодууд (дарж тайлбар харна уу):
              </div>
              <div className="flex flex-wrap gap-2">
                {activeStrokes.map((st) => {
                  const colorCls = STROKE_COLORS[st] || 'bg-[#F8F5EE] text-[#1C1917] border-[#E5DEC9]';
                  const isActive = selectedStroke === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSelectedStroke(isActive ? null : st)}
                      className={`px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${colorCls} ${
                        isActive ? 'ring-2 ring-offset-1 ring-[#1D4E89]' : ''
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
              <p className="text-sm text-[#44403C] leading-relaxed">
                {letter.strokeNotes[position]}
              </p>
            </div>
          </div>

          {/* Махбодын тайлбар толь */}
          <div className="p-4 rounded-xl bg-[#F8F5EE] border border-[#E5DEC9] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1C1917]">
              <Sparkles className="w-4 h-4 text-[#C2831A]" />
              {selectedStroke
                ? `«${selectedStroke}» махбодын тайлбар`
                : 'Үсгийн махбодуудын ерөнхий тайлбар'}
            </div>
            {selectedStroke ? (
              <p className="text-xs text-[#44403C] leading-relaxed">
                {lettersData.strokeGlossary[selectedStroke]}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {Object.entries(lettersData.strokeGlossary).map(([name, desc]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSelectedStroke(name)}
                    className="p-2.5 rounded-lg bg-white border border-[#E5DEC9] text-left hover:border-[#1D4E89]/50 cursor-pointer"
                  >
                    <span className="font-bold text-[#1D4E89]">{name}:</span>{' '}
                    <span className="text-[#44403C]">{desc}</span>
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
