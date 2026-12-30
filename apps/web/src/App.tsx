import React, { useEffect, useRef, useState } from 'react';
import {
  applyAiEnrichment,
  buildDemoReport,
  buildYearReport,
  DEFAULT_AI_CONFIG,
  enrichReportWithAi,
  hexToRgb,
  replaceMonthlyHero,
  rgbToHsl,
  type AiProviderConfig,
  type RawPhotoInput,
  type TemplateId,
  type YearReport,
} from '@lumenyear/core';

/** 将任意照片主色转换为在当前浅/深主题下高可读性的前景强调色 --accent-fg */
function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) =>
    ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x: number) =>
    Math.round(Math.max(0, Math.min(255, x * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`.toUpperCase();
}

function ensureReadableAccent(hex: string, isLight: boolean): string {
  const [r, g, b] = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  if (isLight) {
    const targetL = l > 46 ? 38 : Math.max(24, l);
    const targetS = Math.min(54, Math.max(24, s));
    return hslToHex(h, targetS, targetL);
  }
  const targetL = l < 62 ? 68 : Math.min(82, l);
  const targetS = Math.min(52, Math.max(24, s));
  return hslToHex(h, targetS, targetL);
}
import { getTemplate } from '@lumenyear/templates';
import { ParticleStage } from './components/ParticleStage';
import { OpticalCursor } from './components/OpticalCursor';
import { ImportHub } from './components/ImportHub';
import { ScanningOverlay } from './components/ScanningOverlay';
import { StoryExperience } from './components/StoryExperience';
import { LanSyncModal } from './components/LanSyncModal';
import { AtelierLabShell } from './atelier/AtelierLabShell';
import {
  analyzeBrowserFiles,
  analyzeSyncedPhotoPayload,
  type AnalysisProgress,
} from './services/browserAnalyzer';
import {
  getDesktopBridge,
  getNativeGalleryPlugin,
  type LanSyncInfo,
  type SyncedPhotoEvent,
  type UsbPhoneDevice,
} from './services/platformBridge';

type AppStage = 'lab' | 'home' | 'scanning' | 'story';

export const App: React.FC = () => {
  const [stage, setStage] = useState<AppStage>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('lab') === '1') return 'lab';
      if (sp.get('home') === '1') return 'home';
    }
    return 'story';
  });
  const [templateId, setTemplateId] = useState<TemplateId>('lumen26');
  const [yearOption, setYearOption] = useState<'auto' | 'all' | number>('auto');
  const [aiConfig, setAiConfig] = useState<AiProviderConfig>(DEFAULT_AI_CONFIG);
  const [report, setReport] = useState<YearReport | null>(() =>
    buildDemoReport('lumen26', 2026)
  );
  const [progress, setProgress] = useState<AnalysisProgress>({
    phase: 'EXIF',
    current: 0,
    total: 0,
  });

  // 实时氛围色（随模板、色盘点击、月份切换平滑过渡）
  const template = getTemplate(templateId);
  const [dynamicAccent, setDynamicAccent] = useState<string>(template.tokens.accent);
  const [dynamicSecondary, setDynamicSecondary] = useState<string>(
    template.tokens.accentSecondary
  );
  const [pulseKey, setPulseKey] = useState(0);
  const [fullCanvasAct, setFullCanvasAct] = useState(false);

  // 局域网扫码同步 & USB 直连状态
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncInfo, setSyncInfo] = useState<LanSyncInfo | null>(null);
  const [syncError, setSyncError] = useState('');
  const [syncedPhotos, setSyncedPhotos] = useState<SyncedPhotoEvent[]>([]);
  const [usbDevice, setUsbDevice] = useState<UsbPhoneDevice | null>(null);
  const syncedRef = useRef<SyncedPhotoEvent[]>([]);
  const hiddenPickRef = useRef<HTMLInputElement | null>(null);

  const refreshUsbDevices = async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.listUsbDevices) return;
    try {
      const list = await bridge.listUsbDevices();
      setUsbDevice(list[0] ?? null);
    } catch {
      setUsbDevice(null);
    }
  };

  useEffect(() => {
    void refreshUsbDevices();
  }, []);

  // 把模板 tokens 与动态主色写入 CSS 变量，并同步主题色元信息与装裱样式属性
  useEffect(() => {
    const root = document.documentElement;
    const t = template.tokens;
    root.dataset.template = template.id;
    root.dataset.frameStyle = template.frameStyle;
    root.style.setProperty('--bg', t.bg);
    root.style.setProperty('--elevated', t.bgElevated);
    root.style.setProperty('--surface', t.surface);
    root.style.setProperty('--ink', t.ink);
    root.style.setProperty('--muted', t.inkMuted);
    root.style.setProperty('--line', t.line);
    root.style.setProperty('--radius', t.cardRadius);
    root.style.setProperty('--font-display', t.fontDisplay);
    root.style.setProperty('--font-sans', t.fontSans);
    root.style.setProperty('--font-mono', t.fontMono);
    root.style.setProperty('--accent', dynamicAccent);
    root.style.setProperty(
      '--accent-fg',
      ensureReadableAccent(dynamicAccent, t.isLight)
    );
    root.style.setProperty('--accent-alt', dynamicSecondary);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', t.bg);
  }, [template, dynamicAccent, dynamicSecondary]);

  const handleTemplateChange = (nextId: TemplateId) => {
    setTemplateId(nextId);
    const nextTpl = getTemplate(nextId);
    setDynamicAccent(nextTpl.tokens.accent);
    setDynamicSecondary(nextTpl.tokens.accentSecondary);
    setReport((prev) => (prev ? { ...prev, templateId: nextId } : prev));
    setPulseKey((k) => k + 1);
  };

  const handleAccentShift = (accent: string, secondary?: string) => {
    setDynamicAccent(accent);
    if (secondary) setDynamicSecondary(secondary);
  };

  const handleFilesSelected = async (files: File[]) => {
    if (files.length === 0) return;
    setStage('scanning');
    setProgress({ phase: 'EXIF', current: 0, total: files.length });

    const raws = await analyzeBrowserFiles(files, (p) => setProgress(p));
    if (raws.length === 0) {
      setStage('home');
      return;
    }

    const built = buildYearReport(raws, {
      year: yearOption,
      templateId,
    });
    setReport(built);
    setDynamicAccent(built.archetype.accentHex || template.tokens.accent);
    setDynamicSecondary(
      built.archetype.secondaryHex || template.tokens.accentSecondary
    );
    setStage('story');
    setPulseKey((k) => k + 1);
  };

  const handleUsbImport = async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.pullUsbPhotos || !usbDevice) return;
    setStage('scanning');
    setProgress({ phase: 'EXIF', current: 0, total: 180 });
    const res = await bridge.pullUsbPhotos({
      deviceId: usbDevice.id,
      mode: usbDevice.mode,
      year: yearOption,
      max: 180,
    });
    if (!res.ok || res.files.length === 0) {
      setStage('home');
      return;
    }
    const loadedFiles: File[] = [];
    for (let i = 0; i < res.files.length; i++) {
      const f = res.files[i];
      try {
        const b64 = await bridge.readFileBase64(f.path);
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let j = 0; j < binary.length; j++) bytes[j] = binary.charCodeAt(j);
        loadedFiles.push(new File([bytes], f.name, { lastModified: f.lastModified }));
      } catch {
        // skip
      }
      if (i % 5 === 0) {
        setProgress({ phase: 'EXIF', current: i + 1, total: res.files.length });
      }
    }
    await handleFilesSelected(loadedFiles);
  };

  const handleDesktopFolderSelected = async () => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    const res = await bridge.selectFolderAndListFiles();
    if (res.canceled || res.files.length === 0) return;

    setStage('scanning');
    const capped = res.files.slice(0, 260);
    setProgress({ phase: 'EXIF', current: 0, total: capped.length });
    const loadedFiles: File[] = [];
    for (let i = 0; i < capped.length; i++) {
      const f = capped[i];
      try {
        const b64 = await bridge.readFileBase64(f.path);
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let j = 0; j < binary.length; j++) bytes[j] = binary.charCodeAt(j);
        loadedFiles.push(
          new File([bytes], f.name, { lastModified: f.lastModified })
        );
      } catch {
        // 跳过无法读取的单文件
      }
      if (i % 6 === 0) {
        setProgress({ phase: 'EXIF', current: i + 1, total: capped.length });
      }
    }
    await handleFilesSelected(loadedFiles);
  };

  const handleNativeGalleryImport = async () => {
    const plugin = getNativeGalleryPlugin();
    if (!plugin) return;
    setStage('scanning');
    const yearNum = typeof yearOption === 'number' ? yearOption : undefined;
    const res = await plugin.getPhotosByYear({ year: yearNum, limit: 300 });
    if (res.permissionDenied || !res.photos?.length) {
      setStage('home');
      return;
    }
    setProgress({ phase: 'CHROMA', current: 0, total: res.photos.length });
    const raws: RawPhotoInput[] = [];
    for (let i = 0; i < res.photos.length; i++) {
      try {
        raws.push(await analyzeSyncedPhotoPayload(res.photos[i]));
      } catch {
        // skip broken
      }
      setProgress({ phase: 'CHROMA', current: i + 1, total: res.photos.length });
    }
    if (raws.length === 0) {
      setStage('home');
      return;
    }
    const built = buildYearReport(raws, { year: yearOption, templateId });
    setReport(built);
    setStage('story');
  };

  const handleOpenLanSync = async () => {
    setSyncOpen(true);
    setSyncError('');
    const bridge = getDesktopBridge();
    if (!bridge) return;
    syncedRef.current = [];
    setSyncedPhotos([]);
    try {
      const info = await bridge.startLanSync();
      setSyncInfo(info);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : '启动局域网服务失败');
    }
  };

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge || !syncOpen) return;
    const offPhoto = bridge.onLanSyncPhoto((photo) => {
      syncedRef.current = [...syncedRef.current, photo];
      setSyncedPhotos(syncedRef.current);
    });
    const offDone = bridge.onLanSyncFinished(() => {
      void finalizeLanSync();
    });
    return () => {
      offPhoto();
      offDone();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncOpen]);

  const closeLanSync = async () => {
    setSyncOpen(false);
    const bridge = getDesktopBridge();
    if (bridge) await bridge.stopLanSync();
    setSyncInfo(null);
  };

  const finalizeLanSync = async () => {
    const list = syncedRef.current;
    await closeLanSync();
    if (list.length === 0) return;

    setStage('scanning');
    setProgress({ phase: 'CHROMA', current: 0, total: list.length });
    const raws: RawPhotoInput[] = [];
    for (let i = 0; i < list.length; i++) {
      try {
        const raw = await analyzeSyncedPhotoPayload(list[i]);
        raws.push(raw);
      } catch {
        // skip
      }
      setProgress({
        phase: 'CHROMA',
        current: i + 1,
        total: list.length,
        previewThumb: list[i].thumbDataUrl || list[i].previewDataUrl,
      });
    }
    if (raws.length === 0) {
      setStage('home');
      return;
    }
    const built = buildYearReport(raws, { year: yearOption, templateId });
    setReport(built);
    setDynamicAccent(built.archetype.accentHex || template.tokens.accent);
    setDynamicSecondary(
      built.archetype.secondaryHex || template.tokens.accentSecondary
    );
    setStage('story');
  };

  const handleStartDemo = async () => {
    setStage('scanning');
    setProgress({ phase: 'EXIF', current: 16, total: 57 });
    await new Promise((r) => setTimeout(r, 240));
    setProgress({ phase: 'CHROMA', current: 42, total: 57 });
    const built = buildDemoReport(
      templateId,
      typeof yearOption === 'number' ? yearOption : 2026
    );
    await new Promise((r) => setTimeout(r, 260));
    setProgress({
      phase: 'CURATE',
      current: 57,
      total: 57,
      previewThumb: built.monthlyHighlights[4]?.hero.thumbDataUrl,
    });
    await new Promise((r) => setTimeout(r, 220));
    setReport(built);
    setDynamicAccent(built.archetype.accentHex || template.tokens.accent);
    setDynamicSecondary(
      built.archetype.secondaryHex || template.tokens.accentSecondary
    );
    setStage('story');
    setPulseKey((k) => k + 1);
  };

  const handleSelectHero = (month: number, photoId: string) => {
    setReport((prev) => {
      if (!prev) return prev;
      const updated = replaceMonthlyHero(prev, month, photoId);
      const changed = updated.monthlyHighlights.find((m) => m.month === month);
      if (changed) setDynamicAccent(changed.dominantHex);
      return updated;
    });
  };

  const handleRunAiPolish = async () => {
    if (!report) return;
    const enriched = await enrichReportWithAi(report, aiConfig);
    setReport((prev) => (prev ? applyAiEnrichment(prev, enriched) : prev));
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      {/* 仅在非 3D/非全屏 WebGL 幕启用 2D 粒子背景，避免双 Canvas 抢占主线程与 GPU */}
      {stage !== 'lab' && !(stage === 'story' && fullCanvasAct) && (
        <>
          <ParticleStage
            preset={template.particlePreset}
            accentHex={dynamicAccent}
            secondaryHex={dynamicSecondary}
            isLight={template.tokens.isLight}
            energy={stage === 'scanning' ? 0.95 : stage === 'home' ? 0.5 : 0.42}
            pulseKey={pulseKey}
          />
          <div className="reactive-aura" aria-hidden="true" />
          <div className="film-grain" aria-hidden="true" />
        </>
      )}
      <OpticalCursor />

      {stage === 'lab' && (
        <AtelierLabShell onOpenClassicApp={() => setStage('home')} />
      )}

      {stage === 'home' && (
        <ImportHub
          yearOption={yearOption}
          onYearChange={setYearOption}
          aiConfig={aiConfig}
          onAiConfigChange={setAiConfig}
          onFilesSelected={handleFilesSelected}
          onDesktopFolderSelected={handleDesktopFolderSelected}
          onOpenLanSync={handleOpenLanSync}
          onStartDemo={handleStartDemo}
          onNativeGalleryImport={handleNativeGalleryImport}
          onOpenAtelierLab={() => setStage('lab')}
          usbDevice={usbDevice}
          onUsbImport={() => void handleUsbImport()}
          onRefreshUsb={() => void refreshUsbDevices()}
          isBusy={false}
        />
      )}

      {stage === 'scanning' && <ScanningOverlay progress={progress} />}

      {stage === 'story' && report && (
        <StoryExperience
          report={report}
          template={template}
          aiConfig={aiConfig}
          onTemplateChange={handleTemplateChange}
          onAccentShift={handleAccentShift}
          onSelectHero={handleSelectHero}
          onTitleChange={(title) =>
            setReport((prev) =>
              prev ? { ...prev, titleOverride: title } : prev
            )
          }
          onRunAiPolish={handleRunAiPolish}
          onResetToHome={() => {
            setStage('home');
            setDynamicAccent(template.tokens.accent);
            setDynamicSecondary(template.tokens.accentSecondary);
          }}
          onPickLocalPhotos={() => hiddenPickRef.current?.click()}
          onOpenAtelierLab={() => setStage('lab')}
          onFullCanvasActChange={setFullCanvasAct}
          onPulse={() => setPulseKey((k) => k + 1)}
        />
      )}

      <LanSyncModal
        open={syncOpen}
        isDesktop={Boolean(getDesktopBridge())}
        info={syncInfo}
        receivedCount={syncedPhotos.length}
        error={syncError}
        onClose={() => void closeLanSync()}
        onFinishAndBuild={() => void finalizeLanSync()}
        onFallbackFilePick={() => hiddenPickRef.current?.click()}
      />

      <input
        ref={hiddenPickRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          if (list.length > 0) void handleFilesSelected(list);
          e.target.value = '';
        }}
      />
    </div>
  );
};
export default App;
