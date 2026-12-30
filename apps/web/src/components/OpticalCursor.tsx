import React, { useEffect, useRef } from 'react';
import {
  createSpring,
  prefersReducedMotion,
  SPRING_PRESETS,
  stepSpring,
} from '../services/springPhysics';

/**
 * 极简锐利徕卡微准星跟随光标（仅桌面精细指针启用）
 * - 零毛玻璃模糊污染，极细 1px 外环 + 锐利中心微点
 * - 静置超过 1.1 秒自动轻柔隐退，绝不滞留在画面中心压挡 3D 主体与摄影底片
 */
export const OpticalCursor: React.FC = () => {
  const ringRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const isFine = window.matchMedia?.('(pointer: fine)').matches;
    if (!isFine) return;

    const ring = ringRef.current;
    const label = labelRef.current;
    if (!ring || !label) return;

    const sx = createSpring(-100);
    const sy = createSpring(-100);
    const sScale = createSpring(1);
    const sOpacity = createSpring(0);

    let pressing = false;
    let activeMode: 'default' | 'action' | 'grab' = 'default';
    let currentLabel = '';
    let idleTimer: number | null = null;

    let raf = 0;
    let lastTs = performance.now();
    let running = false;

    const wake = () => {
      if (running) return;
      running = true;
      lastTs = performance.now();
      raf = requestAnimationFrame(tick);
    };

    const armIdleFade = () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        sOpacity.target = 0;
        wake();
      }, 650);
    };

    const updateModeFromTarget = (target: EventTarget | null) => {
      const el = target instanceof HTMLElement ? target : null;
      const customEl = el?.closest<HTMLElement>('[data-cursor]');
      if (customEl) {
        const hint = customEl.dataset.cursor || '';
        const mode = customEl.dataset.cursorMode;
        activeMode = mode === 'grab' ? 'grab' : 'action';
        if (currentLabel !== hint) {
          currentLabel = hint;
          label.textContent = hint;
        }
        return;
      }
      const interactive = el?.closest('button, a, [role="button"], input, select');
      activeMode = interactive ? 'action' : 'default';
      if (currentLabel !== '') {
        currentLabel = '';
        label.textContent = '';
      }
    };

    const onMove = (e: PointerEvent) => {
      sx.target = e.clientX;
      sy.target = e.clientY;
      sOpacity.target = 1;
      updateModeFromTarget(e.target);
      armIdleFade();
      wake();
    };

    const onDown = (e: PointerEvent) => {
      pressing = true;
      sOpacity.target = 1;
      updateModeFromTarget(e.target);
      armIdleFade();
      wake();
    };

    const onUp = () => {
      pressing = false;
      wake();
    };

    const onLeave = () => {
      sOpacity.target = 0;
      wake();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;

      const baseScale = currentLabel
        ? 1.55
        : activeMode === 'grab'
          ? 1.35
          : activeMode === 'action'
            ? 1.25
            : 1;
      sScale.target = pressing ? baseScale * 0.8 : baseScale;

      const mx = stepSpring(sx, dt, SPRING_PRESETS.opticalCursor, 0.05);
      const my = stepSpring(sy, dt, SPRING_PRESETS.opticalCursor, 0.05);
      const ms = stepSpring(sScale, dt, SPRING_PRESETS.snappySheet, 0.004);
      const mo = stepSpring(sOpacity, dt, SPRING_PRESETS.snappySheet, 0.005);

      ring.style.transform = `translate3d(${sx.value.toFixed(1)}px, ${sy.value.toFixed(1)}px, 0) translate(-50%, -50%)`;
      ring.style.opacity = sOpacity.value.toFixed(3);
      const circle = ring.firstElementChild as HTMLElement | null;
      if (circle) {
        circle.style.transform = `scale(${sScale.value.toFixed(3)})`;
      }
      label.style.opacity = currentLabel ? '0.92' : '0';

      if (mx || my || ms || mo) {
        raf = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    };

    return () => {
      cancelAnimationFrame(raf);
      if (idleTimer) window.clearTimeout(idleTimer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div
      ref={ringRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[90] hidden flex-col items-center opacity-0 lg:flex"
      style={{ willChange: 'transform, opacity' }}
    >
      <div className="h-4 w-4 rounded-full border border-[var(--accent-fg)]/75 flex items-center justify-center">
        <span className="h-1 w-1 rounded-full bg-[var(--accent-fg)]" />
      </div>
      <span
        ref={labelRef}
        className="mt-2 whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] text-ink shadow-sm transition-opacity duration-150"
        style={{
          backgroundColor: 'var(--bg)',
          border: '1px solid color-mix(in srgb, var(--ink) 22%, transparent)',
        }}
      />
    </div>
  );
};
