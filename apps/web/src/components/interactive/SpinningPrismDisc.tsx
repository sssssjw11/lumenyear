import React, { useEffect, useRef } from 'react';
import type { PhotoMeta } from '@lumenyear/core';
import { soundscape } from '../../services/SoundscapeEngine';
import {
  prefersReducedMotion,
  shortestAngleDelta,
} from '../../services/springPhysics';

interface SpinningPrismDiscProps {
  photo: PhotoMeta;
  paused?: boolean;
  onClick?: () => void;
  onGrabStart?: () => void;
}

/**
 * 精密极坐标搓碟黑胶光学唱盘（atan2 真实切向力矩 + 高惯量金属飞轮阻尼 + 33⅓ 频闪刻环）
 * - 无论按住唱盘任意方位绕圆心拨动，均 100% 符合真实物理转向与转速惯性
 * - 支持唱臂抬起时平滑飞轮刹停、落针时优雅加速巡航，自动尊重 prefers-reduced-motion
 */
export const SpinningPrismDisc: React.FC<SpinningPrismDiscProps> = ({
  photo,
  paused = false,
  onClick,
  onGrabStart,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const discRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const stateRef = useRef({
    rotDeg: 0,
    /** 当前角速度（deg/s），33⅓ RPM ≈ 22 deg/s 观感最沉静典雅 */
    velDegPerSec: 22,
    dragging: false,
    lastAngleRad: 0,
    movedRad: 0,
    cx: 0,
    cy: 0,
  });

  useEffect(() => {
    const reducedMotion = prefersReducedMotion();
    let raf = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const s = stateRef.current;

      if (!s.dragging && !reducedMotion) {
        const targetVel = pausedRef.current ? 0 : 22;
        // 真实高惯量金属唱盘阻尼回归
        const k = pausedRef.current ? 2.8 : 2.1;
        s.velDegPerSec += (targetVel - s.velDegPerSec) * (1 - Math.exp(-k * dt));
        s.rotDeg += s.velDegPerSec * dt;
      }

      if (discRef.current) {
        const speedTilt = reducedMotion
          ? 0
          : Math.max(-7, Math.min(7, (s.velDegPerSec - 22) * 0.025));
        const wobbleX = reducedMotion
          ? 0
          : Math.sin((s.rotDeg * Math.PI) / 180) * 1.4 + speedTilt;
        const wobbleY = reducedMotion
          ? 0
          : Math.cos((s.rotDeg * Math.PI) / 180) * 1.4;
        discRef.current.style.transform = `perspective(1000px) rotateX(${wobbleX.toFixed(2)}deg) rotateY(${wobbleY.toFixed(2)}deg) rotateZ(${s.rotDeg.toFixed(2)}deg)`;
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onMove = (e: PointerEvent) => {
      const s = stateRef.current;
      if (!s.dragging) return;
      const curRad = Math.atan2(e.clientY - s.cy, e.clientX - s.cx);
      const dRad = shortestAngleDelta(s.lastAngleRad, curRad);
      const dDeg = (dRad * 180) / Math.PI;
      s.rotDeg += dDeg;
      s.velDegPerSec = Math.max(-520, Math.min(520, dDeg * 42));
      s.movedRad += Math.abs(dRad);
      s.lastAngleRad = curRad;
    };

    const onUp = () => {
      const s = stateRef.current;
      if (s.dragging && s.movedRad < 0.06) {
        s.velDegPerSec += 140;
        soundscape.playChime(4);
        onClick?.();
      }
      s.dragging = false;
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [onClick]);

  return (
    <div
      ref={wrapRef}
      data-cursor="搓碟"
      data-cursor-mode="grab"
      className="relative flex cursor-grab items-center justify-center select-none active:cursor-grabbing"
      onPointerDown={(e) => {
        const rect = wrapRef.current?.getBoundingClientRect();
        if (!rect) return;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        stateRef.current.cx = cx;
        stateRef.current.cy = cy;
        stateRef.current.lastAngleRad = Math.atan2(e.clientY - cy, e.clientX - cx);
        stateRef.current.movedRad = 0;
        stateRef.current.dragging = true;
        onGrabStart?.();
      }}
    >
      {/* 极克制主色氛围微光 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[320px] w-[320px] rounded-full opacity-20 blur-3xl sm:h-[380px] sm:w-[380px]"
        style={{
          background: `radial-gradient(circle, ${photo.dominantHex}, transparent 72%)`,
        }}
      />

      {/* 外围 33⅓ RPM 精密光学唱盘底座频闪刻环 */}
      <svg
        viewBox="0 0 380 380"
        aria-hidden="true"
        className="pointer-events-none absolute h-[304px] w-[304px] sm:h-[364px] sm:w-[364px]"
      >
        <circle
          cx="190"
          cy="190"
          r="182"
          fill="none"
          stroke="var(--line)"
          strokeWidth="1"
        />
        {Array.from({ length: 72 }, (_, idx) => {
          const ang = (idx * 5 * Math.PI) / 180;
          const major = idx % 6 === 0;
          const r1 = major ? 174 : 177;
          const r2 = 181;
          return (
            <line
              key={idx}
              x1={190 + Math.cos(ang) * r1}
              y1={190 + Math.sin(ang) * r1}
              x2={190 + Math.cos(ang) * r2}
              y2={190 + Math.sin(ang) * r2}
              stroke="var(--ink)"
              strokeOpacity={major ? '0.32' : '0.13'}
              strokeWidth={major ? '1.2' : '0.8'}
            />
          );
        })}
      </svg>

      {/* 光学金属黑胶与珍珠母贝唱片本体 */}
      <div
        ref={discRef}
        className="relative flex h-[264px] w-[264px] items-center justify-center rounded-full border border-[#D8C5A5]/35 p-7 shadow-[0_32px_78px_rgba(14,14,18,0.32)] sm:h-[322px] sm:w-[322px]"
        style={{
          background: `
            radial-gradient(circle at center, transparent 48%, rgba(255,253,248,0.06) 49%, transparent 50%, rgba(255,253,248,0.05) 57%, transparent 58%, rgba(255,253,248,0.06) 66%, transparent 67%, rgba(255,253,248,0.05) 75%, transparent 76%, rgba(255,253,248,0.05) 84%, transparent 85%),
            conic-gradient(from 32deg, #181920 0%, #2C2F3B 14%, #D9CFC0 24%, #252730 36%, #16171E 52%, #9AB1C9 66%, #23252F 78%, #CBB89D 90%, #181920 100%)
          `,
          transformStyle: 'preserve-3d',
          willChange: 'transform',
        }}
      >
        {/* 中央艺术摄影唱片贴面 */}
        <div className="relative h-full w-full overflow-hidden rounded-full border border-[#D8C5A5]/50 shadow-inner">
          <img
            src={photo.previewDataUrl || photo.thumbDataUrl}
            alt={photo.city || photo.tag || ''}
            draggable={false}
            className="h-full w-full object-cover"
          />
          {/* 珍珠母贝低饱和丝绸反光扇面 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full opacity-20 mix-blend-screen"
            style={{
              background:
                'conic-gradient(from 125deg, transparent 0%, rgba(244,234,216,0.72) 14%, transparent 30%, rgba(190,218,240,0.56) 58%, transparent 74%)',
            }}
          />
        </div>

        {/* 精密拉丝黄铜中心轴承环 */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#D8C5A5]/75 bg-[var(--bg)] shadow-inner">
          <div className="h-3.5 w-3.5 rounded-full border border-[#B89763]/70 bg-[var(--elevated)]" />
        </div>
      </div>
    </div>
  );
};
