import type { ChromaSwatch, HSLColor, PhotoMeta, RgbaBuffer } from './types.js';

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

export function rgbToHsl(r: number, g: number, b: number): HSLColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
        break;
      case gn:
        h = ((bn - rn) / d + 2) / 6;
        break;
      case bn:
        h = ((rn - gn) / d + 4) / 6;
        break;
    }
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function colorDistanceRgb(hexA: string, hexB: string): number {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

/** 根据 HSL 给出极简中英文色名 */
export function describeColor(hex: string): { label: string; zhLabel: string } {
  const [r, g, b] = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);

  if (l < 16) return { label: 'OBSIDIAN', zhLabel: '玄墨' };
  if (l > 88) return { label: 'IVORY', zhLabel: '云白' };
  if (s < 14) {
    if (l < 42) return { label: 'GRAPHITE', zhLabel: '炭灰' };
    if (l < 68) return { label: 'MIST', zhLabel: '雾灰' };
    return { label: 'SILVER', zhLabel: '霜银' };
  }

  if (h < 18 || h >= 342) {
    return l < 45
      ? { label: 'CRIMSON', zhLabel: '绛红' }
      : { label: 'CORAL', zhLabel: '霞红' };
  }
  if (h < 42) {
    return s > 45
      ? { label: 'AMBER', zhLabel: '琥珀' }
      : { label: 'TERRACOTTA', zhLabel: '陶土' };
  }
  if (h < 68) {
    return l > 58
      ? { label: 'GOLD', zhLabel: '流金' }
      : { label: 'OCHRE', zhLabel: '赭黄' };
  }
  if (h < 160) {
    return l < 42
      ? { label: 'PINE', zhLabel: '松青' }
      : { label: 'SAGE', zhLabel: '苔绿' };
  }
  if (h < 205) {
    return l > 52
      ? { label: 'GLACIER', zhLabel: '冰青' }
      : { label: 'TEAL', zhLabel: '碧渊' };
  }
  if (h < 258) {
    return l < 38
      ? { label: 'INDIGO', zhLabel: '靛蓝' }
      : { label: 'AZURE', zhLabel: '晴空' };
  }
  if (h < 305) {
    return l < 44
      ? { label: 'VIOLET', zhLabel: '暮紫' }
      : { label: 'LILAC', zhLabel: '丁香' };
  }
  return { label: 'ROSE', zhLabel: '樱粉' };
}

export interface PhotoColorProfile {
  palette: string[];
  dominantHex: string;
  hsl: HSLColor;
  brightness: number; // 0..1
  contrast: number; // 0..1
  warmth: number; // -1..+1
  saturationAvg: number; // 0..1
  pureWhiteRatio: number; // 0..1（辅助识别白底截屏/文档）
  pureDarkRatio: number; // 0..1
}

/** 从缩略图 RGBA 像素流提取单张照片主色、明度、冷暖与动态范围 */
export function extractPhotoColors(pixels: RgbaBuffer): PhotoColorProfile {
  const { data } = pixels;
  const totalPixels = Math.floor(data.length / 4);
  if (totalPixels === 0) {
    return {
      palette: ['#7A8291', '#4A505E', '#B4BAC4'],
      dominantHex: '#7A8291',
      hsl: { h: 218, s: 9, l: 52 },
      brightness: 0.5,
      contrast: 0.4,
      warmth: 0,
      saturationAvg: 0.15,
      pureWhiteRatio: 0,
      pureDarkRatio: 0,
    };
  }

  // 均匀采样最多 4000 个像素保证速度
  const stride = Math.max(1, Math.floor(totalPixels / 4000));
  const bins = new Map<
    string,
    { rSum: number; gSum: number; bSum: number; count: number; weight: number }
  >();

  let lumSum = 0;
  let lumSqSum = 0;
  let warmSum = 0;
  let satSum = 0;
  let whiteCount = 0;
  let darkCount = 0;
  let sampled = 0;

  for (let i = 0; i < totalPixels; i += stride) {
    const idx = i * 4;
    const a = data[idx + 3];
    if (a < 128) continue;

    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];

    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    lumSum += lum;
    lumSqSum += lum * lum;
    warmSum += (r - b) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    satSum += sat;

    if (r > 240 && g > 240 && b > 240) whiteCount++;
    if (r < 18 && g < 18 && b < 18) darkCount++;
    sampled++;

    // 量化桶（降低暗部剪影与极白干扰，优先呈现真实光影主色调）
    const isNeutralExtreme =
      (r > 238 && g > 238 && b > 238) || (r < 14 && g < 14 && b < 14);
    const isShadow = lum < 0.22;
    const br = Math.floor(r / 32);
    const bg = Math.floor(g / 32);
    const bb = Math.floor(b / 32);
    const key = `${br},${bg},${bb}`;
    const weight = isNeutralExtreme
      ? 0.06
      : isShadow
        ? (0.12 + sat * 0.45) * 0.4
        : 1 + sat * 2.2;

    const prev = bins.get(key);
    if (prev) {
      prev.rSum += r;
      prev.gSum += g;
      prev.bSum += b;
      prev.count += 1;
      prev.weight += weight;
    } else {
      bins.set(key, { rSum: r, gSum: g, bSum: b, count: 1, weight });
    }
  }

  if (sampled === 0) sampled = 1;
  const brightness = lumSum / sampled;
  const variance = Math.max(0, lumSqSum / sampled - brightness * brightness);
  const contrast = Math.min(1, Math.sqrt(variance) * 2.2);
  const warmth = Math.max(-1, Math.min(1, (warmSum / sampled) * 1.8));
  const saturationAvg = satSum / sampled;

  const sortedBins = Array.from(bins.values()).sort(
    (a, b) => b.weight - a.weight
  );

  const picked: string[] = [];
  for (const bin of sortedBins) {
    const hex = rgbToHex(
      bin.rSum / bin.count,
      bin.gSum / bin.count,
      bin.bSum / bin.count
    );
    if (picked.every((existing) => colorDistanceRgb(existing, hex) > 46)) {
      picked.push(hex);
      if (picked.length === 3) break;
    }
  }

  if (picked.length === 0) {
    picked.push('#7A8291');
  }
  while (picked.length < 3) {
    picked.push(picked[picked.length - 1]);
  }

  const [dr, dg, db] = hexToRgb(picked[0]);

  return {
    palette: picked,
    dominantHex: picked[0],
    hsl: rgbToHsl(dr, dg, db),
    brightness: Number(brightness.toFixed(3)),
    contrast: Number(contrast.toFixed(3)),
    warmth: Number(warmth.toFixed(3)),
    saturationAvg: Number(saturationAvg.toFixed(3)),
    pureWhiteRatio: Number((whiteCount / sampled).toFixed(3)),
    pureDarkRatio: Number((darkCount / sampled).toFixed(3)),
  };
}

