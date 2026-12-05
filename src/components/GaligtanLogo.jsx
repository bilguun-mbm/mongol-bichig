import React from 'react';

export default function GaligtanLogo({
  compact = false,
  showSubtitle = true,
  showTraditional = true,
}) {
  return (
    <div className="inline-flex flex-col leading-none select-none">
      <div className="flex items-baseline gap-2">
        <span
          className={`font-galigtan-logo font-bold tracking-normal inline-flex items-baseline ${
            compact ? 'text-2xl' : 'text-[28px] sm:text-[31px]'
          }`}
        >
          <span className="relative inline-block pr-0.5">
            {/* Тасралтгүй дүрэлзэх галын дөл (SVG overlay) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 64 26"
              className="pointer-events-none absolute -top-3.5 left-0 w-full h-5 overflow-visible"
            >
              <defs>
                <linearGradient id="galFlameGrad" x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0%" stopColor="#D92600" />
                  <stop offset="50%" stopColor="#FB5607" />
                  <stop offset="100%" stopColor="#FFB703" />
                </linearGradient>
              </defs>
              <path
                d="M10 24 C8 16, 14 11, 13 4 C18 9, 20 15, 19 24 Z"
                fill="url(#galFlameGrad)"
                className="gal-flame-tongue-1"
              />
              <path
                d="M27 24 C24 15, 32 9, 31 1 C37 8, 39 16, 36 24 Z"
                fill="url(#galFlameGrad)"
                className="gal-flame-tongue-2"
              />
              <path
                d="M44 24 C42 17, 48 12, 47 6 C52 11, 53 17, 51 24 Z"
                fill="url(#galFlameGrad)"
                className="gal-flame-tongue-1"
              />
              <circle cx="21" cy="7" r="1.7" fill="#FFB703" className="gal-flame-tongue-3" />
              <circle cx="40" cy="5" r="1.5" fill="#FB5607" className="gal-flame-tongue-3" />
            </svg>
            <span className="gal-flame-text relative z-10">Гал</span>
          </span>
          <span className="text-[var(--ink-primary)]">игтан</span>
        </span>

        {!compact && showTraditional && (
          <span className="mongol-inline text-sm text-[var(--accent-seal)] opacity-90">
            ᠭᠠᠯᠢᠭᠲᠠᠨ
          </span>
        )}
      </div>

      {showSubtitle && !compact && (
        <span className="text-[11px] text-[var(--ink-muted)] mt-0.5 tracking-tight">
          Үндэсний бичиг · AI орчуулагч
        </span>
      )}
    </div>
  );
}
