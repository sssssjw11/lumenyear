import React from 'react';
import type { AnalysisProgress } from '../services/browserAnalyzer';

interface ScanningOverlayProps {
  progress: AnalysisProgress;
}

const PHASES: Array<{ id: AnalysisProgress['phase']; label: string }> = [
  { id: 'EXIF', label: '解析光学参数' },
  { id: 'CHROMA', label: '提取年度色谱' },
  { id: 'CURATE', label: '甄选月度佳作' },
];

export const ScanningOverlay: React.FC<ScanningOverlayProps> = ({
  progress,
}) => {
  const pct =
    progress.total > 0
      ? Math.min(100, Math.round((progress.current / progress.total) * 100))
      : 0;
  const radius = 68;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  return (
    <div className="relative z-20 flex min-h-screen flex-col items-center justify-center px-6">
      <div className="mb-6 font-mono text-[11px] tracking-[0.26em] text-muted">
        暗房本地显影 · 零云端上传
      </div>

      {/* 精密光学光圈进度环（12 道镜头光圈刻度 + 真实进度驱动） */}
      <div className="relative flex h-48 w-48 items-center justify-center">
        <svg
          viewBox="0 0 180 180"
          className="absolute inset-0 h-full w-full -rotate-90"
        >
          {/* 外圈 12 道镜头精密分度刻线 */}
          {Array.from({ length: 12 }, (_, idx) => {
            const ang = (idx * 30 * Math.PI) / 180;
            const x1 = 90 + Math.cos(ang) * 77;
            const y1 = 90 + Math.sin(ang) * 77;
            const x2 = 90 + Math.cos(ang) * 82;
            const y2 = 90 + Math.sin(ang) * 82;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--line)"
                strokeWidth={idx % 3 === 0 ? '1.3' : '0.8'}
              />
            );
          })}
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke="var(--line)"
            strokeWidth="1.2"
          />
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke="var(--accent-fg)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-300 ease-out"
          />
        </svg>
        {progress.previewThumb ? (
          <img
            src={progress.previewThumb}
            alt="正在显影的影像预览"
            className="h-24 w-24 rounded-full border border-line object-cover shadow-xl transition duration-300"
          />
        ) : (
          <div className="font-display text-3xl font-light text-ink">
            {pct}%
          </div>
        )}
      </div>

      <div className="mt-7 font-display text-5xl font-light tracking-[0.04em] text-ink">
        {String(pct).padStart(2, '0')}
        <span className="ml-1 text-xl text-muted">%</span>
      </div>

      <div className="mt-4 flex items-center gap-6 text-[13.5px] tracking-[0.14em]">
        {PHASES.map((ph, idx) => {
          const curIdx = PHASES.findIndex((p) => p.id === progress.phase);
          const active = idx === curIdx;
          const passed = idx < curIdx;
          return (
            <span
              key={ph.id}
              className="transition"
              style={{
                color: active
                  ? 'var(--accent-fg)'
                  : passed
                    ? 'var(--ink)'
                    : 'var(--muted)',
                opacity: active || passed ? 1 : 0.48,
              }}
            >
              {ph.label}
            </span>
          );
        })}
      </div>

      <div className="mt-4 font-mono text-[11px] tracking-[0.2em] text-muted">
        已显影 {progress.current} / {progress.total || '--'} 帧
      </div>
    </div>
  );
};
