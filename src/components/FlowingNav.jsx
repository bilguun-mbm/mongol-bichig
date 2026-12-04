import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Ус шиг урсан залгах цэсний мөр (Water-Flowing Tab Bar)
 * SVG gooey шүүлтүүрээр идэвхтэй болон хулгана очсон таб руу шингэн дусал сунан урсана.
 */
export default function FlowingNav({ items, activeId, onSelect }) {
  const containerRef = useRef(null);
  const btnRefs = useRef({});
  const [activeRect, setActiveRect] = useState({ left: 0, width: 0, ready: false });
  const [hoverRect, setHoverRect] = useState(null);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const btn = btnRefs.current[activeId];
    if (!container || !btn) return;
    setActiveRect({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
      ready: true,
    });
  }, [activeId]);

  useLayoutEffect(() => {
    measure();
  }, [measure, items]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  const targetRect = hoverRect || activeRect;
  const bridgeLeft =
    hoverRect && activeRect.ready
      ? Math.min(activeRect.left, hoverRect.left) + 8
      : activeRect.left;
  const bridgeWidth =
    hoverRect && activeRect.ready
      ? Math.max(0, Math.max(activeRect.left + activeRect.width, hoverRect.left + hoverRect.width) - Math.min(activeRect.left, hoverRect.left) - 16)
      : 0;

  return (
    <nav
      aria-label="Үндсэн цэс"
      className="relative border-t border-[var(--line-hairline)] overflow-x-auto scroll-parchment"
    >
      {/* Шингэн урсгалын SVG Gooey шүүлтүүр */}
      <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
        <defs>
          <filter id="water-flow-goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      <div
        ref={containerRef}
        onMouseLeave={() => setHoverRect(null)}
        className="relative inline-flex min-w-full items-stretch py-1"
      >
        {/* Ус шиг урсах давхарга */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ filter: 'url(#water-flow-goo)' }}
          aria-hidden="true"
        >
          {activeRect.ready && (
            <div
              className="absolute top-1.5 bottom-1.5 rounded-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                left: `${activeRect.left}px`,
                width: `${activeRect.width}px`,
                backgroundColor: 'var(--accent-lapis)',
              }}
            />
          )}
          {hoverRect && activeRect.ready && (
            <>
              <div
                className="absolute top-2 bottom-2 rounded-full transition-all duration-300 ease-out"
                style={{
                  left: `${targetRect.left + 4}px`,
                  width: `${Math.max(18, targetRect.width - 8)}px`,
                  backgroundColor: 'var(--accent-lapis)',
                  opacity: 0.92,
                }}
              />
              {bridgeWidth > 0 && (
                <div
                  className="absolute top-3.5 bottom-3.5 rounded-full transition-all duration-300"
                  style={{
                    left: `${bridgeLeft}px`,
                    width: `${bridgeWidth}px`,
                    backgroundColor: 'var(--accent-lapis)',
                    opacity: 0.78,
                  }}
                />
              )}
            </>
          )}
        </div>

        {/* Таб товчнууд — Хоорондоо зааггүй үргэлжлэх нэгдмэл зурвас */}
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeId;
          const isLit = isActive || (hoverRect && hoverRect.id === item.id);
          return (
            <button
              key={item.id}
              ref={(el) => {
                btnRefs.current[item.id] = el;
              }}
              type="button"
              onMouseEnter={(e) =>
                setHoverRect({
                  id: item.id,
                  left: e.currentTarget.offsetLeft,
                  width: e.currentTarget.offsetWidth,
                })
              }
              onClick={() => onSelect(item.id)}
              className={`relative z-10 inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors duration-300 cursor-pointer ${
                isLit ? 'text-white' : 'text-[var(--ink-secondary)] hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
