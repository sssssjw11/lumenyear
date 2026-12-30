import React, { useMemo, useRef, useState } from 'react';
import { MONTH_SHORT, type YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../../services/SoundscapeEngine';

interface ActRhythmClockProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpenPhotoById: (id: string) => void;
}

function getHourMood(hour: number): { label: string; tint: string } {
  if (hour >= 5 && hour <= 7) {
    return { label: '清晨微光', tint: 'rgba(116, 162, 206, 0.2)' };
  }
  if (hour >= 8 && hour <= 11) {
    return { label: '上午澄澈', tint: 'rgba(138, 186, 198, 0.16)' };
  }
  if (hour >= 12 && hour <= 15) {
    return { label: '正午炽光', tint: 'rgba(222, 184, 126, 0.18)' };
  }
  if (hour >= 16 && hour <= 19) {
    return { label: '黄金时刻', tint: 'rgba(218, 138, 76, 0.22)' };
  }
  if (hour >= 20 && hour <= 22) {
    return { label: '入夜蓝调', tint: 'rgba(84, 114, 186, 0.22)' };
  }
  return { label: '深夜独行', tint: 'rgba(72, 86, 146, 0.22)' };
}

/**
 * 第 04 幕 · 昼夜节律（QQ 音乐招牌 24 小时作息轮盘摄影版 + 12×24 星轨热力矩阵）
 */
