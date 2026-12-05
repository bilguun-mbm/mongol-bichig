import React from 'react';
import {
  BookOpen,
  BookMarked,
  Feather,
  GraduationCap,
  Grid3X3,
  Languages,
  ScanText,
  Sparkles,
  Timer,
} from 'lucide-react';
import { AlkhanKheeStrip } from './TraditionalPatternsSVG.jsx';
import SunMoonLogo from './SunMoonLogo.jsx';
import WaterFlowTabs from './WaterFlowTabs.jsx';

const NAV_ITEMS = [
  { id: 'translator', label: 'Орчуулагч', icon: Languages },
  { id: 'ocr', label: 'Зураг унших', icon: ScanText },
  { id: 'reading', label: 'Уншлага', icon: Timer },
  { id: 'curriculum', label: 'Сурах бичиг', icon: GraduationCap },
  { id: 'devsger', label: 'Дэвсгэр үсэг', icon: BookMarked },
  { id: 'letters', label: 'Үсэг судлал', icon: Feather },
  { id: 'syllables', label: 'Үеийн хүснэгт', icon: Grid3X3 },
  { id: 'dictionary', label: 'Толь бичиг', icon: BookOpen },
];

const FONT_STYLE_ITEMS = [
  { id: 'print', label: 'Хэвлэмэл' },
  { id: 'classic', label: 'Сонгодог' },
  { id: 'brush', label: 'Бийр', icon: Sparkles },
  { id: 'dashtseden', label: 'Дашцэдэн', icon: Feather },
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
                  ᠮᠣᠩᠭᠤᠯ ᠪᠢᠴᠢᠭ
                </span>
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                Үндэсний бичгийн орчуулагч, сурах бичиг, уншлага ба зураг танигч
              </p>
            </button>
          </div>

          {/* Бичгийн хэв — Ус шиг урсах таб */}
          <div className="flex items-center gap-2 border border-[var(--line-hairline)] bg-[var(--bg-surface)] pl-3 pr-1 py-0.5 rounded-full">
            <span className="text-[11px] font-medium text-[var(--ink-muted)] hidden md:inline">
              Бичгийн хэв:
            </span>
            <WaterFlowTabs
              items={FONT_STYLE_ITEMS}
              activeId={fontStyle}
              onSelect={onToggleFontStyle}
              size="sm"
              ariaLabel="Бичгийн хэв сонгох"
            />
          </div>
        </div>

        {/* Үндсэн цэс — Ус шиг урсах таб (зузаан зураасгүй) */}
        <div className="border-t border-[var(--line-hairline)]">
          <WaterFlowTabs
            items={NAV_ITEMS}
            activeId={activeTab}
            onSelect={onChangeTab}
            ariaLabel="Үндсэн цэс"
          />
        </div>
      </div>
    </header>
  );
}
