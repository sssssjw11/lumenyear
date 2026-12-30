import React, { useEffect, useRef, useState } from 'react';
import type { YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../../services/SoundscapeEngine';

interface ActHonorsProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpenPhotoById: (id: string) => void;
}

const MEDAL_STYLES = [
  {
    metalLight: '#F3DFB4',
    metalMid: '#C59A5B',
    metalDark: '#7D5C2E',
    faceTop: '#29231B',
    faceBot: '#14110E',
    ink: '#F6E8CC',
    emblem: 'sun',
  },
  {
    metalLight: '#DCE7F2',
    metalMid: '#8EA6BF',
    metalDark: '#4D6178',
    faceTop: '#1D2533',
    faceBot: '#10151E',
    ink: '#E6EFF8',
    emblem: 'compass',
  },
  {
    metalLight: '#EED6C8',
    metalMid: '#B98C76',
    metalDark: '#6F4F3F',
    faceTop: '#2B201E',
    faceBot: '#171110',
    ink: '#F5E7DF',
    emblem: 'moon',
  },
  {
    metalLight: '#DDE8E4',
    metalMid: '#84A89D',
    metalDark: '#456159',
    faceTop: '#1A2623',
    faceBot: '#0F1614',
    ink: '#EBF4F1',
    emblem: 'aperture',
  },
] as const;

/** 从 metric 拆出核心数值与微单位，彻底消除奖章与右侧中文称号重复 */
function splitMetric(metric: string): { main: string; unit: string } {
  const trimmed = metric.trim();
  const match = trimmed.match(/^([0-9.,]+(?:mm|%|km)?)\s*(.*)$/i);
  if (match) {
    const rawNum = match[1];
    const main = /^\d$/.test(rawNum) ? `0${rawNum}` : rawNum;
    return { main, unit: (match[2] || 'EDITION').toUpperCase() };
  }
  return { main: trimmed.slice(0, 6), unit: 'HONOR' };
}

function renderEmblem(
  type: (typeof MEDAL_STYLES)[number]['emblem'],
  stroke: string
) {
  if (type === 'sun') {
    return (
      <g stroke={stroke} strokeOpacity="0.62" fill="none" strokeWidth="0.95">
        <circle cx="60" cy="36" r="5.5" />
        <line x1="60" y1="26" x2="60" y2="28.5" />
        <line x1="60" y1="43.5" x2="60" y2="46" />
        <line x1="50" y1="36" x2="52.5" y2="36" />
        <line x1="67.5" y1="36" x2="70" y2="36" />
      </g>
    );
  }
  if (type === 'compass') {
    return (
      <g stroke={stroke} strokeOpacity="0.62" fill="none" strokeWidth="0.95">
        <circle cx="60" cy="36" r="6.5" />
        <ellipse cx="60" cy="36" rx="3.2" ry="6.5" />
        <line x1="53.5" y1="36" x2="66.5" y2="36" />
      </g>
    );
  }
  if (type === 'moon') {
    return (
      <path
        d="M 62.5 30.5 A 6 6 0 1 0 64 41.5 A 4.8 4.8 0 1 1 62.5 30.5 Z"
        fill="none"
        stroke={stroke}
        strokeOpacity="0.68"
        strokeWidth="1"
      />
    );
  }
  return (
    <g stroke={stroke} strokeOpacity="0.65" fill="none" strokeWidth="0.95">
      <polygon points="60,29.5 66,33 66,39.5 60,43 54,39.5 54,33" />
      <circle cx="60" cy="36.2" r="2.4" />
    </g>
  );
}

/**
 * 年度铭章（瑞士表底拉丝金属蚀刻奖章 + 光影人格银漆刮刮盲盒）
 */
