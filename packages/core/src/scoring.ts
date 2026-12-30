import { colorDistanceRgb } from './color.js';
import type { PhotoColorProfile } from './color.js';
import {
  MONTH_SHORT,
  type ExifParsed,
  type MonthlyHighlight,
  type PhotoMeta,
  type RgbaBuffer,
} from './types.js';

export interface NoiseCheckResult {
  isScreenshotLikely: boolean;
  reason?: string;
}

const SCREENSHOT_NAME_RE =
  /(screenshot|screen_shot|screen-shot|screencap|截屏|截图|录屏|wx_camera_screen|mmexport.*chat|alipay|wechat_pay|clipboard)/i;

/** 识别截屏、聊天白图、极小缩略图等非摄影噪声帧 */
export function detectNoise(params: {
  filename: string;
  width: number;
  height: number;
  exif: ExifParsed;
  colors: PhotoColorProfile;
  screenshotHint?: boolean;
}): NoiseCheckResult {
  const { filename, width, height, exif, colors, screenshotHint } = params;
  if (screenshotHint) {
    return { isScreenshotLikely: true, reason: 'screenshot-hint' };
  }
  if (SCREENSHOT_NAME_RE.test(filename)) {
    return { isScreenshotLikely: true, reason: 'filename-pattern' };
  }
  if (width > 0 && height > 0 && Math.max(width, height) < 380) {
    return { isScreenshotLikely: true, reason: 'too-small' };
  }

  // 高占比纯白文档/聊天记录截屏（排除真正带相机 EXIF 的雪景）
  if (colors.pureWhiteRatio > 0.62 && !exif.hasCameraExif) {
    return { isScreenshotLikely: true, reason: 'white-document' };
  }

  // 典型全面屏手机截图比例（无相机 EXIF 且为 PNG 或极端长宽比）
  if (width > 0 && height > 0 && !exif.hasCameraExif) {
    const longRatio = Math.max(width, height) / Math.max(1, Math.min(width, height));
    const isPng = /\.png$/i.test(filename);
    if (isPng && longRatio >= 1.95 && longRatio <= 2.35) {
      return { isScreenshotLikely: true, reason: 'phone-aspect-png' };
    }
    if (longRatio > 2.65) {
      return { isScreenshotLikely: true, reason: 'long-scroll-capture' };
    }
  }

  return { isScreenshotLikely: false };
}

/** 基于灰度图的 Laplacian 梯度方差估算细节锐度 (0-100) */
export function computeSharpness(pixels?: RgbaBuffer): number {
  if (!pixels || pixels.width < 8 || pixels.height < 8) return 55;
  const { data, width, height } = pixels;
  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap =
        gray[i - 1] + gray[i + 1] + gray[i - width] + gray[i + width] - 4 * gray[i];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }
  if (count === 0) return 50;
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  // 常见 160px 缩略图的清晰照片拉普拉斯方差在 120-900 之间
  const normalized = (Math.log10(variance + 1) / Math.log10(1400)) * 100;
  return Math.round(Math.max(10, Math.min(100, normalized)));
}

/** 曝光与动态范围均衡度分 (0-100) */
export function computeExposureBalance(colors: PhotoColorProfile): number {
  // 理想平均明度在 0.28..0.68 之间（保留暗调氛围与通透高光）
  const distFromSweet =
    colors.brightness < 0.28
      ? (0.28 - colors.brightness) * 1.4
      : colors.brightness > 0.68
        ? (colors.brightness - 0.68) * 1.6
        : 0;
  const brightnessScore = Math.max(15, 100 - distFromSweet * 180);
  const contrastBonus = Math.min(25, colors.contrast * 55);
  const deadPenalty =
    colors.pureWhiteRatio > 0.45 || colors.pureDarkRatio > 0.55 ? 28 : 0;

  return Math.round(
    Math.max(5, Math.min(100, brightnessScore * 0.78 + contrastBonus - deadPenalty))
  );
}

