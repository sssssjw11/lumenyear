import React, { useEffect, useRef } from 'react';
import type { ParticlePreset } from '@lumenyear/templates';
import { hexToRgb } from '@lumenyear/core';

interface ParticleStageProps {
  preset: ParticlePreset;
  accentHex: string;
  secondaryHex: string;
  isLight: boolean;
  /** 0..1 强度（扫描页略活跃，报告页保持沉静呼吸） */
  energy?: number;
  /** 触发一次克制中心光波脉冲 */
  pulseKey?: number;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
  band: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/**
 * 博物馆级极克制光影氛围舞台（彻底告别“撒胡椒面”颗粒噪声）
 * - 浅色纸本幕：仅保留大半径莫奈空气晕光与极稀疏柔羽化浮尘，保持宣纸洁净呼吸感
 * - 深色暗房/子夜幕：细腻浅景深散景光斑（bokeh）与星尘（constellation）
 * - 实时感知文档 data-mood，自动在昼夜章节间平滑过渡光感
 */
export const ParticleStage: React.FC<ParticleStageProps> = ({
  preset,
  accentHex,
  secondaryHex,
  isLight,
  energy = 0.35,
  pulseKey = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRef = useRef({
    preset,
    accent: hexToRgb(accentHex),
    secondary: hexToRgb(secondaryHex),
    isLight,
    energy,
  });
  const ripplesRef = useRef<Ripple[]>([]);

  useEffect(() => {
    targetRef.current = {
      preset,
      accent: hexToRgb(accentHex),
      secondary: hexToRgb(secondaryHex),
      isLight,
      energy,
    };
  }, [preset, accentHex, secondaryHex, isLight, energy]);

  useEffect(() => {
    if (pulseKey > 0) {
      ripplesRef.current.push({
        x: window.innerWidth * 0.5,
        y: window.innerHeight * 0.5,
        r: 24,
        maxR: Math.max(window.innerWidth, window.innerHeight) * 0.48,
        alpha: 0.22,
        color: accentHex,
      });
    }
  }, [pulseKey, accentHex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 预烘焙 64×64 离屏柔光 Sprite，替代每帧 34 次 createRadialGradient
    const spriteSize = 64;
    const makeGlowSprite = (rgb: string) => {
      const off = document.createElement('canvas');
      off.width = spriteSize;
      off.height = spriteSize;
      const octx = off.getContext('2d');
      if (octx) {
        const g = octx.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, `rgba(${rgb},1)`);
        g.addColorStop(0.55, `rgba(${rgb},0.3)`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        octx.fillStyle = g;
        octx.fillRect(0, 0, spriteSize, spriteSize);
      }
      return off;
    };
    const spriteCache: Record<'a' | 'b' | 'soft', { key: string; cvs: HTMLCanvasElement }> = {
      a: { key: '', cvs: makeGlowSprite('161,100,58') },
      b: { key: '', cvs: makeGlowSprite('60,85,110') },
      soft: { key: '', cvs: makeGlowSprite('176,154,124') },
    };
    const refreshSprite = (slot: 'a' | 'b' | 'soft', rgb: string) => {
      if (spriteCache[slot].key !== rgb) {
        spriteCache[slot].key = rgb;
        spriteCache[slot].cvs = makeGlowSprite(rgb);
      }
      return spriteCache[slot].cvs;
    };

    // 极度克制的粒子数量，避免视觉噪音
    const count = reducedMotion ? 10 : vw < 640 ? 18 : 34;
    const motes: DustMote[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * vw,
      y: Math.random() * vh,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.22 - 0.05,
      r: 2.2 + Math.random() * 6.5,
      alpha: 0.08 + Math.random() * 0.2,
      phase: Math.random() * Math.PI * 2,
      band: i % 3,
    }));

    let curA = [...targetRef.current.accent];
    let curB = [...targetRef.current.secondary];

    const onResize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      vw = window.innerWidth;
      vh = window.innerHeight;
      canvas.width = Math.floor(vw * dpr);
      canvas.height = Math.floor(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, select, textarea, a, dialog')) {
        return;
      }
      const [r, g, b] = targetRef.current.accent;
      ripplesRef.current.push({
        x: e.clientX,
        y: e.clientY,
        r: 10,
        maxR: 190,
        alpha: 0.18,
        color: `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`,
      });
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('pointerdown', onDown, { passive: true });

    let raf = 0;
    let t = 0;
    let lastDraw = 0;

    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      // 存在活跃涟漪时 60fps，静谧背景呼吸时节流至 ~30fps 以大幅降低背景填充率占用
      const hasRipples = ripplesRef.current.length > 0;
      const minInterval = hasRipples ? 16 : 33;
      if (now - lastDraw < minInterval) return;
      lastDraw = now;

      t += hasRipples ? 0.008 : 0.016;
      const cfg = targetRef.current;
      const mood = document.documentElement.dataset.mood || '';
      const effectiveLight = cfg.isLight && !mood;

      curA[0] = lerp(curA[0], cfg.accent[0], 0.06);
      curA[1] = lerp(curA[1], cfg.accent[1], 0.06);
      curA[2] = lerp(curA[2], cfg.accent[2], 0.06);
      curB[0] = lerp(curB[0], cfg.secondary[0], 0.06);
      curB[1] = lerp(curB[1], cfg.secondary[1], 0.06);
      curB[2] = lerp(curB[2], cfg.secondary[2], 0.06);

      // 量化 RGB 至 4 的倍数以最大化命中离屏 Sprite 缓存
      const q = (v: number) => Math.round(v / 4) * 4;
      const rgbA = `${q(curA[0])},${q(curA[1])},${q(curA[2])}`;
      const rgbB = `${q(curB[0])},${q(curB[1])},${q(curB[2])}`;
      const rgbSoft = effectiveLight ? '176,154,124' : '226,220,210';

      ctx.clearRect(0, 0, vw, vh);

      const spA = refreshSprite('a', rgbA);
      const spB = refreshSprite('b', rgbB);
      const spSoft = refreshSprite('soft', rgbSoft);

      // 缓慢呼吸的大半径莫奈氛围光团（复用预烘焙 Sprite）
      const orbs = [
        {
          x: vw * (0.24 + Math.sin(t * 0.35) * 0.08),
          y: vh * (0.28 + Math.cos(t * 0.28) * 0.07),
          rad: Math.min(vw, vh) * 0.56,
          sp: spA,
          a: effectiveLight ? 0.07 : 0.13,
        },
        {
          x: vw * (0.78 + Math.cos(t * 0.3) * 0.08),
          y: vh * (0.74 + Math.sin(t * 0.26) * 0.08),
          rad: Math.min(vw, vh) * 0.52,
          sp: spB,
          a: effectiveLight ? 0.06 : 0.11,
        },
      ];
      for (const o of orbs) {
        ctx.globalAlpha = o.a;
        ctx.drawImage(o.sp, o.x - o.rad, o.y - o.rad, o.rad * 2, o.rad * 2);
      }

      // 极细腻柔羽化空气光斑
      const activeCount = effectiveLight ? Math.min(14, motes.length) : motes.length;
      const speedMul = reducedMotion ? 0 : (0.5 + cfg.energy * 0.9) * (hasRipples ? 1 : 1.6);

      for (let i = 0; i < activeCount; i++) {
        const p = motes[i];
        if (!reducedMotion) {
          p.x += (p.vx + Math.sin(t + p.phase) * 0.08) * speedMul;
          p.y += p.vy * speedMul;
          if (p.x < -40) p.x = vw + 40;
          if (p.x > vw + 40) p.x = -40;
          if (p.y < -40) p.y = vh + 40;
          if (p.y > vh + 40) p.y = -40;
        }

        const breathe = 0.65 + Math.sin(t * 1.1 + p.phase) * 0.35;
        const rgb = p.band === 1 ? rgbB : p.band === 2 ? rgbSoft : rgbA;
        const sp = p.band === 1 ? spB : p.band === 2 ? spSoft : spA;
        const radius =
          cfg.preset === 'constellation' && !effectiveLight
            ? Math.max(1.2, p.r * 0.34)
            : p.r * (effectiveLight ? 2.6 : 2.1);
        const alpha =
          (effectiveLight ? p.alpha * 0.32 : p.alpha * 0.85) * breathe;

        if (cfg.preset === 'constellation' && !effectiveLight) {
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb},${(alpha * 1.4).toFixed(3)})`;
          ctx.fill();
        } else {
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          ctx.drawImage(sp, p.x - radius, p.y - radius, radius * 2, radius * 2);
        }

        // 光学暗室微细星轨连线
        if (cfg.preset === 'constellation' && !effectiveLight && i < 24) {
          ctx.globalAlpha = 1;
          for (let j = i + 1; j < 24; j++) {
            const qm = motes[j];
            const dist = Math.hypot(p.x - qm.x, p.y - qm.y);
            if (dist < 130) {
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(qm.x, qm.y);
              ctx.strokeStyle = `rgba(${rgbA},${((1 - dist / 130) * 0.11).toFixed(3)})`;
              ctx.lineWidth = 0.6;
              ctx.stroke();
            }
          }
        }
      }
      ctx.globalAlpha = 1;

      // 极轻盈点击涟漪
      const ripples = ripplesRef.current;
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 3.2;
        rp.alpha *= 0.945;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = Math.max(0, rp.alpha);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (rp.r > rp.maxR || rp.alpha < 0.01) {
          ripples.splice(i, 1);
        }
      }
    };

    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', onDown);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
};
