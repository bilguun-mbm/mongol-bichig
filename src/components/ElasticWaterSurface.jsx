import React, { useEffect, useRef, useState } from 'react';

const IGNORE_DRAG_SELECTOR = 'input, textarea, select, option, button, a, [data-no-drag]';
const SNAP_BACK_THRESHOLD = 58;

/**
 * Уян усан гадаргуу (Elastic Water Surface)
 * Хэрэглэгч хавтан/зурвасын аль нэг хэсгээс хулганаар чирэхэд урсан сунаж,
 * хэт хүчтэй татахад шууд харваж буцаад анхны хэлбэртээ уян хөдөлгөөнөөр орно.
 */
export default function ElasticWaterSurface({ children, className = '', as: Tag = 'div', disabled = false }) {
  const [sheen, setSheen] = useState({ x: 50, y: 50, visible: false });
  const [styleState, setStyleState] = useState({
    tx: 0,
    ty: 0,
    sx: 1,
    sy: 1,
    skewX: 0,
    skewY: 0,
    dragging: false,
  });

  const physRef = useRef({
    dragging: false,
    snapped: false,
    startX: 0,
    startY: 0,
    tx: 0,
    ty: 0,
    vx: 0,
    vy: 0,
    rafId: null,
  });

  const stopAnim = () => {
    if (physRef.current.rafId) {
      cancelAnimationFrame(physRef.current.rafId);
      physRef.current.rafId = null;
    }
  };

  const runSpringReturn = () => {
    stopAnim();
    const step = () => {
      const p = physRef.current;
      // Дарамттай уян пүрш (damped harmonic spring)
      const ax = -p.tx * 0.24;
      const ay = -p.ty * 0.24;
      p.vx = (p.vx + ax) * 0.72;
      p.vy = (p.vy + ay) * 0.72;
      p.tx += p.vx;
      p.ty += p.vy;

      const sx = 1 + Math.min(0.06, Math.abs(p.tx) * 0.0018) - Math.min(0.04, Math.abs(p.ty) * 0.0012);
      const sy = 1 + Math.min(0.06, Math.abs(p.ty) * 0.0018) - Math.min(0.04, Math.abs(p.tx) * 0.0012);

      if (Math.abs(p.tx) < 0.2 && Math.abs(p.ty) < 0.2 && Math.abs(p.vx) < 0.15 && Math.abs(p.vy) < 0.15) {
        p.tx = 0;
        p.ty = 0;
        p.vx = 0;
        p.vy = 0;
        p.rafId = null;
        setStyleState({ tx: 0, ty: 0, sx: 1, sy: 1, skewX: 0, skewY: 0, dragging: false });
        return;
      }

      setStyleState({
        tx: p.tx,
        ty: p.ty,
        sx,
        sy,
        skewX: Math.max(-2.5, Math.min(2.5, p.tx * 0.06)),
        skewY: Math.max(-2.5, Math.min(2.5, p.ty * 0.06)),
        dragging: false,
      });
      p.rafId = requestAnimationFrame(step);
    };
    physRef.current.rafId = requestAnimationFrame(step);
  };

  useEffect(() => () => stopAnim(), []);

  function handlePointerDown(e) {
    if (disabled || e.button !== 0) return;
    if (e.target.closest(IGNORE_DRAG_SELECTOR)) return;

    stopAnim();
    const p = physRef.current;
    p.dragging = true;
    p.snapped = false;
    p.startX = e.clientX;
    p.startY = e.clientY;
    p.vx = 0;
    p.vy = 0;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Алгасна
    }
  }

  function handlePointerMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setSheen({
        x: ((e.clientX - rect.left) / rect.width) * 100,
        y: ((e.clientY - rect.top) / rect.height) * 100,
        visible: true,
      });
    }

    const p = physRef.current;
    if (!p.dragging || p.snapped) return;

    const rawDx = e.clientX - p.startX;
    const rawDy = e.clientY - p.startY;
    const dist = Math.hypot(rawDx, rawDy);

    // Хэт хүчтэй татвал шууд харваж анхны хэлбэртээ орно
    if (dist > SNAP_BACK_THRESHOLD) {
      p.dragging = false;
      p.snapped = true;
      p.vx = -Math.sign(rawDx || 1) * 7;
      p.vy = -Math.sign(rawDy || 1) * 5;
      runSpringReturn();
      return;
    }

    // Шугаман бус шингэн суналт
    const fluidPull = (d) => Math.sign(d) * 34 * (1 - Math.exp(-Math.abs(d) / 48));
    const tx = fluidPull(rawDx);
    const ty = fluidPull(rawDy);
    p.tx = tx;
    p.ty = ty;

    const sx = 1 + Math.min(0.045, Math.abs(tx) * 0.0015) - Math.min(0.025, Math.abs(ty) * 0.0008);
    const sy = 1 + Math.min(0.045, Math.abs(ty) * 0.0015) - Math.min(0.025, Math.abs(tx) * 0.0008);

    setStyleState({
      tx,
      ty,
      sx,
      sy,
      skewX: Math.max(-2.2, Math.min(2.2, tx * 0.055)),
      skewY: Math.max(-2.2, Math.min(2.2, ty * 0.055)),
      dragging: true,
    });
  }

  function handlePointerUp() {
    const p = physRef.current;
    if (!p.dragging) return;
    p.dragging = false;
    runSpringReturn();
  }

  return (
    <Tag
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => {
        setSheen((prev) => ({ ...prev, visible: false }));
        if (physRef.current.dragging) {
          physRef.current.dragging = false;
          runSpringReturn();
        }
      }}
      style={{
        transform: `translate3d(${styleState.tx.toFixed(2)}px, ${styleState.ty.toFixed(2)}px, 0) scale(${styleState.sx.toFixed(4)}, ${styleState.sy.toFixed(4)}) skew(${styleState.skewX.toFixed(2)}deg, ${styleState.skewY.toFixed(2)}deg)`,
        willChange: styleState.dragging ? 'transform' : 'auto',
      }}
      className={`relative transition-shadow ${className}`}
    >
      {sheen.visible && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(280px circle at ${sheen.x}% ${sheen.y}%, color-mix(in srgb, var(--accent-lapis) 7%, transparent), transparent 72%)`,
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </Tag>
  );
}