/**
 * 聚合成年度 6 色高辨识度「光影色盘」
 * 并为每抹色彩绑定 6-12 张照片用于前端色盘点击实时联动
 */
export function buildAnnualChroma(photos: PhotoMeta[]): {
  palette: ChromaSwatch[];
  warmRatio: number;
  avgBrightness: number;
  avgSaturation: number;
  moodEn: string;
  moodZh: string;
} {
  const pool = photos.filter((p) => !p.isScreenshotLikely);
  const active = pool.length > 0 ? pool : photos;

  if (active.length === 0) {
    return {
      palette: [],
      warmRatio: 0.5,
      avgBrightness: 0.5,
      avgSaturation: 0.3,
      moodEn: 'QUIET MONOCHROME',
      moodZh: '静谧留白',
    };
  }

  // 基于 RGB 简单聚类（贪心种子合并，确保最终 6 个色调彼此鲜明）
  interface Cluster {
    rSum: number;
    gSum: number;
    bSum: number;
    count: number;
    photos: PhotoMeta[];
  }
  const clusters: Cluster[] = [];

  for (const p of active) {
    const [r, g, b] = hexToRgb(p.dominantHex);
    let bestIdx = -1;
    let bestDist = 72;
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      const cr = c.rSum / c.count;
      const cg = c.gSum / c.count;
      const cb = c.bSum / c.count;
      const d = Math.hypot(r - cr, g - cg, b - cb);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const c = clusters[bestIdx];
      c.rSum += r;
      c.gSum += g;
      c.bSum += b;
      c.count += 1;
      c.photos.push(p);
    } else {
      clusters.push({ rSum: r, gSum: g, bSum: b, count: 1, photos: [p] });
    }
  }

  const ordered = clusters
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // 如果照片太少导致色块不足 6，补入已有照片的次要色
  if (ordered.length < 6) {
    const usedHexes = ordered.map((c) =>
      rgbToHex(c.rSum / c.count, c.gSum / c.count, c.bSum / c.count)
    );
    for (const p of active) {
      for (const sec of p.palette) {
        if (usedHexes.every((h) => colorDistanceRgb(h, sec) > 38)) {
          const [r, g, b] = hexToRgb(sec);
          ordered.push({ rSum: r, gSum: g, bSum: b, count: 1, photos: [p] });
          usedHexes.push(sec);
          if (ordered.length === 6) break;
        }
      }
      if (ordered.length === 6) break;
    }
  }

  const totalCount = ordered.reduce((acc, c) => acc + c.count, 0) || 1;
  const palette: ChromaSwatch[] = ordered.map((c, idx) => {
    const hex = rgbToHex(c.rSum / c.count, c.gSum / c.count, c.bSum / c.count);
    const { label, zhLabel } = describeColor(hex);
    const topPhotos = [...c.photos]
      .sort((a, b) => b.aestheticScore - a.aestheticScore)
      .slice(0, 10);
    return {
      id: `swatch-${idx + 1}`,
      hex,
      label,
      zhLabel,
      ratio: Number((c.count / totalCount).toFixed(3)),
      count: c.count,
      photoIds: topPhotos.map((p) => p.id),
      samples: topPhotos.map((p) => ({
        id: p.id,
        thumbDataUrl: p.thumbDataUrl,
        month: p.month,
        capturedAt: p.capturedAt,
        dominantHex: p.dominantHex,
        tag: p.tag,
      })),
    };
  });

  const warmCount = active.filter((p) => p.warmth > 0.06).length;
  const warmRatio = Number((warmCount / active.length).toFixed(3));
  const avgBrightness = Number(
    (active.reduce((s, p) => s + p.brightness, 0) / active.length).toFixed(3)
  );
  const avgSaturation = Number(
    (
      active.reduce((s, p) => s + p.hsl.s / 100, 0) / active.length
    ).toFixed(3)
  );

  let moodEn = 'BALANCED FILM';
  let moodZh = '冷暖衡光';
  if (avgBrightness < 0.36) {
    moodEn = 'NOCTURNAL CINEMA';
    moodZh = '暗夜电影';
  } else if (warmRatio >= 0.62) {
    moodEn = 'AMBER GOLDEN';
    moodZh = '暖调余晖';
  } else if (warmRatio <= 0.34) {
    moodEn = 'BLUE HOUR STILL';
    moodZh = '蓝调清冷';
  } else if (avgSaturation > 0.48) {
    moodEn = 'VIVID SPECTRUM';
    moodZh = '浓郁光谱';
  }

  return {
    palette,
    warmRatio,
    avgBrightness,
    avgSaturation,
    moodEn,
    moodZh,
  };
}
