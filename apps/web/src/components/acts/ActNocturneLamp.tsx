import React, { useEffect, useRef } from 'react';
import type { YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { prefersReducedMotion } from '../../services/springPhysics';
import { soundscape } from '../../services/SoundscapeEngine';

interface ActNocturneLampProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpenPhotoById: (id: string) => void;
}

/**
 * 子夜台灯（真实二阶微分方程重力单摆吊灯 + 可按住灯罩拉开自由摇摆 + 逐词光锥坐标实时受光）
 */
export const ActNocturneLamp: React.FC<ActNocturneLampProps> = ({
  report,
  template,
  onOpenPhotoById,
}) => {
  const night = report.moments.latestNightShot;
  const keywords = report.topKeywords ?? [];

  // 纸本流派不强刷整页黑幕，而是以沉静深靛画室展板承托子夜台灯
  const isLightCanvas = template.tokens.isLight && !template.allowMoodOverride;

  const lampRigRef = useRef<HTMLDivElement | null>(null);
  const kwRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const pendRef = useRef({
    /** 单摆角（弧度），初始带一丝轻柔入场摆动 */
    theta: 0.085,
    omega: 0,
    dragging: false,
    lastMouseX: 0,
  });

  useEffect(() => {
    if (isLightCanvas) return;
    const reducedMotion = prefersReducedMotion();
    if (reducedMotion) {
      pendRef.current.theta = 0;
      return;
    }

    let raf = 0;
    let lastTs = performance.now();

    const onMove = (e: PointerEvent) => {
      const p = pendRef.current;
      if (p.dragging) {
        const dx = e.clientX - p.lastMouseX;
        p.lastMouseX = e.clientX;
        // 直接手推灯罩注入角位移与释放角速度
        p.theta = Math.max(-0.42, Math.min(0.42, p.theta - dx * 0.0038));
        p.omega = -dx * 0.028;
      } else {
        // 指针划过空气产生极轻气流拂动
        const dx = e.clientX - p.lastMouseX;
        p.lastMouseX = e.clientX;
        if (Math.abs(dx) < 80) {
          p.omega += -dx * 0.0022;
        }
      }
    };

    const onUp = () => {
      pendRef.current.dragging = false;
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });

    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const p = pendRef.current;

      if (!p.dragging) {
        // 二阶真实重力单摆微分方程：α = -(g/L) * sin(θ) - damping * ω
        const gOverL = 13.5;
        const damping = 0.72;
        const alpha = -gOverL * Math.sin(p.theta) - damping * p.omega;
        p.omega += alpha * dt;
        p.theta += p.omega * dt;
      }

      const deg = (p.theta * 180) / Math.PI;
      if (lampRigRef.current) {
        lampRigRef.current.style.transform = `translateX(-50%) rotate(${deg.toFixed(2)}deg)`;
      }

      // 根据当前光锥中心投影的屏幕 X 坐标，逐词实时渲染暖琥珀受光亮度
      const vw = window.innerWidth;
      const pivotX = vw * 0.68;
      const beamCenterX = pivotX - Math.sin(p.theta) * 460;
      const halfConeSpread = 320;

      for (let i = 0; i < kwRefs.current.length; i++) {
        const el = kwRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const wordCenterX = rect.left + rect.width * 0.5;
        const distNorm = Math.min(
          1,
          Math.abs(wordCenterX - beamCenterX) / halfConeSpread
        );
        const lit = 0.42 + (1 - distNorm * distNorm) * 0.58;
        el.style.opacity = lit.toFixed(3);
        el.style.textShadow = `0 4px 28px rgba(248, 212, 134, ${(lit * 0.52).toFixed(2)})`;
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isLightCanvas, keywords.length]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-6 pb-12 pt-14 sm:px-10">
      {/* 视口顶部通顶垂落的真实重力单摆包豪斯黄铜吊灯（可直接按住灯罩拉开释放） */}
      {!isLightCanvas && (
        <div
          ref={lampRigRef}
          className="pointer-events-none fixed left-[68%] top-0 z-10 hidden -translate-x-1/2 origin-top lg:block"
          style={{ willChange: 'transform' }}
        >
          <svg
            viewBox="-220 0 660 760"
            className="relative block h-[760px] w-[660px] overflow-visible"
          >
            <defs>
              <linearGradient id="lampBrass" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#EAD4A6" />
                <stop offset="50%" stopColor="#B69057" />
                <stop offset="100%" stopColor="#6D5029" />
              </linearGradient>
              <linearGradient id="lampShade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1B2848" />
                <stop offset="65%" stopColor="#0E1730" />
                <stop offset="100%" stopColor="#0A1022" />
              </linearGradient>
              <radialGradient id="bulbGlow" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#FFF6D6" />
                <stop offset="55%" stopColor="#F5CF82" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#E6B25E" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="volConeGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FCE09E" stopOpacity="0.31" />
                <stop offset="32%" stopColor="#F0C676" stopOpacity="0.15" />
                <stop offset="72%" stopColor="#E8B860" stopOpacity="0.045" />
                <stop offset="100%" stopColor="#E8B860" stopOpacity="0" />
              </linearGradient>
              <filter
                id="volConeBlur"
                x="-30%"
                y="-10%"
                width="160%"
                height="130%"
              >
                <feGaussianBlur stdDeviation="24" />
              </filter>
            </defs>

            {/* 柔雾向下扩散锥形暖琥珀体积光束 */}
            <polygon
              points="56,228 164,228 380,730 -160,730"
              fill="url(#volConeGrad)"
              filter="url(#volConeBlur)"
            />

            {/* 连续通顶电缆，从 y=0 直连至灯头 */}
            <line
              x1="110"
              y1="0"
              x2="110"
              y2="186"
              stroke="rgba(235, 208, 150, 0.42)"
              strokeWidth="1.4"
            />
            <rect
              x="105"
              y="174"
              width="10"
              height="18"
              rx="2"
              fill="url(#lampBrass)"
            />

            {/* 可拖拽拨动的包豪斯双层弧形金属灯罩热区 */}
            <g
              className="pointer-events-auto cursor-grab active:cursor-grabbing"
              data-cursor="拨动"
              data-cursor-mode="grab"
              onPointerDown={(e) => {
                pendRef.current.dragging = true;
                pendRef.current.lastMouseX = e.clientX;
                soundscape.playChime(2);
              }}
            >
              <path
                d="M 52 228 C 60 192, 160 192, 168 228 Z"
                fill="url(#lampShade)"
                stroke="url(#lampBrass)"
                strokeWidth="1.25"
              />
              <path
                d="M 86 196 Q 110 191, 134 196"
                fill="none"
                stroke="rgba(234, 212, 166, 0.52)"
                strokeWidth="1"
              />
              <ellipse cx="110" cy="228" rx="56" ry="6.5" fill="url(#bulbGlow)" />
              <ellipse
                cx="110"
                cy="228"
                rx="56"
                ry="6.5"
                fill="none"
                stroke="rgba(246, 220, 162, 0.55)"
                strokeWidth="0.9"
              />
            </g>
          </svg>
        </div>
      )}

      {/* 主叙事双栏 */}
      <div
        className={`relative z-20 flex w-full max-w-5xl flex-col items-center gap-10 lg:flex-row lg:items-center lg:justify-between ${
          isLightCanvas
            ? 'rounded-[10px] border border-[#1F1B17]/15 bg-[#0D162C] p-8 text-[#F2F4FA] shadow-[0_28px_72px_rgba(22,20,17,0.18)] sm:p-11'
            : ''
        }`}
      >
        {/* 左侧：静谧建筑拱顶夜窗 */}
        <div className="flex flex-col items-center">
          <div className="mb-3.5 font-mono text-[10.5px] tracking-[0.28em] text-[#A7B8DB]">
            AFTER DARK
          </div>
          <button
            type="button"
            data-cursor="赏析"
            onClick={() => night && onOpenPhotoById(night.photoId)}
            className="group relative h-[272px] w-[222px] overflow-hidden rounded-t-full rounded-b-[6px] border border-[#EBD096]/35 bg-[#080F24] p-2 shadow-[0_32px_80px_rgba(4,6,14,0.55)] sm:h-[322px] sm:w-[260px]"
          >
            <div className="relative h-full w-full overflow-hidden rounded-t-full rounded-b-[3px]">
              {night?.thumb && (
                <img
                  src={
                    report.photoIndex[night.photoId]?.previewDataUrl ||
                    night.thumb
                  }
                  alt="深夜拍摄影像"
                  className="h-full w-full object-cover opacity-95 transition-transform duration-700 group-hover:scale-105"
                />
              )}
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[#EBD096]/25" />
              <div className="pointer-events-none absolute inset-x-0 top-[54%] h-px bg-[#EBD096]/25" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-6 h-12 w-12 -translate-x-1/2 rounded-full bg-[#F5E2AC]/30 blur-xl"
              />
            </div>
          </button>

          <div className="mt-4 text-center">
            <div className="font-display text-3xl font-light tracking-[0.1em] text-[#F5DFA8]">
              {night ? night.timeLabel : report.rhythm.peakHourLabel}
            </div>
            <div className="mt-1 font-mono text-[11.5px] tracking-[0.16em] text-[#A7B8DB]">
              {night ? `${night.dateLabel} · ` : ''}
              全年 {report.rhythm.lateNightCount} 帧入夜影像
            </div>
          </div>
        </div>

        {/* 右侧：真实单摆光锥照射下的年度摄影词典 */}
        <div className="relative flex flex-1 flex-col items-center py-6 lg:items-start lg:pl-12">
          <div className="mb-5 font-mono text-[11px] tracking-[0.26em] text-[#EBD096]/90">
            子夜词典
          </div>
          <div className="flex max-w-lg flex-wrap items-baseline justify-center gap-x-7 gap-y-5 lg:justify-start">
            {keywords.map((kw, i) => (
              <div key={kw.text} className="group flex items-baseline gap-2">
                <span
                  ref={(el) => {
                    kwRefs.current[i] = el;
                  }}
                  className="font-display font-light tracking-[0.06em] text-[#FAF3E0] transition-colors duration-300 group-hover:text-[#F7DC94]"
                  style={{
                    fontSize: `${Math.max(22, 46 - i * 3.1)}px`,
                    opacity: Math.max(0.62, 1 - i * 0.04),
                    textShadow: '0 4px 28px rgba(245, 206, 122, 0.36)',
                  }}
                >
                  {kw.text}
                </span>
                <span className="font-mono text-[11.5px] text-[#EBD096]/80">
                  {kw.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
