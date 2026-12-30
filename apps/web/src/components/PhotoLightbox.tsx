import React, { useEffect, useRef } from 'react';
import { Check, ChevronLeft, ChevronRight, MapPin, X } from 'lucide-react';
import type { MonthlyHighlight, PhotoMeta } from '@lumenyear/core';

interface PhotoLightboxProps {
  open: boolean;
  photo: PhotoMeta | null;
  highlight?: MonthlyHighlight | null;
  onClose: () => void;
  onSelectHero?: (month: number, photoId: string) => void;
}

/** 原生 <dialog> 美术馆灯箱（焦点锁定、Esc 退出、EXIF 精密铭牌、备选底片键盘与点击快速切换） */
export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({
  open,
  photo,
  highlight,
  onClose,
  onSelectHero,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && photo) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open, photo]);

  const candidates = highlight?.candidates ?? [];
  const curCandIdx = photo ? candidates.findIndex((c) => c.id === photo.id) : -1;

  const stepCandidate = (delta: number) => {
    if (!highlight || !onSelectHero || candidates.length <= 1 || curCandIdx < 0)
      return;
    const next =
      candidates[(curCandIdx + delta + candidates.length) % candidates.length];
    if (next) onSelectHero(highlight.month, next.id);
  };

  useEffect(() => {
    if (!open || candidates.length <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepCandidate(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepCandidate(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, curCandIdx, candidates.length]);

  const dt = photo ? new Date(photo.capturedAt) : null;
  const dateLabel = dt
    ? `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, '0')}.${String(dt.getDate()).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
    : '';

  return (
    <dialog
      ref={dialogRef}
      className="lumen-dialog w-[min(940px,94vw)]"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      {photo && (
        <div className="p-5 sm:p-7">
          <div className="mb-4 flex items-center justify-between gap-4 border-b border-line pb-3.5">
            <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] tracking-[0.18em] text-muted">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: photo.dominantHex }}
              />
              <span className="text-ink">
                {highlight
                  ? `${String(highlight.month).padStart(2, '0')} ${highlight.monthShort}`
                  : '影像赏析'}
              </span>
              {photo.city && (
                <span className="inline-flex items-center gap-1 text-ink/85">
                  <MapPin className="h-3 w-3 stroke-[1.5]" />
                  {photo.city}
                </span>
              )}
              <span>{dateLabel}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭灯箱"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition hover:border-ink hover:text-ink"
            >
              <X className="h-4 w-4 stroke-[1.5]" />
            </button>
          </div>

          <div className="relative overflow-hidden rounded-[6px] border border-line bg-[#111217] p-2 sm:p-3">
            <img
              src={photo.previewDataUrl || photo.thumbDataUrl}
              alt={photo.tag || photo.filename}
              className="mx-auto max-h-[56vh] w-full rounded-[3px] object-contain"
            />
            {highlight && candidates.length > 1 && onSelectHero && (
              <>
                <button
                  type="button"
                  onClick={() => stepCandidate(-1)}
                  aria-label="上一张备选底片"
                  className="absolute left-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#F6F2EA]/25 bg-[#111217]/70 text-[#F6F2EA] backdrop-blur-sm transition hover:bg-[#111217]/90"
                >
                  <ChevronLeft className="h-4 w-4 stroke-[1.5]" />
                </button>
                <button
                  type="button"
                  onClick={() => stepCandidate(1)}
                  aria-label="下一张备选底片"
                  className="absolute right-3 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#F6F2EA]/25 bg-[#111217]/70 text-[#F6F2EA] backdrop-blur-sm transition hover:bg-[#111217]/90"
                >
                  <ChevronRight className="h-4 w-4 stroke-[1.5]" />
                </button>
              </>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 font-mono text-[12px] text-muted">
            <div className="flex flex-wrap items-center gap-3">
              {photo.tag && (
                <span className="font-display text-base text-ink">
                  {photo.tag}
                </span>
              )}
              {photo.cameraModel && <span>{photo.cameraModel}</span>}
              {photo.focalLength35mm && <span>{photo.focalLength35mm}mm</span>}
              {photo.aperture && <span>f/{photo.aperture}</span>}
              {photo.shutterSpeed && <span>{photo.shutterSpeed}</span>}
              {photo.iso && <span>ISO {photo.iso}</span>}
            </div>
            <div className="flex items-center gap-2">
              {photo.palette.map((hex) => (
                <span
                  key={hex}
                  title={hex}
                  className="h-3.5 w-3.5 rounded-full border border-ink/20"
                  style={{ backgroundColor: hex }}
                />
              ))}
              <span className="ml-2 text-ink">
                美学指数 {photo.aestheticScore}
              </span>
            </div>
          </div>

          {/* 当月 Top 5 候选切换 */}
          {highlight && candidates.length > 1 && onSelectHero && (
            <div className="mt-5 border-t border-line pt-4">
              <div className="mb-2.5 flex items-center justify-between text-[12px] tracking-[0.14em] text-muted">
                <span>当月备选底片（点击或按左右键切换封面）</span>
                <span className="font-mono text-[11px]">
                  {curCandIdx + 1} / {candidates.length}
                </span>
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                {candidates.map((cand) => {
                  const isHero = cand.id === highlight.hero.id;
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => onSelectHero(highlight.month, cand.id)}
                      className={`relative shrink-0 overflow-hidden rounded-[4px] border transition ${
                        isHero
                          ? 'border-[var(--accent-fg)] ring-1 ring-[var(--accent-fg)]'
                          : 'border-line opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={cand.thumbDataUrl || cand.previewDataUrl}
                        alt={cand.filename}
                        className="h-16 w-24 object-cover"
                      />
                      <span className="absolute bottom-1 left-1 rounded-[2px] bg-[#111217]/75 px-1.5 py-0.5 font-mono text-[10px] text-[#F6F2EA]">
                        {cand.aestheticScore}
                      </span>
                      {isHero && (
                        <span
                          className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full text-[#FAF6EE]"
                          style={{ backgroundColor: 'var(--accent-fg)' }}
                        >
                          <Check className="h-2.5 w-2.5 stroke-[2.5]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
};
