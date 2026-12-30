import { describe, expect, it } from 'vitest';
import {
  buildAnnualChroma,
  buildDemoReport,
  buildYearReport,
  exportReportToJson,
  exportReportToMarkdown,
  extractPhotoColors,
  haversineKm,
  normalizeCameraModel,
  parseDateFromFilename,
  replaceMonthlyHero,
  resolveCityOffline,
  type RawPhotoInput,
} from '../src/index.js';

function makeSolidPixels(r: number, g: number, b: number, w = 64, h = 64, noisy = false) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const delta = noisy ? ((i * 37) % 50) - 25 : 0;
    data[i * 4] = Math.max(0, Math.min(255, r + delta));
    data[i * 4 + 1] = Math.max(0, Math.min(255, g + delta));
    data[i * 4 + 2] = Math.max(0, Math.min(255, b + delta));
    data[i * 4 + 3] = 255;
  }
  return { data, width: w, height: h };
}

describe('@lumenyear/core', () => {
  it('解析常见照片文件名中的日期时间', () => {
    const d1 = parseDateFromFilename('IMG_20260814_192011.jpg');
    expect(d1?.getFullYear()).toBe(2026);
    expect(d1?.getMonth()).toBe(7);
    expect(d1?.getDate()).toBe(14);
    expect(d1?.getHours()).toBe(19);
    expect(d1?.getMinutes()).toBe(20);

    const d2 = parseDateFromFilename('Screenshot_2026-03-09-23.41.05.png');
    expect(d2?.getFullYear()).toBe(2026);
    expect(d2?.getMonth()).toBe(2);
    expect(d2?.getDate()).toBe(9);
  });

  it('规范化相机品牌与型号去重', () => {
    const res = normalizeCameraModel('FUJIFILM', 'FUJIFILM X100VI');
    expect(res.cameraModel).toBe('Fujifilm X100VI');
  });

  it('离线逆地理编码准确匹配国内外城市并计算航程', () => {
    expect(resolveCityOffline({ lat: 31.23, lng: 121.47 })?.city).toBe('上海');
    expect(resolveCityOffline({ lat: 35.68, lng: 139.65 })?.city).toBe('东京');
    expect(resolveCityOffline({ lat: 0, lng: -140 })).toBeUndefined();

    const dist = haversineKm(
      { lat: 31.2304, lng: 121.4737 },
      { lat: 39.9042, lng: 116.4074 }
    );
    expect(dist).toBeGreaterThan(1000);
    expect(dist).toBeLessThan(1200);
  });

  it('色彩提取与年度色盘聚类稳定输出', () => {
    const warm = extractPhotoColors(makeSolidPixels(224, 122, 60, 64, 64, true));
    expect(warm.warmth).toBeGreaterThan(0.3);
    expect(warm.palette.length).toBe(3);

    const cool = extractPhotoColors(makeSolidPixels(30, 82, 168, 64, 64, true));
    expect(cool.warmth).toBeLessThan(-0.3);
  });

  it('月度代表作评选自动过滤截屏白图并执行连拍去重', () => {
    const inputs: RawPhotoInput[] = [
      {
        id: 'scr-1',
        filename: 'Screenshot_20260501_120000.png',
        exif: {
          capturedAt: new Date(2026, 4, 1, 12, 0, 0),
          width: 1179,
          height: 2556,
          hasCameraExif: false,
        },
        samplePixels: makeSolidPixels(250, 250, 250, 64, 64, false),
      },
      {
        id: 'burst-a',
        filename: 'DSC001.jpg',
        exif: {
          capturedAt: new Date(2026, 4, 10, 18, 20, 0),
          width: 4000,
          height: 3000,
          cameraModel: 'SONY A7C II',
          focalLength35mm: 35,
          aperture: 2.0,
          hasCameraExif: true,
        },
        samplePixels: makeSolidPixels(210, 120, 75, 64, 64, true),
      },
      {
        id: 'burst-b',
        filename: 'DSC002.jpg',
        exif: {
          capturedAt: new Date(2026, 4, 10, 18, 22, 0),
          width: 4000,
          height: 3000,
          cameraModel: 'SONY A7C II',
          focalLength35mm: 35,
          aperture: 2.0,
          hasCameraExif: true,
        },
        samplePixels: makeSolidPixels(208, 118, 74, 64, 64, true),
      },
      {
        id: 'distinct-c',
        filename: 'DSC003.jpg',
        exif: {
          capturedAt: new Date(2026, 4, 15, 7, 10, 0),
          width: 4000,
          height: 3000,
          cameraModel: 'LEICA Q3',
          focalLength35mm: 28,
          aperture: 1.7,
          hasCameraExif: true,
        },
        samplePixels: makeSolidPixels(45, 110, 175, 64, 64, true),
      },
    ];

    const report = buildYearReport(inputs, { year: 2026 });
    expect(report.moments.screenshotCount).toBe(1);
    const may = report.monthlyHighlights.find((m) => m.month === 5);
    expect(may).toBeDefined();
    expect(may!.hero.isScreenshotLikely).toBe(false);
    expect(may!.hero.id).not.toBe('scr-1');

    // 验证用户切换候选封面
    const swapped = replaceMonthlyHero(report, 5, 'distinct-c');
    expect(swapped.monthlyHighlights.find((m) => m.month === 5)?.hero.id).toBe(
      'distinct-c'
    );
  });

  it('示例报告完整包含 12 个月代表作、6 色盘、足迹与可导出归档', () => {
    const report = buildDemoReport('wrapped', 2026);
    expect(report.monthlyHighlights.length).toBe(12);
    expect(report.chroma.palette.length).toBe(6);
    expect(report.atlas.hasGps).toBe(true);
    expect(report.atlas.cities.length).toBeGreaterThanOrEqual(8);
    expect(report.moments.screenshotCount).toBe(4);
    for (const m of report.monthlyHighlights) {
      expect(m.hero.isScreenshotLikely).toBe(false);
      expect(m.candidates.length).toBeGreaterThanOrEqual(2);
    }

    const chroma = buildAnnualChroma(report.monthlyHighlights.map((m) => m.hero));
    expect(chroma.palette.length).toBeGreaterThanOrEqual(4);

    const json = exportReportToJson(report, { stripImages: true });
    expect(JSON.parse(json).year).toBe(2026);

    const md = exportReportToMarkdown(report);
    expect(md).toContain('# LumenYear 2026');
    expect(md).toContain('12 Frames');
    expect(md).toContain('JAN');
    expect(md).toContain('DEC');

    // 验证 LumenYear 2.0 新增结构
    expect(report.heroOfYear).toBeDefined();
    expect(report.topFiveFrames.length).toBe(5);
    expect(report.heroInsights.length).toBe(4);
    expect(report.seasons.length).toBe(4);
    expect(report.achievements.length).toBe(4);
    expect(report.genome.traits.length).toBe(4);
    expect(report.topKeywords.length).toBeGreaterThanOrEqual(4);
  });
});
