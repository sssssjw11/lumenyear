import React, { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { PhotoMeta, YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { PendulumCharms } from '../interactive/PendulumCharms';
import { prefersReducedMotion } from '../../services/springPhysics';

interface ActCharmsProps {
  report: YearReport;
  template: TemplateDefinition;
  onAccentShift: (hex: string) => void;
  onOpenPhoto: (photo: PhotoMeta) => void;
}

/** 拾光挂饰（精确香槟金抛物线悬链单摆 + 无框横向细字策展索引） */
export const ActCharms: React.FC<ActCharmsProps> = ({
  report,
  onAccentShift,
  onOpenPhoto,
}) => {
  const frames = report.topFiveFrames?.length
    ? report.topFiveFrames
    : report.monthlyHighlights.slice(0, 5).map((m) => m.hero);
  const [activeIdx, setActiveIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(() => !prefersReducedMotion());
  const active = frames[activeIdx];

  useEffect(() => {
    if (!autoPlay || frames.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIdx((cur) => {
        const next = (cur + 1) % Math.min(5, frames.length);
        if (frames[next]) onAccentShift(frames[next].dominantHex);
        return next;
      });
    }, 5200);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, frames.length]);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-4 pb-12 pt-14 sm:px-10">
      <div className="mt-4 flex w-full justify-center">
        <PendulumCharms
          frames={frames}
          activeIdx={activeIdx}
          autoPlay={autoPlay}
          onGrabStart={() => setAutoPlay(false)}
          onFocus={(idx) => {
            setActiveIdx(idx);
            if (frames[idx]) onAccentShift(frames[idx].dominantHex);
          }}
          onOpen={(photo) => {
            setAutoPlay(false);
            onOpenPhoto(photo);
          }}
        />
      </div>

      {/* 极轻无框横向策展索引条 + 暂停/续播微图标 */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-line/70 pt-3.5">
        {frames.slice(0, 5).map((p, idx) => {
          const isCur = idx === activeIdx;
          return (
            <button
              key={p.id}
              type="button"
              onMouseEnter={() => {
                setAutoPlay(false);
                setActiveIdx(idx);
                onAccentShift(p.dominantHex);
              }}
              onClick={() => {
                setAutoPlay(false);
                onOpenPhoto(p);
              }}
              className={`group flex items-baseline gap-2 transition ${
                isCur ? 'text-ink' : 'text-muted/75 hover:text-ink'
              }`}
            >
              <span className="font-mono text-[11px]">0{idx + 1}</span>
              <span
                className={`font-display text-[15px] tracking-[0.1em] ${
                  isCur ? 'border-b pb-0.5' : ''
                }`}
                style={{
                  borderColor: isCur ? 'var(--accent-fg)' : 'transparent',
                }}
              >
                {p.city || p.tag || p.filename.slice(0, 10)}
              </span>
              <span className="font-mono text-[10px] opacity-70">
                {String(p.month).padStart(2, '0')}月
              </span>
            </button>
          );
        })}
        <button
          type="button"
          data-autoplay-state={autoPlay ? 'playing' : 'paused'}
          aria-label={autoPlay ? '暂停挂画自动微风与轮换' : '恢复挂画自动微风与轮换'}
          title={autoPlay ? '暂停微风' : '自动微风'}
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

      {active && (
        <div className="mt-2 font-mono text-[11px] tracking-[0.16em] text-muted">
          {active.cameraModel ? `${active.cameraModel} · ` : ''}
          {active.focalLength35mm ? `${active.focalLength35mm}mm · ` : ''}
          美学指数 {active.aestheticScore}
        </div>
      )}
    </div>
  );
};
