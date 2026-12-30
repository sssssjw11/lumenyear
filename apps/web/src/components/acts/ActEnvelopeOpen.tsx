import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Scissors } from 'lucide-react';
import type { YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../../services/SoundscapeEngine';

interface ActEnvelopeOpenProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpen: () => void;
}

/**
 * 第 01 幕 · 时光拆封（参考 QQ 音乐开篇拆信/撕封条仪式）
 * 支持横向拖拽撕开 35mm 锯齿拉链封条（> 72% 触发撕纸与快门拟音，火漆绽开自动推入第 02 幕）或一键拆封
 */
export const ActEnvelopeOpen: React.FC<ActEnvelopeOpenProps> = ({
  report,
  onOpen,
}) => {
  const [tearPct, setTearPct] = useState(0); // 0..100
  const [opened, setOpened] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; width: number }>({
    active: false,
    startX: 0,
    width: 300,
  });
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const triggerCompleteOpen = () => {
    if (opened) return;
    setOpened(true);
    setTearPct(100);
    soundscape.playPaperTear();
    soundscape.playShutter();
    timerRef.current = window.setTimeout(() => {
      onOpen();
    }, 520);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (opened) return;
    const width = trackRef.current?.clientWidth || 320;
    dragRef.current = { active: true, startX: e.clientX, width };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current.active || opened) return;
    const dx = Math.max(0, e.clientX - dragRef.current.startX);
    const pct = Math.min(100, (dx / Math.max(180, dragRef.current.width - 56)) * 100);
    setTearPct(pct);
    if (pct >= 72) {
      dragRef.current.active = false;
      triggerCompleteOpen();
    }
  };

  const handlePointerUp = () => {
    if (!dragRef.current.active || opened) return;
    dragRef.current.active = false;
    if (tearPct < 72) {
      setTearPct(0);
    }
  };

  const coverPhoto =
    report.heroOfYear?.previewDataUrl ||
    report.monthlyHighlights[0]?.hero.previewDataUrl ||
    '';

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-5 pb-16 pt-16 sm:px-10">
      {/* 巨幅浅印年份水印 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 -translate-x-1/2 -translate-y-1/2 select-none font-display font-light leading-none tracking-[-0.04em] text-ink opacity-[0.035]"
        style={{ fontSize: 'clamp(160px, 26vw, 360px)' }}
      >
        {report.yearLabel}
      </div>

      {/* 顶部极轻日期锚点 */}
      <div className="anim-rise mb-6 font-mono text-[11px] tracking-[0.3em] text-muted">
        {report.dateSpan.display}
      </div>

      {/* 宽幕精装档案胶片封套 */}
      <div
        className={`relative w-full max-w-[660px] overflow-hidden rounded-[12px] border border-line bg-[var(--elevated)] shadow-[0_36px_96px_rgba(18,16,14,0.14)] transition-all duration-500 ${
          opened ? 'scale-[1.03] opacity-0' : 'scale-100 opacity-100'
        }`}
      >
        {/* 顶边 1.5px 极细进度丝线 */}
        <div className="h-[1.5px] w-full bg-line/40">
          <div
            className="h-full transition-all duration-150"
            style={{
              width: `${tearPct.toFixed(1)}%`,
              backgroundColor: 'var(--accent-fg)',
            }}
          />
        </div>

        {/* 上半封盖：撕开瞬间轻盈上翻 */}
        <div
          className="relative px-7 pb-9 pt-11 text-center sm:px-14"
          style={{
            transform: opened
              ? 'translate3d(0, -28px, 0)'
              : `translate3d(0, ${(-tearPct * 0.14).toFixed(1)}px, 0)`,
            transition: dragRef.current.active
              ? 'none'
              : 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <div className="mx-auto mb-5 flex h-11 w-11 items-center justify-center rounded-full border border-[#B33C2C]/35 bg-[#B33C2C]/5">
            <span className="font-display text-[13px] tracking-[0.12em] text-[#B33C2C]">
              {report.yearLabel.slice(-2)}
            </span>
          </div>

          <h1
            className="font-display font-light tracking-[0.16em] text-ink"
            style={{ fontSize: 'clamp(44px, 6.2vw, 68px)', lineHeight: 1.06 }}
          >
            {report.titleOverride || `${report.yearLabel} 光年纪`}
          </h1>

          <div className="mt-5 flex items-center justify-center gap-3.5 whitespace-nowrap font-mono text-[11px] tracking-[0.2em] text-muted">
            <span>{report.totalPhotos} 帧</span>
            <span className="opacity-40">·</span>
            <span>{report.activeDays} 日</span>
            <span className="opacity-40">·</span>
            <span>18 幕</span>
          </div>
        </div>

        {/* 撕开后透出的年度胶片视窗 */}
        <div className="relative h-28 w-full overflow-hidden border-y border-dashed border-ink/20 bg-[#121318]">
          {coverPhoto && (
            <img
              src={coverPhoto}
              alt="年度封存影像"
              className="h-full w-full object-cover opacity-90 transition-transform duration-700"
              style={{
                transform: `scale(${(1.08 - tearPct * 0.0008).toFixed(3)})`,
              }}
            />
          )}
          {/* 未撕开的棉纸封条遮帘（随拖拽向右顺滑揭开，松手未满 72% 弹性回弹） */}
          <div
            className="absolute inset-0 bg-[var(--surface)]"
            style={{
              clipPath: `inset(0 0 0 ${tearPct.toFixed(1)}%)`,
              transition: dragRef.current.active
                ? 'none'
                : 'clip-path 420ms cubic-bezier(0.22, 1, 0.36, 1)',
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(22,21,25,0.035) 0px, rgba(22,21,25,0.035) 6px, transparent 6px, transparent 16px)',
            }}
          >
            <div className="flex h-full w-full items-center justify-center gap-4 px-16">
              <span className="h-px flex-1 border-t border-dashed border-ink/25" />
              <span className="shrink-0 font-mono text-[11px] tracking-[0.28em] text-ink/60">
                向右拆封
              </span>
              <span className="h-px flex-1 border-t border-dashed border-ink/25" />
            </div>
          </div>

          {/* 可拖拽剪刀铜扣 */}
          <div
            ref={trackRef}
            className="pointer-events-none absolute inset-x-5 top-1/2 flex -translate-y-1/2 items-center"
          >
            <button
              type="button"
              data-cursor="拆封"
              data-cursor-mode="grab"
              aria-label="向右拖动撕开年度封条进入画展"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                left: `calc(${Math.min(90, tearPct)}% - ${tearPct > 5 ? 24 : 0}px)`,
                transition: dragRef.current.active
                  ? 'none'
                  : 'left 420ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms ease, opacity 220ms ease',
              }}
              className={`liquid-glass-clear pointer-events-auto absolute inline-flex h-11 w-11 cursor-grab items-center justify-center rounded-full text-[#B33C2C] active:cursor-grabbing ${
                opened ? 'scale-90 opacity-0' : 'hover:scale-105'
              }`}
            >
              <Scissors className="h-4 w-4 stroke-[1.6]" />
            </button>
          </div>
        </div>

        {/* 下半封底：反向微张 + 极轻无框主行动键 */}
        <div
          className="flex items-center justify-end px-7 py-5 sm:px-14"
          style={{
            transform: opened
              ? 'translate3d(0, 22px, 0)'
              : `translate3d(0, ${(tearPct * 0.08).toFixed(1)}px, 0)`,
            transition: dragRef.current.active
              ? 'none'
              : 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <button
            type="button"
            onClick={triggerCompleteOpen}
            className="group inline-flex min-h-[38px] items-center gap-2 border-b border-ink/30 pb-1 text-[13.5px] tracking-[0.22em] text-ink/85 transition hover:border-[var(--accent-fg)] hover:text-ink"
          >
            <span>轻点拆封</span>
            <ArrowRight className="h-3.5 w-3.5 stroke-[1.5] transition-transform duration-300 group-hover:translate-x-1" />
          </button>
        </div>
      </div>
    </div>
  );
};
