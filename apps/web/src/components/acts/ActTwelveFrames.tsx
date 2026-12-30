import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, Pause, Play } from 'lucide-react';
import type { MonthlyHighlight, YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { TiltCard } from '../TiltCard';
import { soundscape } from '../../services/SoundscapeEngine';
import { prefersReducedMotion } from '../../services/springPhysics';

interface ActTwelveFramesProps {
  report: YearReport;
  template: TemplateDefinition;
  onAccentShift: (hex: string) => void;
  onOpenHighlight: (h: MonthlyHighlight) => void;
  onSelectHero: (month: number, photoId: string) => void;
}

/**
 * 十二月帧（LFI 徕卡摄影杂志非对称跨页 + 5 套流派专属装裱 + 35mm 双轨动力学胶片飞轨切换）
 */
export const ActTwelveFrames: React.FC<ActTwelveFramesProps> = ({
  report,
  template,
  onAccentShift,
  onOpenHighlight,
  onSelectHero,
}) => {
  const highlights = report.monthlyHighlights;
  const [idx, setIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'gallery' | 'filmstrip'>('gallery');
  const [autoPlay, setAutoPlay] = useState(() => !prefersReducedMotion());
  const autoPlayRef = useRef(autoPlay);
  const topStripRef = useRef<HTMLDivElement | null>(null);
  const bottomStripRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef({
    offset: 0,
    vel: 0,
    dragging: false,
    hovering: false,
    lastX: 0,
    dragDist: 0,
  });

  useEffect(() => {
    autoPlayRef.current = autoPlay;
  }, [autoPlay]);

  const current = highlights[idx] ?? highlights[0];

  useEffect(() => {
    if (current) onAccentShift(current.dominantHex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, current?.dominantHex]);

  // 画廊装裱模式：默认每 3.2s 静谧自动轮换月份，用户点击抓取即停
  useEffect(() => {
    if (viewMode !== 'gallery' || !autoPlay || highlights.length <= 1) return;
    const timer = window.setInterval(() => {
      setIdx((cur) => (cur + 1) % highlights.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [viewMode, autoPlay, highlights.length]);

  // 35mm 双轨 60/120fps 零 React 重渲染直写 DOM Transform + 惯性动量衰减 + 悬停缓速 + 点击暂停抓取
  useEffect(() => {
    if (viewMode !== 'filmstrip') return;
    let raf = 0;
    const reduced = prefersReducedMotion();
    const stepFrame = () => {
      raf = requestAnimationFrame(stepFrame);
      const st = trackRef.current;
      if (!st.dragging) {
        const cruise =
          reduced || !autoPlayRef.current ? 0 : st.hovering ? 0.16 : 0.7;
        st.vel *= 0.94;
        st.offset += cruise + st.vel;
      }
      const wrapped = ((st.offset % 2200) + 2200) % 2200;
      const skew = Math.max(-10, Math.min(10, st.vel * 0.36));
      if (topStripRef.current) {
        topStripRef.current.style.transform = `translate3d(${(-wrapped).toFixed(1)}px, 0, 0) skewX(${skew.toFixed(2)}deg)`;
      }
      if (bottomStripRef.current) {
        bottomStripRef.current.style.transform = `translate3d(${(wrapped - 1650).toFixed(1)}px, 0, 0) skewX(${(-skew).toFixed(2)}deg)`;
      }
    };
    raf = requestAnimationFrame(stepFrame);
    return () => cancelAnimationFrame(raf);
  }, [viewMode]);

  const topStrip = useMemo(() => [...highlights, ...highlights], [highlights]);
  const bottomStrip = useMemo(() => {
    const mid = Math.floor(highlights.length / 2);
    const shifted = [...highlights.slice(mid), ...highlights.slice(0, mid)];
    return [...shifted, ...shifted];
  }, [highlights]);

  if (!current) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-muted">
        暂无月度影像
      </div>
    );
  }

  const hero = current.hero;
  const isFilm = template.frameStyle === 'film35mm';
  const isCotton = template.frameStyle === 'cotton-mat';
  const isReticle = template.frameStyle === 'optical-reticle';

  const step = (delta: number) => {
    setAutoPlay(false);
    const next = (idx + delta + highlights.length) % highlights.length;
    setIdx(next);
    soundscape.playChime(next % 7);
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-center overflow-hidden px-5 pb-14 pt-14 sm:px-10 lg:px-16">
      {/* 顶部极简双视图切换栏 */}
      <div className="mb-4 flex w-full max-w-5xl items-center justify-end border-b border-line/70 pb-2.5">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setViewMode('gallery')}
            className={`relative pb-1 text-[13px] tracking-[0.16em] transition ${
              viewMode === 'gallery' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            画廊装裱
            <span
              className={`absolute bottom-0 left-0 right-0 h-[1.5px] transition-transform duration-300 ${
                viewMode === 'gallery' ? 'scale-x-100' : 'scale-x-0'
              }`}
              style={{ backgroundColor: 'var(--accent-fg)' }}
            />
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('filmstrip');
              soundscape.playChime(2);
            }}
            className={`relative pb-1 text-[13px] tracking-[0.16em] transition ${
              viewMode === 'filmstrip' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            35mm 飞轨
            <span
              className={`absolute bottom-0 left-0 right-0 h-[1.5px] transition-transform duration-300 ${
                viewMode === 'filmstrip' ? 'scale-x-100' : 'scale-x-0'
              }`}
              style={{ backgroundColor: 'var(--accent-fg)' }}
            />
          </button>
          <button
            type="button"
            data-autoplay-state={autoPlay ? 'playing' : 'paused'}
            aria-label={autoPlay ? '暂停自动轮换' : '恢复自动轮换'}
            title={autoPlay ? '暂停轮换' : '自动轮换'}
            onClick={() => setAutoPlay((v) => !v)}
            className="liquid-glass inline-flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:text-ink active:scale-90"
          >
            {autoPlay ? (
              <Pause className="h-3 w-3 stroke-[1.7]" />
            ) : (
              <Play className="h-3 w-3 translate-x-[0.5px] stroke-[1.7]" />
            )}
          </button>
        </div>
      </div>

      {viewMode === 'filmstrip' ? (
        <div
          data-wheel-local="true"
          data-filmstrip-stage="true"
          data-cursor="疾甩"
          data-cursor-mode="grab"
          className="relative flex w-screen cursor-grab flex-col gap-4 overflow-hidden py-5 select-none active:cursor-grabbing"
          onPointerEnter={() => {
            trackRef.current.hovering = true;
          }}
          onPointerLeave={() => {
            trackRef.current.hovering = false;
            trackRef.current.dragging = false;
          }}
          onPointerDown={(e) => {
            trackRef.current.dragging = true;
            trackRef.current.lastX = e.clientX;
            trackRef.current.dragDist = 0;
            trackRef.current.vel = 0;
          }}
          onPointerMove={(e) => {
            if (!trackRef.current.dragging) return;
            const dx = e.clientX - trackRef.current.lastX;
            trackRef.current.lastX = e.clientX;
            trackRef.current.dragDist += Math.abs(dx);
            if (trackRef.current.dragDist > 6 && autoPlayRef.current) {
              autoPlayRef.current = false;
              setAutoPlay(false);
            }
            trackRef.current.vel = -dx * 0.9;
            trackRef.current.offset -= dx * 1.4;
          }}
          onPointerUp={(e) => {
            const wasTap = trackRef.current.dragging && trackRef.current.dragDist < 6;
            trackRef.current.dragging = false;
            // 短按飞轨空白处即切换暂停/续播抓取
            if (wasTap && !(e.target as HTMLElement | null)?.closest('button')) {
              setAutoPlay((v) => !v);
            }
          }}
          onWheel={(e) => {
            e.stopPropagation();
            if (autoPlayRef.current) {
              autoPlayRef.current = false;
              setAutoPlay(false);
            }
            trackRef.current.vel += e.deltaY * 0.08;
          }}
        >
          <div className="flex -rotate-1 flex-col gap-4">
            {/* 上轨向左（DOM ref 直写零重渲染） */}
            <div
              ref={topStripRef}
              className="flex gap-4 will-change-transform"
            >
              {topStrip.map((h, i) => (
                <button
                  key={`ft-${h.month}-${i}`}
                  type="button"
                  onClick={() => {
                    if (trackRef.current.dragDist > 8) return;
                    setAutoPlay(false);
                    setIdx(highlights.findIndex((x) => x.month === h.month));
                    onOpenHighlight(h);
                  }}
                  className="group w-[240px] shrink-0 border-y border-[#D98B4E]/50 bg-[#141311] p-2 text-left transition-colors hover:border-[#E5A95C] sm:w-[292px]"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 6 }, (_, sIdx) => (
                        <span
                          key={sIdx}
                          className="h-2 w-3 rounded-[2px] border border-[#F3EDE2]/10 bg-[#282522]"
                        />
                      ))}
                    </div>
                    <span className="font-mono text-[9px] tracking-[0.18em] text-[#E5A95C]">
                      {String(h.month).padStart(2, '0')}A · {h.monthShort}
                    </span>
                  </div>
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#0A0908]">
                    <img
                      src={h.hero.previewDataUrl || h.hero.thumbDataUrl}
                      alt={h.hero.city || h.monthShort}
                      draggable={false}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[12px]">
                    <span className="tracking-[0.06em] text-[#F3EDE2]/95">
                      {h.hero.city || h.hero.tag || h.monthShort}
                    </span>
                    <span className="font-mono text-[10px] text-[#F3EDE2]/60">
                      {h.totalCount} 帧
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* 下轨反向向右（DOM ref 直写零重渲染） */}
            <div
              ref={bottomStripRef}
              className="flex gap-4 will-change-transform"
            >
              {bottomStrip.map((h, i) => (
                <button
                  key={`fb-${h.month}-${i}`}
                  type="button"
                  onClick={() => {
                    if (trackRef.current.dragDist > 8) return;
                    setAutoPlay(false);
                    setIdx(highlights.findIndex((x) => x.month === h.month));
                    onOpenHighlight(h);
                  }}
                  className="group w-[240px] shrink-0 border-y border-[#F3EDE2]/20 bg-[#141311] p-2 text-left transition-colors hover:border-[#E5A95C] sm:w-[292px]"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] tracking-[0.16em] text-[#F3EDE2]/60">
                      {h.hero.cameraModel || 'LUMEN 35MM'}
                    </span>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 6 }, (_, sIdx) => (
                        <span
                          key={sIdx}
                          className="h-2 w-3 rounded-[2px] border border-[#F3EDE2]/10 bg-[#282522]"
                        />
                      ))}
                    </div>
                  </div>
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#0A0908]">
                    <img
                      src={h.hero.previewDataUrl || h.hero.thumbDataUrl}
                      alt={h.hero.city || h.monthShort}
                      draggable={false}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[12px]">
                    <span className="tracking-[0.06em] text-[#F3EDE2]/95">
                      {h.hero.tag || h.hero.city || h.monthShort}
                    </span>
                    <span className="font-mono text-[10px] text-[#E5A95C]">
                      {h.hero.aperture ? `f/${h.hero.aperture}` : h.monthShort}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* 杂志非对称跨页主舞台 */}
          <div className="grid w-full max-w-5xl grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-11">
            {/* 左侧 7 列：随 5 套流派切换真实装裱语汇 */}
            <div className="anim-rise lg:col-span-7">
              <TiltCard
                maxTilt={template.id === 'wrapped' ? 5.5 : 3.2}
                glareHex={current.dominantHex}
                cursorHint="赏析"
                onClick={() => {
                  setAutoPlay(false);
                  onOpenHighlight(current);
                }}
                className={`group relative w-full cursor-pointer transition duration-500 ${
                  isCotton
                    ? 'polaroid-frame -rotate-[0.35deg]'
                    : isFilm
                      ? 'rounded-[3px] border border-line bg-[#141210] px-3 py-2 shadow-[0_28px_72px_rgba(6,5,4,0.52)]'
                      : isReticle
                        ? 'rounded-[2px] border border-line bg-[#11161C] p-3.5 shadow-[0_24px_64px_rgba(4,6,10,0.52)]'
                        : 'cotton-mat-frame p-3.5 sm:p-4'
                }`}
              >
            {/* 35mm 电影胶片：顶部齿孔 + 琥珀胶片边码 */}
            {isFilm && (
              <>
                <div className="sprocket-strip mb-1.5 opacity-55">
                  {Array.from({ length: 12 }, (_, i) => (
                    <span key={i} className="sprocket-hole" />
                  ))}
                </div>
                <div className="mb-1.5 flex items-center justify-between px-1 font-mono text-[9.5px] tracking-[0.22em] text-[#CFA970]/80">
                  <span>
                    LUMEN 400TX · {String(current.month).padStart(2, '0')}A
                  </span>
                  <span>{current.monthShort} · 35MM</span>
                </div>
              </>
            )}

            {/* 德系光学暗室：取景器四角准星 Reticle */}
            {isReticle && (
              <>
                <span className="pointer-events-none absolute left-1.5 top-1.5 z-10 h-3 w-3 border-l border-t border-[var(--accent-fg)]/80" />
                <span className="pointer-events-none absolute right-1.5 top-1.5 z-10 h-3 w-3 border-r border-t border-[var(--accent-fg)]/80" />
                <span className="pointer-events-none absolute bottom-1.5 left-1.5 z-10 h-3 w-3 border-b border-l border-[var(--accent-fg)]/80" />
                <span className="pointer-events-none absolute bottom-1.5 right-1.5 z-10 h-3 w-3 border-b border-r border-[var(--accent-fg)]/80" />
              </>
            )}

            <div
              className={`relative overflow-hidden bg-[#121318] ${
                isCotton ? 'mat-bevel' : 'rounded-[3px] border border-line/60'
              }`}
              data-hero-score={hero.aestheticScore}
              data-hero-id={hero.id}
            >
              <img
                key={hero.id}
                src={hero.previewDataUrl || hero.thumbDataUrl}
                alt={hero.city || hero.tag || current.monthShort}
                className="aspect-[4/3] max-h-[49vh] w-full object-cover transition duration-700 group-hover:scale-[1.02]"
              />
              <span className="pointer-events-none absolute bottom-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#111217]/60 text-[#FAF6EE] opacity-0 backdrop-blur-sm transition duration-300 group-hover:opacity-100">
                <Expand className="h-3.5 w-3.5 stroke-[1.5]" />
              </span>
            </div>

            {/* 35mm 电影胶片底部齿孔 */}
            {isFilm && (
              <div className="sprocket-strip mt-2 opacity-55">
                {Array.from({ length: 12 }, (_, i) => (
                  <span key={i} className="sprocket-hole" />
                ))}
              </div>
            )}

            {/* 纸本手账底部极细钢印日期与地标 */}
            {isCotton && (
              <div className="mt-3 flex items-center justify-between px-1 font-mono text-[10px] tracking-[0.2em] text-[#61584D]">
                <span>
                  № {String(current.month).padStart(2, '0')} ·{' '}
                  {current.monthShort}
                </span>
                <span className="font-display text-[12px] tracking-[0.14em] text-[#1F1B17]">
                  {hero.city || hero.tag || report.yearLabel}
                </span>
              </div>
            )}

            {/* 光学暗室底部单行精密曝光仪读数 */}
            {isReticle && (
              <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2 font-mono text-[10px] tracking-[0.18em] text-[#92A0B0]">
                <span>
                  {hero.focalLength35mm ? `${hero.focalLength35mm}MM` : '35MM'}{' '}
                  · {hero.aperture ? `F/${hero.aperture}` : 'F/2.8'} ·{' '}
                  {hero.shutterSpeed || '1/250'}
                </span>
                <span style={{ color: 'var(--accent-fg)' }}>
                  EXP {hero.aestheticScore}
                </span>
              </div>
            )}
          </TiltCard>
        </div>

        {/* 右侧 5 列：画册策展手记、光学参数标尺与备选胶片条 */}
        <div className="anim-rise-delay-1 flex flex-col items-start lg:col-span-5">
          <div className="flex w-full items-baseline justify-between border-b border-line pb-3">
            <div className="flex items-baseline gap-3">
              <span
                className="font-display text-5xl font-light leading-none tracking-[-0.02em] sm:text-6xl"
                style={{ color: 'var(--accent-fg)' }}
              >
                {String(current.month).padStart(2, '0')}
              </span>
              <span className="font-mono text-xs tracking-[0.26em] text-muted">
                {current.monthShort} · {report.yearLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="上一月"
                className="liquid-glass inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:text-ink active:scale-90"
              >
                <ChevronLeft className="h-4 w-4 stroke-[1.5]" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="下一月"
                className="liquid-glass inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:text-ink active:scale-90"
              >
                <ChevronRight className="h-4 w-4 stroke-[1.5]" />
              </button>
            </div>
          </div>

          <h2 className="mt-5 font-display text-3xl font-light tracking-[0.1em] text-ink sm:text-4xl">
            {current.aiCaption || hero.city || hero.tag || current.monthShort}
          </h2>
          {hero.tag && hero.city && (
            <div className="mt-1.5 text-[14px] tracking-[0.14em] text-muted">
              {hero.tag}
            </div>
          )}

          {/* 单行极简光学铭文栏 */}
          <div className="mt-5 flex w-full flex-wrap items-center justify-between gap-3 border-y border-line/80 py-3 font-mono text-[11px] tracking-[0.14em] text-muted">
            <span className="text-ink/85">
              {[
                hero.cameraModel || 'Digital',
                hero.focalLength35mm ? `${hero.focalLength35mm}mm` : '',
                hero.aperture ? `f/${hero.aperture}` : '',
                hero.shutterSpeed ?? '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <div className="flex items-center gap-1.5">
              {(hero.palette?.length ? hero.palette : [current.dominantHex])
                .slice(0, 4)
                .map((hex) => (
                  <span
                    key={hex}
                    title={hex}
                    className="h-3 w-3 rounded-full border border-ink/20"
                    style={{ backgroundColor: hex }}
                  />
                ))}
            </div>
          </div>

          {/* 备选胶片strip（去括号提示） */}
          {current.candidates.length > 1 && (
            <div className="mt-5 flex items-center gap-2">
              {current.candidates.map((cand, candIdx) => {
                const active = cand.id === hero.id;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    data-cand-idx={candIdx}
                    aria-label={`切换到备选第${candIdx + 1}张`}
                    title={`切换封面 · 美学指数 ${cand.aestheticScore}`}
                    onClick={() => {
                      setAutoPlay(false);
                      onSelectHero(current.month, cand.id);
                    }}
                    className={`h-10 w-14 overflow-hidden rounded-[3px] border transition ${
                      active
                        ? 'scale-105 border-[var(--accent-fg)] ring-1 ring-[var(--accent-fg)]'
                        : 'border-line opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={cand.thumbDataUrl || cand.previewDataUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 底部 12 月极简胶片帧号索引 */}
      <div className="mt-5 flex w-full max-w-5xl items-center justify-start gap-4 overflow-x-auto border-t border-line/65 pt-3.5 no-scrollbar sm:justify-between">
        {highlights.map((h, i) => {
          const active = i === idx;
          return (
            <button
              key={h.month}
              type="button"
              onClick={() => {
                setAutoPlay(false);
                setIdx(i);
                soundscape.playChime(i % 7);
              }}
              className={`relative shrink-0 pb-1 font-mono text-[11px] tracking-[0.16em] transition ${
                active ? 'text-ink' : 'text-muted/70 hover:text-ink'
              }`}
            >
              {h.monthShort}
              <span
                className={`absolute bottom-0 left-0 right-0 h-[1.5px] transition-all duration-300 ${
                  active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                }`}
                style={{ backgroundColor: h.dominantHex }}
              />
            </button>
          );
        })}
      </div>
        </>
      )}
    </div>
  );
};
