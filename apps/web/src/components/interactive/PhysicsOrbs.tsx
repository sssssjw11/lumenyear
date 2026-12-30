import React, { useEffect, useRef } from 'react';
import type { PhotoMeta } from '@lumenyear/core';
import { soundscape } from '../../services/SoundscapeEngine';
import { prefersReducedMotion } from '../../services/springPhysics';

interface PhysicsOrbsProps {
  photos: PhotoMeta[];
  onSelectPhoto: (photo: PhotoMeta) => void;
  shakeKey?: number;
}

interface OrbState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** 碰撞瞬态微挤压形变（0 为正圆，正值为轻微椭圆弹性回弹） */
  squash: number;
  squashVel: number;
  squashAngle: number;
  /** 柔和微旋转角度（随水平速度产生滚珠感） */
  rot: number;
  photo: PhotoMeta;
}

/**
 * 软体引力光学透镜记忆球（2× 亚步物理求解 + 鼠标排斥波纹力场 + 碰撞微挤压形变 + 速度敏感玻璃清鸣）
 */
export const PhysicsOrbs: React.FC<PhysicsOrbsProps> = ({
  photos,
  onSelectPhoto,
  shakeKey = 0,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const elRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const shakeFnRef = useRef<(() => void) | null>(null);
  const items = photos.slice(0, 7);

  useEffect(() => {
    if (shakeKey > 0) {
      shakeFnRef.current?.();
    }
  }, [shakeKey]);

  useEffect(() => {
    const box = containerRef.current;
    if (!box || items.length === 0) return;

    const reducedMotion = prefersReducedMotion();

    const getBounds = () => ({
      w: box.clientWidth || 560,
      h: box.clientHeight || 168,
    });

    const { w, h } = getBounds();
    const baseR = w < 440 ? 25 : 36;
    const radiusFactors = [1.08, 0.9, 0.95, 0.84, 0.92, 0.82, 0.88];
    const spreadSpan = Math.min(w - baseR * 2.4, items.length * baseR * 2.05);
    const startX = (w - spreadSpan) / 2;

    const orbs: OrbState[] = items.map((photo, i) => {
      const r = baseR * (radiusFactors[i] ?? 0.9);
      const t = items.length > 1 ? i / (items.length - 1) : 0.5;
      return {
        x: startX + spreadSpan * t,
        y: h * 0.52 + (i % 2 === 0 ? -10 : 12),
        vx: reducedMotion ? 0 : (Math.random() - 0.5) * 28,
        vy: reducedMotion ? 0 : (Math.random() - 0.5) * 20,
        r,
        squash: 0,
        squashVel: 0,
        squashAngle: 0,
        rot: 0,
        photo,
      };
    });

    // 对外暴露摇晃爆发冲量：轻晃球群触发全员随机上抛与碰撞清鸣
    shakeFnRef.current = () => {
      soundscape.playGlassClink(0.82);
      if (reducedMotion) return;
      for (let i = 0; i < orbs.length; i++) {
        orbs[i].vx += (Math.random() - 0.5) * 460;
        orbs[i].vy -= 180 + Math.random() * 240;
        orbs[i].squash = 0.08;
        orbs[i].squashAngle = Math.random() * Math.PI;
      }
    };

    let dragIdx = -1;
    let lastX = 0;
    let lastY = 0;
    let movedDist = 0;
    let pointerLocal: { x: number; y: number; active: boolean } = {
      x: 0,
      y: 0,
      active: false,
    };

    const pointerDownHandlers: Array<(e: PointerEvent) => void> = [];
    elRefs.current.forEach((btn, idx) => {
      if (!btn || !orbs[idx]) return;
      const fn = (e: PointerEvent) => {
        dragIdx = idx;
        lastX = e.clientX;
        lastY = e.clientY;
        movedDist = 0;
        orbs[idx].squash = 0.06;
        btn.setPointerCapture?.(e.pointerId);
      };
      pointerDownHandlers[idx] = fn;
      btn.addEventListener('pointerdown', fn);
    });

    const onContainerMove = (e: PointerEvent) => {
      const rect = box.getBoundingClientRect();
      pointerLocal = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      };
    };
    const onContainerLeave = () => {
      pointerLocal.active = false;
    };

    const onMove = (e: PointerEvent) => {
      if (dragIdx < 0) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      movedDist += Math.hypot(dx, dy);
      orbs[dragIdx].x += dx;
      orbs[dragIdx].y += dy;
      // 真实抛掷速度（px/s）
      orbs[dragIdx].vx = dx * 34;
      orbs[dragIdx].vy = dy * 34;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onUp = () => {
      if (dragIdx >= 0 && movedDist < 6) {
        soundscape.playChime(dragIdx);
        onSelectPhoto(orbs[dragIdx].photo);
      }
      dragIdx = -1;
    };

    box.addEventListener('pointermove', onContainerMove, { passive: true });
    box.addEventListener('pointerleave', onContainerLeave);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });

    let raf = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const fullDt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const subSteps = 2;
      const dt = fullDt / subSteps;
      const bounds = getBounds();
      const centerX = bounds.w * 0.5;
      const centerY = bounds.h * 0.52;

      for (let step = 0; step < subSteps; step++) {
        for (let i = 0; i < orbs.length; i++) {
          const a = orbs[i];
          if (i !== dragIdx && !reducedMotion) {
            // 柔和双轴中心微引力
            a.vx += (centerX - a.x) * 0.85 * dt;
            a.vy += (centerY - a.y) * 2.6 * dt;

            // 鼠标温柔排斥光场：光标划过水面般轻推玻璃球
            if (pointerLocal.active && dragIdx < 0) {
              const pdx = a.x - pointerLocal.x;
              const pdy = a.y - pointerLocal.y;
              const pDist = Math.hypot(pdx, pdy) || 0.01;
              const fieldR = a.r + 68;
              if (pDist < fieldR) {
                const push = ((1 - pDist / fieldR) * 420) * dt;
                a.vx += (pdx / pDist) * push;
                a.vy += (pdy / pDist) * push;
              }
            }

            // 流体空气阻尼
            const damp = Math.exp(-1.55 * dt);
            a.vx *= damp;
            a.vy *= damp;
            a.x += a.vx * dt;
            a.y += a.vy * dt;
            a.rot += a.vx * dt * 0.08;

            const padX = a.r + 12;
            const padY = a.r + 8;
            if (a.x < padX) {
              a.x = padX;
              const impact = Math.abs(a.vx);
              a.vx = impact * 0.78;
              if (impact > 70) {
                a.squash = Math.min(0.09, impact * 0.00022);
                a.squashAngle = 0;
              }
            }
            if (a.x > bounds.w - padX) {
              a.x = bounds.w - padX;
              const impact = Math.abs(a.vx);
              a.vx = -impact * 0.78;
              if (impact > 70) {
                a.squash = Math.min(0.09, impact * 0.00022);
                a.squashAngle = 0;
              }
            }
            if (a.y < padY) {
              a.y = padY;
              a.vy = Math.abs(a.vy) * 0.78;
            }
            if (a.y > bounds.h - padY) {
              a.y = bounds.h - padY;
              a.vy = -Math.abs(a.vy) * 0.78;
            }
          }

          // 碰撞解算 + 弹性形变 + 速度敏感玻璃轻鸣
          for (let j = i + 1; j < orbs.length; j++) {
            const b = orbs[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            const minDist = a.r + b.r + 12;
            if (dist < minDist) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) * 0.5;
              if (i !== dragIdx) {
                a.x -= nx * overlap;
                a.y -= ny * overlap;
              }
              if (j !== dragIdx) {
                b.x += nx * overlap;
                b.y += ny * overlap;
              }
              const relNormal = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
              if (relNormal > 0) {
                const restitution = 0.78;
                const impulse = relNormal * restitution;
                if (i !== dragIdx) {
                  a.vx -= impulse * nx;
                  a.vy -= impulse * ny;
                }
                if (j !== dragIdx) {
                  b.vx += impulse * nx;
                  b.vy += impulse * ny;
                }
                if (relNormal > 55) {
                  const angle = Math.atan2(ny, nx);
                  const sq = Math.min(0.11, relNormal * 0.00026);
                  a.squash = Math.max(a.squash, sq);
                  b.squash = Math.max(b.squash, sq);
                  a.squashAngle = angle;
                  b.squashAngle = angle;
                  soundscape.playGlassClink(Math.min(1, relNormal / 360));
                }
              }
            }
          }

          // 碰撞挤压形变弹簧回弹
          const sqForce = -240 * a.squash - 16 * a.squashVel;
          a.squashVel += sqForce * dt;
          a.squash += a.squashVel * dt;
        }
      }

      for (let i = 0; i < orbs.length; i++) {
        const a = orbs[i];
        const el = elRefs.current[i];
        if (el) {
          const sx = 1 - a.squash;
          const sy = 1 + a.squash;
          const deg = (a.squashAngle * 180) / Math.PI;
          const sqTransform =
            Math.abs(a.squash) > 0.002
              ? ` rotate(${deg.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) rotate(${(-deg).toFixed(1)}deg)`
              : '';
          el.style.transform = `translate3d(${(a.x - a.r).toFixed(1)}px, ${(a.y - a.r).toFixed(1)}px, 0)${sqTransform}`;
          el.style.width = `${a.r * 2}px`;
          el.style.height = `${a.r * 2}px`;
        }
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      shakeFnRef.current = null;
      box.removeEventListener('pointermove', onContainerMove);
      box.removeEventListener('pointerleave', onContainerLeave);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      elRefs.current.forEach((btn, idx) => {
        if (btn && pointerDownHandlers[idx]) {
          btn.removeEventListener('pointerdown', pointerDownHandlers[idx]);
        }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.map((p) => p.id).join(',')]);

  return (
    <div
      ref={containerRef}
      className="relative h-36 w-full max-w-[560px] select-none sm:h-44"
    >
      {items.map((photo, idx) => (
        <button
          key={photo.id}
          type="button"
          data-cursor="拖拽"
          data-cursor-mode="grab"
          ref={(el) => {
            elRefs.current[idx] = el;
          }}
          aria-label={`赏析${photo.city || photo.tag || '年度记忆球'}`}
          style={{ willChange: 'transform' }}
          className="group absolute left-0 top-0 cursor-grab overflow-hidden rounded-full border border-line bg-[var(--elevated)]/85 p-[5px] shadow-[0_16px_38px_rgba(20,18,16,0.16),inset_0_1px_1px_rgba(255,253,248,0.85)] transition-shadow duration-300 hover:shadow-[0_22px_48px_rgba(20,18,16,0.24)] active:cursor-grabbing"
        >
          <div className="relative h-full w-full overflow-hidden rounded-full ring-1 ring-ink/10">
            <img
              src={photo.previewDataUrl || photo.thumbDataUrl}
              alt=""
              draggable={false}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            {/* 左上 35° 单光源球面折射高光 + 底部边缘柔和反光 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background:
                  'radial-gradient(58% 48% at 28% 20%, rgba(255,253,248,0.44), transparent 58%), radial-gradient(70% 35% at 62% 92%, rgba(255,253,248,0.2), transparent 60%)',
              }}
            />
          </div>
        </button>
      ))}
    </div>
  );
};
