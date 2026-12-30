import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import type { YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../../services/SoundscapeEngine';

interface ActExtremesProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpenPhotoById: (id: string) => void;
}

/**
 * 第 12 幕 · 晨昏两极（QQ 音乐泪点招牌「最早的一次 vs 最晚的一次」全幅光学卷帘对比滑块）
 */
export const ActExtremes: React.FC<ActExtremesProps> = ({
  report,
  onOpenPhotoById,
}) => {
  const [splitPct, setSplitPct] = useState(50);
  const splitTargetRef = useRef(50);
  const splitCurrentRef = useRef(50);
  const splitRafRef = useRef(0);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const animateSplitTo = (target: number) => {
    const clamped = Math.max(12, Math.min(88, target));
    splitTargetRef.current = clamped;
    if (splitRafRef.current) return;
    const tick = () => {
      const cur = splitCurrentRef.current;
      const diff = splitTargetRef.current - cur;
      if (Math.abs(diff) < 0.08) {
        splitCurrentRef.current = splitTargetRef.current;
        setSplitPct(splitTargetRef.current);
        splitRafRef.current = 0;
        return;
      }
      const next = cur + diff * (draggingRef.current ? 0.42 : 0.14);
      splitCurrentRef.current = next;
      setSplitPct(next);
      splitRafRef.current = requestAnimationFrame(tick);
    };
    splitRafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (splitRafRef.current) cancelAnimationFrame(splitRafRef.current);
    };
  }, []);

  const pair = useMemo(() => {
    const earliestMeta = report.moments.earliestShot;
    const latestMeta = report.moments.latestNightShot;

    const sortedByHour = [...report.monthlyHighlights].sort(
      (a, b) => a.hero.hour - b.hero.hour
    );
    const earliestFallback = sortedByHour[0]?.hero;
    const latestFallback = sortedByHour[sortedByHour.length - 1]?.hero;

    const earliestIdx = earliestMeta
      ? report.photoIndex[earliestMeta.photoId]
      : undefined;
    const latestIdx = latestMeta
      ? report.photoIndex[latestMeta.photoId]
      : undefined;

    return {
      early: {
        id: earliestMeta?.photoId || earliestFallback?.id || '',
        timeLabel:
          earliestMeta?.timeLabel ||
          (earliestFallback
            ? `${String(earliestFallback.hour).padStart(2, '0')}:${String(earliestFallback.minute).padStart(2, '0')}`
            : '06:28'),
        dateLabel: earliestMeta?.dateLabel || '04.12',
        img:
          earliestIdx?.previewDataUrl ||
          earliestMeta?.thumb ||
          earliestFallback?.previewDataUrl ||
          '',
        city: earliestIdx?.city || earliestFallback?.city || '晨雾之城',
        tag: earliestIdx?.tag || earliestFallback?.tag || '第一缕晨光',
      },
      late: {
        id: latestMeta?.photoId || latestFallback?.id || '',
        timeLabel:
          latestMeta?.timeLabel ||
          (latestFallback
            ? `${String(latestFallback.hour).padStart(2, '0')}:${String(latestFallback.minute).padStart(2, '0')}`
            : '23:42'),
        dateLabel: latestMeta?.dateLabel || '12.25',
        img:
          latestIdx?.previewDataUrl ||
          latestMeta?.thumb ||
          latestFallback?.previewDataUrl ||
          '',
        city: latestIdx?.city || latestFallback?.city || '子夜星海',
        tag: latestIdx?.tag || latestFallback?.tag || '最晚一次快门',
      },
    };
  }, [report]);

  const updateSplit = (clientX: number) => {
    const box = frameRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    animateSplitTo(pct);
  };

  const parallaxOffset = ((splitPct - 50) / 50) * 1.5; // ±1.5% 极克制视差

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-5 pb-16 pt-16 text-[#F5EFE6] sm:px-10"
      style={{
        background:
          'linear-gradient(125deg, #171D26 0%, #0B0C10 52%, #191318 100%)',
      }}
    >
      {/* 全幅光学卷帘对开对比舞台（放大画幅至 64vh / max-w-6xl，移除重复标题与教程长句） */}
      <div
        ref={frameRef}
        data-cursor="拖拽"
        data-cursor-mode="grab"
        className="relative h-[min(64vh,520px)] w-full max-w-6xl cursor-ew-resize overflow-hidden rounded-[10px] border border-[#F5EFE6]/15 shadow-[0_36px_90px_rgba(4,5,9,0.7)] select-none touch-none"
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          updateSplit(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateSplit(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
          soundscape.playChime(splitTargetRef.current < 50 ? 2 : 5);
        }}
      >
        {/* 底层右幅：最晚入夜 */}
        {pair.late.img && (
          <img
            src={pair.late.img}
            alt={`最晚入夜 ${pair.late.city}`}
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover will-change-transform"
            style={{
              transform: `scale(1.04) translate3d(${(-parallaxOffset).toFixed(2)}%, 0, 0)`,
            }}
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0A0B0F]/80 via-transparent to-[#0A0B0F]/20"
        />

        {/* 上层左幅：最早晨光（由 clipPath 精确裁切 + 反向微视差） */}
        <div
          className="absolute inset-0"
          style={{
            clipPath: `inset(0 ${(100 - splitPct).toFixed(2)}% 0 0)`,
          }}
        >
          {pair.early.img && (
            <img
              src={pair.early.img}
              alt={`最早晨光 ${pair.early.city}`}
              draggable={false}
              className="h-full w-full object-cover will-change-transform"
              style={{
                transform: `scale(1.04) translate3d(${parallaxOffset.toFixed(2)}%, 0, 0)`,
              }}
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0F131A]/75 via-transparent to-[#0F131A]/15"
          />
        </div>

        {/* 左下角：清晨信息 */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (pair.early.id) onOpenPhotoById(pair.early.id);
          }}
          className="liquid-glass-clear liquid-glass-dark absolute bottom-4 left-4 z-10 rounded-[12px] px-4 py-3 text-left transition hover:scale-[1.02] sm:bottom-6 sm:left-6"
        >
          <div className="font-mono text-[10px] tracking-[0.22em] text-[#9AC2DE]">
            最早清晨 · {pair.early.dateLabel}
          </div>
          <div className="mt-0.5 font-display text-3xl font-light tracking-[0.06em] text-[#F5EFE6] sm:text-4xl">
            {pair.early.timeLabel}
          </div>
          <div className="mt-0.5 text-[12px] tracking-[0.08em] text-[#F5EFE6]/75">
            {pair.early.city}
          </div>
        </button>

        {/* 右下角：子夜信息 */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (pair.late.id) onOpenPhotoById(pair.late.id);
          }}
          className="liquid-glass-clear liquid-glass-dark absolute bottom-4 right-4 z-10 rounded-[12px] px-4 py-3 text-right transition hover:scale-[1.02] sm:bottom-6 sm:right-6"
        >
          <div className="font-mono text-[10px] tracking-[0.22em] text-[#E5A95C]">
            最晚入夜 · {pair.late.dateLabel}
          </div>
          <div className="mt-0.5 font-display text-3xl font-light tracking-[0.06em] text-[#F5EFE6] sm:text-4xl">
            {pair.late.timeLabel}
          </div>
          <div className="mt-0.5 text-[12px] tracking-[0.08em] text-[#F5EFE6]/75">
            {pair.late.city}
          </div>
        </button>

        {/* 中轴金属拉丝光学卷帘分割线与手柄 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 z-[5] w-[1.5px] bg-[#F5EFE6]/85 shadow-[0_0_16px_rgba(245,239,230,0.45)]"
          style={{ left: `${splitPct}%` }}
        >
          <span className="liquid-glass-clear liquid-glass-dark absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[#F5EFE6]">
            <MoveHorizontal className="h-4 w-4 stroke-[1.6]" />
          </span>
        </div>
      </div>

      {/* 底部极简双端快捷滑移 */}
      <div className="mt-5 flex w-full max-w-6xl items-center justify-between font-mono text-[11px] tracking-[0.2em] text-[#F5EFE6]/65">
        <button
          type="button"
          onClick={() => animateSplitTo(84)}
          className="border-b border-[#F5EFE6]/25 pb-0.5 transition hover:border-[#9AC2DE] hover:text-[#F5EFE6]"
        >
          晨光
        </button>
        <button
          type="button"
          onClick={() => animateSplitTo(50)}
          className="text-[10.5px] text-[#F5EFE6]/45 transition hover:text-[#F5EFE6]/85"
        >
          对开
        </button>
        <button
          type="button"
          onClick={() => animateSplitTo(16)}
          className="border-b border-[#F5EFE6]/25 pb-0.5 transition hover:border-[#E5A95C] hover:text-[#F5EFE6]"
        >
          子夜
        </button>
      </div>
    </div>
  );
};
