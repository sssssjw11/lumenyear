import React, { useState } from 'react';
import type { TemplateDefinition } from '@lumenyear/templates';
import type { PhotoMeta, YearReport } from '@lumenyear/core';
import { OdometerNumber } from '../interactive/OdometerNumber';
import { PhysicsOrbs } from '../interactive/PhysicsOrbs';
import { ArrowDown, Sparkles } from 'lucide-react';

interface ActOvertureProps {
  report: YearReport;
  template: TemplateDefinition;
  onNext: () => void;
  onPulse: () => void;
  onOpenPhoto?: (photo: PhotoMeta) => void;
}

export const ActOverture: React.FC<ActOvertureProps> = ({
  report,
  onNext,
  onPulse,
  onOpenPhoto,
}) => {
  const [shakeKey, setShakeKey] = useState(0);

  // 合并 Top 5 与月度高亮补足至 7 枚光学玻璃记忆球
  const orbPool: PhotoMeta[] = [];
  const seenIds = new Set<string>();
  for (const p of [
    ...(report.topFiveFrames ?? []),
    ...report.monthlyHighlights.map((m) => m.hero),
  ]) {
    if (!p || seenIds.has(p.id)) continue;
    seenIds.add(p.id);
    orbPool.push(p);
    if (orbPool.length >= 7) break;
  }
  const orbPhotos = orbPool;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-6 pb-12 pt-14 text-center">
      {/* 巨幅低对比度年份水印字标，营造东方画卷空间纵深 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 -translate-x-1/2 -translate-y-1/2 select-none font-display font-light leading-none tracking-[-0.04em] text-ink opacity-[0.036]"
        style={{ fontSize: 'clamp(170px, 28vw, 390px)' }}
      >
        {report.yearLabel}
      </div>

      <div className="anim-rise font-mono text-[11px] tracking-[0.28em] text-muted">
        {report.dateSpan.display}
      </div>

      {/* 居中光学透镜玻璃记忆球簇群（7 枚物理碰撞球 + 极轻无框重排键） */}
      <div className="mt-2 flex w-full flex-col items-center">
        <PhysicsOrbs
          photos={orbPhotos}
          shakeKey={shakeKey}
          onSelectPhoto={(p) => {
            onPulse();
            onOpenPhoto?.(p);
          }}
        />
        <button
          type="button"
          onClick={() => {
            setShakeKey((k) => k + 1);
            onPulse();
          }}
          className="mt-1 inline-flex items-center gap-1.5 border-b border-transparent pb-0.5 font-mono text-[11px] tracking-[0.18em] text-muted/80 transition hover:border-[var(--accent-fg)] hover:text-ink"
        >
          <Sparkles className="h-3 w-3 stroke-[1.5]" />
          <span>轻晃球群</span>
        </button>
      </div>

      {/* 巨幅紧致排印古典滚轮总快门数 */}
      <button
        type="button"
        onClick={() => {
          onPulse();
          onNext();
        }}
        className="group mt-1 flex flex-col items-center outline-none"
      >
        <OdometerNumber
          value={report.totalPhotos}
          className="font-display font-light text-ink transition-opacity duration-300 group-hover:opacity-80"
          style={{
            fontSize: 'clamp(80px, 14vw, 164px)',
          }}
        />
        <span className="mt-2 font-mono text-[12px] tracking-[0.26em] text-muted">
          {report.yearLabel} · 全年快门
        </span>
      </button>

      {/* 三栏建筑细线刻度 */}
      <div className="anim-rise-delay-1 mt-7 flex items-center gap-8 sm:gap-16">
        <div className="text-center">
          <div className="font-display text-2xl font-normal text-ink sm:text-3xl">
            {report.activeDays}
          </div>
          <div className="mt-1 text-[12.5px] tracking-[0.16em] text-muted">
            记录日
          </div>
        </div>
        <span className="h-7 w-px bg-line" />
        <div className="text-center">
          <div className="font-display text-2xl font-normal text-ink sm:text-3xl">
            {report.activeMonths}
          </div>
          <div className="mt-1 text-[12.5px] tracking-[0.16em] text-muted">
            活跃月
          </div>
        </div>
        <span className="h-7 w-px bg-line" />
        <div className="text-center">
          <div className="font-display text-2xl font-normal text-ink sm:text-3xl">
            {report.cleanPhotos}
          </div>
          <div className="mt-1 text-[12.5px] tracking-[0.16em] text-muted">
            精选
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onNext}
        aria-label="进入下一幕"
        className="anim-rise-delay-2 mt-7 inline-flex h-10 w-10 items-center justify-center rounded-full border border-line text-muted transition hover:border-[var(--accent-fg)] hover:text-ink"
      >
        <ArrowDown className="h-4 w-4 stroke-[1.5]" />
      </button>
    </div>
  );
};
