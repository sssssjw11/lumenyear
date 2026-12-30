import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  ImagePlus,
  Rows3,
  Sparkles,
  SquareStack,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AiProviderConfig,
  MonthlyHighlight,
  PhotoMeta,
  TemplateId,
  YearReport,
} from '@lumenyear/core';
import { TEMPLATE_LIST, type TemplateDefinition } from '@lumenyear/templates';
import { soundscape } from '../services/SoundscapeEngine';
import {
  createSpring,
  prefersReducedMotion,
  SPRING_PRESETS,
  stepSpring,
} from '../services/springPhysics';
import { PhotoLightbox } from './PhotoLightbox';
import { LiquidGlass } from './LiquidGlass';
import { useMagnetic } from '../services/magnetic';
import { ActEnvelopeOpen } from './acts/ActEnvelopeOpen';
import { ActOverture } from './acts/ActOverture';
import { ActGenome } from './acts/ActGenome';
import { ActRhythmClock } from './acts/ActRhythmClock';
import { ActCalendar } from './acts/ActCalendar';
import { ActHeroReveal } from './acts/ActHeroReveal';
import { ActCharms } from './acts/ActCharms';
import { ActDiscAndStack } from './acts/ActDiscAndStack';
import { ActWarpGallery } from './acts/ActWarpGallery';
import { ActTwelveFrames } from './acts/ActTwelveFrames';
import { ActSeasons } from './acts/ActSeasons';
import { ActExtremes } from './acts/ActExtremes';
import { ActQuietGap } from './acts/ActQuietGap';
import { ActNocturneLamp } from './acts/ActNocturneLamp';
import { ActOpticsLab } from './acts/ActOpticsLab';
import { ActGlobeAtlas } from './acts/ActGlobeAtlas';
import { ActHonors } from './acts/ActHonors';
import { ActKeepsake } from './acts/ActKeepsake';

interface StoryExperienceProps {
  report: YearReport;
  template: TemplateDefinition;
  aiConfig: AiProviderConfig;
  onTemplateChange: (id: TemplateId) => void;
  onAccentShift: (accent: string, secondary?: string) => void;
  onSelectHero: (month: number, photoId: string) => void;
  onTitleChange: (title: string) => void;
  onRunAiPolish: () => Promise<void>;
  onResetToHome: () => void;
  onPickLocalPhotos?: () => void;
  onOpenAtelierLab?: () => void;
  onFullCanvasActChange?: (active: boolean) => void;
  onPulse: () => void;
}

export type ActMood = '' | 'noir' | 'midnight' | 'cosmos';

/** 18 幕 QQ 音乐级四乐章完整叙事结构 */
const ACT_DEFS: Array<{
  title: string;
  enShort: string;
  chapter: string;
  mood: ActMood;
  forceInverse?: boolean;
}> = [
  { title: '时光拆封', enShort: 'OPENING', chapter: '启封', mood: '' },
  { title: '年度序幕', enShort: 'OVERTURE', chapter: '启封', mood: '' },
  { title: '光学基因', enShort: 'GENOME', chapter: '启封', mood: '' },
  { title: '昼夜节律', enShort: 'RHYTHM', chapter: '启封', mood: '' },
  { title: '时光月历', enShort: 'CALENDAR', chapter: '启封', mood: '' },
  { title: '年度之帧', enShort: 'FRAME', chapter: '高光', mood: 'noir' },
  { title: '拾光挂饰', enShort: 'CHARMS', chapter: '高光', mood: '' },
  { title: '黑胶画册', enShort: 'ATELIER', chapter: '高光', mood: '' },
  { title: '时空星门', enShort: 'PORTAL', chapter: '高光', mood: 'noir', forceInverse: true },
  { title: '十二月帧', enShort: 'TWELVE', chapter: '高光', mood: '' },
  { title: '四季邮札', enShort: 'SEASONS', chapter: '深水', mood: '', forceInverse: true },
  { title: '晨昏两极', enShort: 'EXTREMES', chapter: '深水', mood: 'noir', forceInverse: true },
  { title: '留白重逢', enShort: 'SILENCE', chapter: '深水', mood: 'midnight', forceInverse: true },
  { title: '子夜台灯', enShort: 'NOCTURNE', chapter: '深水', mood: 'midnight' },
  { title: '光学拍档', enShort: 'OPTICS', chapter: '典藏', mood: 'noir', forceInverse: true },
  { title: '经纬星图', enShort: 'ATLAS', chapter: '典藏', mood: 'cosmos' },
  { title: '年度铭章', enShort: 'HONORS', chapter: '典藏', mood: '' },
  { title: '典藏卡册', enShort: 'KEEPSAKE', chapter: '典藏', mood: '' },
];

