import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  FileCode2,
  FileJson,
  FileText,
  Grid2x2,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import {
  exportReportToJson,
  exportReportToMarkdown,
  type TemplateId,
  type YearReport,
} from '@lumenyear/core';
import {
  generateStandaloneHtml,
  TEMPLATE_LIST,
  type TemplateDefinition,
} from '@lumenyear/templates';
import { triggerDownload } from '../../services/platformBridge';
import { soundscape } from '../../services/SoundscapeEngine';
import { TiltCard } from '../TiltCard';
import {
  renderMonthlyGridPoster,
  renderSharePoster,
} from '../PosterRenderer';

interface ActKeepsakeProps {
  report: YearReport;
  template: TemplateDefinition;
  onTemplateChange: (id: TemplateId) => void;
  onTitleChange: (title: string) => void;
}

const KEEPSAKE_META: Record<
  TemplateDefinition['keepsakeStyle'],
  {
    cardClass: string;
    editionLabel: string;
    accentHex: string;
    mutedClass: string;
    borderClass: string;
    isLightCard: boolean;
  }
> = {
  obsidian: {
    cardClass: 'keepsake-obsidian',
    editionLabel: 'ATELIER SILK',
    accentHex: '#D6BC92',
    mutedClass: 'text-[#B3ABA0]',
    borderClass: 'border-[#F4F0E8]/15',
    isLightCard: false,
  },
  'silver-gelatin': {
    cardClass: 'keepsake-silver-gelatin',
    editionLabel: '35MM SILVER',
    accentHex: '#CFA970',
    mutedClass: 'text-[#B2A99B]',
    borderClass: 'border-[#F3EDE2]/15',
    isLightCard: false,
  },
  'aurora-glass': {
    cardClass: 'keepsake-aurora-glass',
    editionLabel: 'NOCTURNE',
    accentHex: '#66C7B4',
    mutedClass: 'text-[#9CB3CF]',
    borderClass: 'border-[#EEF4FA]/15',
    isLightCard: false,
  },
  'cotton-letterpress': {
    cardClass: 'keepsake-cotton-letterpress',
    editionLabel: 'ARCHIVAL COTTON',
    accentHex: '#A3473A',
    mutedClass: 'text-[#61584D]',
    borderClass: 'border-[#1F1B17]/15',
    isLightCard: true,
  },
  'leica-plate': {
    cardClass: 'keepsake-leica-plate',
    editionLabel: 'OPTICAL SPEC',
    accentHex: '#D8A252',
    mutedClass: 'text-[#96A4B4]',
    borderClass: 'border-[#EAF0F4]/15',
    isLightCard: false,
  },
};

/**
 * 典藏卡册（五套物理材质动态切换典藏卡 + 原生 <dialog> 海报实时预览 + 三合一导出）
 */
