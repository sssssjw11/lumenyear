import React, { useEffect, useState } from 'react';
import type { PhotoMeta, YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../../services/SoundscapeEngine';

interface ActHeroRevealProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpenPhoto: (photo: PhotoMeta) => void;
  onRevealComplete?: () => void;
}

/**
 * 年度之帧（五套模板差异化装裱 + 暗房肃穆单色铭文 + 深底 14px 高可读中文）
 */
export const ActHeroReveal: React.FC<ActHeroRevealProps> = ({
  report,
  template,
  onOpenPhoto,
  onRevealComplete,
}) => {
  const [phase, setPhase] = useState<'noir' | 'bloom'>('noir');
  const [activeCard, setActiveCard] = useState(0);

  const hero = report.heroOfYear ?? report.monthlyHighlights[0]?.hero;
  const cards = report.heroInsights ?? [];

  useEffect(() => {
    const t = setTimeout(() => {
      setPhase('bloom');
      onRevealComplete?.();
    }, 420);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!hero) return null;

  // 纸本模板（isLight && !allowMoodOverride）保持日光无酸棉纸语义，其余均采用深邃暗房/暗色语义
  const isLightStage = template.tokens.isLight && !template.allowMoodOverride;
  const isFilm = template.frameStyle === 'film35mm';
  const isReticle = template.frameStyle === 'optical-reticle';
  const isCotton = template.frameStyle === 'cotton-mat';

  const opt = [
    hero.cameraModel ?? '',
    hero.focalLength35mm ? `${hero.focalLength35mm}mm` : '',
    hero.aperture ? `f/${hero.aperture}` : '',
    hero.shutterSpeed ?? '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center px-6 pb-12 pt-14 sm:px-10">
      {/* 暗房主色柔和环境背光 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[34%] -z-10 h-[320px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[110px]"
        style={{
          backgroundColor: hero.dominantHex,
          opacity: isLightStage ? 0.12 : 0.22,
        }}
      />

      <div className="mb-1 flex items-center gap-3 font-mono text-[10.5px] tracking-[0.28em] text-muted">
        <span>{opt || hero.dominantHex}</span>
      </div>

      {/* 主图：放大画幅至 46vh / 580px，让年度之帧占据绝对重心 */}
      <button
        type="button"
        onClick={() => onOpenPhoto(hero)}
        className={`group relative mt-2.5 transition-all duration-1000 ${
          isCotton
            ? 'cotton-mat-frame p-4'
            : isFilm
              ? 'rounded-[3px] border border-[var(--line)] bg-[#141210] px-3 py-2 shadow-[0_32px_90px_rgba(6,5,4,0.68)]'
              : isReticle
                ? 'rounded-[2px] border border-[var(--line)] bg-[#11161C] p-3.5 shadow-[0_30px_80px_rgba(4,6,10,0.62)]'
                : 'rounded-[6px] border border-[var(--accent-fg)]/30 bg-[var(--elevated)] p-3 shadow-[0_32px_90px_rgba(6,6,10,0.58)]'
        } ${
          phase === 'noir'
            ? 'scale-[0.96] opacity-65'
            : 'scale-100 opacity-100'
        }`}
      >
        {isFilm && (
          <div className="mb-1.5 flex items-center justify-between px-1 font-mono text-[9px] tracking-[0.22em] text-[#CFA970]/75">
            <span>LUMEN 400TX · HERO</span>
            <span>35MM ARCHIVE</span>
          </div>
        )}

        {/* 德系光学取景器四角准星 */}
        {isReticle && (
          <>
            <span className="pointer-events-none absolute left-1.5 top-1.5 h-3 w-3 border-l border-t border-[var(--accent-fg)]/75" />
            <span className="pointer-events-none absolute right-1.5 top-1.5 h-3 w-3 border-r border-t border-[var(--accent-fg)]/75" />
            <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-3 w-3 border-b border-l border-[var(--accent-fg)]/75" />
            <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-3 w-3 border-b border-r border-[var(--accent-fg)]/75" />
          </>
        )}

        <div
          className={`overflow-hidden ${
            isCotton ? 'mat-bevel' : 'rounded-[2px] border border-line/60'
          }`}
        >
          <img
            src={hero.previewDataUrl || hero.thumbDataUrl}
            alt={hero.city || hero.tag || '年度之帧'}
            className="aspect-[4/3] max-h-[46vh] w-[min(580px,86vw)] object-cover transition-transform duration-700 group-hover:scale-[1.03]"
          />
        </div>

        {isFilm && (
          <div className="sprocket-strip mt-1.5 opacity-50">
            {Array.from({ length: 12 }, (_, idx) => (
              <span key={idx} className="sprocket-hole" />
            ))}
          </div>
        )}
      </button>

      <div className="mt-4 flex flex-col items-center text-center">
        <div className="flex items-baseline gap-3">
          <h2 className="font-display text-2xl font-light tracking-[0.14em] text-ink sm:text-3xl">
            {hero.city || hero.tag || '年度之帧'}
          </h2>
          {hero.tag && hero.city && (
            <span className="font-display text-[15px] font-light tracking-[0.14em] text-muted">
              {hero.tag}
            </span>
          )}
        </div>
      </div>

      {/* 瑞士建筑四栏极简铭文：去解释长句，仅留序号 + 标题 + 核心短句 */}
      {cards.length > 0 && (
        <div className="mt-5 grid w-full max-w-4xl grid-cols-2 border-y border-line sm:grid-cols-4">
          {cards.map((c, i) => {
            const active = i === activeCard;
            return (
              <button
                key={c.enTitle}
                type="button"
                onClick={() => {
                  setActiveCard(i);
                  soundscape.playChime(i);
                }}
                className={`relative px-4 py-3.5 text-left transition duration-300 sm:px-5 sm:py-4 ${
                  i > 0 ? 'sm:border-l sm:border-line' : ''
                } ${i % 2 === 1 ? 'border-l border-line sm:border-l' : ''} ${
                  i >= 2 ? 'border-t border-line sm:border-t-0' : ''
                } ${
                  active
                    ? isLightStage
                      ? 'bg-[var(--elevated)]'
                      : 'bg-[var(--ink)]/[0.05]'
                    : 'hover:bg-[var(--ink)]/[0.025]'
                }`}
              >
                <div
                  className="absolute inset-x-0 top-0 h-[2px] transition-opacity duration-300"
                  style={{
                    backgroundColor: 'var(--accent-fg)',
                    opacity: active ? 0.95 : 0.14,
                  }}
                />
                <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.18em] text-muted">
                  <span>0{c.index}</span>
                </div>
                <div className="mt-1 font-display text-lg font-normal tracking-[0.1em] text-ink">
                  {c.zhTitle}
                </div>
                <div
                  className="mt-0.5 truncate text-[12.5px] font-normal tracking-[0.04em]"
                  style={{ color: 'var(--accent-fg)' }}
                >
                  {c.headline}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
