import React from 'react';

/**
 * Алхан хээ (Hammer Pattern) — Хүрээ, дээд болон доод чимэглэл
 */
export function AlkhanKheeStrip({ className = '', color = 'var(--accent-gold)' }) {
  const unitId = React.useId().replace(/:/g, '');
  return (
    <div className={`w-full overflow-hidden select-none ${className}`} aria-hidden="true">
      <svg className="w-full h-3.5" preserveAspectRatio="none">
        <defs>
          <pattern id={`alkhan-${unitId}`} width="32" height="14" patternUnits="userSpaceOnUse">
            <path
              d="M0 12 L0 2 L12 2 L12 8 L6 8 L6 5 M16 2 L16 12 L28 12 L28 6 L22 6 L22 9"
              fill="none"
              stroke={color}
              strokeWidth="1.5"
              strokeLinecap="square"
            />
          </pattern>
        </defs>
        <rect width="100%" height="14" fill={`url(#alkhan-${unitId})`} opacity="0.7" />
      </svg>
    </div>
  );
}

/**
 * Өлзий хээ (Endless Knot) — Дүрс тэмдэг
 */
export function UlziiKheeIcon({ className = 'w-6 h-6', color = 'var(--accent-gold)' }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <path
        d="M32 6 L46 20 L38 28 L52 42 L32 58 L12 42 L26 28 L18 20 Z"
        stroke={color}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M22 16 L42 36 M42 16 L22 36 M22 28 L42 48 M42 28 L22 48"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect
        x="26"
        y="26"
        width="12"
        height="12"
        transform="rotate(45 32 32)"
        stroke={color}
        strokeWidth="2.8"
      />
    </svg>
  );
}

/**
 * Өлзий хээтэй сонгодог тусгаарлагч шугам
 */
export function UlziiDivider({ label }) {
  return (
    <div className="flex items-center gap-3 my-6 select-none">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[var(--line-hairline)] to-[var(--accent-gold)]/55" />
      <div className="flex items-center gap-2 px-3 py-1 border border-[var(--line-hairline)] bg-[var(--bg-surface)]">
        <UlziiKheeIcon className="w-4 h-4" color="var(--accent-gold)" />
        {label ? <span className="text-xs font-medium text-[var(--ink-muted)]">{label}</span> : null}
      </div>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[var(--line-hairline)] to-[var(--accent-gold)]/55" />
    </div>
  );
}

/**
 * Ачаалах Өлзий хээ эргэлдэгч
 */
export function UlziiLoader({ label = 'Хайж байна...' }) {
  return (
    <div className="inline-flex items-center gap-2 text-xs text-[var(--ink-muted)]">
      <UlziiKheeIcon className="w-5 h-5 animate-ulzii-spin" color="var(--accent-seal)" />
      <span>{label}</span>
    </div>
  );
}