export const ActHonors: React.FC<ActHonorsProps> = ({
  report,
  onOpenPhotoById,
}) => {
  const badges = report.achievements ?? [];
  const { archetype, moments } = report;
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchingRef = useRef(false);
  const lastScratchPtRef = useRef<{ x: number; y: number } | null>(null);
  const scratchMoveCountRef = useRef(0);
  const [scratchFading, setScratchFading] = useState(false);
  const [revealed, setRevealed] = useState(false);

  // 绘制逼真的金属拉丝银漆刮刮涂层
  useEffect(() => {
    const canvas = scratchCanvasRef.current;
    if (!canvas || revealed) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#C9C4BA');
    grad.addColorStop(0.32, '#E2DDD4');
    grad.addColorStop(0.55, '#B7B1A6');
    grad.addColorStop(0.78, '#DDD8CF');
    grad.addColorStop(1, '#ADA79C');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 细腻横向金属拉丝肌理
    ctx.strokeStyle = 'rgba(25,22,19,0.06)';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }

    ctx.fillStyle = '#3E3932';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('轻 刮 揭 晓', w / 2, h / 2);
  }, [revealed, archetype.code]);

  const revealArchetype = () => {
    if (revealed || scratchFading) return;
    setScratchFading(true);
    soundscape.playChime(5);
    soundscape.playShutter();
    window.setTimeout(() => setRevealed(true), 420);
  };

  const checkScratchProgress = () => {
    const canvas = scratchCanvasRef.current;
    if (!canvas || revealed || scratchFading) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let cleared = 0;
    let sampled = 0;
    for (let i = 3; i < data.length; i += 32) {
      sampled += 1;
      if (data[i] < 128) cleared += 1;
    }
    if (sampled > 0 && cleared / sampled > 0.42) {
      revealArchetype();
    }
  };

  const scratchAt = (clientX: number, clientY: number) => {
    const canvas = scratchCanvasRef.current;
    if (!canvas || revealed || scratchFading) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.globalCompositeOperation = 'destination-out';
    const prev = lastScratchPtRef.current;
    if (prev) {
      // 连续笔触路径，如真实硬币顺滑无断珠
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.lineWidth = 48;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    lastScratchPtRef.current = { x, y };
    soundscape.playScratchTick();
    scratchMoveCountRef.current += 1;
    if (scratchMoveCountRef.current % 6 === 0) {
      checkScratchProgress();
    }
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-14 pt-14 sm:px-10">
      <h2
        className="anim-rise font-display font-light tracking-[0.18em] text-ink"
        style={{ fontSize: 'clamp(28px, 3.8vw, 44px)' }}
      >
        光影荣誉典藏
      </h2>

      {/* 2×2 纯 1px 建筑十字展台 + 瑞士表底拉丝蚀刻金属铭章 */}
      <div className="anim-rise-delay-2 mt-4 grid w-full max-w-4xl grid-cols-1 border-y border-line sm:grid-cols-2">
        {badges.slice(0, 4).map((b, i) => {
          const st = MEDAL_STYLES[i % MEDAL_STYLES.length];
          const parsed = splitMetric(b.metric);
          const rightCol = i % 2 === 1;
          const bottomRow = i >= 2;
          return (
            <div
              key={b.id}
              className={`group flex items-center gap-4 p-4 transition duration-300 hover:bg-[var(--elevated)]/65 sm:gap-5 sm:p-5 ${
                rightCol ? 'sm:border-l sm:border-line' : ''
              } ${
                bottomRow
                  ? 'border-t border-line'
                  : i === 1
                    ? 'border-t border-line sm:border-t-0'
                    : ''
              }`}
            >
              {/* 专属拉丝金属微雕奖章（中央呈现数字+单位，彻底告别重复写中文名） */}
              <div className="relative h-20 w-20 shrink-0 transition-transform duration-500 group-hover:scale-[1.04] sm:h-24 sm:w-24">
                <svg
                  viewBox="0 0 120 120"
                  className="h-full w-full drop-shadow-[0_14px_26px_rgba(16,14,12,0.22)]"
                >
                  <defs>
                    <linearGradient
                      id={`bezel-${i}`}
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={st.metalLight} />
                      <stop offset="35%" stopColor={st.metalMid} />
                      <stop offset="68%" stopColor={st.metalDark} />
                      <stop offset="100%" stopColor={st.metalLight} />
                    </linearGradient>
                    <linearGradient
                      id={`sheen-${i}`}
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={st.metalLight} stopOpacity="0.22" />
                      <stop offset="45%" stopColor={st.metalLight} stopOpacity="0" />
                      <stop offset="100%" stopColor={st.metalLight} stopOpacity="0.14" />
                    </linearGradient>
                    <radialGradient
                      id={`face-${i}`}
                      cx="34%"
                      cy="26%"
                      r="76%"
                    >
                      <stop offset="0%" stopColor={st.faceTop} />
                      <stop offset="100%" stopColor={st.faceBot} />
                    </radialGradient>
                  </defs>

                  {/* 外沿双层金属拉丝倒角环 */}
                  <circle cx="60" cy="60" r="56" fill={`url(#bezel-${i})`} />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="rgba(12,11,10,0.45)"
                    strokeWidth="1.2"
                  />
                  <circle cx="60" cy="60" r="50.5" fill={`url(#face-${i})`} />
                  <circle cx="60" cy="60" r="50.5" fill={`url(#sheen-${i})`} />

                  {/* 内凹细金丝轨道 */}
                  <circle
                    cx="60"
                    cy="60"
                    r="44.5"
                    fill="none"
                    stroke={st.metalLight}
                    strokeOpacity="0.26"
                    strokeWidth="0.65"
                    strokeDasharray="1.5 3.5"
                  />

                  {/* 36 道瑞士精密表盘分度线 */}
                  {Array.from({ length: 36 }, (_, t) => {
                    const ang = (t * 10 * Math.PI) / 180;
                    const major = t % 9 === 0;
                    const inner = major ? 45 : 47.2;
                    return (
                      <line
                        key={t}
                        x1={60 + Math.cos(ang) * inner}
                        y1={60 + Math.sin(ang) * inner}
                        x2={60 + Math.cos(ang) * 49.5}
                        y2={60 + Math.sin(ang) * 49.5}
                        stroke={st.metalLight}
                        strokeOpacity={major ? '0.72' : '0.26'}
                        strokeWidth={major ? '1.15' : '0.6'}
                      />
                    );
                  })}

                  {/* 顶部微雕光学徽记 */}
                  {renderEmblem(st.emblem, st.metalLight)}

                  {/* 中央巨幅蚀刻核心数值（零文案重复） */}
                  <text
                    x="60"
                    y="71"
                    textAnchor="middle"
                    fill={st.ink}
                    fontSize={parsed.main.length > 3 ? '18' : '24'}
                    fontWeight="300"
                    fontFamily="Cormorant Garamond, Georgia, serif"
                    letterSpacing="0.8"
                  >
                    {parsed.main}
                  </text>

                  {/* 底部极细微雕单位 */}
                  <text
                    x="60"
                    y="87"
                    textAnchor="middle"
                    fill={st.metalLight}
                    fontSize="7.2"
                    fontFamily="JetBrains Mono, monospace"
                    letterSpacing="1.6"
                    opacity="0.85"
                  >
                    {parsed.unit}
                  </text>
                </svg>
              </div>

              <div className="min-w-0 flex-1 text-left">
                <div className="font-mono text-[10.5px] tracking-[0.2em] text-muted">
                  0{i + 1} · {b.enTitle}
                </div>
                <div className="mt-1 font-display text-xl font-normal tracking-[0.08em] text-ink">
                  {b.zhTitle}
                </div>
                <p className="mt-1.5 text-[14px] font-light leading-[1.75] tracking-[0.03em] text-ink/80">
                  {b.detail}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* QQ 音乐招牌：年度光影人格银漆刮刮盲盒 */}
      <div className="mt-4 w-full max-w-4xl">
        <div className="flex flex-col gap-3 rounded-[8px] border border-line bg-[var(--elevated)]/85 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="relative h-[86px] flex-1 overflow-hidden rounded-[6px] border border-line bg-[var(--bg)]">
            {/* 刮层之下揭示的真实年度光影人格 */}
            <div className="flex h-full items-center justify-between gap-4 px-5 sm:px-6">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-muted">
                  <span style={{ color: 'var(--accent-fg)' }}>
                    {archetype.code}
                  </span>
                  <span>·</span>
                  <span>{archetype.enTitle}</span>
                </div>
                <div className="truncate font-display text-xl font-normal leading-tight tracking-[0.1em] text-ink sm:text-2xl">
                  {archetype.zhTitle}
                </div>
                <div className="truncate text-[12px] font-light text-ink/75">
                  {archetype.aiPoem || archetype.oneLine}
                </div>
              </div>
              <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                {archetype.tags.slice(0, 2).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-line px-2.5 py-0.5 font-mono text-[10px] tracking-[0.12em] text-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* 可拖拽刮开的拉丝金属银漆层 */}
            {!revealed && (
              <canvas
                ref={scratchCanvasRef}
                width={640}
                height={110}
                data-cursor="刮开"
                data-cursor-mode="grab"
                aria-label="年度光影人格银漆刮刮卡涂层"
                className={`absolute inset-0 h-full w-full cursor-crosshair touch-none transition-opacity duration-500 ${
                  scratchFading ? 'pointer-events-none opacity-0' : 'opacity-100'
                }`}
                onPointerDown={(e) => {
                  scratchingRef.current = true;
                  lastScratchPtRef.current = null;
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  scratchAt(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (!scratchingRef.current) return;
                  scratchAt(e.clientX, e.clientY);
                }}
                onPointerUp={() => {
                  scratchingRef.current = false;
                  lastScratchPtRef.current = null;
                  checkScratchProgress();
                }}
                onPointerCancel={() => {
                  scratchingRef.current = false;
                  lastScratchPtRef.current = null;
                }}
              />
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-1.5">
            {!revealed && !scratchFading ? (
              <button
                type="button"
                onClick={revealArchetype}
                className="rounded-[4px] border border-ink/25 px-3 py-1.5 font-mono text-[11px] tracking-[0.16em] text-ink transition hover:border-[var(--accent-fg)] hover:text-[var(--accent-fg)]"
              >
                直接揭晓
              </button>
            ) : (
              <span
                className="font-mono text-[11px] tracking-[0.18em]"
                style={{ color: 'var(--accent-fg)' }}
              >
                已揭晓 · {archetype.code}
              </span>
            )}
            <button
              type="button"
              onClick={() =>
                moments.burstDay.coverPhotoId &&
                onOpenPhotoById(moments.burstDay.coverPhotoId)
              }
              className="font-mono text-[10.5px] tracking-[0.14em] text-muted transition hover:text-ink"
            >
              峰值 {moments.burstDay.displayDate} · {moments.burstDay.count} 帧
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
