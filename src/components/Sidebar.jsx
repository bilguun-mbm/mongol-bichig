import React from 'react';
import {
  BookMarked,
  BookOpen,
  Feather,
  GraduationCap,
  Grid3X3,
  Languages,
  PanelLeftClose,
  PanelLeftOpen,
  ScanText,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import SunMoonLogo from './SunMoonLogo.jsx';
import GaligtanLogo from './GaligtanLogo.jsx';

export const NAV_ITEMS = [
  { id: 'translator', label: 'Орчуулагч', icon: Languages },
  { id: 'ocr', label: 'Зураг унших', icon: ScanText },
  { id: 'reading', label: 'Уншлага', icon: Timer },
  { id: 'curriculum', label: 'Сурах бичиг', icon: GraduationCap },
  { id: 'devsger', label: 'Дэвсгэр үсэг', icon: BookMarked },
  { id: 'letters', label: 'Үсэг судлал', icon: Feather },
  { id: 'syllables', label: 'Үеийн хүснэгт', icon: Grid3X3 },
  { id: 'dictionary', label: 'Толь бичиг', icon: BookOpen },
];

export const FONT_STYLE_ITEMS = [
  { id: 'print', label: 'Хэвлэмэл' },
  { id: 'classic', label: 'Сонгодог' },
  { id: 'brush', label: 'Бийр', icon: Sparkles },
  { id: 'dashtseden', label: 'Дашцэдэн', icon: Feather },
];

export default function Sidebar({
  activeTab,
  onChangeTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  fontStyle,
  onToggleFontStyle,
  theme,
  onToggleTheme,
}) {
  function handleSelectTab(id) {
    onChangeTab(id);
    if (onCloseMobile) onCloseMobile();
  }

  function handleCycleFont() {
    const idx = FONT_STYLE_ITEMS.findIndex((f) => f.id === fontStyle);
    const next = FONT_STYLE_ITEMS[(idx + 1) % FONT_STYLE_ITEMS.length];
    onToggleFontStyle(next.id);
  }

  const sidebarContent = (isMobileDrawer = false) => {
    const isCollapsed = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full bg-[var(--bg-surface)] border-r border-[var(--line-hairline)] select-none">
        {/* Дээд хэсэг: Нар/Сар + Галигтан лого + Хураах/Дэлгэх товч */}
        <div
          className={`flex items-center border-b border-[var(--line-hairline)] transition-all ${
            isCollapsed ? 'flex-col gap-2.5 py-3.5 px-2' : 'justify-between gap-2 px-3.5 py-4'
          }`}
        >
          <div className={`flex items-center gap-2.5 min-w-0 ${isCollapsed ? 'justify-center' : ''}`}>
            <SunMoonLogo theme={theme} onToggleTheme={onToggleTheme} />
            {!isCollapsed && (
              <button
                type="button"
                onClick={() => handleSelectTab('translator')}
                className="text-left cursor-pointer min-w-0 pt-1 overflow-hidden"
              >
                <GaligtanLogo showTraditional={false} />
              </button>
            )}
          </div>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Цэс хаах"
              title="Цэс хаах"
              className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-[var(--line-hairline)] bg-[var(--bg-canvas)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Цэс дэлгэх' : 'Цэс хураах'}
              title={isCollapsed ? 'Цэс дэлгэх' : 'Цэс хураах'}
              className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--accent-lapis)] border border-[var(--line-hairline)] bg-[var(--bg-canvas)] cursor-pointer shrink-0 transition-colors"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Хураасан үед дүрэлзэх жижиг "Г" тэмдэг */}
        {isCollapsed && (
          <div className="py-2 flex justify-center border-b border-[var(--line-hairline)]/60">
            <button
              type="button"
              onClick={() => handleSelectTab('translator')}
              title="Галигтан"
              className="font-galigtan-logo text-2xl font-bold gal-flame-text cursor-pointer"
            >
              Г
            </button>
          </div>
        )}

        {/* Босоо цэсний жагсаалт */}
        <nav aria-label="Үндсэн цэс" className="flex-1 overflow-y-auto scroll-parchment py-3 px-2 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                title={isCollapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer relative ${
                  isCollapsed ? 'justify-center px-2' : ''
                } ${
                  active
                    ? 'bg-[var(--accent-lapis)] text-white shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Доод хэсэг: Бичгийн хэв (4 фонт) */}
        <div className="border-t border-[var(--line-hairline)] p-3">
          {isCollapsed ? (
            <button
              type="button"
              onClick={handleCycleFont}
              title={`Бичгийн хэв: ${FONT_STYLE_ITEMS.find((f) => f.id === fontStyle)?.label || 'Хэвлэмэл'}`}
              className="w-full py-2 flex items-center justify-center border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--accent-lapis)] cursor-pointer"
            >
              <Feather className="w-4 h-4" />
            </button>
          ) : (
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-[var(--ink-muted)] px-0.5">
                Бичгийн хэв:
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FONT_STYLE_ITEMS.map((f) => {
                  const active = fontStyle === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onToggleFontStyle(f.id)}
                      className={`px-2 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer truncate ${
                        active
                          ? 'bg-[var(--accent-lapis)] text-white border-transparent'
                          : 'bg-[var(--bg-canvas)] text-[var(--ink-secondary)] border-[var(--line-hairline)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Компьютер (lg+): Зүүн талын наалттай, хураагддаг самбар */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 z-30 ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Гар утас / таблет (<lg): Гүйдэг шүүгээ цэс */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-68 max-w-[82vw] h-full shadow-2xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
