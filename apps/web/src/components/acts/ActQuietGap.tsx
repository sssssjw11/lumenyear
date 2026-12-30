import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Wind } from 'lucide-react';
import type { YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../../services/SoundscapeEngine';

interface ActQuietGapProps {
  report: YearReport;
  template: TemplateDefinition;
  onOpenPhotoById: (id: string) => void;
}

/**
 * 第 13 幕 · 留白重逢（QQ 音乐招牌「最长静默 X 天后的重逢」暗房磨砂薄雾指尖擦拭显影）
 */
export const ActQuietGap: React.FC<ActQuietGapProps> = ({
  report,
  onOpenPhotoById,
}) => {
  const gap = report.moments.quietestGapDays;
  const fogCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wipingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const strokeCountRef = useRef(0);
  const [clearPct, setClearPct] = useState(0);
  const [dissolving, setDissolving] = useState(false);
  const [fullyCleared, setFullyCleared] = useState(false);

  const reunionPhoto = useMemo(() => {
    const mid =
      report.monthlyHighlights[Math.floor(report.monthlyHighlights.length / 2)];
    const fallback = report.heroOfYear ?? mid?.hero;
    return fallback;
  }, [report]);

  // 初始化暗房磨砂雾面层
  useEffect(() => {
    const canvas = fogCanvasRef.current;
    if (!canvas || fullyCleared) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(18, 24, 34, 0.94)');
    g.addColorStop(0.5, 'rgba(26, 33, 46, 0.92)');
    g.addColorStop(1, 'rgba(14, 18, 26, 0.95)');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 柔和雾斑肌理
    for (let i = 0; i < 16; i++) {
      const cx = Math.random() * w;
      const cy = Math.random() * h;
      const r = 60 + Math.random() * 140;
      const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      rg.addColorStop(0, 'rgba(166, 186, 212, 0.14)');
      rg.addColorStop(1, 'rgba(166, 186, 212, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    ctx.fillStyle = 'rgba(236, 230, 220, 0.72)';
    ctx.font = '300 28px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('轻 拭 显 影', w / 2, h / 2 + 8);
  }, [fullyCleared]);

  const finishReveal = () => {
    if (dissolving || fullyCleared) return;
    setClearPct(100);
    setDissolving(true);
    soundscape.playWindRipple();
    window.setTimeout(() => setFullyCleared(true), 520);
  };

  const computeClearedRatio = () => {
    const canvas = fogCanvasRef.current;
    if (!canvas || fullyCleared || dissolving) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let cleared = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 48) {
      total += 1;
      if (data[i] < 90) cleared += 1;
    }
    const pct = total > 0 ? Math.min(100, Math.round((cleared / total) * 100)) : 0;
    setClearPct(pct);
    if (pct >= 52) {
      finishReveal();
    }
  };

  const wipeAt = (clientX: number, clientY: number) => {
    const canvas = fogCanvasRef.current;
    if (!canvas || fullyCleared || dissolving) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.globalCompositeOperation = 'destination-out';
    const prev = lastPtRef.current;
    if (prev) {
      // 连续线段插值笔触，无论滑动多快都丝滑连贯无断珠
      const dist = Math.hypot(x - prev.x, y - prev.y);
      const steps = Math.max(1, Math.ceil(dist / 14));
      for (let s = 1; s <= steps; s++) {
        const ix = prev.x + ((x - prev.x) * s) / steps;
        const iy = prev.y + ((y - prev.y) * s) / steps;
        const rg = ctx.createRadialGradient(ix, iy, 10, ix, iy, 62);
        rg.addColorStop(0, 'rgba(0,0,0,1)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(ix, iy, 62, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const rg = ctx.createRadialGradient(x, y, 10, x, y, 62);
      rg.addColorStop(0, 'rgba(0,0,0,1)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, 62, 0, Math.PI * 2);
      ctx.fill();
    }
    lastPtRef.current = { x, y };
    soundscape.playScratchTick();
    strokeCountRef.current += 1;
    if (strokeCountRef.current % 5 === 0) computeClearedRatio();
  };

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center px-5 pb-16 pt-16 text-[#F5EFE6] sm:px-10"
      style={{
        background:
          'radial-gradient(60% 60% at 50% 42%, #182130 0%, #0A0E16 100%)',
      }}
    >
      <div className="mb-4 flex w-full max-w-5xl flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[11px] tracking-[0.26em] text-[#9AC2DE]">
            {gap.fromDate} - {gap.toDate}
          </div>
          <h2 className="mt-1 font-display text-3xl font-light tracking-[0.12em] text-[#F5EFE6] sm:text-4xl">
            安静的 {gap.days} 天
          </h2>
        </div>

        <button
          type="button"
          onClick={finishReveal}
          className="liquid-glass-clear liquid-glass-dark inline-flex items-center gap-2 rounded-full px-4 py-1.5 font-mono text-[11px] tracking-[0.18em] text-[#F5EFE6]/90 transition active:scale-95"
        >
          <Wind className="h-3.5 w-3.5 stroke-[1.6]" />
          <span>{fullyCleared || dissolving ? '已显影' : '拂散'}</span>
        </button>
      </div>

      {/* 暗房薄雾擦拭显影画幅（放大至 58vh / max-w-5xl） */}
      <div className="relative h-[min(58vh,480px)] w-full max-w-5xl overflow-hidden rounded-[10px] border border-[#F5EFE6]/15 bg-[#0D121B] shadow-[0_36px_90px_rgba(4,6,12,0.7)]">
        {reunionPhoto && (
          <img
            src={reunionPhoto.previewDataUrl || reunionPhoto.thumbDataUrl}
            alt={reunionPhoto.city || reunionPhoto.tag || '重逢之帧'}
            onClick={() => fullyCleared && onOpenPhotoById(reunionPhoto.id)}
            className={`h-full w-full object-cover transition-transform duration-700 ${
              fullyCleared || dissolving ? 'cursor-pointer scale-100' : 'scale-[1.03]'
            }`}
          />
        )}

        {!fullyCleared && (
          <canvas
            ref={fogCanvasRef}
            width={820}
            height={440}
            data-cursor="擦雾"
            data-cursor-mode="grab"
            aria-label="擦散暗房雾气显影重逢照片"
            className={`absolute inset-0 h-full w-full cursor-crosshair touch-none transition-all duration-500 ${
              dissolving ? 'pointer-events-none scale-105 opacity-0' : 'opacity-100'
            }`}
            onPointerDown={(e) => {
              wipingRef.current = true;
              lastPtRef.current = null;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              wipeAt(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!wipingRef.current) return;
              wipeAt(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              wipingRef.current = false;
              lastPtRef.current = null;
              computeClearedRatio();
            }}
            onPointerCancel={() => {
              wipingRef.current = false;
              lastPtRef.current = null;
            }}
          />
        )}

        {(fullyCleared || dissolving) && reunionPhoto && (
          <div className="liquid-glass-clear liquid-glass-dark anim-rise pointer-events-none absolute bottom-4 left-4 rounded-[12px] px-4 py-2.5 sm:bottom-6 sm:left-6">
            <div className="font-display text-xl tracking-[0.1em] text-[#F5EFE6]">
              {reunionPhoto.city || reunionPhoto.tag || '久违的快门'}
            </div>
          </div>
        )}
      </div>

      {/* 底部极细显影进度丝线 */}
      <div className="mt-4 flex w-full max-w-5xl items-center gap-4">
        <div className="h-[1.5px] flex-1 overflow-hidden rounded-full bg-[#F5EFE6]/15">
          <div
            className="h-full rounded-full bg-[#E5A95C] transition-all duration-300"
            style={{ width: `${fullyCleared || dissolving ? 100 : clearPct}%` }}
          />
        </div>
        <span className="shrink-0 font-mono text-[11px] tabular-nums tracking-[0.18em] text-[#F5EFE6]/65">
          {fullyCleared || dissolving ? '100%' : `${clearPct}%`}
        </span>
      </div>
    </div>
  );
};
