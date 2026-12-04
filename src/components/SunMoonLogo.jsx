import React from 'react';

/**
 * Уламжлалт Нар ба Сарны хувирах дүрс тэмдэг (Sun ↔ Moon Morph)
 * Дарахад бүтэн дэлгэцийн цацраг шилжилтээр Шөнийн / Өдрийн горимыг солино.
 */
export default function SunMoonLogo({ theme, onToggleTheme }) {
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={(e) => onToggleTheme(e)}
      aria-label={isDark ? 'Өдрийн горим руу шилжих' : 'Шөнийн горим руу шилжих'}
      title={isDark ? 'Өдрийн цаас горим (Нар)' : 'Шөнийн хөх горим (Сар)'}
      className="relative w-12 h-12 flex items-center justify-center cursor-pointer group focus:outline-none"
    >
      {/* Нам гүм уламжлалт хүрээ */}
      <span
        className="absolute inset-0 border border-[var(--line-strong)] transition-transform duration-500 group-hover:rotate-45"
        style={{ borderRadius: isDark ? '50%' : '10px' }}
      />
      <span
        className="absolute inset-1 border border-[var(--accent-gold)]/50 transition-all duration-500"
        style={{ borderRadius: isDark ? '50%' : '7px' }}
      />

      <svg
        viewBox="0 0 64 64"
        className="w-8 h-8 relative z-10 overflow-visible transition-transform duration-700"
        style={{ transform: isDark ? 'rotate(-18deg)' : 'rotate(0deg)' }}
        aria-hidden="true"
      >
        <defs>
          <mask id="mongol-sun-moon-mask">
            <rect x="0" y="0" width="64" height="64" fill="white" />
            <circle
              cx={isDark ? 42 : 76}
              cy={isDark ? 23 : 8}
              r="14"
              fill="black"
              className="transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
          </mask>
        </defs>

        {/* Уламжлалт наран цацраг */}
        <g
          className="transition-all duration-500 origin-center"
          style={{
            opacity: isDark ? 0 : 1,
            transform: isDark ? 'scale(0.3) rotate(60deg)' : 'scale(1) rotate(0deg)',
          }}
        >
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <path
              key={deg}
              d="M32 6 L34.5 13 L29.5 13 Z"
              fill="#B87A14"
              transform={`rotate(${deg} 32 32)`}
            />
          ))}
        </g>

        {/* Нар / Сар (Mask-аар хавирган сар болон хувирна) */}
        <circle
          cx="32"
          cy="32"
          r={isDark ? 16 : 13.5}
          fill={isDark ? '#E5A93B' : '#C87D14'}
          mask="url(#mongol-sun-moon-mask)"
          className="transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />

        {/* Шөнийн горимын жижиг одод */}
        <g
          className="transition-all duration-500"
          style={{ opacity: isDark ? 1 : 0, transform: isDark ? 'scale(1)' : 'scale(0.4)' }}
        >
          <path d="M48 16 L49.5 20 L53.5 21.5 L49.5 23 L48 27 L46.5 23 L42.5 21.5 L46.5 20 Z" fill="#F2ECE1" />
          <circle cx="51" cy="41" r="1.6" fill="#E5A93B" />
        </g>
      </svg>
    </button>
  );
}