export const ActRhythmClock: React.FC<ActRhythmClockProps> = ({
  report,
  onOpenPhotoById,
}) => {
  const [tab, setTab] = useState<'clock' | 'matrix'>('clock');
  const [hour, setHour] = useState<number>(report.rhythm.peakHour);
  const [needleDeg, setNeedleDeg] = useState<number>(
    (report.rhythm.peakHour / 24) * 360 - 90
  );
  const [isDraggingClock, setIsDraggingClock] = useState(false);
  const [hoveredCell, setHoveredCell] = useState<{
    monthShort: string;
    hour: number;
    count: number;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const hourly = report.rhythm.hourlyCounts;
  const maxHour = Math.max(1, ...hourly);

  const maxCell = useMemo(() => {
    let max = 1;
    for (const row of report.rhythm.matrix12x24) {
      for (const v of row) if (v > max) max = v;
    }
    return max;
  }, [report.rhythm.matrix12x24]);

  // 为当前拨动小时寻找最匹配的真实干净底片（排除空白截屏杂图）
  const matchedPhoto = useMemo(() => {
    const isClean = (p: { tag?: string; filename?: string; cameraModel?: string }) =>
      !p.tag?.includes('截屏') &&
      !p.filename?.toLowerCase().includes('screenshot') &&
      p.cameraModel !== 'Screenshot';

    const cleanCandidates = report.monthlyHighlights.flatMap((h) => [
      h.hero,
      ...(h.candidates ?? []),
    ]).filter((c, i, arr) => c && isClean(c) && arr.findIndex((x) => x.id === c.id) === i);

    const toPreview = (p: {
      id: string;
      previewDataUrl: string;
      thumbDataUrl: string;
      city?: string;
      tag?: string;
      cameraModel?: string;
    }) => ({
      id: p.id,
      previewDataUrl: p.previewDataUrl,
      thumbDataUrl: p.thumbDataUrl,
      city: p.city,
      tag: p.tag,
      cameraModel: p.cameraModel,
    });

    // 1. 优先从精选干净实拍候选池按同小时 → 邻近小时匹配
    const exactHighlight = cleanCandidates.find((c) => c.hour === hour);
    if (exactHighlight) return toPreview(exactHighlight);

    // 2. 查 report.photoIndex 同小时非截屏照片
    for (let m = 0; m < 12; m++) {
      const pid = report.rhythm.cellLeadPhotoId[`${m}-${hour}`];
      const idx = pid ? report.photoIndex[pid] : undefined;
      if (idx && isClean(idx)) return idx;
    }

    // 3. 邻近小时：先干净精选池，再 photoIndex（均跳过截屏）
    for (let delta = 1; delta <= 12; delta++) {
      for (const candH of [(hour + delta) % 24, (hour - delta + 24) % 24]) {
        const nearHighlight = cleanCandidates.find((c) => c.hour === candH);
        if (nearHighlight) return toPreview(nearHighlight);
        for (let m = 0; m < 12; m++) {
          const pid = report.rhythm.cellLeadPhotoId[`${m}-${candH}`];
          const idx = pid ? report.photoIndex[pid] : undefined;
          if (idx && isClean(idx)) return idx;
        }
      }
    }

    const fallback = report.monthlyHighlights[0]?.hero;
    return fallback ? toPreview(fallback) : null;
  }, [hour, report]);

  const setHourFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rad = Math.atan2(clientY - cy, clientX - cx);
    // 顶部为 00:00，顺时针 24 小时，连续角度驱动指针
    const rawDeg = (rad * 180) / Math.PI;
    setNeedleDeg(rawDeg);
    const deg = rawDeg + 90;
    const norm = ((deg % 360) + 360) % 360;
    const nextH = Math.round((norm / 360) * 24) % 24;
    if (nextH !== hour) {
      setHour(nextH);
      soundscape.playClockTick(nextH);
    }
  };

  const snapToHour = (h: number) => {
    setHour(h);
    setNeedleDeg((h / 24) * 360 - 90);
  };

  const countForHour = hourly[hour] ?? 0;
  const mood = getHourMood(hour);
  const pointerAngleRad = (needleDeg * Math.PI) / 180;

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-14 pt-14 sm:px-10 lg:px-16">
      {/* 顶部标题与双视图切换 */}
      <div className="flex w-full max-w-5xl items-end justify-between border-b border-line pb-3">
        <h2 className="font-display text-2xl font-light tracking-[0.12em] text-ink sm:text-3xl">
          {tab === 'clock' ? '二十四时快门钟盘' : '星轨热力矩阵'}
        </h2>

        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setTab('clock')}
            className={`relative pb-1 text-[13.5px] tracking-[0.16em] transition ${
              tab === 'clock' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            光影钟盘
            <span
              className={`absolute bottom-0 left-0 right-0 h-[1.5px] transition-transform duration-300 ${
                tab === 'clock' ? 'scale-x-100' : 'scale-x-0'
              }`}
              style={{ backgroundColor: 'var(--accent-fg)' }}
            />
          </button>
          <button
            type="button"
            onClick={() => setTab('matrix')}
            className={`relative pb-1 text-[13.5px] tracking-[0.16em] transition ${
              tab === 'matrix' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            星轨矩阵
            <span
              className={`absolute bottom-0 left-0 right-0 h-[1.5px] transition-transform duration-300 ${
                tab === 'matrix' ? 'scale-x-100' : 'scale-x-0'
              }`}
              style={{ backgroundColor: 'var(--accent-fg)' }}
            />
          </button>
        </div>
      </div>

      {tab === 'clock' ? (
        <div className="mt-6 grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* 左侧 6 列：可拨动 24 小时径向光影钟盘 */}
          <div className="flex flex-col items-center lg:col-span-6">
            <svg
              ref={svgRef}
              viewBox="0 0 320 320"
              data-cursor="拨动"
              data-cursor-mode="grab"
              role="slider"
              aria-label="拨动选择 0 到 23 时快门分布"
              aria-valuemin={0}
              aria-valuemax={23}
              aria-valuenow={hour}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  const next = (hour + 1) % 24;
                  snapToHour(next);
                  soundscape.playClockTick(next);
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  const next = (hour + 23) % 24;
                  snapToHour(next);
                  soundscape.playClockTick(next);
                }
              }}
              onPointerDown={(e) => {
                draggingRef.current = true;
                setIsDraggingClock(true);
                e.currentTarget.setPointerCapture?.(e.pointerId);
                setHourFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!draggingRef.current) return;
                setHourFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                draggingRef.current = false;
                setIsDraggingClock(false);
                // 松手磁性吸附至整点刻度
                setNeedleDeg((hour / 24) * 360 - 90);
              }}
              className="h-[280px] w-[280px] cursor-grab touch-none select-none rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-fg)]/50 sm:h-[336px] sm:w-[336px] active:cursor-grabbing"
            >
              {/* 外圈精密表盘环 */}
              <circle
                cx="160"
                cy="160"
                r="142"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.12"
                strokeWidth="1"
              />
              <circle
                cx="160"
                cy="160"
                r="82"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.14"
                strokeWidth="1"
                strokeDasharray="2 4"
              />

              {/* 24 根径向快门光柱 */}
              {hourly.map((cnt, hIdx) => {
                const a = ((hIdx / 24) * 360 - 90) * (Math.PI / 180);
                const barLen = cnt > 0 ? 10 + (cnt / maxHour) * 34 : 5;
                const x1 = 160 + Math.cos(a) * 86;
                const y1 = 160 + Math.sin(a) * 86;
                const x2 = 160 + Math.cos(a) * (86 + barLen);
                const y2 = 160 + Math.sin(a) * (86 + barLen);
                const active = hIdx === hour;
                return (
                  <g
                    key={hIdx}
                    className="cursor-pointer"
                    onClick={() => {
                      snapToHour(hIdx);
                      soundscape.playClockTick(hIdx);
                    }}
                  >
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={active ? 'var(--accent-fg)' : 'currentColor'}
                      strokeOpacity={active ? '1' : cnt > 0 ? '0.45' : '0.15'}
                      strokeWidth={active ? '6' : '3.5'}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}

              {/* 东南西北 4 组整点标识 */}
              {[
                { h: '00', x: 160, y: 12 },
                { h: '06', x: 309, y: 164 },
                { h: '12', x: 160, y: 314 },
                { h: '18', x: 11, y: 164 },
              ].map((tk) => (
                <text
                  key={tk.h}
                  x={tk.x}
                  y={tk.y}
                  textAnchor="middle"
                  fill="currentColor"
                  fillOpacity="0.48"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tk.h}
                </text>
              ))}

              {/* 可拖动金属表针（拖拽连续跟随，松手清脆吸附） */}
              <g
                style={{
                  transition: isDraggingClock
                    ? 'none'
                    : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <line
                  x1="160"
                  y1="160"
                  x2={160 + Math.cos(pointerAngleRad) * 130}
                  y2={160 + Math.sin(pointerAngleRad) * 130}
                  stroke="var(--accent-fg)"
                  strokeWidth="1.5"
                />
                <circle
                  cx={160 + Math.cos(pointerAngleRad) * 130}
                  cy={160 + Math.sin(pointerAngleRad) * 130}
                  r="6"
                  fill="var(--accent-fg)"
                />
              </g>

              {/* 中央实时时间读数 */}
              <text
                x="160"
                y="156"
                textAnchor="middle"
                fill="currentColor"
                fontSize="36"
                fontWeight="300"
                fontFamily="Cormorant Garamond, Georgia, serif"
              >
                {String(hour).padStart(2, '0')}:00
              </text>
              <text
                x="160"
                y="180"
                textAnchor="middle"
                fill="currentColor"
                fillOpacity="0.58"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="1.4"
              >
                {countForHour} FRAMES
              </text>
            </svg>
          </div>

          {/* 右侧 6 列：时段光晕 + 放大代表底片 */}
          <div className="relative flex flex-col items-start lg:col-span-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-8 -z-10 rounded-full blur-3xl transition-colors duration-700"
              style={{ backgroundColor: mood.tint }}
            />

            <div className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.22em] text-muted">
              <span style={{ color: 'var(--accent-fg)' }}>{mood.label}</span>
              <span>·</span>
              <span>峰值 {report.rhythm.peakHourLabel}</span>
            </div>

            <div className="mt-1.5 flex items-baseline gap-3">
              <span className="font-display text-5xl font-light tracking-[0.06em] text-ink sm:text-6xl">
                {String(hour).padStart(2, '0')} 时
              </span>
              <span className="font-mono text-sm text-muted">
                {countForHour} 帧
              </span>
            </div>

            {/* 联动代表底片 */}
            {matchedPhoto && (
              <button
                type="button"
                onClick={() => onOpenPhotoById(matchedPhoto.id)}
                className="cotton-mat-frame group mt-5 w-full max-w-[440px] text-left transition hover:border-ink/35"
              >
                <div className="overflow-hidden rounded-[2px] bg-[#121318]">
                  <img
                    src={
                      matchedPhoto.previewDataUrl || matchedPhoto.thumbDataUrl
                    }
                    alt={matchedPhoto.city || matchedPhoto.tag || `${hour}时影像`}
                    className="aspect-[16/10] w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between font-mono text-[10.5px] text-muted">
                  <span>{matchedPhoto.city || matchedPhoto.tag || '时段代表作'}</span>
                  <span>{matchedPhoto.cameraModel || 'Digital'}</span>
                </div>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="glass-panel anim-rise mt-6 w-full max-w-5xl overflow-x-auto p-5 sm:p-7">
          <div className="min-w-[560px]">
            <div className="mb-2.5 grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1.5">
              <div />
              {Array.from({ length: 24 }, (_, h) => (
                <div
                  key={h}
                  className="text-center font-mono text-[10px] text-muted"
                >
                  {h % 6 === 0 ? `${String(h).padStart(2, '0')}h` : ''}
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              {report.rhythm.matrix12x24.map((row, mIdx) => (
                <div
                  key={mIdx}
                  className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] items-center gap-1.5"
                >
                  <span className="font-mono text-[10px] tracking-[0.12em] text-muted">
                    {MONTH_SHORT[mIdx]}
                  </span>
                  {row.map((val, hIdx) => {
                    const photoId =
                      report.rhythm.cellLeadPhotoId[`${mIdx}-${hIdx}`];
                    return (
                      <button
                        key={hIdx}
                        type="button"
                        aria-label={`${MONTH_SHORT[mIdx]} ${hIdx}点 ${val}帧`}
                        onMouseEnter={() =>
                          setHoveredCell({
                            monthShort: MONTH_SHORT[mIdx],
                            hour: hIdx,
                            count: val,
                          })
                        }
                        onMouseLeave={() => setHoveredCell(null)}
                        onClick={() => photoId && onOpenPhotoById(photoId)}
                        className="aspect-square w-full rounded-[2px] transition duration-200 hover:scale-150"
                        style={{
                          backgroundColor:
                            val > 0
                              ? `color-mix(in srgb, var(--accent-fg) ${Math.round((0.32 + (val / maxCell) * 0.68) * 100)}%, transparent)`
                              : 'color-mix(in srgb, var(--ink) 7%, transparent)',
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-3 font-mono text-[11px] text-muted">
            <span>
              {hoveredCell
                ? `${hoveredCell.monthShort} · ${String(hoveredCell.hour).padStart(2, '0')}:00 · ${hoveredCell.count} 帧`
                : `峰值 ${report.rhythm.peakHourLabel}`}
            </span>
            <div className="flex items-center gap-1.5">
              <span>静默</span>
              {[0.12, 0.38, 0.68, 1].map((lv, idx) => (
                <span
                  key={idx}
                  className="h-2.5 w-2.5 rounded-[2px]"
                  style={{
                    backgroundColor:
                      idx === 0
                        ? 'color-mix(in srgb, var(--ink) 8%, transparent)'
                        : `color-mix(in srgb, var(--accent-fg) ${Math.round(lv * 100)}%, transparent)`,
                  }}
                />
              ))}
              <span>高频</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
