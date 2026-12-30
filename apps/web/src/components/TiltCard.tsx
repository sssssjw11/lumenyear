import React, { useEffect, useRef } from 'react';
import {
  createSpring,
  prefersReducedMotion,
  SPRING_PRESETS,
  stepSpring,
} from '../services/springPhysics';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  glareHex?: string;
  cursorHint?: string;
  onClick?: () => void;
}

/**
 * 60fps 真实二阶阻尼弹簧 3D 镜面倾斜卡片
 * - 鼠标追踪带惯性阻尼与按压下沉回弹，松手自然弹性回正
 * - 单光源动态流光反射同步插值，静止态自动休眠零 GPU 浪费
 */
export const TiltCard: React.FC<TiltCardProps> = ({
  children,
  className = '',
  maxTilt = 7.5,
  glareHex = '#F6F2EA',
  cursorHint,
  onClick,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const glareRef = useRef<HTMLDivElement | null>(null);

  const springsRef = useRef({
    rx: createSpring(0),
    ry: createSpring(0),
    scale: createSpring(1),
    gx: createSpring(50),
    gy: createSpring(50),
    gAlpha: createSpring(0),
    raf: 0,
    running: false,
    lastTs: 0,
  });

  const kickLoop = () => {
    const s = springsRef.current;
    if (s.running || prefersReducedMotion()) return;
    s.running = true;
    s.lastTs = performance.now();

    const loop = (now: number) => {
      const dt = (now - s.lastTs) / 1000;
      s.lastTs = now;

      const active =
        stepSpring(s.rx, dt, SPRING_PRESETS.atelierCard, 0.01) ||
        stepSpring(s.ry, dt, SPRING_PRESETS.atelierCard, 0.01) ||
        stepSpring(s.scale, dt, SPRING_PRESETS.snappySheet, 0.0005) ||
        stepSpring(s.gx, dt, SPRING_PRESETS.opticalCursor, 0.05) ||
        stepSpring(s.gy, dt, SPRING_PRESETS.opticalCursor, 0.05) ||
        stepSpring(s.gAlpha, dt, SPRING_PRESETS.snappySheet, 0.003);

      const el = cardRef.current;
      if (el) {
        el.style.transform = `perspective(1000px) rotateX(${s.rx.value.toFixed(2)}deg) rotateY(${s.ry.value.toFixed(2)}deg) scale3d(${s.scale.value.toFixed(4)}, ${s.scale.value.toFixed(4)}, 1)`;
      }
      const gl = glareRef.current;
      if (gl) {
        gl.style.opacity = s.gAlpha.value.toFixed(3);
        gl.style.background = `radial-gradient(circle at ${s.gx.value.toFixed(1)}% ${s.gy.value.toFixed(1)}%, ${glareHex}, transparent 58%)`;
      }

      if (active) {
        s.raf = requestAnimationFrame(loop);
      } else {
        s.running = false;
      }
    };
    s.raf = requestAnimationFrame(loop);
  };

  useEffect(() => {
    return () => {
      if (springsRef.current.raf) {
        cancelAnimationFrame(springsRef.current.raf);
      }
    };
  }, []);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el || prefersReducedMotion()) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const s = springsRef.current;
    s.ry.target = (px - 0.5) * maxTilt * 2;
    s.rx.target = -(py - 0.5) * maxTilt * 2;
    s.scale.target = 1.016;
    s.gx.target = px * 100;
    s.gy.target = py * 100;
    s.gAlpha.target = 0.22;
    kickLoop();
  };

  const handleDown = () => {
    if (prefersReducedMotion()) return;
    springsRef.current.scale.target = 0.992;
    kickLoop();
  };

  const handleUp = () => {
    if (prefersReducedMotion()) return;
    springsRef.current.scale.target = 1.014;
    kickLoop();
  };

  const handleLeave = () => {
    const s = springsRef.current;
    s.rx.target = 0;
    s.ry.target = 0;
    s.scale.target = 1;
    s.gAlpha.target = 0;
    kickLoop();
  };

  return (
    <div
      ref={cardRef}
      data-cursor={cursorHint}
      onPointerMove={handleMove}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerLeave={handleLeave}
      onClick={onClick}
      style={{ willChange: 'transform' }}
      className={`relative overflow-hidden ${className}`}
    >
      {children}
      <div
        ref={glareRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0"
      />
    </div>
  );
};
