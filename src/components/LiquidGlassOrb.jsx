import React, { useEffect, useRef, useState } from 'react';
import { Moon, ScanText, Sparkles, Sun, X } from 'lucide-react';

/**
 * Чирж сунгадаг, уян хэлбэртэй шингэн шил (Agentic Liquid Glass)
 * Хулганаар барьж чирэх үед хөдөлгөөний хурд, чиглэлийн дагуу сунаж хэлбэрээ өөрчлөөд тавихад буцаж жигдэрнэ.
 */
export default function LiquidGlassOrb({
  theme,
  onToggleTheme,
  fontStyle,
  onChangeFontStyle,
  onOpenOcr,
  wordCount,
}) {
  const [pos, setPos] = useState({ x: 24, y: 0 }); // bottom-right offset-ээс гадна dx/dy
  const [expanded, setExpanded] = useState(false);
  const [deform, setDeform] = useState({
    sx: 1,
    sy: 1,
    skewX: 0,
    skewY: 0,
    radius: '46% 54% 52% 48% / 48% 46% 54% 52%',
    glintX: 32,
    glintY: 28,
    dragging: false,
  });

  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 24,
    origY: 0,
    lastX: 0,
    lastY: 0,
    vx: 0,
    vy: 0,
  });

  useEffect(() => {
    let rafId;
    const tick = () => {
      const st = dragRef.current;
      if (!st.active) {
        st.vx *= 0.82;
        st.vy *= 0.82;
        if (Math.abs(st.vx) > 0.08 || Math.abs(st.vy) > 0.08) {
          const speed = Math.min(18, Math.hypot(st.vx, st.vy));
          const sx = 1 + (Math.abs(st.vx) * 0.016 - Math.abs(st.vy) * 0.008);
          const sy = 1 + (Math.abs(st.vy) * 0.016 - Math.abs(st.vx) * 0.008);
          setDeform((prev) => ({
            ...prev,
            sx: Math.max(0.84, Math.min(1.24, sx)),
            sy: Math.max(0.84, Math.min(1.24, sy)),
            skewX: Math.max(-9, Math.min(9, st.vx * 0.35)),
            skewY: Math.max(-9, Math.min(9, st.vy * 0.35)),
            radius: speed > 1 ? '38% 62% 57% 43% / 56% 42% 58% 44%' : '46% 54% 52% 48% / 48% 46% 54% 52%',
            dragging: false,
          }));
        } else {
          setDeform((prev) =>
            prev.sx === 1 && prev.sy === 1 && !prev.dragging
              ? prev
              : {
                  sx: 1,
                  sy: 1,
                  skewX: 0,
                  skewY: 0,
                  radius: '46% 54% 52% 48% / 48% 46% 54% 52%',
                  glintX: 32,
                  glintY: 28,
                  dragging: false,
                }
          );
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  function onPointerDown(e) {
    if (e.target.closest('[data-glass-action]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const st = dragRef.current;
    st.active = true;
    st.moved = false;
    st.startX = e.clientX;
    st.startY = e.clientY;
    st.origX = pos.x;
    st.origY = pos.y;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.vx = 0;
    st.vy = 0;
  }

  function onPointerMove(e) {
    const st = dragRef.current;
    if (!st.active) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.hypot(dx, dy) > 4) st.moved = true;

    const vx = e.clientX - st.lastX;
    const vy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.vx = st.vx * 0.45 + vx * 0.55;
    st.vy = st.vy * 0.45 + vy * 0.55;

    setPos({
      x: st.origX - dx,
      y: st.origY - dy,
    });

    const sx = 1 + Math.min(0.28, Math.abs(st.vx) * 0.022) - Math.min(0.12, Math.abs(st.vy) * 0.01);
    const sy = 1 + Math.min(0.28, Math.abs(st.vy) * 0.022) - Math.min(0.12, Math.abs(st.vx) * 0.01);
    const rA = Math.round(46 + Math.max(-14, Math.min(14, st.vx * 1.1)));
    const rB = 100 - rA;
    const rC = Math.round(48 + Math.max(-14, Math.min(14, st.vy * 1.1)));
    const rD = 100 - rC;

    setDeform({
      sx,
      sy,
      skewX: Math.max(-11, Math.min(11, st.vx * 0.45)),
      skewY: Math.max(-11, Math.min(11, st.vy * 0.45)),
      radius: `${rA}% ${rB}% ${rC}% ${rD}% / ${rC}% ${rA}% ${rD}% ${rB}%`,
      glintX: Math.max(12, Math.min(78, 32 + st.vx * 1.8)),
      glintY: Math.max(12, Math.min(78, 28 + st.vy * 1.8)),
      dragging: true,
    });
  }

  function onPointerUp(e) {
    const st = dragRef.current;
    if (!st.active) return;
    st.active = false;
    if (!st.moved && !e.target.closest('[data-glass-action]')) {
      setExpanded((v) => !v);
    }
  }

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      style={{
        right: `${Math.max(12, Math.min(window?.innerWidth ? window.innerWidth - 96 : 1200, pos.x))}px`,
        bottom: `${Math.max(16, Math.min(window?.innerHeight ? window.innerHeight - 96 : 700, 24 + pos.y))}px`,
        transform: `scale(${deform.sx}, ${deform.sy}) skew(${deform.skewX}deg, ${deform.skewY}deg)`,
        borderRadius: expanded ? '26px' : deform.radius,
        transition: deform.dragging ? 'none' : 'transform 0.48s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.52s ease',
        touchAction: 'none',
      }}
      title="Шингэн шил — Дарж нээх эсвэл хулганаар чирж хэлбэрийг нь сунгана уу"
      className="fixed z-40 liquid-glass-surface select-none cursor-grab active:cursor-grabbing overflow-hidden"
    >
      {/* Шилэн гадаргуугийн гэрлийн тусгал */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at ${deform.glintX}% ${deform.glintY}%, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.08) 42%, transparent 72%)`,
        }}
      />

      {!expanded ? (
        <div className="relative z-10 w-16 h-16 flex flex-col items-center justify-center gap-0.5 px-2">
          <span className="mongol-inline text-xl leading-none text-[var(--accent-lapis)]">
            ᠮᠣᠩ
          </span>
          <span className="text-[9px] font-bold tracking-tight text-[var(--ink-secondary)]">
            Шингэн шил
          </span>
        </div>
      ) : (
        <div className="relative z-10 w-64 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--line-hairline)] pb-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-gold)]" />
              Шингэн шилэн хөтөч
            </div>
            <button
              type="button"
              data-glass-action
              onClick={() => setExpanded(false)}
              aria-label="Шингэн шилийг хураах"
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="text-[11px] text-[var(--ink-secondary)] flex items-center justify-between">
            <span>Орчуулгын үгийн тоо:</span>
            <strong className="text-[var(--ink-primary)]">{wordCount}</strong>
          </div>

          <div className="space-y-1">
            <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Үндэсний бичгийн фонт:</div>
            <div className="grid grid-cols-3 gap-1">
              {[
                { id: 'print', label: 'Ното' },
                { id: 'classic', label: 'Байти' },
                { id: 'brush', label: 'Бийр' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  data-glass-action
                  onClick={() => onChangeFontStyle(f.id)}
                  className={`py-1 text-[11px] font-semibold rounded-lg border cursor-pointer transition-colors ${
                    fontStyle === f.id
                      ? 'bg-[var(--accent-lapis)] text-white border-transparent'
                      : 'border-[var(--line-hairline)] text-[var(--ink-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              data-glass-action
              onClick={(e) => onToggleTheme(e)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-semibold rounded-lg border border-[var(--line-hairline)] text-[var(--ink-primary)] hover:border-[var(--accent-gold)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Өдөр' : 'Шөнө'}
            </button>
            <button
              type="button"
              data-glass-action
              onClick={() => {
                onOpenOcr();
                setExpanded(false);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-[11px] font-semibold rounded-lg bg-[var(--accent-lapis)] text-white cursor-pointer"
            >
              <ScanText className="w-3.5 h-3.5" />
              Зураг унших
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