/** 构图三分法交叉点能量 + 色彩丰富度 + 黄金时刻/设备加权 (0-100) */
export function computeCompositionScore(params: {
  pixels?: RgbaBuffer;
  colors: PhotoColorProfile;
  exif: ExifParsed;
  hour: number;
  hasCity: boolean;
}): number {
  const { pixels, colors, exif, hour, hasCity } = params;

  let ruleOfThirds = 56;
  if (pixels && pixels.width >= 12 && pixels.height >= 12) {
    const { data, width, height } = pixels;
    // 计算 4 个三分法交叉点附近 14% 窗口的局部亮度反差能量
    const anchors = [
      [Math.round(width * 0.33), Math.round(height * 0.33)],
      [Math.round(width * 0.67), Math.round(height * 0.33)],
      [Math.round(width * 0.33), Math.round(height * 0.67)],
      [Math.round(width * 0.67), Math.round(height * 0.67)],
    ];
    const rx = Math.max(2, Math.round(width * 0.09));
    const ry = Math.max(2, Math.round(height * 0.09));

    let bestAnchorVar = 0;
    for (const [ax, ay] of anchors) {
      let s = 0;
      let s2 = 0;
      let c = 0;
      for (let y = Math.max(0, ay - ry); y < Math.min(height, ay + ry); y += 2) {
        for (let x = Math.max(0, ax - rx); x < Math.min(width, ax + rx); x += 2) {
          const i = (y * width + x) * 4;
          const lum =
            (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
          s += lum;
          s2 += lum * lum;
          c++;
        }
      }
      if (c > 0) {
        const m = s / c;
        const std = Math.sqrt(Math.max(0, s2 / c - m * m));
        if (std > bestAnchorVar) bestAnchorVar = std;
      }
    }
    ruleOfThirds = Math.min(92, 42 + bestAnchorVar * 165);
  }

  const colorRichness = Math.min(18, colors.saturationAvg * 34);
  const exifBonus = exif.hasCameraExif ? 10 : 0;
  const goldenBonus =
    (hour >= 6 && hour <= 8) || (hour >= 17 && hour <= 19) ? 8 : 0;
  const travelBonus = hasCity ? 4 : 0;

  return Math.round(
    Math.max(
      15,
      Math.min(
        100,
        ruleOfThirds * 0.66 + colorRichness + exifBonus + goldenBonus + travelBonus
      )
    )
  );
}

/** 综合美学得分计算（截屏/白图强降权至 8-22 分，保证不会污染月度佳作封面） */
export function scorePhotoAesthetic(params: {
  sharpnessScore: number;
  exposureScore: number;
  compositionScore: number;
  isScreenshotLikely: boolean;
  hasCameraExif: boolean;
}): number {
  const {
    sharpnessScore,
    exposureScore,
    compositionScore,
    isScreenshotLikely,
    hasCameraExif,
  } = params;

  const raw =
    sharpnessScore * 0.34 + exposureScore * 0.34 + compositionScore * 0.32;
  const bonus = hasCameraExif ? 5 : 0;
  if (isScreenshotLikely) {
    return Math.round(Math.max(5, Math.min(24, raw * 0.28)));
  }
  return Math.round(Math.max(15, Math.min(99, raw + bonus)));
}

/**
 * 为每个有照片的月份选出 Hero 代表作 + Top 5 去重候选池
 * - 自动过滤截屏噪声帧（仅当整月全是截屏时才兜底保留）
 * - 连拍去重：10 分钟窗口内且主色距离 < 26 的近似帧只留最高分
 */
export function selectMonthlyHighlights(photos: PhotoMeta[]): MonthlyHighlight[] {
  const byMonth = new Map<number, PhotoMeta[]>();
  for (const p of photos) {
    const list = byMonth.get(p.month) ?? [];
    list.push(p);
    byMonth.set(p.month, list);
  }

  const highlights: MonthlyHighlight[] = [];
  for (let month = 1; month <= 12; month++) {
    const allInMonth = byMonth.get(month);
    if (!allInMonth || allInMonth.length === 0) continue;

    const clean = allInMonth.filter((p) => !p.isScreenshotLikely);
    const workingPool = clean.length > 0 ? clean : allInMonth;

    const sorted = [...workingPool].sort(
      (a, b) => b.aestheticScore - a.aestheticScore
    );

    const deduped: PhotoMeta[] = [];
    for (const candidate of sorted) {
      const t = new Date(candidate.capturedAt).getTime();
      const isBurstDup = deduped.some((kept) => {
        const kt = new Date(kept.capturedAt).getTime();
        const closeInTime = Math.abs(t - kt) <= 10 * 60 * 1000;
        const closeInColor =
          colorDistanceRgb(candidate.dominantHex, kept.dominantHex) < 26;
        return closeInTime && closeInColor;
      });
      if (!isBurstDup) {
        deduped.push(candidate);
      }
      if (deduped.length >= 5) break;
    }

    // 如果连拍去重后候选不足，用其余高分帧补足到 5 张方便用户替换
    if (deduped.length < Math.min(5, sorted.length)) {
      const ids = new Set(deduped.map((d) => d.id));
      for (const candidate of sorted) {
        if (!ids.has(candidate.id)) {
          deduped.push(candidate);
          ids.add(candidate.id);
          if (deduped.length >= 5) break;
        }
      }
    }

    const hero = deduped[0];
    const avgWarmth = Number(
      (
        workingPool.reduce((s, p) => s + p.warmth, 0) / workingPool.length
      ).toFixed(3)
    );
    const avgBrightness = Number(
      (
        workingPool.reduce((s, p) => s + p.brightness, 0) / workingPool.length
      ).toFixed(3)
    );

    highlights.push({
      month,
      monthShort: MONTH_SHORT[month - 1],
      hero,
      candidates: deduped,
      totalCount: allInMonth.length,
      cleanCount: clean.length,
      avgWarmth,
      avgBrightness,
      dominantHex: hero.dominantHex,
    });
  }

  return highlights;
}
