import React, { useEffect, useRef } from 'react';
import { Wind } from 'lucide-react';
import type { PhotoMeta } from '@lumenyear/core';
import { soundscape } from '../../services/SoundscapeEngine';
import { prefersReducedMotion } from '../../services/springPhysics';

interface PendulumCharmsProps {
  frames: PhotoMeta[];
  activeIdx: number;
  autoPlay?: boolean;
  onGrabStart?: () => void;
  onToggleAutoPlay?: () => void;
  onFocus: (idx: number) => void;
  onOpen: (photo: PhotoMeta) => void;
}

const SVG_W = 880;
const PIN_LEFT = 24;
const PIN_RIGHT = 856;
const PIN_Y = 16;

/**
 * 柔韧耦合弹性金属悬链 + 3D 阻尼单摆挂画（真实弦波传导物理）
 * - 顶部香槟金悬链不再是静态死线，而是由 5 个实时弹簧挂点串联而成的弹性金属弦
 * - 向下拉扯或左右甩动任意画框时，金属弦真实下坠绷紧、松手回弹并将振动波传向左右挂画
 * - 画框具备水平摆角 θ + 垂直弹性拉扯 Δy + 3D 绕 Y 轴风吹微旋，支持空气行进阵风波
 */
export const PendulumCharms: React.FC<PendulumCharmsProps> = ({
  frames,
  activeIdx,
  autoPlay = true,
  onGrabStart,
  onFocus,
  onOpen,
}) => {
  const slotDefs = [
    { idx: 3, rank: 4, t: 0.095, wire: 44, w: 108, h: 132, restDeg: -1.6 },
    { idx: 1, rank: 2, t: 0.295, wire: 60, w: 126, h: 152, restDeg: 0.9 },
    { idx: 0, rank: 1, t: 0.5, wire: 80, w: 156, h: 190, restDeg: 0 },
    { idx: 2, rank: 3, t: 0.705, wire: 60, w: 126, h: 152, restDeg: -1.0 },
    { idx: 4, rank: 5, t: 0.905, wire: 44, w: 108, h: 132, restDeg: 1.5 },
  ];

  const ordered = slotDefs
    .map((s) =>
      frames[s.idx] ? { ...s, photo: frames[s.idx], origIdx: s.idx } : null
    )
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const restY = (t: number) =>
    (1 - t) * (1 - t) * PIN_Y + 2 * (1 - t) * t * 88 + t * t * PIN_Y;
  const restX = (t: number) =>
    (1 - t) * (1 - t) * PIN_LEFT + 2 * (1 - t) * t * 440 + t * t * PIN_RIGHT;

  const wirePathRef = useRef<SVGPathElement | null>(null);
  const wireShadowRef = useRef<SVGPathElement | null>(null);
  const ringRefs = useRef<Array<SVGCircleElement | null>>([]);
  const charmRefs = useRef<Array<HTMLDivElement | null>>([]);
  const cardInnerRefs = useRef<Array<HTMLDivElement | null>>([]);

  const physicsRef = useRef<{
    angles: number[];
    angVels: number[];
    restAngles: number[];
    sagY: number[];
    sagVel: number[];
    twistY: number[];
    twistVel: number[];
    dragIdx: number;
    lastX: number;
    lastY: number;
  }>({
    angles: ordered.map((item) => item.restDeg),
    angVels: ordered.map(() => 0),
    restAngles: ordered.map((item) => item.restDeg),
    sagY: ordered.map(() => 0),
    sagVel: ordered.map(() => 0),
    twistY: ordered.map(() => 0),
    twistVel: ordered.map(() => 0),
    dragIdx: -1,
    lastX: 0,
    lastY: 0,
  });

  /** 构造通过两端黄铜锚钉 + 5 枚动态挂点的光滑弹性悬链 SVG Path */
  const buildCatenaryPath = (sags: number[], yOffset = 0): string => {
    const pts: Array<[number, number]> = [[PIN_LEFT, PIN_Y + yOffset]];
    for (let i = 0; i < ordered.length; i++) {
      pts.push([
        restX(ordered[i].t),
        restY(ordered[i].t) + (sags[i] ?? 0) + yOffset,
      ]);
    }
    pts.push([PIN_RIGHT, PIN_Y + yOffset]);

    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      // Catmull-Rom 转三次贝塞尔，弦形极其顺滑且严格过每一个挂环中心
      const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
      const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
      const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
  };

  useEffect(() => {
    const reducedMotion = prefersReducedMotion();
    let raf = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const p = physicsRef.current;
      const n = ordered.length;

      if (!reducedMotion) {
        // 1) 金属悬链耦合弹簧弦：每点同时受自身回弹力 + 左右邻节点拉扯传导
        const sagForces = new Array<number>(n).fill(0);
        for (let i = 0; i < n; i++) {
          if (i === p.dragIdx) continue;
          const leftSag = i > 0 ? p.sagY[i - 1] : 0;
          const rightSag = i < n - 1 ? p.sagY[i + 1] : 0;
          const springBack = -170 * p.sagY[i];
          const couple = 88 * (leftSag + rightSag - 2 * p.sagY[i]);
          sagForces[i] = springBack + couple - 11.5 * p.sagVel[i];
        }

        for (let i = 0; i < n; i++) {
          if (i !== p.dragIdx) {
            p.sagVel[i] += sagForces[i] * dt;
            p.sagY[i] += p.sagVel[i] * dt;

            // 单摆摆角二阶重力回复 + 相邻弦波扰动
            const rest = p.restAngles[i] ?? 0;
            const kPend = i === Math.floor(n / 2) ? 26 : 34;
            const neighborSlope =
              ((i < n - 1 ? p.sagY[i + 1] : 0) - (i > 0 ? p.sagY[i - 1] : 0)) *
              0.42;
            const angAcc =
              -kPend * (p.angles[i] - rest) +
              neighborSlope * 4 -
              3.4 * p.angVels[i];
            p.angVels[i] += angAcc * dt;
            p.angles[i] += p.angVels[i] * dt;

            // 3D 绕 Y 轴微旋回弹（赋予轻盈卡片迎风翻转质感）
            const twistAcc = -38 * p.twistY[i] - 4.8 * p.twistVel[i];
            p.twistVel[i] += twistAcc * dt;
            p.twistY[i] += p.twistVel[i] * dt;
          }
        }

        // 柔和排斥避免大摆幅相邻挂画重叠
        for (let i = 0; i < n - 1; i++) {
          const diff = p.angles[i + 1] - p.angles[i];
          if (diff > 18 && p.dragIdx !== i + 1) {
            p.angVels[i + 1] -= 18 * dt;
          } else if (diff < -18 && p.dragIdx !== i) {
            p.angVels[i] += 18 * dt;
          }
        }
      }

      // 更新实时弹性悬链路径与 5 个金属挂环坐标
      if (wirePathRef.current) {
        wirePathRef.current.setAttribute('d', buildCatenaryPath(p.sagY, 0));
      }
      if (wireShadowRef.current) {
        wireShadowRef.current.setAttribute('d', buildCatenaryPath(p.sagY, 5));
      }

      for (let i = 0; i < n; i++) {
        const cy = restY(ordered[i].t) + p.sagY[i];
        const ring = ringRefs.current[i];
        if (ring) {
          ring.setAttribute('cy', cy.toFixed(1));
        }
        const el = charmRefs.current[i];
        if (el) {
          el.style.transform = `translate3d(-50%, ${p.sagY[i].toFixed(1)}px, 0) rotate(${p.angles[i].toFixed(2)}deg)`;
        }
        const inner = cardInnerRefs.current[i];
        if (inner) {
          inner.style.transform = `perspective(700px) rotateY(${p.twistY[i].toFixed(1)}deg)`;
        }
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onMove = (e: PointerEvent) => {
      const p = physicsRef.current;
      if (p.dragIdx < 0) return;
      const dx = e.clientX - p.lastX;
      const dy = e.clientY - p.lastY;
      p.lastX = e.clientX;
      p.lastY = e.clientY;

      const idx = p.dragIdx;
      p.angles[idx] = Math.max(-32, Math.min(32, p.angles[idx] - dx * 0.44));
      p.angVels[idx] = -dx * 2.8;
      p.sagY[idx] = Math.max(-10, Math.min(38, p.sagY[idx] + dy * 0.45));
      p.sagVel[idx] = dy * 3.2;
      p.twistVel[idx] += dx * 2.2;

      // 实时弦张力拉动邻近挂画微倾
      if (idx > 0) {
        p.angVels[idx - 1] -= dx * 0.9;
        p.sagVel[idx - 1] += dy * 1.4;
      }
      if (idx < ordered.length - 1) {
        p.angVels[idx + 1] -= dx * 0.9;
        p.sagVel[idx + 1] += dy * 1.4;
      }
    };
    const onUp = () => {
      const p = physicsRef.current;
      if (p.dragIdx >= 0) {
        // 松手瞬间产生清脆金属弦回弹感
        p.sagVel[p.dragIdx] -= p.sagY[p.dragIdx] * 2.4;
      }
      p.dragIdx = -1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordered.length]);

  /** 真实空气行进阵风波：按空气流速从左到右（或右到左）依次拂动 5 张挂画 */
  const triggerWindWave = (silent = false) => {
    const dir = Math.random() > 0.5 ? 1 : -1;
    const p = physicsRef.current;
    const order = dir > 0 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0];
    if (!silent) soundscape.playWindRipple();
    order.forEach((slotIdx, step) => {
      window.setTimeout(() => {
        if (slotIdx >= p.angVels.length) return;
        const amp = silent ? 34 : 64;
        p.angVels[slotIdx] += dir * (amp + (step % 2) * 14);
        p.sagVel[slotIdx] += silent ? 24 : 52;
        p.twistVel[slotIdx] += dir * (silent ? 46 : 95);
      }, step * 82);
    });
  };

  // 转场入幕即拂过一道静谧微风波，并在 autoPlay 下每隔 5.2s 轻拂续动
  useEffect(() => {
    if (!autoPlay || prefersReducedMotion()) return;
    const intro = window.setTimeout(() => {
      if (physicsRef.current.dragIdx < 0) triggerWindWave(true);
    }, 180);
    const loop = window.setInterval(() => {
      if (physicsRef.current.dragIdx < 0) triggerWindWave(true);
    }, 5200);
    return () => {
      window.clearTimeout(intro);
      window.clearInterval(loop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay]);

  return (
    <div className="relative flex w-full max-w-[920px] flex-col items-center select-none">
      {/* 精密标尺坐标系舞台：墙面黄铜钉扣 + 实时弹性悬链 + 5 枚阻尼悬垂相框 */}
      <div className="relative h-[296px] w-full sm:h-[344px] lg:h-[368px]">
        <svg
          viewBox={`0 0 ${SVG_W} 112`}
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-0 top-0 h-[112px] w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="atelierBrassWire" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#A68554" />
              <stop offset="22%" stopColor="#C8A874" />
              <stop offset="50%" stopColor="#E4CDA4" />
              <stop offset="78%" stopColor="#C8A874" />
              <stop offset="100%" stopColor="#A68554" />
            </linearGradient>
          </defs>

          {/* 悬链动态墙面投影 */}
          <path
            ref={wireShadowRef}
            d={buildCatenaryPath(ordered.map(() => 0), 5)}
            fill="none"
            stroke="rgba(16,14,12,0.09)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* 实时弹性变形拉丝香槟金悬链 */}
          <path
            ref={wirePathRef}
            d={buildCatenaryPath(ordered.map(() => 0), 0)}
            fill="none"
            stroke="url(#atelierBrassWire)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* 左右两端墙面黄铜固定钉扣 */}
          {[PIN_LEFT, PIN_RIGHT].map((pinX) => (
            <g key={pinX}>
              <circle cx={pinX} cy="18" r="7.5" fill="rgba(16,14,12,0.12)" />
              <circle
                cx={pinX}
                cy={PIN_Y}
                r="6.2"
                fill="var(--elevated)"
                stroke="#B89763"
                strokeWidth="1.4"
              />
              <circle cx={pinX} cy={PIN_Y} r="2.2" fill="#B89763" />
            </g>
          ))}

          {/* 5 枚实时跟随悬链弹性位移的金属挂环 */}
          {ordered.map((item, i) => (
            <circle
              key={item.photo.id}
              ref={(el) => {
                ringRefs.current[i] = el;
              }}
              cx={restX(item.t)}
              cy={restY(item.t)}
              r="3.2"
              fill="var(--bg)"
              stroke="#C4A470"
              strokeWidth="1.25"
            />
          ))}
        </svg>

        {/* 5 枚精确锚定在弹性悬链挂环上的无酸厚卡纸阻尼挂画 */}
        {ordered.map((item, i) => {
          const active = item.origIdx === activeIdx;
          const anchorLeftPct = (restX(item.t) / SVG_W) * 100;
          const anchorTopPx = restY(item.t);
          return (
            <div
              key={item.photo.id}
              data-charm-idx={i}
              data-cursor="拉扯"
              data-cursor-mode="grab"
              ref={(el) => {
                charmRefs.current[i] = el;
              }}
              onPointerDown={(e) => {
                physicsRef.current.dragIdx = i;
                physicsRef.current.lastX = e.clientX;
                physicsRef.current.lastY = e.clientY;
                onGrabStart?.();
                onFocus(item.origIdx);
                soundscape.playChime(i);
              }}
              onPointerEnter={() => {
                physicsRef.current.angVels[i] += 24;
                physicsRef.current.sagVel[i] += 22;
                physicsRef.current.twistVel[i] += 36;
                onFocus(item.origIdx);
              }}
              onDoubleClick={() => onOpen(item.photo)}
              style={{
                left: `${anchorLeftPct.toFixed(2)}%`,
                top: `${anchorTopPx.toFixed(1)}px`,
                transform: `translate3d(-50%, 0, 0) rotate(${item.restDeg}deg)`,
                willChange: 'transform',
              }}
              className={`absolute flex origin-top cursor-grab flex-col items-center active:cursor-grabbing ${
                active ? 'z-20' : 'z-10'
              }`}
            >
              {/* 1px 极细金丝吊线 */}
              <div
                className="w-px"
                style={{
                  height: `${item.wire}px`,
                  background:
                    'linear-gradient(to bottom, rgba(196,164,112,0.92), rgba(196,164,112,0.48))',
                }}
              />
              {/* 顶部金属吊环 */}
              <div className="-mb-1 h-2 w-2 rounded-full border border-[#C4A470]/85 bg-[var(--bg)]" />

              {/* 博物馆厚卡纸精裱相框（带 3D 迎风微旋层） */}
              <div
                ref={(el) => {
                  cardInnerRefs.current[i] = el;
                }}
                style={{ willChange: 'transform' }}
                className={`group relative overflow-hidden rounded-[5px] border p-1.5 transition-shadow duration-400 sm:p-2 ${
                  active
                    ? 'border-[#C4A470] bg-[#FDFBF7] shadow-[0_26px_54px_rgba(18,16,14,0.26),0_2px_8px_rgba(18,16,14,0.12)]'
                    : 'border-[#332E28]/20 bg-[#FAF7F1] shadow-[0_16px_34px_rgba(18,16,14,0.16),0_1px_4px_rgba(18,16,14,0.08)]'
                }`}
              >
                <div
                  className="overflow-hidden rounded-[2px] bg-[#161519]/10 ring-1 ring-[#161519]/10"
                  style={{
                    width: `clamp(${Math.round(item.w * 0.38)}px, ${Math.round(item.w * 0.125)}vw, ${item.w}px)`,
                    height: `clamp(${Math.round(item.h * 0.38)}px, ${Math.round(item.h * 0.125)}vw, ${item.h}px)`,
                  }}
                >
                  <img
                    src={item.photo.previewDataUrl || item.photo.thumbDataUrl}
                    alt={item.photo.city || item.photo.tag || ''}
                    draggable={false}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between px-0.5 font-mono text-[9.5px] tracking-[0.12em] text-[#5B554C]">
                  <span>0{item.rank}</span>
                  <span className="hidden max-w-[74px] truncate font-sans text-[10.5px] sm:inline">
                    {item.photo.city || item.photo.tag || ''}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 极简轻拂微按钮 */}
      <button
        type="button"
        onClick={() => triggerWindWave(false)}
        className="mt-1 inline-flex items-center gap-2 rounded-full border border-line bg-[var(--elevated)]/70 px-3.5 py-1.5 font-mono text-[11px] tracking-[0.18em] text-muted transition hover:border-ink/40 hover:text-ink active:scale-[0.97]"
      >
        <Wind className="h-3.5 w-3.5 stroke-[1.5]" />
        <span>轻拂阵风</span>
      </button>
    </div>
  );
};