export const ActKeepsake: React.FC<ActKeepsakeProps> = ({
  report,
  template,
  onTemplateChange,
  onTitleChange,
}) => {
  const [revealed, setRevealed] = useState(false);
  const [ticketTorn, setTicketTorn] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    open: boolean;
    kind: 'share' | 'grid';
    title: string;
    url: string;
    blob: Blob | null;
    filename: string;
  }>({
    open: false,
    kind: 'share',
    title: '',
    url: '',
    blob: null,
    filename: '',
  });
  const previewDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setRevealed(true), 140);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const dlg = previewDialogRef.current;
    if (!dlg) return;
    if (previewState.open) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [previewState.open]);

  useEffect(() => {
    return () => {
      if (previewState.url) URL.revokeObjectURL(previewState.url);
    };
  }, [previewState.url]);

  const closePreview = () => {
    setPreviewState((prev) => ({ ...prev, open: false }));
  };

  const markDone = (key: string) => {
    setDoneKey(key);
    setTimeout(() => setDoneKey((cur) => (cur === key ? null : cur)), 2000);
  };

  const hero = report.heroOfYear ?? report.monthlyHighlights[0]?.hero;
  const baseName = `LumenYear-${report.yearLabel.replace(/\s+/g, '-')}-${template.id}`;
  const ks = KEEPSAKE_META[template.keepsakeStyle] ?? KEEPSAKE_META.obsidian;

  const handleExportHtml = () => {
    setBusyKey('html');
    const html = generateStandaloneHtml(report, template.id);
    triggerDownload(html, `${baseName}.html`, 'text/html;charset=utf-8');
    setBusyKey(null);
    markDone('html');
  };

  const handleExportSharePoster = async () => {
    setBusyKey('poster');
    try {
      const blob = await renderSharePoster(report, template.id);
      triggerDownload(blob, `${baseName}-9x16.png`, 'image/png');
      markDone('poster');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportGridPoster = async () => {
    setBusyKey('grid');
    try {
      const blob = await renderMonthlyGridPoster(report, template.id);
      triggerDownload(blob, `${baseName}-12frames.png`, 'image/png');
      markDone('grid');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePreviewPoster = async (kind: 'share' | 'grid') => {
    const key = kind === 'share' ? 'preview-share' : 'preview-grid';
    setBusyKey(key);
    try {
      const blob =
        kind === 'share'
          ? await renderSharePoster(report, template.id)
          : await renderMonthlyGridPoster(report, template.id);
      if (previewState.url) URL.revokeObjectURL(previewState.url);
      const url = URL.createObjectURL(blob);
      setPreviewState({
        open: true,
        kind,
        title:
          kind === 'share'
            ? `9:16 典藏海报预览 · ${template.zhName}`
            : `十二月总览画册预览 · ${template.zhName}`,
        url,
        blob,
        filename:
          kind === 'share' ? `${baseName}-9x16.png` : `${baseName}-12frames.png`,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportJson = () => {
    const json = exportReportToJson(report, { stripImages: true, pretty: true });
    triggerDownload(
      json,
      `${baseName}-report.json`,
      'application/json;charset=utf-8'
    );
    markDone('json');
  };

  const handleExportMd = () => {
    const md = exportReportToMarkdown(report);
    triggerDownload(md, `${baseName}-summary.md`, 'text/markdown;charset=utf-8');
    markDone('md');
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-start overflow-y-auto px-6 pb-24 pt-16 sm:px-10 lg:justify-center lg:py-14">
      <div className="flex w-full max-w-5xl flex-col items-center gap-8 lg:flex-row lg:items-center lg:justify-between">
        {/* 左侧：随五套流派动态切换物理材质的 3D 典藏卡 */}
        <div className="flex justify-center lg:w-[44%]">
          <TiltCard
            maxTilt={7}
            glareHex={ks.accentHex}
            className={`${ks.cardClass} group relative w-[min(380px,88vw)] overflow-hidden rounded-[12px] p-6 shadow-[0_32px_84px_rgba(10,10,16,0.34)] transition-all duration-700 ${
              revealed
                ? 'scale-100 opacity-100 [transform:rotateY(0deg)]'
                : 'scale-95 opacity-0 [transform:rotateY(18deg)]'
            }`}
          >
            {/* 非棉纸卡片保留单光源珍珠母贝微光折射 */}
            {!ks.isLightCard && (
              <div
                className="pearl-iridescence group-hover:opacity-30"
                aria-hidden="true"
              />
            )}

            {/* 四角精密定位裁切微角标 */}
            <span
              className="pointer-events-none absolute left-2.5 top-2.5 h-2.5 w-2.5 border-l border-t"
              style={{ borderColor: `${ks.accentHex}88` }}
            />
            <span
              className="pointer-events-none absolute right-2.5 top-2.5 h-2.5 w-2.5 border-r border-t"
              style={{ borderColor: `${ks.accentHex}88` }}
            />
            <span
              className="pointer-events-none absolute bottom-2.5 left-2.5 h-2.5 w-2.5 border-b border-l"
              style={{ borderColor: `${ks.accentHex}88` }}
            />
            <span
              className="pointer-events-none absolute bottom-2.5 right-2.5 h-2.5 w-2.5 border-b border-r"
              style={{ borderColor: `${ks.accentHex}88` }}
            />

            {/* 胶片材质顶部微齿孔装饰 */}
            {template.keepsakeStyle === 'silver-gelatin' && (
              <div className="mb-3 flex justify-between opacity-40">
                {Array.from({ length: 10 }, (_, idx) => (
                  <span
                    key={idx}
                    className="h-2 w-1.5 rounded-[1px] border border-[#CFA970]/60"
                  />
                ))}
              </div>
            )}

            <div
              className="relative z-10 flex items-center justify-between font-mono text-[9.5px] tracking-[0.22em]"
              style={{ color: ks.accentHex }}
            >
              <span>LUMENYEAR · {report.yearLabel}</span>
              <span
                className="border px-2 py-0.5 text-[8.5px] tracking-[0.2em]"
                style={{ borderColor: `${ks.accentHex}66` }}
              >
                {ks.editionLabel}
              </span>
            </div>

            {hero && (
              <div
                className={`relative z-10 mt-4 overflow-hidden rounded-[4px] border ${ks.borderClass} bg-[#111217]/30`}
              >
                <img
                  src={hero.previewDataUrl || hero.thumbDataUrl}
                  alt={hero.city || '年度典藏主片'}
                  className="aspect-[16/10] w-full object-cover"
                />
              </div>
            )}

            <div className="relative z-10 mt-4 flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-4xl font-light leading-none tracking-[0.1em]">
                  {report.archetype.zhTitle}
                </h2>
                <div
                  className="mt-1.5 font-display text-sm italic tracking-[0.16em]"
                  style={{ color: ks.accentHex }}
                >
                  {report.archetype.enTitle}
                </div>
              </div>
              <div className="flex gap-1.5">
                {report.chroma.palette.slice(0, 4).map((sw) => (
                  <span
                    key={sw.hex}
                    className={`h-3.5 w-3.5 rounded-full border ${ks.borderClass}`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            <div
              className={`relative z-10 mt-4 grid grid-cols-4 gap-2 border-y ${ks.borderClass} py-3 text-center`}
            >
              <div>
                <div className="font-display text-lg font-light">
                  {report.totalPhotos}
                </div>
                <div className={`mt-0.5 text-[10.5px] tracking-[0.12em] ${ks.mutedClass}`}>
                  快门
                </div>
              </div>
              <div>
                <div className="font-display text-lg font-light">
                  {report.rhythm.peakHourLabel}
                </div>
                <div className={`mt-0.5 text-[10.5px] tracking-[0.12em] ${ks.mutedClass}`}>
                  峰值
                </div>
              </div>
              <div>
                <div className="font-display text-lg font-light">
                  {report.chroma.moodZh.slice(0, 2)}
                </div>
                <div className={`mt-0.5 text-[10.5px] tracking-[0.12em] ${ks.mutedClass}`}>
                  色温
                </div>
              </div>
              <div>
                <div className="font-display text-lg font-light">
                  {report.moments.topFocalLength?.label ??
                    `${report.activeDays}天`}
                </div>
                <div className={`mt-0.5 text-[10.5px] tracking-[0.12em] ${ks.mutedClass}`}>
                  焦段
                </div>
              </div>
            </div>

            <div
              className={`relative z-10 mt-3.5 text-[13px] font-light leading-[1.75] tracking-[0.04em] ${
                ks.isLightCard ? 'text-[#3A342D]' : 'text-[#DED8CC]'
              }`}
            >
              {report.archetype.aiPoem || report.archetype.oneLine}
            </div>
          </TiltCard>
        </div>

        {/* 右侧：标题题签 + 5 套流派材质切换 + 三合一典藏导出与海报预览 */}
        <div className="flex w-full flex-col lg:w-[52%]">
          <label
            htmlFor="lumen-title-input"
            className="font-mono text-[10.5px] tracking-[0.22em] text-muted"
          >
            展览题名
          </label>
          <input
            id="lumen-title-input"
            type="text"
            value={report.titleOverride ?? `光年纪 · ${report.yearLabel}`}
            onChange={(e) => onTitleChange(e.target.value)}
            className="mt-1.5 w-full border-b border-line bg-transparent pb-2 font-display text-3xl font-light tracking-[0.08em] text-ink outline-none placeholder:text-muted focus:border-[var(--accent-fg)] sm:text-4xl"
          />

          {/* 5 套流派色卡 + 流派物理材质一句话注解 */}
          <div className="mt-5 grid grid-cols-5 gap-2">
            {TEMPLATE_LIST.map((tpl) => {
              const active = tpl.id === template.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onTemplateChange(tpl.id)}
                  className={`rounded-[5px] border p-2.5 text-left transition ${
                    active
                      ? 'border-[var(--accent-fg)] ring-1 ring-[var(--accent-fg)]/45'
                      : 'border-line opacity-80 hover:opacity-100'
                  }`}
                  style={{
                    backgroundColor: tpl.tokens.bg,
                    color: tpl.tokens.ink,
                  }}
                >
                  <div className="flex items-center gap-1">
                    <span
                      className="block h-2 w-2 rounded-full"
                      style={{ backgroundColor: tpl.tokens.accent }}
                    />
                    <span
                      className="block h-1.5 w-1.5 rounded-full opacity-70"
                      style={{ backgroundColor: tpl.tokens.accentSecondary }}
                    />
                  </div>
                  <div className="mt-2 font-display text-[13px] tracking-[0.08em]">
                    {tpl.shortLabel}
                  </div>
                </button>
              );
            })}
          </div>

          {/* CTA 单主聚焦 + 三合一导出（海报支持先预览后下载） */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportHtml}
              disabled={busyKey === 'html'}
              className="flex min-h-[58px] items-center justify-between rounded-[6px] bg-[var(--ink)] px-4 py-3 text-left text-[var(--bg)] shadow-md transition hover:opacity-90 sm:col-span-2"
            >
              <div className="flex items-center gap-3">
                <FileCode2 className="h-4 w-4 stroke-[1.5]" />
                <div>
                  <div className="text-[14.5px] font-normal tracking-[0.06em]">
                    导出离线 HTML
                  </div>
                  <div className="font-mono text-[10.5px] opacity-75">
                    14 幕离线画卷
                  </div>
                </div>
              </div>
              {doneKey === 'html' ? (
                <Check className="h-4 w-4" />
              ) : (
                <Download className="h-4 w-4 stroke-[1.5]" />
              )}
            </button>

            <div className="glass-panel flex items-center justify-between px-4 py-3">
              <button
                type="button"
                onClick={handleExportSharePoster}
                disabled={busyKey === 'poster'}
                className="flex flex-1 items-center gap-3 text-left transition hover:opacity-80"
              >
                <ImageIcon className="h-4 w-4 shrink-0 stroke-[1.5] text-[var(--accent-fg)]" />
                <div>
                  <div className="text-[14px] font-normal tracking-[0.05em] text-ink">
                    9:16 典藏海报
                  </div>
                  <div className="font-mono text-[10px] text-muted">
                    1080×1920
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="预览 9:16 典藏海报"
                  title="预览海报"
                  disabled={busyKey === 'preview-share'}
                  onClick={() => void handlePreviewPoster('share')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-muted transition hover:bg-ink/5 hover:text-ink"
                >
                  <Eye className="h-4 w-4 stroke-[1.5]" />
                </button>
                <button
                  type="button"
                  aria-label="下载 9:16 典藏海报"
                  title="下载海报"
                  disabled={busyKey === 'poster'}
                  onClick={() => void handleExportSharePoster()}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-muted transition hover:bg-ink/5 hover:text-ink"
                >
                  {doneKey === 'poster' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Download className="h-4 w-4 stroke-[1.5]" />
                  )}
                </button>
              </div>
            </div>

            <div className="glass-panel flex items-center justify-between px-4 py-3">
              <button
                type="button"
                onClick={handleExportGridPoster}
                disabled={busyKey === 'grid'}
                className="flex flex-1 items-center gap-3 text-left transition hover:opacity-80"
              >
                <Grid2x2 className="h-4 w-4 shrink-0 stroke-[1.5] text-[var(--accent-fg)]" />
                <div>
                  <div className="text-[14px] font-normal tracking-[0.05em] text-ink">
                    十二月总览长图
                  </div>
                  <div className="font-mono text-[10px] text-muted">
                    1600×2200
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="预览十二月总览长图"
                  title="预览长图"
                  disabled={busyKey === 'preview-grid'}
                  onClick={() => void handlePreviewPoster('grid')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-muted transition hover:bg-ink/5 hover:text-ink"
                >
                  <Eye className="h-4 w-4 stroke-[1.5]" />
                </button>
                <button
                  type="button"
                  aria-label="下载十二月总览长图"
                  title="下载长图"
                  disabled={busyKey === 'grid'}
                  onClick={() => void handleExportGridPoster()}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-muted transition hover:bg-ink/5 hover:text-ink"
                >
                  {doneKey === 'grid' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Download className="h-4 w-4 stroke-[1.5]" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-6">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 border-b border-line pb-1 font-mono text-[11px] tracking-[0.16em] text-muted transition hover:border-ink hover:text-ink"
            >
              {doneKey === 'json' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <FileJson className="h-3.5 w-3.5 stroke-[1.5]" />
              )}
              <span>导出 JSON</span>
            </button>
            <button
              type="button"
              onClick={handleExportMd}
              className="inline-flex items-center gap-1.5 border-b border-line pb-1 font-mono text-[11px] tracking-[0.16em] text-muted transition hover:border-ink hover:text-ink"
            >
              {doneKey === 'md' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <FileText className="h-3.5 w-3.5 stroke-[1.5]" />
              )}
              <span>导出 MARKDOWN</span>
            </button>
          </div>

          {/* 彩蛋互动：可沿虚线齿孔撕下的年度观展纪念票根 */}
          <div className="mt-5 w-full">
            <div className="relative flex w-full items-stretch rounded-[6px] border border-line bg-[var(--elevated)]/90">
              <div className="flex flex-1 flex-col justify-center rounded-l-[6px] px-4 py-3 text-left">
                <div className="font-mono text-[10px] tracking-[0.2em] text-muted">
                  ADMIT ONE · LUMENYEAR {report.yearLabel}
                </div>
                <div className="mt-0.5 flex items-baseline gap-2.5">
                  <span className="font-display text-[17px] tracking-[0.08em] text-ink">
                    年度观展纪念票
                  </span>
                  <span className="font-mono text-[10px] text-muted">
                    {report.totalPhotos} FRAMES
                  </span>
                </div>
              </div>

              {/* 锯齿虚线折痕 */}
              <div
                aria-hidden="true"
                className="relative w-px border-l border-dashed border-ink/25"
              >
                <span className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full border border-line bg-[var(--bg)]" />
                <span className="absolute -bottom-1.5 -left-1.5 h-3 w-3 rounded-full border border-line bg-[var(--bg)]" />
              </div>

              <button
                type="button"
                data-cursor={ticketTorn ? '已收藏' : '撕下'}
                onClick={() => {
                  if (ticketTorn) return;
                  setTicketTorn(true);
                  soundscape.playPaperTear();
                  soundscape.playStampThud();
                }}
                className={`flex w-28 shrink-0 flex-col items-center justify-center rounded-r-[6px] px-3 py-2.5 text-center transition-all duration-500 ${
                  ticketTorn
                    ? 'border border-dashed border-line bg-[var(--elevated)] shadow-md'
                    : ''
                }`}
                style={{
                  transform: ticketTorn
                    ? 'translate3d(10px, 4px, 0) rotate(5deg)'
                    : 'none',
                  opacity: ticketTorn ? 0.92 : 1,
                }}
              >
                {ticketTorn ? (
                  <span className="rounded-[2px] border border-[#B33C2C] px-2 py-0.5 font-mono text-[10px] tracking-[0.16em] text-[#B33C2C]">
                    已珍藏
                  </span>
                ) : (
                  <>
                    <span className="font-display text-[13px] tracking-[0.14em] text-ink">
                      撕下副券
                    </span>
                    <span className="mt-0.5 font-mono text-[9.5px] tracking-[0.14em] text-muted">
                      NO. {String(report.activeDays).padStart(3, '0')}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 原生 <dialog> 海报实时高清预览弹窗 */}
      <dialog
        ref={previewDialogRef}
        className="lumen-dialog w-[min(640px,92vw)]"
        onCancel={(e) => {
          e.preventDefault();
          closePreview();
        }}
        onClick={(e) => {
          if (e.target === previewDialogRef.current) closePreview();
        }}
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <div className="font-display text-lg tracking-[0.1em] text-ink">
              {previewState.title}
            </div>
            <button
              type="button"
              aria-label="关闭海报预览"
              onClick={closePreview}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition hover:border-ink hover:text-ink"
            >
              <X className="h-4 w-4 stroke-[1.5]" />
            </button>
          </div>

          {previewState.url && (
            <div className="mt-4 flex justify-center rounded-[6px] border border-line bg-[#111217]/90 p-3">
              <img
                src={previewState.url}
                alt={previewState.title}
                className="max-h-[68vh] w-auto rounded-[3px] object-contain shadow-2xl"
              />
            </div>
          )}

          <div className="mt-5 flex justify-end gap-3">
            <button
              type="button"
              onClick={closePreview}
              className="min-h-[40px] rounded-[4px] border border-line px-5 py-2 text-[13px] tracking-[0.12em] text-muted transition hover:border-ink hover:text-ink"
            >
              关闭
            </button>
            {previewState.blob && (
              <button
                type="button"
                onClick={() => {
                  if (previewState.blob) {
                    triggerDownload(
                      previewState.blob,
                      previewState.filename,
                      'image/png'
                    );
                    markDone(
                      previewState.kind === 'share' ? 'poster' : 'grid'
                    );
                  }
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[4px] bg-[var(--ink)] px-5 py-2 text-[13px] tracking-[0.12em] text-[var(--bg)] transition hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5 stroke-[1.5]" />
                <span>保存高清原图</span>
              </button>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
};
