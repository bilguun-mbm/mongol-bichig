import React from 'react';
import { Menu, PanelLeftOpen } from 'lucide-react';
import { AlkhanKheeStrip } from './TraditionalPatternsSVG.jsx';
import WaterFlowTabs from './WaterFlowTabs.jsx';
import GaligtanLogo from './GaligtanLogo.jsx';
import { FONT_STYLE_ITEMS, NAV_ITEMS } from './Sidebar.jsx';

export default function Header({
  activeTab,
  fontStyle,
  onToggleFontStyle,
  sidebarCollapsed,
  onToggleSidebarCollapse,
  onOpenMobileMenu,
}) {
  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const ActiveIcon = activeNav.icon;

  return (
    <header className="sticky top-0 z-20 bg-[var(--bg-canvas)]/95 backdrop-blur-md border-b border-[var(--line-hairline)]">
      <AlkhanKheeStrip />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Гар утасны цэс нээх товч */}
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Цэс нээх"
            title="Цэс нээх"
            className="lg:hidden p-2 border border-[var(--line-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          {/* Компьютер дээр самбар хураалттай үед дэлгэх товч */}
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={onToggleSidebarCollapse}
              aria-label="Цэс дэлгэх"
              title="Цэс дэлгэх"
              className="hidden lg:inline-flex p-1.5 border border-[var(--line-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--accent-lapis)] cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          {/* Гар утсан дээр Галигтан лого харагдана */}
          <div className="lg:hidden pt-1">
            <GaligtanLogo compact showSubtitle={false} />
          </div>

          {/* Идэвхтэй цэсний гарчиг */}
          <div className="hidden lg:flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
            <ActiveIcon className="w-4 h-4 text-[var(--accent-lapis)]" />
            <span>{activeNav.label}</span>
          </div>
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
    </header>
  );
}