export const StoryExperience: React.FC<StoryExperienceProps> = ({
  report,
  template,
  onTemplateChange,
  onAccentShift,
  onSelectHero,
  onTitleChange,
  onResetToHome,
  onPickLocalPhotos,
  onOpenAtelierLab,
  onFullCanvasActChange,
  onPulse,
}) => {
  const [actIdx, setActIdx] = useState(0);
  const [exitingAct, setExitingAct] = useState<{
    idx: number;
    dir: 1 | -1;
    key: number;
  } | null>(null);
  const [actDir, setActDir] = useState<1 | -1>(1);
  const [shutterSweepKey, setShutterSweepKey] = useState(0);
  const [chapterCard, setChapterCard] = useState<{
    key: number;
    chapter: string;
    index: number;
  } | null>(null);
  const [scrollMode, setScrollMode] = useState(false);
  const [soundOn, setSoundOn] = useState(soundscape.isEnabled());
  const [lightboxState, setLightboxState] = useState<{
    open: boolean;
    photo: PhotoMeta | null;
    highlight: MonthlyHighlight | null;
  }>({ open: false, photo: null, highlight: null });

  const transitionSeqRef = useRef(0);
  const exitTimerRef = useRef<number | null>(null);
  const chapterTimerRef = useRef<number | null>(null);
  const archiveBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevActBtnRef = useRef<HTMLButtonElement | null>(null);
  const nextActBtnRef = useRef<HTMLButtonElement | null>(null);
  useMagnetic(archiveBtnRef, 0.18);
  useMagnetic(prevActBtnRef, 0.18);
  useMagnetic(nextActBtnRef, 0.18);
  const wheelLockRef = useRef(false);
  const wheelTensionRef = useRef(0);
  const wheelDecayTimerRef = useRef<number | null>(null);
  const wheelLastFlipAtRef = useRef(0);
  const wheelLastPeakRef = useRef(0);
  const stageTensionElRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // 顶栏 Liquid Glass 物理弹簧滑行指示片引用
  const navRef = useRef<HTMLElement | null>(null);
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const pillSpringRef = useRef({
    x: createSpring(0),
    w: createSpring(0),
    ready: false,
    raf: 0,
    lastTs: 0,
  });

  // 驱动顶栏 Liquid Glass 透镜片在 5 套模板间物理弹性滑行（Travel 动词）
  useLayoutEffect(() => {
    const btn = tabBtnRefs.current[template.id];
    const pill = pillRef.current;
    if (!btn || !pill) return;

    const targetX = btn.offsetLeft;
    const targetW = btn.offsetWidth;
    const ps = pillSpringRef.current;

    if (!ps.ready || prefersReducedMotion()) {
      ps.x.value = ps.x.target = targetX;
      ps.w.value = ps.w.target = targetW;
      ps.ready = true;
      pill.style.transform = `translate3d(${targetX}px, 0, 0)`;
      pill.style.width = `${targetW}px`;
      pill.style.opacity = '1';
      return;
    }

    ps.x.target = targetX;
    ps.w.target = targetW;
    if (ps.raf) cancelAnimationFrame(ps.raf);
    ps.lastTs = performance.now();

    const step = (now: number) => {
      const dt = (now - ps.lastTs) / 1000;
      ps.lastTs = now;
      const movingX = stepSpring(ps.x, dt, SPRING_PRESETS.liquidPill, 0.12);
      const movingW = stepSpring(ps.w, dt, SPRING_PRESETS.liquidPill, 0.12);
      // 根据横向滑行速度施加微妙液态水平拉伸感（最多 ±3.5%）
      const stretch = Math.min(0.035, Math.abs(ps.x.velocity) * 0.000045);
      pill.style.transform = `translate3d(${ps.x.value.toFixed(1)}px, 0, 0) scaleX(${(1 + stretch).toFixed(4)}) scaleY(${(1 - stretch * 0.5).toFixed(4)})`;
      pill.style.width = `${ps.w.value.toFixed(1)}px`;
      pill.style.opacity = '1';
      if (movingX || movingW) {
        ps.raf = requestAnimationFrame(step);
      }
    };
    ps.raf = requestAnimationFrame(step);
    return () => {
      if (ps.raf) cancelAnimationFrame(ps.raf);
    };
  }, [template.id, actIdx]);

  // 尊重模板暗幕策略：仅 allowMoodOverride=true 的昼夜协奏模板覆写暗色氛围
  useEffect(() => {
    const mood =
      scrollMode || !template.allowMoodOverride
        ? ''
        : ACT_DEFS[actIdx]?.mood ?? '';
    document.documentElement.dataset.mood = mood;
    return () => {
      document.documentElement.dataset.mood = '';
    };
  }, [actIdx, scrollMode, template.allowMoodOverride]);

  // 通知外层 App 在全屏 WebGL 3D 幕（09 时空星门 / 15 光学拍档）暂停背后的 2D ParticleStage
  useEffect(() => {
    const isFull3d = !scrollMode && (actIdx === 8 || actIdx === 14);
    onFullCanvasActChange?.(isFull3d);
    return () => onFullCanvasActChange?.(false);
  }, [actIdx, scrollMode, onFullCanvasActChange]);

  // 长卷滚动模式下自动追踪当前进入视口的章节
  useEffect(() => {
    if (!scrollMode || !scrollContainerRef.current) return;
    const container = scrollContainerRef.current;
    const sections = Array.from(
      container.querySelectorAll<HTMLElement>('section[data-scroll-act]')
    );
    if (sections.length === 0) return;
    const io = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestIdx = Number(entry.target.getAttribute('data-scroll-act'));
          }
        }
        if (bestIdx >= 0) setActIdx(bestIdx);
      },
      { root: container, threshold: [0.35, 0.6] }
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [scrollMode]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      if (chapterTimerRef.current) window.clearTimeout(chapterTimerRef.current);
      if (wheelDecayTimerRef.current)
        window.clearTimeout(wheelDecayTimerRef.current);
    };
  }, []);

  const applyStageTension = (px: number) => {
    const el = stageTensionElRef.current;
    if (!el || prefersReducedMotion()) return;
    el.style.transform =
      Math.abs(px) < 0.5 ? '' : `translate3d(0, ${px.toFixed(1)}px, 0)`;
  };

  const goAct = (next: number) => {
    const clamped = Math.max(0, Math.min(ACT_DEFS.length - 1, next));
    if (clamped === actIdx) return;

    const dir: 1 | -1 = clamped > actIdx ? 1 : -1;
    const prevMood =
      template.allowMoodOverride ? ACT_DEFS[actIdx]?.mood ?? '' : '';
    const nextMood =
      template.allowMoodOverride ? ACT_DEFS[clamped]?.mood ?? '' : '';
    const crossDayNight =
      prevMood !== nextMood || actIdx === 10 || clamped === 10 || actIdx === 8 || clamped === 8;

    // 保留旧幕 390ms 参与纯 GPU 景深退场（同步 index.css 380ms 曲线）
    if (!prefersReducedMotion()) {
      transitionSeqRef.current += 1;
      setExitingAct({ idx: actIdx, dir, key: transitionSeqRef.current });
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = window.setTimeout(() => {
        setExitingAct(null);
      }, 390);
      if (crossDayNight) {
        setShutterSweepKey((k) => k + 1);
      }
      const prevChapter = ACT_DEFS[actIdx]?.chapter;
      const nextChapter = ACT_DEFS[clamped]?.chapter;
      if (nextChapter && prevChapter !== nextChapter) {
        const romanIdx = ['启封', '高光', '深水', '典藏'].indexOf(nextChapter);
        setChapterCard({
          key: transitionSeqRef.current,
          chapter: nextChapter,
          index: Math.max(0, romanIdx),
        });
        if (chapterTimerRef.current) window.clearTimeout(chapterTimerRef.current);
        chapterTimerRef.current = window.setTimeout(() => {
          setChapterCard(null);
        }, 1150);
      }
    }

    setActDir(dir);
    setActIdx(clamped);
    wheelTensionRef.current = 0;
    applyStageTension(0);
    soundscape.playTransition(dir);
    if (crossDayNight) soundscape.playShutter();
    onPulse();
    if (clamped === 0 || clamped === 1 || clamped === ACT_DEFS.length - 1) {
      onAccentShift(template.tokens.accent, template.tokens.accentSecondary);
    }
  };

  // 键盘 + 跟手阻尼张力滚轮翻幕（轻推带橡胶物理阻力反馈，跨阈值丝滑交错翻幕）
  useEffect(() => {
    if (scrollMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (lightboxState.open) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        goAct(actIdx + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        goAct(actIdx - 1);
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (lightboxState.open || wheelLockRef.current) return;
      const target = e.target as HTMLElement | null;
      // 3D WebGL 隧道/镜头光圈/双轨胶片等局部滚轮交互区放行，不劫持翻幕
      if (target?.closest('[data-wheel-local="true"]')) return;
      // 典藏页窄屏可滚动时不劫持内部滚动
      const scrollable = target?.closest('.overflow-y-auto');
      if (
        scrollable &&
        scrollable.scrollHeight > scrollable.clientHeight + 8
      ) {
        const atTop = scrollable.scrollTop <= 2;
        const atBot =
          scrollable.scrollTop + scrollable.clientHeight >=
          scrollable.scrollHeight - 2;
        if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atBot)) return;
      }

      // 触控板惯性余震过滤：翻幕后 560ms 内若滚轮幅值持续衰减，则忽略连翻
      const nowMs = performance.now();
      const absDelta = Math.abs(e.deltaY);
      if (
        nowMs - wheelLastFlipAtRef.current < 560 &&
        absDelta <= wheelLastPeakRef.current * 0.92
      ) {
        wheelLastPeakRef.current = Math.max(wheelLastPeakRef.current * 0.9, absDelta);
        return;
      }

      wheelTensionRef.current = Math.max(
        -95,
        Math.min(95, wheelTensionRef.current + e.deltaY * 0.44)
      );
      const tensionPx =
        -Math.sign(wheelTensionRef.current) *
        Math.min(18, Math.abs(wheelTensionRef.current) * 0.22);
      applyStageTension(tensionPx);

      if (wheelDecayTimerRef.current)
        window.clearTimeout(wheelDecayTimerRef.current);
      wheelDecayTimerRef.current = window.setTimeout(() => {
        wheelTensionRef.current = 0;
        applyStageTension(0);
      }, 170);

      if (Math.abs(wheelTensionRef.current) >= 42) {
        const stepDir = wheelTensionRef.current > 0 ? 1 : -1;
        wheelLockRef.current = true;
        wheelLastFlipAtRef.current = nowMs;
        wheelLastPeakRef.current = Math.max(absDelta, 24);
        wheelTensionRef.current = 0;
        applyStageTension(0);
        goAct(actIdx + stepDir);
        window.setTimeout(() => {
          wheelLockRef.current = false;
        }, 460);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actIdx, scrollMode, lightboxState.open, template.allowMoodOverride]);

  const handleOpenPhoto = (photo: PhotoMeta) => {
    const matchedH =
      report.monthlyHighlights.find((m) =>
        m.candidates.some((c) => c.id === photo.id)
      ) ?? null;
    setLightboxState({ open: true, photo, highlight: matchedH });
  };

  const handleOpenPhotoById = (id: string) => {
    for (const h of report.monthlyHighlights) {
      const found = h.candidates.find((c) => c.id === id);
      if (found) {
        setLightboxState({ open: true, photo: found, highlight: h });
        return;
      }
    }
    const idx = report.photoIndex[id];
    if (!idx) return;
    handleOpenPhoto({
      id: idx.id,
      filename: idx.filename,
      capturedAt: idx.capturedAt,
      year: new Date(idx.capturedAt).getFullYear(),
      month: idx.month,
      day: new Date(idx.capturedAt).getDate(),
      hour: idx.hour,
      minute: new Date(idx.capturedAt).getMinutes(),
      weekday: new Date(idx.capturedAt).getDay(),
      width: 0,
      height: 0,
      aspectRatio: 1.33,
      cameraModel: idx.cameraModel,
      focalLength35mm: idx.focalLength35mm,
      aperture: idx.aperture,
      shutterSpeed: idx.shutterSpeed,
      iso: idx.iso,
      city: idx.city,
      palette: [idx.dominantHex],
      dominantHex: idx.dominantHex,
      hsl: { h: 0, s: 0, l: 50 },
      brightness: 0.5,
      contrast: 0.5,
      warmth: 0,
      sharpnessScore: idx.aestheticScore,
      exposureScore: idx.aestheticScore,
      compositionScore: idx.aestheticScore,
      aestheticScore: idx.aestheticScore,
      isScreenshotLikely: false,
      thumbDataUrl: idx.thumbDataUrl,
      previewDataUrl: idx.previewDataUrl,
      tag: idx.tag,
      enTag: idx.enTag,
    });
  };

  const syncedLightboxHighlight = lightboxState.highlight
    ? report.monthlyHighlights.find(
        (m) => m.month === lightboxState.highlight!.month
      ) ?? null
    : null;
  const syncedLightboxPhoto = syncedLightboxHighlight
    ? syncedLightboxHighlight.hero
    : lightboxState.photo;

  const renderAct = (i: number, isExiting = false) => {
    switch (i) {
      case 0:
        return (
          <ActEnvelopeOpen
            report={report}
            template={template}
            onOpen={() => goAct(1)}
          />
        );
      case 1:
        return (
          <ActOverture
            report={report}
            template={template}
            onNext={() => goAct(2)}
            onPulse={onPulse}
            onOpenPhoto={handleOpenPhoto}
          />
        );
      case 2:
        return (
          <ActGenome
            report={report}
            template={template}
            onAccentShift={(hex) => onAccentShift(hex)}
            onOpenPhotoById={handleOpenPhotoById}
          />
        );
      case 3:
        return (
          <ActRhythmClock
            report={report}
            template={template}
            onOpenPhotoById={handleOpenPhotoById}
          />
        );
      case 4:
        return (
          <ActCalendar
            report={report}
            template={template}
            onOpenPhotoById={handleOpenPhotoById}
          />
        );
      case 5:
        return (
          <ActHeroReveal
            report={report}
            template={template}
            onOpenPhoto={handleOpenPhoto}
          />
        );
      case 6:
        return (
          <ActCharms
            report={report}
            template={template}
            onAccentShift={(hex) => onAccentShift(hex)}
            onOpenPhoto={handleOpenPhoto}
          />
        );
      case 7:
        return (
          <ActDiscAndStack
            report={report}
            template={template}
            onAccentShift={(hex) => onAccentShift(hex)}
            onOpenPhoto={handleOpenPhoto}
          />
        );
      case 8:
        return (
          <ActWarpGallery
            report={report}
            template={template}
            onOpenPhoto={handleOpenPhoto}
            isExiting={isExiting}
          />
        );
      case 9:
        return (
          <ActTwelveFrames
            report={report}
            template={template}
            onAccentShift={(hex) => onAccentShift(hex)}
            onOpenHighlight={(h) =>
              setLightboxState({ open: true, photo: h.hero, highlight: h })
            }
            onSelectHero={onSelectHero}
          />
        );
      case 10:
        return (
          <ActSeasons
            report={report}
            template={template}
            onAccentShift={(a, b) => onAccentShift(a, b)}
            onOpenPhotoById={handleOpenPhotoById}
          />
        );
      case 11:
        return (
          <ActExtremes
            report={report}
            template={template}
            onOpenPhotoById={handleOpenPhotoById}
          />
        );
      case 12:
        return (
          <ActQuietGap
            report={report}
            template={template}
            onOpenPhotoById={handleOpenPhotoById}
          />
        );
      case 13:
        return (
          <ActNocturneLamp
            report={report}
            template={template}
            onOpenPhotoById={handleOpenPhotoById}
          />
        );
      case 14:
        return (
          <ActOpticsLab
            report={report}
            template={template}
            onOpenPhoto={handleOpenPhoto}
            isExiting={isExiting}
          />
        );
      case 15:
        return (
          <ActGlobeAtlas
            report={report}
            template={template}
            onAccentShift={(hex) => onAccentShift(hex)}
            onOpenPhotoById={handleOpenPhotoById}
          />
        );
      case 16:
        return (
          <ActHonors
            report={report}
            template={template}
            onOpenPhotoById={handleOpenPhotoById}
          />
        );
      case 17:
        return (
          <ActKeepsake
            report={report}
            template={template}
            onTemplateChange={onTemplateChange}
            onTitleChange={onTitleChange}
          />
        );
      default:
        return null;
    }
  };

  // 全幅深色摄影 / WebGL 幕强制反白顶底 HUD 以保证高可读性
  const hudInverse = !scrollMode && Boolean(ACT_DEFS[actIdx]?.forceInverse);
  const progressPct = ((actIdx + 1) / ACT_DEFS.length) * 100;
  const currentDef = ACT_DEFS[actIdx] ?? ACT_DEFS[0];

  return (
    <div
      className="relative z-10 h-screen w-full overflow-hidden"
      onTouchStart={(e) => {
        touchStartYRef.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchMove={(e) => {
        if (scrollMode || lightboxState.open || touchStartYRef.current === null)
          return;
        const dy = (e.touches[0]?.clientY ?? touchStartYRef.current) - touchStartYRef.current;
        applyStageTension(Math.max(-24, Math.min(24, dy * 0.25)));
      }}
      onTouchEnd={(e) => {
        if (scrollMode || lightboxState.open || touchStartYRef.current === null)
          return;
        const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
        const dy = touchStartYRef.current - endY;
        applyStageTension(0);
        if (Math.abs(dy) > 52) goAct(actIdx + (dy > 0 ? 1 : -1));
        touchStartYRef.current = null;
      }}
    >
      {/* 昼夜跨幕暗房快门极细水平光帘扫过（仪式感瞬态转场） */}
      {shutterSweepKey > 0 && (
        <div
          key={`sweep-${shutterSweepKey}`}
          aria-hidden="true"
          className="shutter-sweep pointer-events-none fixed inset-0 z-20"
          style={{
            background:
              'linear-gradient(to bottom, transparent 0%, color-mix(in srgb, var(--accent) 10%, transparent) 46%, color-mix(in srgb, var(--ink) 12%, transparent) 50%, transparent 100%)',
          }}
        />
      )}

      {/* 顶层隐退式美术馆眉栏：三段统一 Apple Liquid Glass 同心圆角浮岛 */}
      <header
        className={`electron-drag fixed left-0 right-0 top-0 z-30 flex items-center justify-between gap-2 px-3 py-3 transition-colors duration-500 sm:px-7 sm:py-3.5 ${
          hudInverse ? 'text-[#F6F2EA]' : 'text-ink'
        }`}
      >
        {/* 左上定位浮岛 */}
        <LiquidGlass
          dark={hudInverse}
          className="electron-no-drag flex shrink-0 items-center gap-1.5 rounded-full p-1 md:pr-4"
        >
          <button
            type="button"
            onClick={onResetToHome}
            aria-label="返回首页"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full opacity-75 transition hover:bg-current/10 hover:opacity-100 active:scale-90"
          >
            <ArrowLeft className="h-3.5 w-3.5 stroke-[1.6]" />
          </button>
          <div className="hidden items-center gap-2 md:flex">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: hudInverse ? '#E6D2B2' : 'var(--accent-fg)',
              }}
            />
            <span className="font-mono text-[11px] tracking-[0.16em] opacity-60">
              {String(actIdx + 1).padStart(2, '0')}
            </span>
            <span className="font-display text-[13.5px] tracking-[0.18em] opacity-90">
              {currentDef.title}
            </span>
          </div>
        </LiquidGlass>

        {/* 中央弹簧滑行液态玻璃透镜胶囊：水滴穹顶高光片在五套流派间弹性滑行 */}
        <LiquidGlass
          ref={navRef}
          as="nav"
          dark={hudInverse}
          aria-label="视觉流派切换"
          className="electron-no-drag relative flex max-w-[60vw] items-center gap-0.5 overflow-x-auto rounded-full p-1 no-scrollbar sm:max-w-none"
        >
          {/* 物理弹簧滑行水滴穹顶透镜片 */}
          <span
            ref={pillRef}
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-1 left-0 top-1 rounded-full opacity-0 ${
              hudInverse
                ? 'liquid-control-active-dark'
                : 'liquid-control-active'
            }`}
            style={{ willChange: 'transform, width' }}
          />
          {TEMPLATE_LIST.map((tpl) => {
            const active = tpl.id === template.id;
            return (
              <button
                key={tpl.id}
                ref={(el) => {
                  tabBtnRefs.current[tpl.id] = el;
                }}
                type="button"
                data-template-btn={tpl.id}
                aria-pressed={active}
                onClick={() => {
                  onTemplateChange(tpl.id);
                  soundscape.playChime(active ? 0 : 2);
                }}
                className={`relative z-10 shrink-0 rounded-full px-1.5 py-1 font-display text-[11.5px] tracking-[0.06em] transition-opacity duration-200 sm:px-3.5 sm:text-[13px] sm:tracking-[0.14em] ${
                  active ? 'opacity-100' : 'opacity-60 hover:opacity-90'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {active && (
                    <span
                      className="hidden h-1.5 w-1.5 rounded-full sm:inline-block"
                      style={{
                        backgroundColor: hudInverse
                          ? '#E6D2B2'
                          : tpl.tokens.accent,
                      }}
                    />
                  )}
                  <span>{tpl.shortLabel}</span>
                </span>
              </button>
            );
          })}
        </LiquidGlass>

        {/* 右上统一液态玻璃工具岛：换照片、3D实验室、声景、长卷、典藏同心收束 */}
        <LiquidGlass
          dark={hudInverse}
          className="electron-no-drag flex shrink-0 items-center gap-0.5 rounded-full p-1"
        >
          {onPickLocalPhotos && (
            <button
              type="button"
              onClick={onPickLocalPhotos}
              aria-label="选择本地照片生成我的18幕"
              title="换我的照片"
              className="hidden h-8 items-center gap-1 rounded-full px-2.5 text-[12px] tracking-[0.06em] opacity-75 transition hover:bg-current/10 hover:opacity-100 active:scale-95 lg:inline-flex"
            >
              <ImagePlus className="h-3.5 w-3.5 stroke-[1.5]" />
              <span>换照片</span>
            </button>
          )}
          {onOpenAtelierLab && (
            <button
              type="button"
              onClick={onOpenAtelierLab}
              aria-label="前往3D四宇宙实验室"
              title="3D 实验室"
              className="hidden h-8 w-8 items-center justify-center rounded-full opacity-70 transition hover:bg-current/10 hover:opacity-100 active:scale-90 md:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5 stroke-[1.5]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSoundOn(soundscape.toggle())}
            aria-label={soundOn ? '静音环境声景' : '开启环境声景'}
            title={soundOn ? '静音' : '开启物理声景'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full opacity-70 transition hover:bg-current/10 hover:opacity-100 active:scale-90"
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5 stroke-[1.5]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 stroke-[1.5]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setScrollMode((v) => !v)}
            aria-label={scrollMode ? '切换剧场分幕模式' : '切换画册长卷模式'}
            title={scrollMode ? '剧场分幕' : '画册长卷'}
            className="hidden h-8 w-8 items-center justify-center rounded-full opacity-70 transition hover:bg-current/10 hover:opacity-100 active:scale-90 sm:inline-flex"
          >
            {scrollMode ? (
              <SquareStack className="h-3.5 w-3.5 stroke-[1.5]" />
            ) : (
              <Rows3 className="h-3.5 w-3.5 stroke-[1.5]" />
            )}
          </button>
          <button
            ref={archiveBtnRef}
            type="button"
            onClick={() => {
              setScrollMode(false);
              goAct(ACT_DEFS.length - 1);
            }}
            aria-label="前往典藏导出"
            className={`inline-flex h-8 items-center gap-1 rounded-full px-2 font-display text-[12.5px] tracking-[0.12em] transition active:scale-95 sm:px-3 ${
              hudInverse
                ? 'bg-[#FAF6EE]/15 text-[#FAF6EE] hover:bg-[#FAF6EE]/25'
                : 'bg-ink/10 text-ink hover:bg-ink/15'
            }`}
          >
            <Download className="h-3.5 w-3.5 stroke-[1.5]" />
            <span className="hidden sm:inline">典藏</span>
          </button>
        </LiquidGlass>
      </header>

      {scrollMode ? (
        <div
          ref={scrollContainerRef}
          className="h-full w-full overflow-y-auto pt-16"
        >
          {ACT_DEFS.map((def, i) => (
            <section
              key={def.title}
              data-scroll-act={i}
              className="flex min-h-screen w-full items-center justify-center py-14"
            >
              {renderAct(i)}
            </section>
          ))}
        </div>
      ) : (
        <>
          {/* 双幕并行景深交错舞台（支持滚轮跟手微张力位移） */}
          <main className="relative h-full w-full overflow-hidden">
            <div
              ref={stageTensionElRef}
              className="relative h-full w-full transition-transform duration-200 ease-out"
            >
              {exitingAct && (
                <div
                  key={`exit-${exitingAct.key}`}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-0 ${
                    exitingAct.dir >= 0
                      ? 'act-exit-forward'
                      : 'act-exit-backward'
                  }`}
                >
                  {renderAct(exitingAct.idx, true)}
                </div>
              )}

              <div
                key={`enter-${actIdx}-${template.id}`}
                className={`relative z-10 h-full w-full ${
                  actDir >= 0 ? 'act-enter-forward' : 'act-enter-backward'
                }`}
              >
                {renderAct(actIdx, false)}
              </div>
            </div>
          </main>

          {/* 右侧 18 幕极细丝线刻度（按 5 · 5 · 4 · 4 四乐章微距分节） */}
          <nav
            aria-label="章节导航"
            className={`fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-1.5 sm:right-5 sm:flex ${
              hudInverse ? 'text-[#F6F2EA]' : 'text-ink'
            }`}
          >
            {ACT_DEFS.map((def, i) => {
              const active = i === actIdx;
              const chapterBreak = i === 5 || i === 10 || i === 14;
              return (
                <button
                  key={def.title}
                  type="button"
                  aria-label={`跳转到${def.title}`}
                  data-act-dot={i}
                  onClick={() => goAct(i)}
                  className={`group relative flex items-center gap-2 py-[1px] pl-3 outline-none ${
                    chapterBreak ? 'mt-2.5' : ''
                  }`}
                >
                  <span
                    className={`pointer-events-none translate-x-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 font-display text-[11.5px] tracking-[0.12em] opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-95 group-focus-visible:translate-x-0 group-focus-visible:opacity-95 ${
                      hudInverse
                        ? 'liquid-glass liquid-glass-dark text-[#FAF6EE]'
                        : 'liquid-glass text-ink'
                    }`}
                  >
                    {String(i + 1).padStart(2, '0')} · {def.title}
                  </span>
                  <span
                    className="block w-[1.5px] rounded-full transition-all duration-300"
                    style={{
                      height: active ? '16px' : '4px',
                      backgroundColor: active
                        ? hudInverse
                          ? '#E6D2B2'
                          : 'var(--accent-fg)'
                        : 'currentColor',
                      opacity: active ? 1 : 0.25,
                    }}
                  />
                </button>
              );
            })}
          </nav>

          {/* 底部轻控条：双侧统一 Apple Liquid Glass 浮岛（移除底部渐暗遮挡条，大画幅通透延伸） */}
          <div
            className={`pointer-events-none fixed bottom-0 left-0 right-0 z-30 flex items-center justify-between px-4 py-3.5 sm:px-7 sm:py-4 ${
              hudInverse ? 'text-[#F6F2EA]' : 'text-ink'
            }`}
          >
            <LiquidGlass
              dark={hudInverse}
              className="pointer-events-auto flex items-center gap-3 rounded-full px-3.5 py-1.5 font-mono text-[11px] tracking-[0.18em]"
            >
              <span className="tabular-nums opacity-85">
                {String(actIdx + 1).padStart(2, '0')}
                <span className="mx-1 opacity-40">/</span>
                <span className="opacity-55">{ACT_DEFS.length}</span>
              </span>
              <span className="relative block h-[1.5px] w-12 overflow-hidden rounded-full bg-current/20 sm:w-16">
                <span
                  className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: hudInverse
                      ? '#E6D2B2'
                      : 'var(--accent-fg)',
                  }}
                />
              </span>
              <span className="hidden text-[10.5px] tracking-[0.22em] opacity-60 md:inline">
                {currentDef.chapter}
              </span>
            </LiquidGlass>

            {/* 同心圆角液态玻璃翻页浮岛 */}
            <LiquidGlass
              dark={hudInverse}
              className="pointer-events-auto flex items-center gap-1 rounded-full p-1"
            >
              <button
                ref={prevActBtnRef}
                type="button"
                disabled={actIdx === 0}
                onClick={() => goAct(actIdx - 1)}
                aria-label="上一幕"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full opacity-80 transition hover:bg-current/10 hover:opacity-100 active:scale-90 disabled:opacity-20"
              >
                <ChevronLeft className="h-4 w-4 stroke-[1.5]" />
              </button>
              <button
                ref={nextActBtnRef}
                type="button"
                disabled={actIdx === ACT_DEFS.length - 1}
                onClick={() => goAct(actIdx + 1)}
                aria-label="下一幕"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full opacity-80 transition hover:bg-current/10 hover:opacity-100 active:scale-90 disabled:opacity-20"
              >
                <ChevronRight className="h-4 w-4 stroke-[1.5]" />
              </button>
            </LiquidGlass>
          </div>
        </>
      )}

      {/* 乐章幕间卡（跨乐章切换瞬间极简浮现 1150ms） */}
      {chapterCard && (
        <div
          key={`chapter-${chapterCard.key}`}
          aria-hidden="true"
          className="chapter-card pointer-events-none fixed inset-0 z-40 flex items-center justify-center"
        >
          <LiquidGlass
            dark={hudInverse}
            className="flex flex-col items-center rounded-[28px] px-10 py-7"
          >
            <span className="font-mono text-[11px] tracking-[0.4em] opacity-65">
              {['I', 'II', 'III', 'IV'][chapterCard.index] ?? 'I'}
            </span>
            <span className="mt-2 pl-[0.4em] font-display text-4xl font-light tracking-[0.4em]">
              {chapterCard.chapter}
            </span>
          </LiquidGlass>
        </div>
      )}

      <PhotoLightbox
        open={lightboxState.open}
        photo={syncedLightboxPhoto}
        highlight={syncedLightboxHighlight}
        onClose={() => setLightboxState((s) => ({ ...s, open: false }))}
        onSelectHero={onSelectHero}
      />
    </div>
  );
};
