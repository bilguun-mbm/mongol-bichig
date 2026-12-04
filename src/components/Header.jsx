import React from 'react';
import {
  BookOpen,
  BookMarked,
  CheckSquare,
  Feather,
  Grid3X3,
  Languages,
  ScanText,
  Sparkles,
} from 'lucide-react';
import { AlkhanKheeStrip } from './TraditionalPatternsSVG.jsx';
import SunMoonLogo from './SunMoonLogo.jsx';
import FlowingNav from './FlowingNav.jsx';

const NAV_ITEMS = [
  { id: 'translator', label: 'Орчуулагч', icon: Languages },
  { id: 'ocr', label: 'Зураг унших', icon: ScanText },
  { id: 'devsger', label: 'Дэвсгэр үсэг', icon: BookMarked },
  { id: 'letters', label: 'Үсэг судлал', icon: Feather },
  { id: 'syllables', label: 'Үеийн хүснэгт', icon: Grid3X3 },
  { id: 'quiz', label: 'Дасгал ажил', icon: CheckSquare },
  { id: 'dictionary', label: 'Толь бичиг', icon: BookOpen },
];

export default function Header({
  activeTab,
  onChangeTab,
  fontStyle,
  onToggleFontStyle,
  theme,
  onToggleTheme,
}) {
  return (
    <header className="sticky top-0 z-30 bg-[var(--bg-canvas)]/95 backdrop-blur-md border-b border-[var(--line-hairline)]">
      <AlkhanKheeStrip />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          {/* Нар → Сар хувирах уламжлалт лого ба гарчиг */}
          <div className="flex items-center gap-3.5">
            <SunMoonLogo theme={theme} onToggleTheme={onToggleTheme} />
            <button
              type="button"
              onClick={() => onChangeTab('translator')}
              className="text-left group cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <h1 className="font-serif-mn text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">
                  Монгол Бичиг
                </h1>
                <span className="mongol-inline text-base text-[var(--accent-seal)] hidden sm:inline">
                  ᠮᠣᠩᠭᠣᠯ ᠪᠢᠴᠢᠭ
                </span>
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                Үндэсний бичгийн орчуулагч, дэвсгэр үсгийн зүй ба зураг танигч
              </p>
            </button>
          </div>

          {/* 3 Фонтын сонголт: Хэвлэмэл / Сонгодог / Бийрийн бичлэг */}
          <div className="flex items-center border border-[var(--line-hairline)] bg-[var(--bg-surface)] divide-x divide-[var(--line-hairline)]">
            <span className="text-[11px] font-medium text-[var(--ink-muted)] px-2.5 hidden md:inline">
              Бичгийн хэв
            </span>
            {[
              { id: 'print', label: 'Хэвлэмэл' },
              { id: 'classic', label: 'Сонгодог' },
              { id: 'brush', label: 'Бийр', icon: true },
            ].map((item) => {
              const active = fontStyle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleFontStyle(item.id)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-lapis)] text-white'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {item.icon && <Sparkles className="w-3 h-3" />}
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Ус шиг урсах цэс */}
        <FlowingNav items={NAV_ITEMS} activeId={activeTab} onSelect={onChangeTab} />
      </div>
    </header>
  );
}
