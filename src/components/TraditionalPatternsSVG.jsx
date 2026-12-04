import React from 'react';

/**
 * Алхан хээ (Hammer Pattern) — Хүрээ, дээд болон доод чимэглэл
 */
export function AlkhanKheeStrip({ className = '', color = '#C2831A' }) {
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
              strokeWidth="1.6"
              strokeLinecap="square"
            />
          </pattern>
        </defs>
        <rect width="100%" height="14" fill={`url(#alkhan-${unitId})`} opacity="0.65" />
      </svg>
    </div>
  );
}

/**
 * Өлзий хээ (Endless Knot) — Дүрс тэмдэг
 */
export function UlziiKheeIcon({ className = 'w-6 h-6', color = '#C2831A' }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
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
 * Өлзий хээтэй тусгаарлагч шугам
 */
export function UlziiDivider({ label }) {
  return (
    <div className="flex items-center gap-3 my-6 select-none">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D8CCB4] to-[#C2831A]/45" />
      <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#F3ECE0] border border-[#E5DEC9]">
        <UlziiKheeIcon className="w-4 h-4" color="#C2831A" />
        {label ? <span className="text-xs font-medium text-[#786B59]">{label}</span> : null}
      </div>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D8CCB4] to-[#C2831A]/45" />
    </div>
  );
}

/**
 * Ачаалах Өлзий хээ эргэлдэгч
 */
export function UlziiLoader({ label = 'Хайж байна...' }) {
  return (
    <div className="inline-flex items-center gap-2 text-xs text-[#786B59]">
      <UlziiKheeIcon className="w-5 h-5 animate-ulzii-spin" color="#B91C1C" />
      <span>{label}</span>
    </div>
  );
}

/**
 * Уламжлалт улаан тамга тэмдэг
 */
export function TamgaSeal({ className = 'w-9 h-9' }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="3" width="42" height="42" rx="10" fill="#B91C1C" />
      <rect x="6.5" y="6.5" width="35" height="35" rx="7" stroke="#F8F5EE" strokeWidth="1.5" strokeOpacity="0.85" />
      <path
        d="M24 11 V37 M15 17 H33 M17 24 H31 M19 31 H29"
        stroke="#F8F5EE"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="24" cy="14" r="2" fill="#F8F5EE" />
    </svg>
  );
}
