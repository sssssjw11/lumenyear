import React, { useState } from 'react';
import type { YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { WireframeGlobe3D } from '../interactive/WireframeGlobe3D';

interface ActGlobeAtlasProps {
  report: YearReport;
  template: TemplateDefinition;
  onAccentShift: (hex: string) => void;
  onOpenPhotoById: (id: string) => void;
}

function formatCoord(lat: number, lng: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns} · ${Math.abs(lng).toFixed(2)}°${ew}`;
}

/** 经纬星图（离线陆地微点阵 3D 发光地球仪 + 精确经纬度坐标与最远航程标尺） */
export const ActGlobeAtlas: React.FC<ActGlobeAtlasProps> = ({
  report,
  template,
  onAccentShift,
  onOpenPhotoById,
}) => {
  const { atlas } = report;
  const [selectedName, setSelectedName] = useState(atlas.cities[0]?.name ?? '');
  const activeCity =
    atlas.cities.find((c) => c.name === selectedName) ?? atlas.cities[0];

  const isLightCanvas = template.tokens.isLight && !template.allowMoodOverride;

  if (!atlas.hasGps) {
    const maxFocal = Math.max(
      1,
      ...atlas.gearFallback.topFocalLengths.map((f) => f.count)
    );
    return (
      <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-12 pt-14">
        <div className="font-mono text-[11px] tracking-[0.26em] text-muted">
          光学经纬 · FOCAL LENGTHS
        </div>
        <div className="mt-4 font-display text-5xl font-light text-ink">
          {report.moments.topFocalLength?.label ?? '28mm'}
        </div>
        <div className="glass-panel mt-6 w-full max-w-md space-y-4 p-6">
          {atlas.gearFallback.topFocalLengths.map((f) => (
            <div key={f.label} className="space-y-1.5">
              <div className="flex justify-between font-mono text-xs text-ink">
                <span>{f.label}</span>
                <span className="text-muted">{f.count} 帧</span>
              </div>
              <div className="h-[2px] w-full bg-line">
                <div
                  className="h-full"
                  style={{
                    width: `${(f.count / maxFocal) * 100}%`,
                    backgroundColor: 'var(--accent-fg)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-12 pt-14 sm:px-10">
      <div
        className={`flex w-full max-w-5xl flex-col items-center ${
          isLightCanvas
            ? 'rounded-[10px] border border-[#1F1B17]/15 bg-[#091327] px-6 py-7 text-[#F2F6FC] shadow-[0_28px_72px_rgba(22,20,17,0.18)] sm:px-10 sm:py-8'
            : ''
        }`}
      >
        <div className="font-mono text-[11px] tracking-[0.26em] text-[#A3B9E2]">
          经纬轨迹
        </div>

        <div className="mt-2 flex w-full flex-col items-center justify-center gap-6 lg:flex-row lg:gap-12">
          <WireframeGlobe3D
            cities={atlas.cities}
            selectedCityName={activeCity?.name ?? ''}
            onSelectCity={(city) => {
              setSelectedName(city.name);
              onAccentShift(city.coverHex);
            }}
          />

          <div className="flex w-full max-w-sm flex-col items-center text-center lg:items-start lg:text-left">
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-5xl font-light tracking-[-0.01em] text-[#F4F7FC] sm:text-6xl">
                {atlas.totalDistanceKm.toLocaleString()}
              </span>
              <span className="font-mono text-xs tracking-[0.22em] text-[#EBD096]">
                KM
              </span>
            </div>
            <div className="mt-1.5 text-[14px] tracking-[0.12em] text-[#A3B9E2]">
              离线轨迹跨越 {atlas.cities.length} 座城市坐标
            </div>

            {atlas.farthestLeg && (
              <div className="mt-2 font-mono text-[11px] tracking-[0.12em] text-[#8EA5D4]">
                最远航段 · {atlas.farthestLeg.from} → {atlas.farthestLeg.to}（
                {atlas.farthestLeg.distanceKm.toLocaleString()} km）
              </div>
            )}

            {activeCity && (
              <button
                type="button"
                onClick={() => onOpenPhotoById(activeCity.coverPhotoId)}
                className="group mt-5 flex w-full items-center gap-4 rounded-[6px] border border-[#F2F6FC]/15 bg-[#F2F6FC]/[0.05] p-3 text-left transition hover:border-[#EBD096]/60"
              >
                {activeCity.coverThumb && (
                  <img
                    src={activeCity.coverThumb}
                    alt={activeCity.name}
                    className="h-16 w-22 shrink-0 rounded-[4px] object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-xl font-normal tracking-[0.08em] text-[#F4F7FC]">
                      {activeCity.name}
                    </span>
                    <span className="font-mono text-[10.5px] text-[#EBD096]">
                      {activeCity.count} 帧
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[10.5px] tracking-[0.12em] text-[#A3B9E2]">
                    {formatCoord(activeCity.lat, activeCity.lng)}
                  </div>
                </div>
              </button>
            )}

            {/* 极轻无框城市细字索引 */}
            <div className="mt-5 flex max-w-sm flex-wrap justify-center gap-x-4 gap-y-2 lg:justify-start">
              {atlas.cities.map((c) => {
                const isCur = c.name === activeCity?.name;
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      setSelectedName(c.name);
                      onAccentShift(c.coverHex);
                    }}
                    className={`pb-0.5 text-[13px] tracking-[0.12em] transition ${
                      isCur
                        ? 'border-b border-[#EBD096] text-[#F6E4BA]'
                        : 'text-[#A6BCE6]/80 hover:text-[#F4F7FC]'
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
