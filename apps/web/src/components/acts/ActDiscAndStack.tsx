import React, { useEffect, useRef, useState } from 'react';
import { Expand, Pause, Play } from 'lucide-react';
import type { PhotoMeta, YearReport } from '@lumenyear/core';
import type { TemplateDefinition } from '@lumenyear/templates';
import { SpinningPrismDisc } from '../interactive/SpinningPrismDisc';
import { soundscape } from '../../services/SoundscapeEngine';
import {
  createSpring,
  prefersReducedMotion,
  SPRING_PRESETS,
  stepSpring,
} from '../../services/springPhysics';

interface ActDiscAndStackProps {
  report: YearReport;
  template: TemplateDefinition;
  onAccentShift: (hex: string) => void;
  onOpenPhoto: (photo: PhotoMeta) => void;
}

/**
 * 棱镜画册（B&O 级极坐标搓碟唱机 + 弹簧寻轨机械唱臂 + 可拖拽甩牌 3D 弹簧立体画册）
 */
export const ActDiscAndStack: React.FC<ActDiscAndStackProps> = ({
  report,
  template,
  onAccentShift,
  onOpenPhoto,
}) => {
  const frames = report.topFiveFrames?.length
    ? report.topFiveFrames
    : report.monthlyHighlights.slice(0, 5).map((m) => m.hero);
  const [mode, setMode] = useState<'disc' | 'stack'>('disc');
  const [focusIdx, setFocusIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [autoCycle, setAutoCycle] = useState(() => !prefersReducedMotion());
  const [armSeeking, setArmSeeking] = useState(false);

  // 立体画册拖拽甩牌状态
  const [stackDragX, setStackDragX] = useState(0);
  const stackDragRef = useRef<{ active: boolean; startX: number; dx: number }>({
    active: false,
    startX: 0,
    dx: 0,
  });

  // 机械唱臂独立二阶弹簧（随切碟寻轨与暂停抬针真实阻尼摆动）
  const armSvgRef = useRef<SVGSVGElement | null>(null);
  const armSpringRef = useRef({
    angle: createSpring(0),
    raf: 0,
    lastTs: 0,
  });

  const active = frames[focusIdx] ?? frames[0];

  useEffect(() => {
    const svg = armSvgRef.current;
    if (!svg) return;
    // 暂停或切歌抬针：外摆 -17deg；落针播放：按当前曲目位置微移 0..+5deg
    const targetAngle = paused || armSeeking ? -17 : focusIdx * 1.4;
    const st = armSpringRef.current;

    if (prefersReducedMotion()) {
      st.angle.value = st.angle.target = targetAngle;
      svg.style.transform = `rotate(${targetAngle}deg)`;
      return;
    }

    st.angle.target = targetAngle;
    if (st.raf) cancelAnimationFrame(st.raf);
    st.lastTs = performance.now();

    const step = (now: number) => {
      const dt = (now - st.lastTs) / 1000;
      st.lastTs = now;
      const moving = stepSpring(st.angle, dt, SPRING_PRESETS.tonearm, 0.02);
      svg.style.transform = `rotate(${st.angle.value.toFixed(2)}deg)`;
      if (moving) st.raf = requestAnimationFrame(step);
    };
    st.raf = requestAnimationFrame(step);
    return () => {
      if (st.raf) cancelAnimationFrame(st.raf);
    };
  }, [paused, armSeeking, focusIdx, mode]);

  if (!active) return null;

  const selectTrack = (i: number, silent = false) => {
    const next = (i + frames.length) % frames.length;
    if (next === focusIdx) return;
    setArmSeeking(true);
    setFocusIdx(next);
    if (frames[next]) onAccentShift(frames[next].dominantHex);
    if (!silent) soundscape.playChime(next);
    window.setTimeout(() => {
      setArmSeeking(false);
      if (!silent) soundscape.playShutter();
    }, 340);
  };

  // 默认自动静谧轮换（唱片模式 4.2s / 立体画册模式 2.8s）
  useEffect(() => {
    if (!autoCycle || frames.length <= 1) return;
    if (mode === 'disc' && paused) return;
    const ms = mode === 'disc' ? 4200 : 2800;
    const timer = window.setInterval(() => {
      selectTrack(focusIdx + 1, true);
    }, ms);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCycle, mode, paused, focusIdx, frames.length]);

  const toggleSpin = () => {
    const nextPaused = !paused;
    setPaused(nextPaused);
    setAutoCycle(!nextPaused);
    soundscape.playShutter();
  };

  const toggleAutoCycle = () => {
    const next = !autoCycle;
    setAutoCycle(next);
    if (mode === 'disc') setPaused(!next);
    soundscape.playShutter();
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-12 pt-14 sm:px-10 lg:px-16">
      {/* 顶部跨页眉标与双视图切签 */}
      <div className="flex w-full max-w-5xl items-end justify-between border-b border-line pb-3.5">
        <h2 className="font-display text-2xl font-light tracking-[0.12em] text-ink sm:text-3xl">
          {mode === 'disc' ? '光学黑胶唱盘' : '精装立体画册'}
        </h2>

        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setMode('disc')}
            className={`relative pb-1 text-[13.5px] tracking-[0.18em] transition ${
              mode === 'disc' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            光学唱片
            <span
              className={`absolute bottom-0 left-0 right-0 h-[1.5px] transition-transform duration-300 ${
                mode === 'disc' ? 'scale-x-100' : 'scale-x-0'
              }`}
              style={{ backgroundColor: 'var(--accent-fg)' }}
            />
          </button>
          <button
            type="button"
            onClick={() => setMode('stack')}
            className={`relative pb-1 text-[13.5px] tracking-[0.18em] transition ${
              mode === 'stack' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            立体画册
            <span
              className={`absolute bottom-0 left-0 right-0 h-[1.5px] transition-transform duration-300 ${
                mode === 'stack' ? 'scale-x-100' : 'scale-x-0'
              }`}
              style={{ backgroundColor: 'var(--accent-fg)' }}
            />
          </button>
          <button
            type="button"
            data-autoplay-state={autoCycle && !(mode === 'disc' && paused) ? 'playing' : 'paused'}
            aria-label={autoCycle && !(mode === 'disc' && paused) ? '暂停自动轮换' : '恢复自动轮换'}
            title={autoCycle && !(mode === 'disc' && paused) ? '暂停轮换' : '自动轮换'}
            onClick={toggleAutoCycle}
            className="liquid-glass inline-flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:text-ink active:scale-90"
          >
            {autoCycle && !(mode === 'disc' && paused) ? (
              <Pause className="h-3 w-3 stroke-[1.7]" />
            ) : (
              <Play className="h-3 w-3 translate-x-[0.5px] stroke-[1.7]" />
            )}
          </button>
        </div>
      </div>

      {mode === 'disc' ? (
        <div className="anim-rise mt-6 grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* 左侧 6 列：极坐标搓碟黑胶唱盘 + 可点击启停的二阶弹簧黄铜唱臂 */}
          <div className="relative flex items-center justify-center py-4 lg:col-span-6">
            <div className="relative flex items-center justify-center">
              <SpinningPrismDisc
                photo={active}
                paused={paused}
                onGrabStart={() => setAutoCycle(false)}
                onClick={() => {
                  setAutoCycle(false);
                  setPaused(true);
                  onOpenPhoto(active);
                }}
              />

              {/* 可交互弹簧黄铜机械唱臂（点击抬针刹停 / 落针巡航） */}
              <button
                type="button"
                aria-label={paused ? '落针启转黑胶唱盘' : '抬针暂停黑胶唱盘'}
                data-cursor={paused ? '落针' : '抬针'}
                onClick={toggleSpin}
                className="absolute -right-12 -top-2 hidden h-[250px] w-[108px] cursor-pointer sm:block"
              >
                <svg
                  ref={armSvgRef}
                  viewBox="0 0 116 270"
                  className="h-full w-full origin-[78px_56px]"
                  style={{ willChange: 'transform' }}
                >
                  <defs>
                    <linearGradient id="brassArm" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#EAD5AE" />
                      <stop offset="48%" stopColor="#BC9962" />
                      <stop offset="100%" stopColor="#7C5E31" />
                    </linearGradient>
                    <radialGradient id="pivotCap" cx="35%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#F2DFBE" />
                      <stop offset="60%" stopColor="#B8935B" />
                      <stop offset="100%" stopColor="#664C27" />
                    </radialGradient>
                  </defs>

                  <rect
                    x="71"
                    y="14"
                    width="14"
                    height="22"
                    rx="2.5"
                    fill="url(#brassArm)"
                  />
                  <line
                    x1="71"
                    y1="21"
                    x2="85"
                    y2="21"
                    stroke="#3E2E17"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                  />

                  <circle
                    cx="78"
                    cy="56"
                    r="23"
                    fill="var(--elevated)"
                    stroke="#B89763"
                    strokeOpacity="0.55"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx="78"
                    cy="56"
                    r="17"
                    fill="none"
                    stroke="#C8A874"
                    strokeOpacity="0.35"
                    strokeWidth="0.9"
                    strokeDasharray="2 3"
                  />
                  <circle cx="78" cy="56" r="9" fill="url(#pivotCap)" />

                  <path
                    d="M 80 34 L 79 162 C 79 182, 70 198, 40 225"
                    fill="none"
                    stroke="rgba(12,12,16,0.2)"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 78 34 L 77 160 C 77 180, 68 196, 38 223"
                    fill="none"
                    stroke="url(#brassArm)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />

                  <g transform="translate(36, 224) rotate(42)">
                    <rect
                      x="-7"
                      y="-12"
                      width="14"
                      height="24"
                      rx="2"
                      fill="#22201E"
                      stroke="#C8A874"
                      strokeWidth="1.1"
                    />
                    <line
                      x1="0"
                      y1="12"
                      x2="0"
                      y2="17"
                      stroke="#EAD5AE"
                      strokeWidth="1.4"
                    />
                    <circle cx="0" cy="18" r="1.8" fill="#F2DFBE" />
                  </g>
                </svg>
              </button>
            </div>
          </div>

          {/* 右侧 6 列：黑胶封套曲目单式作品手记 */}
          <div className="flex flex-col items-start lg:col-span-6">
            <div className="flex w-full items-center justify-between gap-3">
              <div className="font-mono text-[11px] tracking-[0.22em] text-muted">
                TRACK 0{focusIdx + 1} · {paused ? 'PAUSED' : '33⅓ RPM'}
              </div>
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={toggleSpin}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.14em] text-muted transition hover:text-ink"
                >
                  {paused ? (
                    <Play className="h-3.5 w-3.5 stroke-[1.5]" />
                  ) : (
                    <Pause className="h-3.5 w-3.5 stroke-[1.5]" />
                  )}
                  <span>{paused ? '落针启转' : '抬针暂停'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPhoto(active)}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.14em] text-muted transition hover:text-ink"
                >
                  <Expand className="h-3.5 w-3.5 stroke-[1.5]" />
                  <span>灯箱赏析</span>
                </button>
              </div>
            </div>

            <div className="mt-2 font-display text-4xl font-light tracking-[0.1em] text-ink sm:text-[42px]">
              {active.city || active.tag || '年度代表作'}
            </div>

            <div className="mt-1.5 font-mono text-[11.5px] tracking-[0.15em] text-muted">
              {active.cameraModel || 'Digital Lens'}
              {active.focalLength35mm ? ` · ${active.focalLength35mm}mm` : ''}
              {active.aperture ? ` · f/${active.aperture}` : ''} · 美学指数{' '}
              <span className="text-ink">{active.aestheticScore}</span>
            </div>

            {/* Side A 01–05 曲目单式选碟列表 */}
            <div className="mt-5 w-full divide-y divide-line/65 border-y border-line">
              {frames.slice(0, 5).map((p, i) => {
                const isCur = i === focusIdx;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setAutoCycle(false);
                      selectTrack(i);
                    }}
                    className={`group flex w-full items-center gap-3.5 py-2.5 text-left transition duration-200 ${
                      isCur ? 'opacity-100' : 'opacity-60 hover:opacity-95'
                    }`}
                  >
                    <span
                      className="w-6 font-mono text-[11px]"
                      style={{
                        color: isCur ? 'var(--accent-fg)' : 'var(--muted)',
                      }}
                    >
                      0{i + 1}
                    </span>
                    <img
                      src={p.thumbDataUrl}
                      alt=""
                      className={`h-8 w-8 rounded-full border object-cover transition ${
                        isCur ? 'border-[var(--accent-fg)]' : 'border-line'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-[17px] font-light tracking-[0.08em] text-ink">
                        {p.city || p.tag || p.filename.slice(0, 14)}
                      </div>
                    </div>
                    <span className="font-mono text-[10.5px] text-muted">
                      {String(p.month).padStart(2, '0')}月
                    </span>
                    <span className="font-mono text-[11px] text-ink/75">
                      {p.aestheticScore}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="anim-rise mt-7 flex w-full max-w-4xl flex-col items-center gap-8 lg:flex-row lg:justify-between">
          <div className="w-full max-w-xs space-y-1.5">
            {frames.slice(0, 5).map((p, i) => {
              const isCur = i === focusIdx;
              return (
                <button
                  key={p.id}
                  type="button"
                  onMouseEnter={() => {
                    setAutoCycle(false);
                    setFocusIdx(i);
                    onAccentShift(p.dominantHex);
                  }}
                  onClick={() => {
                    setAutoCycle(false);
                    onOpenPhoto(p);
                  }}
                  className={`flex w-full items-baseline gap-4 border-b border-line/60 py-3 text-left transition ${
                    isCur ? 'opacity-100' : 'opacity-50 hover:opacity-90'
                  }`}
                >
                  <span
                    className="font-mono text-[11px]"
                    style={{
                      color: isCur ? 'var(--accent-fg)' : 'var(--muted)',
                    }}
                  >
                    0{i + 1}
                  </span>
                  <div className="flex-1">
                    <div className="font-display text-xl font-light tracking-[0.08em] text-ink">
                      {p.city || p.tag || p.filename.slice(0, 14)}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-muted">
                      {String(p.month).padStart(2, '0')}月 ·{' '}
                      {p.tag || p.dominantHex}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 可左右拖拽甩牌切页的 3D 扇形景深画册 */}
          <div
            data-cursor="甩牌"
            data-cursor-mode="grab"
            className="relative h-[310px] w-[320px] cursor-grab select-none active:cursor-grabbing sm:h-[350px] sm:w-[420px]"
            style={{ perspective: '1200px' }}
            onPointerDown={(e) => {
              setAutoCycle(false);
              stackDragRef.current = { active: true, startX: e.clientX, dx: 0 };
            }}
            onPointerMove={(e) => {
              if (!stackDragRef.current.active) return;
              const dx = e.clientX - stackDragRef.current.startX;
              stackDragRef.current.dx = dx;
              setStackDragX(Math.max(-140, Math.min(140, dx)));
            }}
            onPointerUp={() => {
              if (!stackDragRef.current.active) return;
              const dx = stackDragRef.current.dx;
              stackDragRef.current.active = false;
              setStackDragX(0);
              if (Math.abs(dx) > 54) {
                selectTrack(focusIdx + (dx < 0 ? 1 : -1));
              }
            }}
            onPointerLeave={() => {
              if (!stackDragRef.current.active) return;
              stackDragRef.current.active = false;
              setStackDragX(0);
            }}
          >
            {frames.slice(0, 5).map((p, i) => {
              const offset =
                (i - focusIdx + frames.length) % Math.min(5, frames.length);
              const isCur = offset === 0;
              const isLight = template.tokens.isLight;
              const dragShift = isCur ? stackDragX : stackDragX * 0.14;
              const dragRot = isCur ? stackDragX * 0.08 : 0;

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (Math.abs(stackDragRef.current.dx) > 10) return;
                    if (isCur) onOpenPhoto(p);
                    else selectTrack(i);
                  }}
                  className={`absolute left-1/2 top-1/2 overflow-hidden rounded-[5px] border p-2 shadow-[0_26px_58px_rgba(14,12,10,0.28)] ${
                    stackDragX === 0
                      ? 'transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
                      : ''
                  } ${
                    isLight
                      ? 'border-[#161519]/10 bg-[#FDFBF7]'
                      : 'border-[var(--line)] bg-[var(--elevated)]'
                  }`}
                  style={{
                    width: '296px',
                    height: '216px',
                    zIndex: 30 - offset,
                    opacity: Math.max(0.45, 1 - offset * 0.14),
                    transform: isCur
                      ? `translate(-50%, -50%) translate3d(${dragShift.toFixed(1)}px, 0px, 60px) rotateY(${(dragRot * 0.7).toFixed(1)}deg) rotateZ(${(-2 + dragRot).toFixed(1)}deg)`
                      : `translate(-50%, -50%) translate3d(${(offset * 22 + dragShift).toFixed(1)}px, ${(offset * 16).toFixed(1)}px, ${(-offset * 46).toFixed(0)}px) rotateX(${(12 + offset * 4).toFixed(1)}deg) rotateZ(${(-6 - offset * 4.5).toFixed(1)}deg) scale(${(1 - offset * 0.045).toFixed(3)})`,
                  }}
                >
                  <img
                    src={p.previewDataUrl || p.thumbDataUrl}
                    alt={p.city || p.tag || ''}
                    draggable={false}
                    className="h-full w-full rounded-[2px] object-cover"
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
