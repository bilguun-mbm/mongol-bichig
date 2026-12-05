import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Ус шиг урсах таб цэс (Water-Flow Tabs)
 * Хулгана гүйлгэхэд зузаан холбогч шугам гарахгүй — зөвхөн идэвхтэй усны дусал
 * дараагийн товч руу уян хэлбэрээр сунан урсаж шилжинэ.
 */
export default function WaterFlowTabs({
  items,
  activeId,
  onSelect,
  size = 'md',
  className = '',
  ariaLabel = 'Сонголтын цэс',
}) {
  const containerRef = useRef(null);
  const btnRefs = useRef({});
  const [pill, setPill] = useState({ left: 0, width: 0, ready: false });
  const [stretch, setStretch] = useState({ scaleX: 1, scaleY: 1 });
  const [hoverInfo, setHoverInfo] = useState(null);
  const prevLeftRef = useRef(0);

  const measure = useCallback(() => {
    const btn = btnRefs.current[activeId];
    if (!btn) return;
    const nextLeft = btn.offsetLeft;
    const nextWidth = btn.offsetWidth;
    const delta = Math.abs(nextLeft - prevLeftRef.current);
    prevLeftRef.current = nextLeft;

    setPill({ left: nextLeft, width: nextWidth, ready: true });

    if (delta > 6) {
      setStretch({
        scaleX: Math.min(1.22, 1 + delta / 420),
        scaleY: 0.9,
      });
      const timer = setTimeout(() => {
        setStretch({ scaleX: 1, scaleY: 1 });
      }, 210);
      return () => clearTimeout(timer);
    }
  }, [activeId]);

  useLayoutEffect(() => {
    const cleanup = measure();
    return cleanup;
  }, [measure, items]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  const isSmall = size === 'sm';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onMouseLeave={() => setHoverInfo(null)}
      className={`relative overflow-x-auto scroll-parchment ${className}`}
    >
      <div
        ref={containerRef}
        className={`relative inline-flex items-center ${isSmall ? 'p-0.5 gap-0.5' : 'py-1 gap-0.5 min-w-full'}`}
      >
        {/* Идэвхтэй усны дусал — зөвхөн жигд урсан шилжинэ, зузаан холбогч шугам байхгүй */}
        {pill.ready && (
          <div
            aria-hidden="true"
            className="absolute pointer-events-none rounded-full"
            style={{
              left: `${pill.left}px`,
              width: `${pill.width}px`,
              top: isSmall ? '3px' : '5px',
              bottom: isSmall ? '3px' : '5px',
              background:
                'linear-gradient(135deg, var(--accent-lapis) 0%, color-mix(in srgb, var(--accent-lapis) 82%, var(--accent-gold)) 100%)',
              boxShadow: '0 4px 14px -4px color-mix(in srgb, var(--accent-lapis) 48%, transparent)',
              transform: `scale(${stretch.scaleX}, ${stretch.scaleY})`,
              transition:
                'left 440ms cubic-bezier(0.22, 1, 0.36, 1), width 440ms cubic-bezier(0.22, 1, 0.36, 1), transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          />
        )}

        {/* Хулгана очсон товч доорх зөөлөн усан гэрэл (холбох зураасгүй) */}
        {hoverInfo && hoverInfo.id !== activeId && (
          <div
            aria-hidden="true"
            className="absolute pointer-events-none rounded-full transition-all duration-200 ease-out"
            style={{
              left: `${hoverInfo.left + 2}px`,
              width: `${Math.max(12, hoverInfo.width - 4)}px`,
              top: isSmall ? '4px' : '6px',
              bottom: isSmall ? '4px' : '6px',
              backgroundColor: 'color-mix(in srgb, var(--accent-lapis) 14%, transparent)',
            }}
          />
        )}

        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              ref={(el) => {
                btnRefs.current[item.id] = el;
              }}
              role="tab"
              aria-selected={isActive}
              type="button"
              onMouseEnter={(e) =>
                setHoverInfo({
                  id: item.id,
                  left: e.currentTarget.offsetLeft,
                  width: e.currentTarget.offsetWidth,
                })
              }
              onClick={() => onSelect(item.id)}
              className={`relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-medium transition-colors duration-200 cursor-pointer rounded-full ${
                isSmall ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
              } ${
                isActive
                  ? 'text-white font-semibold'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {Icon ? <Icon className={isSmall ? 'w-3 h-3 shrink-0' : 'w-4 h-4 shrink-0'} /> : null}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
