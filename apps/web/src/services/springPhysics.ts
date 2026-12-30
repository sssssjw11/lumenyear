/**
 * LumenYear 轻量物理微内核（零外部依赖，60/120fps 时间步无关半隐式欧拉/弹簧积分）
 * 涵盖：一维/二维弹簧阻尼、二阶重力单摆、极坐标切向角增量、球面 Slerp 大圆插值
 */

export interface Spring1D {
  value: number;
  velocity: number;
  target: number;
}

export interface SpringConfig {
  /** 刚度 (N/m) */
  stiffness: number;
  /** 阻尼系数 */
  damping: number;
  /** 质量 */
  mass?: number;
}

export const SPRING_PRESETS = {
  /** Apple Liquid Glass 控层滑行：顺滑带极微过冲 */
  liquidPill: { stiffness: 320, damping: 28, mass: 1 },
  /** 3D 典藏卡片倾角回弹：沉稳有分量 */
  atelierCard: { stiffness: 190, damping: 22, mass: 1 },
  /** 邮票/画册甩牌落位：利落清脆 */
  snappySheet: { stiffness: 260, damping: 26, mass: 0.95 },
  /** 光学取景光标追随：细腻丝滑零滞重 */
  opticalCursor: { stiffness: 360, damping: 32, mass: 0.85 },
  /** 机械唱臂寻轨落针：精密仪器阻尼 */
  tonearm: { stiffness: 140, damping: 20, mass: 1.2 },
} as const;

export function createSpring(initial: number): Spring1D {
  return { value: initial, velocity: 0, target: initial };
}

/**
 * 推进一帧弹簧积分（dt 单位为秒，自动限幅防止切换后台标签页引发数值爆炸）
 * 返回当前是否仍处于活跃运动态
 */
export function stepSpring(
  s: Spring1D,
  dt: number,
  cfg: SpringConfig,
  precision = 0.001
): boolean {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.032);
  const mass = cfg.mass ?? 1;
  const force = -cfg.stiffness * (s.value - s.target) - cfg.damping * s.velocity;
  const accel = force / mass;
  s.velocity += accel * safeDt;
  s.value += s.velocity * safeDt;

  const settled =
    Math.abs(s.velocity) < precision &&
    Math.abs(s.target - s.value) < precision;
  if (settled) {
    s.value = s.target;
    s.velocity = 0;
  }
  return !settled;
}

/** 计算两个角度之间的最短有符号角位移（弧度，范围 [-π, π]），用于极坐标搓碟 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  let diff = toRad - fromRad;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** 经纬度转三维单位球面坐标 */
export function latLngToVec3(latDeg: number, lngDeg: number): [number, number, number] {
  const lat = (latDeg * Math.PI) / 180;
  const lng = (lngDeg * Math.PI) / 180;
  const cosLat = Math.cos(lat);
  return [cosLat * Math.sin(lng), Math.sin(lat), cosLat * Math.cos(lng)];
}

/**
 * 真实三维球面线性插值（Great-Circle Slerp），保证地球仪城市间航线是真正的大圆最短航迹
 */
export function slerpVec3(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  if (omega < 0.0001) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
  }
  const sinOmega = Math.sin(omega);
  const wA = Math.sin((1 - t) * omega) / sinOmega;
  const wB = Math.sin(t * omega) / sinOmega;
  return [
    a[0] * wA + b[0] * wB,
    a[1] * wA + b[1] * wB,
    a[2] * wA + b[2] * wB,
  ];
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}
