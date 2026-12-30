import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ImagePlus,
  Layers,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildUserAtelierPhotos,
  getDefaultAtelierPhotos,
} from './atelierAssets';
import { AtelierSoundEngine } from './AtelierSoundEngine';
import {
  getUniverseMeta,
  UNIVERSES,
  type AtelierPhotoItem,
  type AtelierSoundKind,
  type SceneIndex,
  type UniverseId,
} from './types';
import { PrismNoirUniverse } from './universes/PrismNoirUniverse';
import { AtelierIvoryUniverse } from './universes/AtelierIvoryUniverse';
import { LeicaMechanicaUniverse } from './universes/LeicaMechanicaUniverse';
import { KineticPressUniverse } from './universes/KineticPressUniverse';

interface AtelierLabShellProps {
  onOpenClassicApp: () => void;
}

const MOBILE_SHORT_NAMES: Record<UniverseId, string> = {
  'prism-noir': '棱镜暗房',
  'atelier-ivory': '白昼馆',
  'leica-mechanica': '光学仪',
  'kinetic-press': '先锋画报',
};

export const AtelierLabShell: React.FC<AtelierLabShellProps> = ({
  onOpenClassicApp,
}) => {
  const [universeId, setUniverseId] = useState<UniverseId>('prism-noir');
  const [activeScene, setActiveScene] = useState<SceneIndex>(0);
  const [switching, setSwitching] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [dragHover, setDragHover] = useState(false);
  const [customNotice, setCustomNotice] = useState<string | null>(null);

  const defaultPhotos = useMemo(() => getDefaultAtelierPhotos(), []);
  const [photos, setPhotos] = useState<AtelierPhotoItem[]>(defaultPhotos);
  const [isUsingLocalPhotos, setIsUsingLocalPhotos] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);
  const soundRef = useRef<AtelierSoundEngine | null>(null);
  const switchTimerRef = useRef<number | null>(null);

  const currentMeta = useMemo(() => getUniverseMeta(universeId), [universeId]);

  useEffect(() => {
    const engine = new AtelierSoundEngine();
    soundRef.current = engine;
    return () => {
      engine.dispose();
      soundRef.current = null;
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      objectUrlsRef.current = [];
      if (switchTimerRef.current) window.clearTimeout(switchTimerRef.current);
    };
  }, []);

  // 同步文档全套色彩 Token（含光标强调色与浮层底色），彻底消灭切换露边与错色
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--bg', currentMeta.bgHex);
    root.style.setProperty('--ink', currentMeta.inkHex);
    root.style.setProperty('--accent', currentMeta.accentHex);
    root.style.setProperty('--accent-fg', currentMeta.accentHex);
    root.style.setProperty(
      '--elevated',
      currentMeta.isLight ? '#FAF8F4' : '#12151E'
    );
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', currentMeta.bgHex);
  }, [currentMeta]);

  const handleSound = useCallback((kind: AtelierSoundKind, intensity = 0.7) => {
    soundRef.current?.play(kind, intensity);
  }, []);

  const handleToggleSound = () => {
    if (!soundRef.current) return;
    const next = soundRef.current.toggle(universeId);
    setSoundOn(next);
  };

  const handleSwitchUniverse = useCallback(
    (nextId: UniverseId) => {
      if (nextId === universeId) return;
      if (switchTimerRef.current) window.clearTimeout(switchTimerRef.current);
      setSwitching(true);
      soundRef.current?.setUniverse(nextId);
      switchTimerRef.current = window.setTimeout(() => {
        setUniverseId(nextId);
        setActiveScene(0);
        window.requestAnimationFrame(() => {
          setSwitching(false);
        });
      }, 160);
    },
    [universeId]
  );

  // 键盘快捷操控：1-4 切四大宇宙，上下方向键切 3 幕
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === '1') handleSwitchUniverse('prism-noir');
      else if (e.key === '2') handleSwitchUniverse('atelier-ivory');
      else if (e.key === '3') handleSwitchUniverse('leica-mechanica');
      else if (e.key === '4') handleSwitchUniverse('kinetic-press');
      else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        setActiveScene((s) => (s < 2 ? ((s + 1) as SceneIndex) : s));
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        setActiveScene((s) => (s > 0 ? ((s - 1) as SceneIndex) : s));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSwitchUniverse]);

  const injectLocalFiles = async (files: File[]) => {
    const { items, objectUrls } = await buildUserAtelierPhotos(files);
    if (items.length === 0) return;
    objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    objectUrlsRef.current = objectUrls;
    setPhotos(items);
    setIsUsingLocalPhotos(true);
    setCustomNotice(`已离线载入 ${objectUrls.length} 张本地相册底片`);
    handleSound('prism-shimmer', 0.85);
    window.setTimeout(() => setCustomNotice(null), 3200);
  };

  const resetToCurated = () => {
    objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    objectUrlsRef.current = [];
    setPhotos(defaultPhotos);
    setIsUsingLocalPhotos(false);
    setCustomNotice('已恢复 12 帧大师策展示例片库');
    window.setTimeout(() => setCustomNotice(null), 2400);
  };

  const isLight = currentMeta.isLight;
  // 严格使用 Tailwind v3 合法标准透明度与单光源 Liquid Glass 高光阴影
  const chromeTone = isLight
    ? 'bg-[#FAF8F4]/85 border-[#161614]/15 text-[#161614] shadow-[inset_0_1px_0_rgba(255,253,248,0.85),0_10px_28px_rgba(22,22,20,0.08)]'
    : 'bg-[#10131A]/80 border-[#F3EEE6]/15 text-[#F3EEE6] shadow-[inset_0_1px_0_rgba(243,238,230,0.12),0_12px_32px_rgba(4,5,9,0.45)]';
  const railTone = isLight
    ? 'bg-[#FAF8F4]/80 border-[#161614]/15 text-[#161614]'
    : 'bg-[#0B0E16]/75 border-[#F3EEE6]/15 text-[#F3EEE6]';
  const hintTone = isLight
    ? 'text-[#161614]/65 bg-[#FAF8F4]/70'
    : 'text-[#F3EEE6]/65 bg-[#0A0C12]/65';

  return (
    <main
      className="relative h-screen w-screen overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDragHover(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragHover(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragHover(false);
        const list = Array.from(e.dataTransfer.files || []);
        if (list.length > 0) void injectLocalFiles(list);
      }}
    >
      {/* 当前激活的单一 3D WebGL 视觉宇宙（严格 1 Context，切换彻底 dispose） */}
      <div className="absolute inset-0">
        {universeId === 'prism-noir' && (
          <PrismNoirUniverse
            photos={photos}
            activeScene={activeScene}
            onSceneChange={setActiveScene}
            reducedMotion={reducedMotion}
            onSound={handleSound}
          />
        )}
        {universeId === 'atelier-ivory' && (
          <AtelierIvoryUniverse
            photos={photos}
            activeScene={activeScene}
            onSceneChange={setActiveScene}
            reducedMotion={reducedMotion}
            onSound={handleSound}
          />
        )}
        {universeId === 'leica-mechanica' && (
          <LeicaMechanicaUniverse
            photos={photos}
            activeScene={activeScene}
            onSceneChange={setActiveScene}
            reducedMotion={reducedMotion}
            onSound={handleSound}
          />
        )}
        {universeId === 'kinetic-press' && (
          <KineticPressUniverse
            photos={photos}
            activeScene={activeScene}
            onSceneChange={setActiveScene}
            reducedMotion={reducedMotion}
            onSound={handleSound}
          />
        )}
      </div>

      {/* 宇宙切换极速光学快门转场帘 */}
      <div
        className={`pointer-events-none absolute inset-0 z-30 transition-opacity duration-200 ${
          switching ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ backgroundColor: currentMeta.bgHex }}
        aria-hidden="true"
      />

      {/* 拖拽本地相册全屏响应提示框 */}
      {dragHover && (
        <div className="pointer-events-none absolute inset-6 z-50 rounded-3xl border-2 border-dashed border-[#E5A95C] bg-[#0B0D14]/85 backdrop-blur-md flex flex-col items-center justify-center text-[#F5EFE6]">
          <ImagePlus className="h-9 w-9 text-[#E5A95C] mb-3" />
          <p className="text-[20px] font-light tracking-[0.1em]">
            松手即可将本地照片实时注入四大 3D 光学宇宙
          </p>
          <p className="mt-1.5 font-mono text-[11px] tracking-[0.2em] text-[#F5EFE6]/65">
            100% LOCAL · ZERO UPLOAD
          </p>
        </div>
      )}

      {/* 顶部隐退画框控层（去除自夸标签，保持极静谧策展编号） */}
      <header className="pointer-events-none fixed top-0 inset-x-0 z-40 px-4 md:px-10 pt-4 flex items-center justify-between gap-3">
        <div
          className={`pointer-events-auto inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border backdrop-blur-xl transition-colors ${chromeTone}`}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: currentMeta.accentHex }}
          />
          <span className="font-mono text-[11px] tracking-[0.22em] font-medium">
            LUMENYEAR
          </span>
          <span className="hidden sm:inline font-mono text-[10px] tracking-[0.18em] opacity-60">
            · {currentMeta.code} / {currentMeta.enName}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {isUsingLocalPhotos && (
            <button
              type="button"
              onClick={resetToCurated}
              aria-label="恢复默认策展示例片库"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border backdrop-blur-xl text-[12px] tracking-[0.06em] transition-colors ${chromeTone}`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">恢复示例</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            data-cursor="试穿"
            aria-label="上传本地照片实时试穿四大 3D 宇宙"
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border backdrop-blur-xl text-[12px] tracking-[0.08em] transition-colors ${chromeTone}`}
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>换我的照片</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundOn ? '关闭物理拟音声景' : '开启物理拟音声景'}
            className={`inline-flex items-center justify-center h-8 w-8 rounded-full border backdrop-blur-xl transition-colors ${chromeTone}`}
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 opacity-70" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenClassicApp}
            aria-label="切换到原版十二幕年度画展对比"
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border backdrop-blur-xl text-[12px] tracking-[0.08em] transition-colors ${chromeTone}`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">原版 12 幕</span>
          </button>
        </div>
      </header>

      {/* 本地照片替换轻浮提示 */}
      {customNotice && (
        <div
          role="status"
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-full border backdrop-blur-xl font-mono text-[11px] tracking-[0.12em] ${chromeTone}`}
        >
          {customNotice}
        </div>
      )}

      {/* 右侧极简 3 幕切换标尺（带独立高对比微护底胶囊，绝不撞色或上下错位） */}
      <nav
        aria-label="当前宇宙三幕切换"
        className={`fixed right-3 md:right-5 top-1/2 -translate-y-1/2 z-40 flex flex-col items-end gap-2 px-2 py-2.5 rounded-full border backdrop-blur-xl ${railTone}`}
      >
        {currentMeta.scenes.map((sc) => {
          const active = sc.index === activeScene;
          return (
            <button
              key={sc.code}
              type="button"
              onClick={() => setActiveScene(sc.index)}
              aria-label={`切换到第 ${sc.code} 幕 ${sc.label}`}
              aria-current={active ? 'step' : undefined}
              className="group flex items-center gap-2 py-0.5 leading-none"
            >
              <span
                className={`hidden md:inline font-mono text-[10px] tracking-[0.14em] transition-opacity ${
                  active
                    ? 'opacity-100 font-medium'
                    : 'opacity-45 group-hover:opacity-90'
                }`}
              >
                {sc.code}
              </span>
              <span
                className={`block rounded-full transition-all ${
                  active ? 'w-4 h-1.5' : 'w-1.5 h-1.5 opacity-40 group-hover:opacity-85'
                }`}
                style={{
                  backgroundColor: active
                    ? currentMeta.accentHex
                    : currentMeta.inkHex,
                }}
              />
            </button>
          );
        })}
      </nav>

      {/* 底部居中单光源 Liquid Glass 四大宇宙一键盲测切换坞（390px 完整 4 列零裁切） */}
      <nav
        aria-label="四大视觉宇宙切换坞"
        className="fixed bottom-3.5 inset-x-0 z-40 flex flex-col items-center gap-1.5 px-3 pointer-events-none"
      >
        <div
          className={`pointer-events-auto grid grid-cols-4 sm:inline-flex items-center p-1 rounded-[22px] border backdrop-blur-2xl w-full max-w-[366px] sm:w-auto sm:max-w-none ${chromeTone}`}
        >
          {UNIVERSES.map((u) => {
            const active = u.id === universeId;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => handleSwitchUniverse(u.id)}
                aria-pressed={active}
                data-universe-tab={u.id}
                className={`relative flex items-center justify-center gap-1.5 px-1.5 sm:px-4 py-2 rounded-[18px] text-[11px] sm:text-[12px] tracking-[0.04em] sm:tracking-[0.06em] whitespace-nowrap transition-all ${
                  active
                    ? isLight
                      ? 'bg-[#161614] text-[#FAF8F4]'
                      : 'bg-[#F3EEE6] text-[#0E1016]'
                    : isLight
                      ? 'text-[#161614]/70 hover:text-[#161614]'
                      : 'text-[#F3EEE6]/70 hover:text-[#F3EEE6]'
                }`}
              >
                <span className="hidden sm:inline font-mono text-[10px] opacity-70">
                  {u.code}
                </span>
                <span className="font-medium sm:hidden">
                  {MOBILE_SHORT_NAMES[u.id]}
                </span>
                <span className="font-medium hidden sm:inline">{u.name}</span>
              </button>
            );
          })}
        </div>

        <p
          className={`hidden sm:inline-block px-3 py-0.5 rounded-full font-mono text-[10px] tracking-[0.14em] backdrop-blur-md ${hintTone}`}
        >
          {currentMeta.scenes[activeScene].gestureHint} · 快捷键 1-4 切宇宙 / ↑↓ 切幕
        </p>
      </nav>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          if (list.length > 0) void injectLocalFiles(list);
          e.target.value = '';
        }}
      />
    </main>
  );
};
