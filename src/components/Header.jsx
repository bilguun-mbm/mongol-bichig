import React from 'react';
import { BookOpen, Feather, Grid3X3, Languages, Sparkles, CheckSquare } from 'lucide-react';
import { AlkhanKheeStrip, TamgaSeal } from './TraditionalPatternsSVG.jsx';

const NAV_ITEMS = [
  { id: 'translator', label: 'Орчуулагч', icon: Languages },
  { id: 'letters', label: 'Үсэг судлал', icon: Feather },
  { id: 'syllables', label: 'Үеийн хүснэгт', icon: Grid3X3 },
  { id: 'quiz', label: 'Дасгал ажил', icon: CheckSquare },
  { id: 'dictionary', label: 'Толь бичиг', icon: BookOpen },
];

export default function Header({ activeTab, onChangeTab, fontStyle, onToggleFontStyle }) {
  return (
    <header className="sticky top-0 z-30 bg-[#F8F5EE]/95 backdrop-blur-md border-b border-[#E5DEC9]">
      <AlkhanKheeStrip color="#C2831A" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Лого болон гарчиг */}
          <button
            type="button"
            onClick={() => onChangeTab('translator')}
            className="flex items-center gap-3 text-left group cursor-pointer"
          >
            <TamgaSeal className="w-10 h-10 shrink-0 transition-transform group-hover:scale-105" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif-mn text-lg sm:text-xl font-bold tracking-tight text-[#1C1917]">
                  Монгол Бичиг
                </h1>
                <span className="mongol-inline text-base text-[#B91C1C] hidden sm:inline">
                  ᠮᠣᠩᠭᠣᠯ ᠪᠢᠴᠢᠭ
                </span>
              </div>
              <p className="text-xs text-[#57534E]">
                Үндэсний бичгийн орчуулагч ба задлан шинжлэх сургалтын талбар
              </p>
            </div>
          </button>

          {/* Фонтын горим: Хэвлэмэл / Бийрийн бичлэг */}
          <div className="flex items-center gap-1.5 bg-[#EFE9DC] p-1 rounded-xl border border-[#E5DEC9]">
            <span className="text-[11px] font-medium text-[#57534E] px-2 hidden md:inline">
              Бичгийн хэв:
            </span>
            <button
              type="button"
              onClick={() => onToggleFontStyle('print')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                fontStyle === 'print'
                  ? 'bg-white text-[#1D4E89] shadow-sm border border-[#E5DEC9]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Хэвлэмэл
            </button>
            <button
              type="button"
              onClick={() => onToggleFontStyle('brush')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                fontStyle === 'brush'
                  ? 'bg-white text-[#B91C1C] shadow-sm border border-[#E5DEC9]'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Бийрийн бичлэг
            </button>
          </div>
        </div>

        {/* Үндсэн цэс */}
        <nav className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 scroll-parchment" aria-label="Үндсэн цэс">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1D4E89] text-white shadow-sm'
                    : 'bg-white/70 text-[#44403C] border border-[#E5DEC9] hover:bg-white hover:border-[#C2831A]/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
