import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  FolderOpen,
  QrCode,
  SlidersHorizontal,
  Usb,
  X,
} from 'lucide-react';
import {
  buildDemoPhotoInputs,
  type AiProviderConfig,
  type AiProviderKind,
} from '@lumenyear/core';
import {
  detectPlatform,
  getDesktopBridge,
  type UsbPhoneDevice,
} from '../services/platformBridge';
import {
  createSpring,
  prefersReducedMotion,
  SPRING_PRESETS,
  stepSpring,
} from '../services/springPhysics';
import { soundscape } from '../services/SoundscapeEngine';

interface ImportHubProps {
  yearOption: 'auto' | 'all' | number;
  onYearChange: (y: 'auto' | 'all' | number) => void;
  aiConfig: AiProviderConfig;
  onAiConfigChange: (cfg: AiProviderConfig) => void;
  onFilesSelected: (files: File[]) => void;
  onDesktopFolderSelected: () => void;
  onOpenLanSync: () => void;
  onStartDemo: () => void;
  onNativeGalleryImport: () => void;
  onOpenAtelierLab?: () => void;
  usbDevice?: UsbPhoneDevice | null;
  onUsbImport?: () => void;
  onRefreshUsb?: () => void;
  isBusy: boolean;
}

export const ImportHub: React.FC<ImportHubProps> = ({
  yearOption,
  onYearChange,
  aiConfig,
  onAiConfigChange,
  onFilesSelected,
  onDesktopFolderSelected,
  onOpenLanSync,
  onStartDemo,
  onNativeGalleryImport,
  onOpenAtelierLab,
  usbDevice,
  onUsbImport,
  onRefreshUsb,
  isBusy,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const settingsDialogRef = useRef<HTMLDialogElement | null>(null);
  const wallStageRef = useRef<HTMLDivElement | null>(null);
  const watermarkRef = useRef<HTMLDivElement | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [warping, setWarping] = useState(false);
  const platform = detectPlatform();

  // 60fps 真实弹簧驱动右侧摄影画廊与年份水印的 2.5D 景深视差
  const parallaxRef = useRef({
    px: createSpring(0),
    py: createSpring(0),
    raf: 0,
    running: false,
    lastTs: 0,
  });

  useEffect(() => {
    const dlg = settingsDialogRef.current;
    if (!dlg) return;
    if (showSettings) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [showSettings]);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const st = parallaxRef.current;

    const kick = () => {
      if (st.running) return;
      st.running = true;
      st.lastTs = performance.now();
      const loop = (now: number) => {
        const dt = (now - st.lastTs) / 1000;
        st.lastTs = now;
        const active =
          stepSpring(st.px, dt, SPRING_PRESETS.atelierCard, 0.001) ||
          stepSpring(st.py, dt, SPRING_PRESETS.atelierCard, 0.001);

        if (wallStageRef.current) {
          const rotY = -8 + st.px.value * 5.2;
          const rotX = -st.py.value * 3.8;
          const tx = -st.px.value * 16;
          const ty = -st.py.value * 12;
          wallStageRef.current.style.transform = `perspective(1280px) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(-6.5deg) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(1.04)`;
        }
        if (watermarkRef.current) {
          watermarkRef.current.style.transform = `translate3d(${(st.px.value * 18).toFixed(1)}px, ${(st.py.value * 12).toFixed(1)}px, 0)`;
        }

        if (active) {
          st.raf = requestAnimationFrame(loop);
        } else {
          st.running = false;
        }
      };
      st.raf = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      st.px.target = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      st.py.target = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      kick();
    };
    const onLeave = () => {
      st.px.target = 0;
      st.py.target = 0;
      kick();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      if (st.raf) cancelAnimationFrame(st.raf);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  // 取 12 个月不重复的大师级样片构成右侧 3 列电影画廊流动幕墙
  const wallColumns = useMemo(() => {
    const seenMonth = new Set<number>();
    const uniqueFrames: string[] = [];
    for (const p of buildDemoPhotoInputs(2026)) {
      if (p.screenshotHint || !p.previewDataUrl) continue;
      const m = p.exif?.capturedAt ? p.exif.capturedAt.getMonth() : -1;
      if (m >= 0 && !seenMonth.has(m)) {
        seenMonth.add(m);
        uniqueFrames.push(p.previewDataUrl);
      }
      if (uniqueFrames.length >= 12) break;
    }
    const colA = uniqueFrames.slice(0, 4);
    const colB = uniqueFrames.slice(4, 8);
    const colC = uniqueFrames.slice(8, 12);
    return [
      [...colA, ...colA],
      [...colB, ...colB],
      [...colC, ...colC],
    ];
  }, []);

  const handlePrimaryImport = () => {
    if (platform === 'desktop' && getDesktopBridge()) {
      onDesktopFolderSelected();
    } else if (platform === 'mobile-native') {
      onNativeGalleryImport();
    } else {
      fileInputRef.current?.click();
    }
  };

  const triggerDemoWithWarp = () => {
    soundscape.playShutter();
    setWarping(true);
    setTimeout(() => {
      onStartDemo();
    }, 360);
  };

  const displayYear =
    yearOption === 'all' ? 'ALL' : yearOption === 'auto' ? '2026' : yearOption;

  return (
    <div className="relative z-10 flex min-h-screen flex-col justify-between overflow-hidden px-6 py-5 sm:px-10 sm:py-6 lg:px-16">
      {/* 巨幅低对比度年份水印字标（随鼠标做深景反向弹簧视差） */}
      <div
        ref={watermarkRef}
        aria-hidden="true"
        className={`pointer-events-none fixed -left-3 bottom-14 -z-10 select-none font-display font-light leading-none tracking-[-0.04em] text-ink transition-opacity duration-500 ${
          warping ? 'opacity-0' : 'opacity-[0.04]'
        }`}
        style={{ fontSize: 'clamp(132px, 21vw, 276px)', willChange: 'transform' }}
      >
        {displayYear}
      </div>

      {/* 右侧大画幅 3D 视差摄影画廊（严格限定于顶栏下方与底栏上方净空区，入场时空间推开转场） */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed bottom-[64px] right-0 top-[72px] -z-10 hidden w-[51vw] items-center justify-center overflow-hidden transition-all duration-700 ease-out lg:flex ${
          warping ? 'translate-x-12 scale-[1.22] opacity-0 blur-[4px]' : 'scale-100 opacity-100'
        }`}
        style={{
          maskImage:
            'linear-gradient(to right, transparent 0%, rgba(16,15,20,0.82) 15%, rgba(16,15,20,1) 34%, rgba(16,15,20,0.96) 100%)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0%, rgba(16,15,20,0.82) 15%, rgba(16,15,20,1) 34%, rgba(16,15,20,0.96) 100%)',
        }}
      >
        <div
          className="flex h-full w-full items-center justify-center"
          style={{
            maskImage:
              'linear-gradient(to bottom, transparent 0%, rgba(16,15,20,1) 9%, rgba(16,15,20,1) 91%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, rgba(16,15,20,1) 9%, rgba(16,15,20,1) 91%, transparent 100%)',
          }}
        >
          <div
            ref={wallStageRef}
            className="grid w-full grid-cols-3 gap-4 px-5"
            style={{
              transform:
                'perspective(1280px) rotate(-6.5deg) rotateY(-8deg) scale(1.04)',
              willChange: 'transform',
            }}
          >
            {wallColumns.map((col, cIdx) => (
              <div
                key={cIdx}
                className={`flex flex-col gap-4 ${
                  cIdx % 2 === 0 ? 'anim-waterfall-up' : 'anim-waterfall-down'
                }`}
              >
                {col.map((src, i) => (
                  <div
                    key={`${cIdx}-${i}`}
                    className="overflow-hidden rounded-[5px] bg-[var(--elevated)] p-1 shadow-[0_18px_42px_rgba(20,18,16,0.14)] ring-1 ring-ink/10"
                  >
                    <img
                      src={src}
                      alt=""
                      className="aspect-[4/3] w-full rounded-[3px] object-cover"
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 移动端顶部微缩背景画廊（位于眉标下方，四向轻柔渐隐） */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-16 -z-10 h-[30vh] overflow-hidden opacity-30 lg:hidden"
        style={{
          maskImage:
            'linear-gradient(to bottom, rgba(16,15,20,0.9) 0%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(16,15,20,0.9) 0%, transparent 100%)',
        }}
      >
        <div className="grid grid-cols-3 gap-2.5 px-4 pt-2">
          {wallColumns[0].slice(0, 3).map((src, i) => (
            <img
              key={i}
              src={src}
              alt=""
              className="aspect-[4/3] w-full rounded-[4px] object-cover shadow-sm"
            />
          ))}
        </div>
      </div>

      {/* 美术馆极简眉标 */}
      <header className="electron-drag flex h-11 w-full items-center justify-between">
        <div className="flex items-center gap-3">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: 'var(--accent-fg)' }}
          />
          <span className="font-display text-sm tracking-[0.26em] text-ink">
            LUMENYEAR
          </span>
        </div>

        <div className="electron-no-drag flex items-center gap-3.5">
          {onOpenAtelierLab && (
            <button
              type="button"
              onClick={onOpenAtelierLab}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-[var(--elevated)]/80 px-3 py-1.5 text-[12px] tracking-[0.08em] text-ink transition hover:border-ink/40"
            >
              <span>3D 四宇宙展厅</span>
            </button>
          )}
          <span className="hidden font-mono text-[11px] tracking-[0.2em] text-muted sm:inline">
            本地离线 · 开源
          </span>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="打开偏好设置"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-transparent text-muted transition hover:border-line hover:text-ink"
          >
            <SlidersHorizontal className="h-4 w-4 stroke-[1.5]" />
          </button>
        </div>
      </header>

      {/* 核心策展海报排印区（进入画展时配合画廊做反向优雅景深淡出） */}
      <main
        className={`my-auto flex w-full max-w-[540px] flex-col items-start py-8 transition-all duration-500 ease-out ${
          warping ? '-translate-y-4 scale-[0.97] opacity-0' : 'opacity-100'
        }`}
      >
        <div className="anim-rise flex items-center gap-3 font-mono text-[11px] tracking-[0.26em] text-muted">
          <span style={{ color: 'var(--accent-fg)' }}>
            EDITION {displayYear}
          </span>
          <span className="h-px w-7 bg-line" />
          <span>私人年度影展</span>
        </div>

        <h1
          className="anim-rise-delay-1 mt-4 font-display font-light tracking-[0.1em] text-ink"
          style={{ fontSize: 'clamp(64px, 8.2vw, 114px)', lineHeight: 1.03 }}
        >
          光年纪
        </h1>

        <p className="anim-rise-delay-1 mt-2.5 font-display text-xl font-light italic tracking-[0.04em] text-muted sm:text-[22px]">
          A quiet exhibition of the year you saw.
        </p>

        <p className="anim-rise-delay-1 mt-5 max-w-[430px] text-[15px] font-light leading-[1.9] tracking-[0.04em] text-ink/80">
          无需上传云端。读取相册中沉睡一整年的光影、焦段与经纬坐标，在本地显影为十八幕私人年度画展。
        </p>

        {/* 美术馆规格微标带 */}
        <div className="anim-rise-delay-1 mt-6 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-line/80 py-2.5 font-mono text-[11px] tracking-[0.14em] text-muted">
          <span>18 幕交互画展</span>
          <span className="h-3 w-px bg-line" />
          <span>5 套视觉流派</span>
          <span className="h-3 w-px bg-line" />
          <span>离线 HTML &amp; 海报</span>
        </div>

        {/* 第一梯队：严格单主 CTA 焦点 + 克制细框次操作 */}
        <div className="anim-rise-delay-2 mt-7 flex flex-wrap items-center gap-3.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={handlePrimaryImport}
            className="inline-flex min-h-[46px] items-center gap-2.5 rounded-[4px] bg-[var(--ink)] px-7 py-3 text-[14px] font-normal tracking-[0.12em] text-[var(--bg)] shadow-[0_14px_32px_rgba(22,21,25,0.16)] transition duration-300 hover:-translate-y-0.5 hover:opacity-90 active:translate-y-0 active:scale-[0.98] disabled:opacity-45"
          >
            {platform === 'mobile-native' ? (
              <Camera className="h-4 w-4 stroke-[1.5]" />
            ) : (
              <FolderOpen className="h-4 w-4 stroke-[1.5]" />
            )}
            <span>读取本地相册</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onOpenLanSync}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-[4px] border border-line bg-[var(--elevated)]/65 px-6 py-3 text-[14px] font-normal tracking-[0.1em] text-ink transition duration-300 hover:-translate-y-0.5 hover:border-ink/60 hover:bg-[var(--elevated)] active:translate-y-0"
          >
            <QrCode className="h-4 w-4 stroke-[1.5] opacity-75" />
            <span>扫码同步手机</span>
          </button>
        </div>

        {/* 第二梯队：水平齐整的轻文字动作行 */}
        <div className="anim-rise-delay-2 mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13.5px] tracking-[0.1em] text-muted">
          {platform === 'web' && (
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center border-b border-transparent pb-0.5 transition hover:border-ink/50 hover:text-ink"
            >
              选取整个文件夹
            </button>
          )}

          {platform === 'desktop' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => (usbDevice ? onUsbImport?.() : onRefreshUsb?.())}
              className="inline-flex min-h-[36px] items-center gap-1.5 border-b border-transparent pb-0.5 transition hover:border-ink/50 hover:text-ink"
            >
              <Usb className="h-3.5 w-3.5 stroke-[1.5]" />
              <span>
                {usbDevice
                  ? `数据线直连 · ${usbDevice.name}`
                  : '检测 USB 直连手机'}
              </span>
            </button>
          )}

          {(platform === 'web' || platform === 'desktop') && (
            <span className="h-3 w-px bg-line" aria-hidden="true" />
          )}

          <button
            type="button"
            disabled={isBusy}
            data-cursor="进入"
            onClick={triggerDemoWithWarp}
            className="group inline-flex min-h-[36px] items-center gap-1.5 pb-0.5 text-ink/85 transition hover:text-ink"
          >
            <span className="border-b border-ink/30 pb-0.5 transition group-hover:border-[var(--accent-fg)]">
              观摩示例展
            </span>
            <ArrowRight className="h-3.5 w-3.5 stroke-[1.5] transition-transform duration-300 group-hover:translate-x-1" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            if (list.length > 0) onFilesSelected(list);
            e.target.value = '';
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          // @ts-expect-error webkitdirectory 是浏览器标准目录选择属性
          webkitdirectory=""
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            if (list.length > 0) onFilesSelected(list);
            e.target.value = '';
          }}
        />
      </main>

      {/* 极静底部眉脚（与照片墙严格留空隔离，移动端单行不折行） */}
      <footer className="flex h-11 w-full items-center justify-between gap-3 border-t border-line/75 pt-2 text-[12px] text-muted">
        <span className="whitespace-nowrap font-mono text-[11px] tracking-[0.16em]">
          100% LOCAL<span className="hidden sm:inline"> · ZERO UPLOAD</span> · MIT
        </span>
        <label className="flex shrink-0 items-center gap-2 whitespace-nowrap font-mono text-[11px] tracking-[0.14em]">
          <span>年份</span>
          <select
            value={String(yearOption)}
            onChange={(e) => {
              const v = e.target.value;
              onYearChange(v === 'auto' || v === 'all' ? v : Number(v));
            }}
            aria-label="筛选年份"
            className="cursor-pointer border-b border-line bg-transparent pb-0.5 text-[12px] tracking-[0.1em] text-ink outline-none focus:border-ink"
          >
            <option value="auto">自动识别</option>
            <option value="2026">2026</option>
            <option value="2025">2025</option>
            <option value="all">全部年份</option>
          </select>
        </label>
      </footer>

      {/* 原生 <dialog> 偏好设置弹窗 */}
      <dialog
        ref={settingsDialogRef}
        className="lumen-dialog w-[min(450px,92vw)]"
        onCancel={(e) => {
          e.preventDefault();
          setShowSettings(false);
        }}
        onClick={(e) => {
          if (e.target === settingsDialogRef.current) setShowSettings(false);
        }}
      >
        <div className="p-6">
          <div className="flex items-center justify-between border-b border-line pb-4">
            <div>
              <div className="font-mono text-[10px] tracking-[0.22em] text-muted">
                可选扩展 · 隐私优先
              </div>
              <h2 className="mt-1 font-display text-xl font-normal tracking-[0.08em] text-ink">
                AI 策展题词插件
              </h2>
            </div>
            <button
              type="button"
              aria-label="关闭设置"
              onClick={() => setShowSettings(false)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition hover:border-ink hover:text-ink"
            >
              <X className="h-4 w-4 stroke-[1.5]" />
            </button>
          </div>

          <div className="mt-5 space-y-4 text-[13px]">
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <span className="leading-[1.6] text-ink">
                启用 AI 诗意注脚（仅传文字摘要，绝不传原图）
              </span>
              <input
                type="checkbox"
                checked={aiConfig.enabled}
                onChange={(e) =>
                  onAiConfigChange({ ...aiConfig, enabled: e.target.checked })
                }
                className="h-4 w-4 shrink-0 accent-[var(--accent-fg)]"
              />
            </label>

            <div className="grid grid-cols-3 gap-2">
              {(['ollama', 'openai', 'gemini'] as AiProviderKind[]).map(
                (kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() =>
                      onAiConfigChange({
                        ...aiConfig,
                        provider: kind,
                        baseUrl:
                          kind === 'ollama'
                            ? 'http://localhost:11434'
                            : kind === 'openai'
                              ? 'https://api.openai.com/v1'
                              : 'https://generativelanguage.googleapis.com',
                        model:
                          kind === 'ollama'
                            ? 'qwen2.5:7b'
                            : kind === 'openai'
                              ? 'gpt-4o-mini'
                              : 'gemini-2.0-flash',
                      })
                    }
                    className={`rounded-[4px] border px-2 py-2 font-mono text-[11px] uppercase tracking-[0.14em] transition ${
                      aiConfig.provider === kind
                        ? 'border-ink bg-[var(--ink)]/5 text-ink'
                        : 'border-line text-muted hover:border-ink/40 hover:text-ink'
                    }`}
                  >
                    {kind}
                  </button>
                )
              )}
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10px] tracking-[0.18em] text-muted">
                接口地址
              </label>
              <input
                type="text"
                value={aiConfig.baseUrl}
                onChange={(e) =>
                  onAiConfigChange({ ...aiConfig, baseUrl: e.target.value })
                }
                className="w-full rounded-[4px] border border-line bg-[var(--bg)] px-3 py-2 font-mono text-[12px] text-ink outline-none focus:border-ink"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10px] tracking-[0.18em] text-muted">
                模型名称
              </label>
              <input
                type="text"
                value={aiConfig.model}
                onChange={(e) =>
                  onAiConfigChange({ ...aiConfig, model: e.target.value })
                }
                className="w-full rounded-[4px] border border-line bg-[var(--bg)] px-3 py-2 font-mono text-[12px] text-ink outline-none focus:border-ink"
              />
            </div>

            {aiConfig.provider !== 'ollama' && (
              <div>
                <label className="mb-1.5 block font-mono text-[10px] tracking-[0.18em] text-muted">
                  访问密钥
                </label>
                <input
                  type="password"
                  value={aiConfig.apiKey}
                  placeholder="sk-..."
                  onChange={(e) =>
                    onAiConfigChange({ ...aiConfig, apiKey: e.target.value })
                  }
                  className="w-full rounded-[4px] border border-line bg-[var(--bg)] px-3 py-2 font-mono text-[12px] text-ink outline-none focus:border-ink"
                />
              </div>
            )}
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="min-h-[40px] rounded-[4px] bg-[var(--ink)] px-6 py-2 text-[13px] tracking-[0.12em] text-[var(--bg)] transition hover:opacity-90"
            >
              保存并返回
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
};
