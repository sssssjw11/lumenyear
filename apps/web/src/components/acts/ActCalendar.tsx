import React, { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { MONTH_SHORT, type YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../../services/SoundscapeEngine';
import { prefersReducedMotion } from '../../services/springPhysics';

interface ActCalendarProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpenPhotoById: (id: string) => void;
}

/**
 * 时光月历（去表单化建筑比例尺 + 博物馆宽边 Passe-partout 无酸卡纸装裱预览 + 3D 铜拉手双开画窗）
 */
export const ActCalendar: React.FC<ActCalendarProps> = ({
  report,
  onOpenPhotoById,
}) => {
  const [view, setView] = useState<'bars' | 'grid3d'>('bars');
  const [windowOpen, setWindowOpen] = useState(true);
  const [autoPlay, setAutoPlay] = useState(() => !prefersReducedMotion());

  const highlightMap = new Map(
    report.monthlyHighlights.map((h) => [h.month, h])
  );
  const validMonths = report.monthlyHighlights.map((h) => h.month);
  const firstMonth = validMonths[0] ?? 1;
  const [focusedMonth, setFocusedMonth] = useState<number>(firstMonth);
  const activeHighlight =
    highlightMap.get(focusedMonth) ?? report.monthlyHighlights[0];

  // 入幕后默认每 2.8s 静谧轮换月份聚焦，用户点击/悬停抓取即自动暂停
  useEffect(() => {
    if (!autoPlay || view !== 'bars' || validMonths.length <= 1) return;
    const timer = window.setInterval(() => {
      setFocusedMonth((cur) => {
        const pos = validMonths.indexOf(cur);
        return validMonths[(pos + 1) % validMonths.length] ?? validMonths[0];
      });
    }, 2800);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, view, validMonths.length]);

  const maxCount = Math.max(1, ...report.rhythm.monthlyCounts, 1);
  const burst = report.moments.burstDay;

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-12 pt-14 sm:px-10 lg:px-16">
      {/* 顶部策展标题与双视图切签 */}
      <div className="flex w-full max-w-5xl items-end justify-between border-b border-line pb-3.5">
        <h2 className="font-display text-2xl font-light tracking-[0.12em] text-ink sm:text-3xl">
          {view === 'bars' ? '十二月影像脉络' : '高光爆发时刻'}
        </h2>

        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setView('bars')}
            className={`relative pb-1 text-[13.5px] tracking-[0.18em] transition ${
              view === 'bars' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            月度脉络
            <span
              className={`absolute bottom-0 left-0 right-0 h-[1.5px] transition-transform duration-300 ${
                view === 'bars' ? 'scale-x-100' : 'scale-x-0'
              }`}
              style={{ backgroundColor: 'var(--accent-fg)' }}
            />
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoPlay(false);
              setView('grid3d');
              setWindowOpen(false);
              setTimeout(() => setWindowOpen(true), 140);
            }}
            className={`relative pb-1 text-[13.5px] tracking-[0.18em] transition ${
              view === 'grid3d' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            爆发日画窗
            <span
              className={`absolute bottom-0 left-0 right-0 h-[1.5px] transition-transform duration-300 ${
                view === 'grid3d' ? 'scale-x-100' : 'scale-x-0'
              }`}
              style={{ backgroundColor: 'var(--accent-fg)' }}
            />
          </button>
          {view === 'bars' && (
            <button
              type="button"
              data-autoplay-state={autoPlay ? 'playing' : 'paused'}
              aria-label={autoPlay ? '暂停月度自动轮换' : '恢复月度自动轮换'}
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
          )}
        </div>
      </div>

      {view === 'bars' ? (
        <div className="anim-rise-delay-1 mt-5 grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* 左侧 7 列：去表单化的 1px 建筑比例尺 */}
          <div className="flex flex-col divide-y divide-line/50 border-b border-line/60 lg:col-span-7">
            {Array.from({ length: 12 }, (_, i) => {
              const m = i + 1;
              const h = highlightMap.get(m);
              const count = h?.totalCount ?? report.rhythm.monthlyCounts[i] ?? 0;
              const pct =
                count > 0
                  ? Math.max(12, Math.round((count / maxCount) * 100))
                  : 3;
              const isFocus = m === focusedMonth;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={!h}
                  onMouseEnter={() => {
                    if (h) {
                      setAutoPlay(false);
                      setFocusedMonth(m);
                    }
                  }}
                  onFocus={() => {
                    if (h) {
                      setAutoPlay(false);
                      setFocusedMonth(m);
                    }
                  }}
                  onClick={() => {
                    if (h) {
                      setAutoPlay(false);
                      setFocusedMonth(m);
                      soundscape.playChime(i % 7);
                      onOpenPhotoById(h.hero.id);
                    }
                  }}
                  className={`group relative flex items-center gap-3.5 py-2 pl-2 pr-1 text-left transition duration-200 disabled:opacity-30 ${
                    isFocus ? 'text-ink' : 'text-ink/75 hover:text-ink'
                  }`}
                >
                  {/* 聚焦态极细左标线 */}
                  <span
                    className={`absolute bottom-1.5 left-0 top-1.5 w-[2px] rounded-full transition-opacity duration-200 ${
                      isFocus ? 'opacity-100' : 'opacity-0'
                    }`}
                    style={{ backgroundColor: 'var(--accent-fg)' }}
                  />

                  <span
                    className={`w-9 shrink-0 font-mono text-[11px] tracking-[0.14em] ${
                      isFocus ? 'text-ink' : 'text-muted'
                    }`}
                  >
                    {MONTH_SHORT[i]}
                  </span>

                  <span className="w-20 shrink-0 truncate text-[13.5px] tracking-[0.05em]">
                    {h?.hero.city || h?.hero.tag || '-'}
                  </span>

                  {/* 精密 1px 基准轨道 + 2.5px 建筑脉冲刻线 */}
                  <div className="relative flex h-3 flex-1 items-center">
                    <div className="h-px w-full bg-line" />
                    <div
                      className="absolute left-0 h-[2.5px] rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: isFocus
                          ? 'var(--accent-fg)'
                          : 'var(--ink)',
                        opacity: isFocus ? 1 : 0.34,
                      }}
                    />
                    {isFocus && h && (
                      <span
                        className="absolute h-2 w-2 -translate-x-1/2 rounded-full ring-2 ring-[var(--bg)] transition-all duration-500"
                        style={{
                          left: `${pct}%`,
                          backgroundColor: h.dominantHex,
                        }}
                      />
                    )}
                  </div>

                  <span
                    className={`w-7 shrink-0 text-right font-mono text-[11px] tabular-nums ${
                      isFocus ? 'text-ink' : 'text-muted'
                    }`}
                  >
                    {String(count).padStart(2, '0')}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 右侧 5 列：博物馆 Passe-partout 无酸宽边卡纸装裱预览 */}
          <div className="hidden flex-col lg:col-span-5 lg:flex">
            {activeHighlight && (
              <button
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  onOpenPhotoById(activeHighlight.hero.id);
                }}
                className="cotton-mat-frame group w-full text-left transition duration-400 hover:border-ink/30"
              >
                <div className="mat-bevel">
                  <div className="overflow-hidden bg-[#121318]">
                    <img
                      key={activeHighlight.hero.id}
                      src={
                        activeHighlight.hero.previewDataUrl ||
                        activeHighlight.hero.thumbDataUrl
                      }
                      alt={
                        activeHighlight.hero.city || activeHighlight.monthShort
                      }
                      className="aspect-[4/3] w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                    />
                  </div>
                </div>

                {/* 博物馆展墙铭牌 */}
                <div className="mt-4 flex items-baseline justify-between gap-2 border-t border-line/70 pt-3">
                  <div className="flex items-baseline gap-2.5">
                    <span
                      className="font-mono text-[11px] tracking-[0.16em]"
                      style={{ color: 'var(--accent-fg)' }}
                    >
                      {String(activeHighlight.month).padStart(2, '0')}
                    </span>
                    <span className="font-display text-xl font-normal tracking-[0.08em] text-ink">
                      {activeHighlight.hero.city || activeHighlight.monthShort}
                    </span>
                    {activeHighlight.hero.tag && (
                      <span className="text-[13px] text-muted">
                        {activeHighlight.hero.tag}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-muted">
                    {activeHighlight.totalCount} 帧
                  </span>
                </div>

                <div className="mt-1 font-mono text-[10.5px] tracking-[0.12em] text-muted">
                  {activeHighlight.hero.cameraModel || 'Digital'}
                  {activeHighlight.hero.focalLength35mm
                    ? ` · ${activeHighlight.hero.focalLength35mm}mm`
                    : ''}
                </div>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="anim-rise mt-7 flex flex-col items-center">
          {/* 3D 亚麻木格铜拉手双开画窗 */}
          <div
            className="glass-panel relative flex h-[296px] w-[min(480px,90vw)] items-center justify-center p-7 sm:h-[320px]"
            style={{
              perspective: '1100px',
              backgroundImage:
                'linear-gradient(to right, var(--line) 1px, transparent 1px), linear-gradient(to bottom, var(--line) 1px, transparent 1px)',
              backgroundSize: '56px 56px',
            }}
          >
            <div
              className="relative h-52 w-72"
              style={{ transformStyle: 'preserve-3d' }}
            >
              <button
                type="button"
                aria-label="赏析爆发日代表影像"
                onClick={() =>
                  windowOpen
                    ? onOpenPhotoById(burst.coverPhotoId)
                    : (setWindowOpen(true), soundscape.playChime(5))
                }
                className="block h-full w-full overflow-hidden rounded-[3px] shadow-[0_26px_60px_rgba(20,18,16,0.28)]"
              >
                <img
                  src={
                    report.photoIndex[burst.coverPhotoId]?.previewDataUrl ||
                    burst.coverThumb
                  }
                  alt="高光爆发日影像"
                  className="h-full w-full object-cover"
                />
              </button>

              {/* 左窗扇（带微型黄铜拉手） */}
              <button
                type="button"
                aria-label="开合左侧画窗"
                onClick={() => {
                  setWindowOpen((v) => !v);
                  soundscape.playChime(5);
                }}
                className="absolute inset-y-0 left-0 flex w-1/2 origin-left items-center justify-end rounded-l-[3px] border border-line bg-[var(--elevated)] pr-2.5 shadow-md transition-transform duration-700"
                style={{
                  transform: windowOpen ? 'rotateY(-122deg)' : 'rotateY(0deg)',
                  transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <span className="h-6 w-[2px] rounded-full bg-[#C4A470]/80" />
              </button>

              {/* 右窗扇（带微型黄铜拉手） */}
              <button
                type="button"
                aria-label="开合右侧画窗"
                onClick={() => {
                  setWindowOpen((v) => !v);
                  soundscape.playChime(5);
                }}
                className="absolute inset-y-0 right-0 flex w-1/2 origin-right items-center justify-start rounded-r-[3px] border border-line bg-[var(--elevated)] pl-2.5 shadow-md transition-transform duration-700"
                style={{
                  transform: windowOpen ? 'rotateY(122deg)' : 'rotateY(0deg)',
                  transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <span className="h-6 w-[2px] rounded-full bg-[#C4A470]/80" />
              </button>
            </div>
          </div>

          <div className="mt-6 text-center">
            <div className="font-display text-3xl font-light tracking-[0.08em] text-ink">
              {burst.displayDate} · 单日定格 {burst.count} 帧
            </div>
            <div className="mt-2 flex items-center justify-center gap-4 text-[13px] tracking-[0.14em] text-muted">
              {burst.city && <span>{burst.city}</span>}
              <button
                type="button"
                onClick={() => {
                  setWindowOpen((v) => !v);
                  soundscape.playChime(4);
                }}
                className="border-b border-line pb-0.5 text-ink/80 transition hover:border-ink hover:text-ink"
              >
                {windowOpen ? '合上画窗' : '推开画窗'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
