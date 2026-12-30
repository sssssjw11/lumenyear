import React, { useState } from 'react';
import type { YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../../services/SoundscapeEngine';

interface ActGenomeProps {
  report: YearReport;
  template: TemplateDefinition;
  onAccentShift: (hex: string) => void;
  onOpenPhotoById: (id: string) => void;
}

/** 1px 瑞士德系精密光学微图示（替代单薄彩色短横线） */
function renderInstrumentGlyph(idx: number, accent: string) {
  if (idx === 0) {
    // 黄金时刻：地平线与日落弧轨
    return (
      <svg viewBox="0 0 64 26" className="h-6 w-16" aria-hidden="true">
        <line
          x1="2"
          y1="20"
          x2="62"
          y2="20"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        <path
          d="M 10 20 A 22 22 0 0 1 54 20"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.24"
          strokeWidth="1"
          strokeDasharray="2 3"
        />
        <circle cx="44" cy="9" r="3.2" fill={accent} />
      </svg>
    );
  }
  if (idx === 1) {
    // 暖调色温：精密冷暖色温游标尺
    return (
      <svg viewBox="0 0 64 26" className="h-6 w-16" aria-hidden="true">
        <line
          x1="4"
          y1="13"
          x2="60"
          y2="13"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="1"
        />
        {[8, 16, 24, 32, 40, 48, 56].map((x, k) => (
          <line
            key={x}
            x1={x}
            y1={k === 3 ? '7' : '10'}
            x2={x}
            y2={k === 3 ? '19' : '16'}
            stroke="currentColor"
            strokeOpacity={k === 3 ? '0.45' : '0.24'}
            strokeWidth="1"
          />
        ))}
        <circle cx="42" cy="13" r="3.2" fill={accent} />
      </svg>
    );
  }
  if (idx === 2) {
    // 本命焦段：经典 35mm 光学取景器框线
    return (
      <svg viewBox="0 0 64 26" className="h-6 w-16" aria-hidden="true">
        <rect
          x="10"
          y="3"
          width="44"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        <path
          d="M 18 8 H 24 M 18 8 V 13 M 46 8 H 40 M 46 8 V 13 M 18 18 H 24 M 18 18 V 13 M 46 18 H 40 M 46 18 V 13"
          fill="none"
          stroke={accent}
          strokeWidth="1.2"
        />
        <circle cx="32" cy="13" r="1.4" fill={accent} />
      </svg>
    );
  }
  // 平均美学质感：精密水平曝光刻度条
  return (
    <svg viewBox="0 0 64 26" className="h-6 w-16" aria-hidden="true">
      <line
        x1="4"
        y1="18"
        x2="60"
        y2="18"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1"
      />
      {[10, 20, 30, 40, 50].map((x, k) => (
        <rect
          key={x}
          x={x}
          y={15 - k * 2.2}
          width="4"
          height={3 + k * 2.2}
          fill={k >= 3 ? accent : 'currentColor'}
          fillOpacity={k >= 3 ? '0.88' : '0.25'}
        />
      ))}
    </svg>
  );
}

/**
 * 光学基因（极简留白雕塑跨页 + 1px 瑞士德系精密光学微图示 + 交互色票标尺）
 */
export const ActGenome: React.FC<ActGenomeProps> = ({
  report,
  onAccentShift,
  onOpenPhotoById,
}) => {
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [activeSwatchIdx, setActiveSwatchIdx] = useState<number>(0);

  const genome = report.genome;
  const swatches = report.chroma.palette.slice(0, 6);
  const activeSwatch = swatches[activeSwatchIdx] ?? swatches[0];

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-12 pt-14 sm:px-10 lg:px-16">
      <div className="grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-14">
        {/* 左侧 5 列：超大古典衬线指数雕塑 + 美术馆交互色票标尺 */}
        <div className="anim-rise flex flex-col items-start lg:col-span-5">
          <div className="flex items-baseline gap-3">
            <span
              className="font-display font-light tracking-[-0.03em] text-ink"
              style={{
                fontSize: 'clamp(78px, 10vw, 136px)',
                lineHeight: 0.92,
              }}
            >
              {genome.scoreAge.toFixed(1)}
            </span>
            <span className="font-display text-lg font-light tracking-[0.16em] text-muted">
              凝视指数
            </span>
          </div>

          <p className="mt-4 font-mono text-[12px] tracking-[0.18em] text-muted">
            {genome.label} · {report.chroma.moodZh} · {report.rhythm.peakHourLabel}
          </p>

          {/* 美术馆交互色票标尺 */}
          <div className="mt-8 w-full max-w-sm">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px] tracking-[0.14em] text-muted">
              <span>{activeSwatch ? activeSwatch.zhLabel : '主色谱'}</span>
              <span className="text-ink/80">
                {activeSwatch
                  ? `${activeSwatch.hex} · ${Math.round(activeSwatch.ratio * 100)}%`
                  : `${Math.round(report.chroma.warmRatio * 100)}%`}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {swatches.map((sw, sIdx) => {
                const isSel = sIdx === activeSwatchIdx;
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    title={`${sw.zhLabel} ${sw.hex}`}
                    aria-label={`切换氛围色为${sw.zhLabel}`}
                    onClick={() => {
                      setActiveSwatchIdx(sIdx);
                      onAccentShift(sw.hex);
                      soundscape.playChime(sIdx);
                    }}
                    className={`group flex flex-col items-start rounded-[3px] border p-1 transition duration-200 ${
                      isSel
                        ? 'border-ink/55 bg-[var(--elevated)]'
                        : 'border-line/70 hover:border-ink/35'
                    }`}
                  >
                    <span
                      className="block h-5 w-full rounded-[2px]"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <span className="mt-1 truncate font-sans text-[10px] text-muted group-hover:text-ink">
                      {sw.zhLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 选中色票对应的真实照片缩略廊 */}
            {activeSwatch && activeSwatch.samples.length > 0 && (
              <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {activeSwatch.samples.slice(0, 5).map((smp) => (
                  <button
                    key={smp.id}
                    type="button"
                    onClick={() => {
                      soundscape.playChime(activeSwatchIdx);
                      onOpenPhotoById(smp.id);
                    }}
                    aria-label={`赏析${smp.tag || activeSwatch.zhLabel}照片`}
                    className="h-12 w-16 shrink-0 overflow-hidden rounded-[3px] border border-line transition duration-200 hover:scale-105 hover:border-[var(--accent-fg)]"
                  >
                    <img
                      src={smp.thumbDataUrl}
                      alt={smp.tag || activeSwatch.zhLabel}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 右侧 7 列：纯 1px 建筑细线十字分割 2×2 光学标本表 + 精密仪器微图示 */}
        <div className="anim-rise-delay-1 grid grid-cols-2 border-y border-line lg:col-span-7">
          {genome.traits.map((tr, i) => {
            const isCur = i === activeIdx;
            const rightCol = i % 2 === 1;
            const bottomRow = i >= 2;
            return (
              <button
                key={tr.enLabel}
                type="button"
                onClick={() => {
                  setActiveIdx(i);
                  onAccentShift(tr.bgHex);
                  soundscape.playChime(i + 1);
                }}
                className={`group relative flex flex-col justify-between p-5 text-left transition duration-300 sm:p-8 ${
                  rightCol ? 'border-l border-line' : ''
                } ${bottomRow ? 'border-t border-line' : ''} ${
                  isCur
                    ? 'bg-[var(--elevated)]/85'
                    : 'hover:bg-[var(--elevated)]/45'
                }`}
              >
                {isCur && (
                  <span
                    className="absolute inset-x-0 top-0 h-[2px]"
                    style={{ backgroundColor: 'var(--accent-fg)' }}
                  />
                )}
                <div className="flex items-center justify-between text-ink">
                  {renderInstrumentGlyph(
                    i,
                    isCur ? 'var(--accent-fg)' : tr.bgHex
                  )}
                  <span className="font-mono text-[11px] tracking-[0.18em] text-muted">
                    0{i + 1}
                  </span>
                </div>

                <div className="mt-6 font-display text-4xl font-light tracking-[-0.02em] text-ink sm:text-[56px]">
                  {tr.value}
                </div>

                <div className="mt-2 text-[14px] font-normal tracking-[0.14em] text-ink/85">
                  {tr.zhLabel}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
