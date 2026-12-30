import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../../services/SoundscapeEngine';
import { prefersReducedMotion } from '../../services/springPhysics';

interface ActSeasonsProps {
  report: YearReport;
  template: TemplateDefinition;
  onAccentShift: (accent: string, secondary?: string) => void;
  onOpenPhotoById: (id: string) => void;
}

/**
 * 四季邮札（双缓冲无闪烁高斯流光背景 + 拖拽甩切棉纸邮票 + 物理实体盖戳震落动画）
 */
export const ActSeasons: React.FC<ActSeasonsProps> = ({
  report,
  onAccentShift,
  onOpenPhotoById,
}) => {
  const seasons = report.seasons ?? [];
  const defaultIdx = Math.max(0, seasons.findIndex((s) => s.count > 0));
  const [idx, setIdx] = useState(defaultIdx);
  const [stampKey, setStampKey] = useState(1);
  const [dragX, setDragX] = useState(0);
  const [prevBg, setPrevBg] = useState<string>('');
  const [customStamps, setCustomStamps] = useState<Record<string, boolean>>({});
  const [autoPlay, setAutoPlay] = useState(() => !prefersReducedMotion());
  const [holdPct, setHoldPct] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);
  const dragRef = useRef<{ active: boolean; startX: number; dx: number }>({
    active: false,
    startX: 0,
    dx: 0,
  });

  const current = seasons[idx] ?? seasons[0];
  const fallbackImg = report.monthlyHighlights[0]?.hero.previewDataUrl ?? '';
  const heroImg =
    current?.hero?.previewDataUrl || current?.hero?.thumbDataUrl || fallbackImg;

  useEffect(() => {
    if (current) {
      onAccentShift(current.gradientHexes[0], current.gradientHexes[1]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    };
  }, []);

  // 默认每 3.6s 静谧翻季，用户点击/拖拽/盖邮戳时自动暂停抓取
  useEffect(() => {
    if (!autoPlay || seasons.length <= 1) return;
    const timer = window.setInterval(() => {
      setPrevBg(heroImg);
      setIdx((cur) => (cur + 1) % seasons.length);
      setStampKey((k) => k + 1);
    }, 3600);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, seasons.length, heroImg]);

  if (!current) return null;

  const isCustomStamped = Boolean(customStamps[current.id]);

  const commitCustomStamp = () => {
    if (holdTimerRef.current) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldPct(0);
    setAutoPlay(false);
    setCustomStamps((prev) => ({ ...prev, [current.id]: true }));
    setStampKey((k) => k + 1);
    soundscape.playStampThud();
    soundscape.playChime(idx + 3);
  };

  const startHoldStamp = () => {
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    holdStartRef.current = performance.now();
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((performance.now() - holdStartRef.current) / 520) * 100);
      setHoldPct(pct);
      if (pct >= 100) {
        commitCustomStamp();
      }
    }, 24);
  };

  const cancelHoldStamp = () => {
    if (holdTimerRef.current) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldPct(0);
  };

  const W = 456;
  const H = 372;
  const step = 19;
  const holeR = 5.2;
  const holes: Array<{ cx: number; cy: number }> = [];
  for (let x = 19; x <= W - 19; x += step) {
    holes.push({ cx: x, cy: 0 }, { cx: x, cy: H });
  }
  for (let y = 19; y <= H - 19; y += step) {
    holes.push({ cx: 0, cy: y }, { cx: W, cy: y });
  }

  const switchSeasonTo = (nextRaw: number) => {
    setAutoPlay(false);
    const next = (nextRaw + seasons.length) % seasons.length;
    if (next === idx) return;
    setPrevBg(heroImg);
    setIdx(next);
    setStampKey((k) => k + 1);
    soundscape.playStampThud();
    soundscape.playChime(next + 1);
  };

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-6 pb-12 pt-14 sm:px-10">
      {/* 双缓冲无缝交叉溶解：当季摄影真图高斯液态氛围层 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden bg-[#121318]"
      >
        {prevBg && (
          <img
            src={prevBg}
            alt=""
            className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-[66px] saturate-[1.1]"
          />
        )}
        {heroImg && (
          <img
            key={`bg-${current.id}`}
            src={heroImg}
            alt=""
            className="anim-rise relative h-full w-full scale-125 object-cover opacity-80 blur-[66px] saturate-[1.12]"
          />
        )}
        <div
          className="absolute inset-0 transition-colors duration-700"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(16,18,24,0.28) 0%, rgba(11,12,17,0.78) 100%)',
          }}
        />
      </div>

      <div className="relative z-10 flex flex-col items-center text-center text-[#F6F2EA]">
        <div className="font-mono text-[11px] tracking-[0.28em] text-[#F6F2EA]/80">
          {current.enName} · 0{idx + 1}
        </div>

        {/* 可拖拽甩切实体锯齿棉纸邮票 + 左右单光源微折射切季键 */}
        <div className="mt-5 flex items-center gap-6 sm:gap-10">
          <button
            type="button"
            onClick={() => switchSeasonTo(idx - 1)}
            aria-label="上一季节"
            className="liquid-glass-clear liquid-glass-dark hidden h-10 w-10 items-center justify-center rounded-full text-[#F6F2EA]/85 transition hover:text-[#FAF6EE] active:scale-90 sm:inline-flex"
          >
            <ChevronLeft className="h-4 w-4 stroke-[1.5]" />
          </button>

          <button
            type="button"
            data-cursor="甩切"
            data-cursor-mode="grab"
            onPointerDown={(e) => {
              setAutoPlay(false);
              dragRef.current = { active: true, startX: e.clientX, dx: 0 };
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              const dx = e.clientX - dragRef.current.startX;
              dragRef.current.dx = dx;
              setDragX(Math.max(-130, Math.min(130, dx)));
            }}
            onPointerUp={() => {
              if (!dragRef.current.active) return;
              const dx = dragRef.current.dx;
              dragRef.current.active = false;
              setDragX(0);
              if (Math.abs(dx) > 54) {
                switchSeasonTo(idx + (dx < 0 ? 1 : -1));
              } else if (Math.abs(dx) < 8 && current.hero) {
                onOpenPhotoById(current.hero.id);
              }
            }}
            onPointerLeave={() => {
              if (!dragRef.current.active) return;
              dragRef.current.active = false;
              setDragX(0);
            }}
            style={{
              transform: `perspective(1000px) translate3d(${dragX.toFixed(1)}px, 0, 0) rotateY(${(dragX * 0.14).toFixed(2)}deg) rotateZ(${(-1 + dragX * 0.055).toFixed(2)}deg)`,
              transition:
                dragX === 0
                  ? 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'none',
            }}
            className="group relative w-[min(424px,82vw)] cursor-grab select-none drop-shadow-[0_34px_70px_rgba(8,9,13,0.52)] active:cursor-grabbing"
          >
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="block h-auto w-full overflow-visible"
              aria-label={`${current.zhName}实体锯齿邮票`}
            >
              <defs>
                <mask id={`stamp-perf-${current.id}`}>
                  <rect x="0" y="0" width={W} height={H} fill="#FAF7F0" />
                  {holes.map((h, hi) => (
                    <circle
                      key={hi}
                      cx={h.cx}
                      cy={h.cy}
                      r={holeR}
                      fill="#050505"
                    />
                  ))}
                </mask>
                <clipPath id={`stamp-photo-${current.id}`}>
                  <rect x="26" y="38" width={W - 52} height={H - 94} rx="1.5" />
                </clipPath>
                <filter id={`cotton-tex-${current.id}`}>
                  <feTurbulence
                    type="fractalNoise"
                    baseFrequency="0.9"
                    numOctaves="2"
                    result="noise"
                  />
                  <feColorMatrix
                    type="matrix"
                    values="0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.24  0 0 0 0.045 0"
                  />
                </filter>
              </defs>

              <rect
                x="0"
                y="0"
                width={W}
                height={H}
                fill="#F9F5EC"
                mask={`url(#stamp-perf-${current.id})`}
              />
              <rect
                x="0"
                y="0"
                width={W}
                height={H}
                filter={`url(#cotton-tex-${current.id})`}
                mask={`url(#stamp-perf-${current.id})`}
              />
              <rect
                x="18"
                y="18"
                width={W - 36}
                height={H - 36}
                fill="none"
                stroke="rgba(32,29,25,0.14)"
                strokeWidth="0.9"
              />
              <rect
                x="23"
                y="35"
                width={W - 46}
                height={H - 88}
                fill="none"
                stroke="rgba(32,29,25,0.18)"
                strokeWidth="0.7"
              />

              <text
                x="26"
                y="30"
                fill="#71685D"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="2"
              >
                LUMEN POST · № 0{idx + 1}
              </text>
              <text
                x={W - 26}
                y="30"
                textAnchor="end"
                fill="#A1643A"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="1.6"
              >
                {String(current.count).padStart(2, '0')} FRAMES
              </text>

              {heroImg && (
                <image
                  href={heroImg}
                  x="26"
                  y="38"
                  width={W - 52}
                  height={H - 94}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#stamp-photo-${current.id})`}
                />
              )}

              <text
                x="26"
                y={H - 25}
                fill="#5A5349"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="2"
              >
                {current.enName} · {report.yearLabel}
              </text>
              <text
                x={W - 26}
                y={H - 25}
                textAnchor="end"
                fill="#3F3932"
                fontSize="12"
                fontFamily="Noto Serif SC, Songti SC, serif"
                letterSpacing="2.2"
              >
                {current.hero?.city || current.keyword}
              </text>

              {/* 个人专属朱砂定制方印（左上角：外层定位旋转，内层纯缩放冲压，绝不重叠） */}
              {isCustomStamped && (
                <g transform="translate(78, 86) rotate(-8)">
                  <g
                    key={`cseal-${current.id}-${stampKey}`}
                    className="stamp-impact"
                    style={{ transformOrigin: '0px 0px' }}
                  >
                    <rect
                      x="-42"
                      y="-28"
                      width="84"
                      height="56"
                      rx="3"
                      fill="rgba(249,245,236,0.82)"
                      stroke="#B33C2C"
                      strokeWidth="2.2"
                    />
                    <rect
                      x="-37"
                      y="-23"
                      width="74"
                      height="46"
                      rx="1.5"
                      fill="none"
                      stroke="#B33C2C"
                      strokeWidth="0.9"
                    />
                    <text
                      x="0"
                      y="-6"
                      textAnchor="middle"
                      fill="#9E2D20"
                      fontSize="11"
                      fontFamily="Noto Serif SC, Songti SC, serif"
                      letterSpacing="2"
                    >
                      {(current.hero?.city || current.zhName).slice(0, 4)}
                    </text>
                    <text
                      x="0"
                      y="12"
                      textAnchor="middle"
                      fill="#9E2D20"
                      fontSize="8"
                      fontFamily="JetBrains Mono, monospace"
                      letterSpacing="1.6"
                    >
                      LUMEN {report.yearLabel}
                    </text>
                  </g>
                </g>
              )}

              {/* 右下角年度日戳（外层定位旋转，内层纯缩放冲压） */}
              <g transform={`translate(${W - 68}, ${H - 68}) rotate(-12)`} opacity="0.82">
                <g
                  key={`seal-${stampKey}`}
                  className="stamp-impact"
                  style={{ transformOrigin: '0px 0px' }}
                >
                <path
                  d="M 38 -8 Q 48 -14, 58 -8 T 78 -8 M 38 0 Q 48 -6, 58 0 T 78 0 M 38 8 Q 48 2, 58 8 T 78 8"
                  fill="none"
                  stroke="#9C6B3F"
                  strokeWidth="1"
                  strokeLinecap="round"
                />
                <circle
                  cx="0"
                  cy="0"
                  r="33"
                  fill="rgba(249, 245, 236, 0.74)"
                  stroke="#9C6B3F"
                  strokeWidth="1.25"
                />
                <circle
                  cx="0"
                  cy="0"
                  r="27"
                  fill="none"
                  stroke="#9C6B3F"
                  strokeWidth="0.75"
                  strokeDasharray="2 2.5"
                />
                <text
                  x="0"
                  y="-3"
                  textAnchor="middle"
                  fill="#6E4725"
                  fontSize="7.2"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="1.6"
                >
                  LUMENYEAR
                </text>
                <text
                  x="0"
                  y="10"
                  textAnchor="middle"
                  fill="#6E4725"
                  fontSize="9.5"
                  fontFamily="Cormorant Garamond, Georgia, serif"
                  letterSpacing="1.8"
                >
                  {report.yearLabel}
                </text>
                </g>
              </g>
            </svg>
          </button>

          <button
            type="button"
            onClick={() => switchSeasonTo(idx + 1)}
            aria-label="下一季节"
            className="liquid-glass-clear liquid-glass-dark hidden h-10 w-10 items-center justify-center rounded-full text-[#F6F2EA]/85 transition hover:text-[#FAF6EE] active:scale-90 sm:inline-flex"
          >
            <ChevronRight className="h-4 w-4 stroke-[1.5]" />
          </button>
        </div>

        <h2
          className="mt-5 font-display font-light tracking-[0.14em] text-[#FAF7F0]"
          style={{ fontSize: 'clamp(34px, 4.8vw, 52px)', lineHeight: 1.08 }}
        >
          {current.zhName} · {current.keyword}
        </h2>
        <div className="mt-2 font-mono text-[12px] tracking-[0.2em] text-[#F6F2EA]/80">
          {current.count} 帧
          {current.hero?.city ? ` · ${current.hero.city}` : ''}
        </div>

        {/* 极简无框四季切换 + 长按蓄力定制朱砂邮戳 */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-6">
          <div className="flex items-center gap-6">
            {seasons.map((s, i) => {
              const active = i === idx;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => switchSeasonTo(i)}
                  className={`relative pb-1.5 font-display text-[15px] tracking-[0.22em] transition ${
                    active
                      ? 'text-[#FAF7F0]'
                      : 'text-[#FAF7F0]/55 hover:text-[#FAF7F0]/90'
                  }`}
                >
                  {s.zhName}
                  <span
                    className={`absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#E6D2B2] transition-transform duration-300 ${
                      active ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-autoplay-state={autoPlay ? 'playing' : 'paused'}
            aria-label={autoPlay ? '暂停四季自动轮换' : '恢复四季自动轮换'}
            title={autoPlay ? '暂停轮换' : '自动轮换'}
            onClick={() => setAutoPlay((v) => !v)}
            className="liquid-glass-clear liquid-glass-dark inline-flex h-8 w-8 items-center justify-center rounded-full text-[#FAF6EE]/90 transition active:scale-90"
          >
            {autoPlay ? (
              <Pause className="h-3.5 w-3.5 stroke-[1.6]" />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-[0.5px] stroke-[1.6]" />
            )}
          </button>

          <button
            type="button"
            onPointerDown={startHoldStamp}
            onPointerUp={cancelHoldStamp}
            onPointerLeave={cancelHoldStamp}
            onClick={() => {
              if (!isCustomStamped) commitCustomStamp();
            }}
            data-cursor="盖印"
            className="liquid-glass-clear liquid-glass-dark relative inline-flex items-center gap-2 overflow-hidden rounded-full px-4 py-1.5 font-mono text-[11px] tracking-[0.16em] text-[#FAF6EE] transition active:scale-95"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 bg-[#B33C2C]/65 transition-none"
              style={{ width: `${holdPct}%` }}
            />
            <span className="relative z-10">
              {isCustomStamped ? '已盖戳' : '盖邮戳'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
