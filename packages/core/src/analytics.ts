import { colorDistanceRgb, describeColor } from './color.js';
import { buildAnnualChroma, extractPhotoColors } from './color.js';
import { parseDateFromFilename } from './exif.js';
import { buildTravelAtlas, resolveCityOffline } from './geo.js';
import {
  computeCompositionScore,
  computeExposureBalance,
  computeSharpness,
  detectNoise,
  scorePhotoAesthetic,
  selectMonthlyHighlights,
} from './scoring.js';
import type {
  AchievementBadge,
  ArchetypeProfile,
  CuratedInsightCard,
  GearItem,
  KeywordItem,
  MomentsData,
  MonthlyHighlight,
  PhotoGenome,
  PhotoMeta,
  RawPhotoInput,
  RhythmData,
  SeasonHighlight,
  TemplateId,
  YearReport,
} from './types.js';

const pad2 = (n: number) => String(n).padStart(2, '0');

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function toShortDate(d: Date): string {
  return `${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
}

function topItems(values: string[], limit = 5): GearItem[] {
  const counts = new Map<string, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const total = values.length || 1;
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => ({
      label,
      count,
      ratio: Number((count / total).toFixed(3)),
    }));
}

/** 将 RawPhotoInput 转化为带色彩、地理、美学评分的 PhotoMeta */
export function analyzeSinglePhoto(raw: RawPhotoInput): PhotoMeta {
  const exif = raw.exif ?? { hasCameraExif: false };
  const date =
    exif.capturedAt ??
    parseDateFromFilename(raw.filename) ??
    (raw.lastModified ? new Date(raw.lastModified) : new Date());

  const colors = raw.samplePixels
    ? extractPhotoColors(raw.samplePixels)
    : {
        palette: ['#6E7A8E', '#3A4252', '#C2B29C'],
        dominantHex: '#6E7A8E',
        hsl: { h: 218, s: 13, l: 49 },
        brightness: 0.48,
        contrast: 0.42,
        warmth: 0.05,
        saturationAvg: 0.25,
        pureWhiteRatio: 0,
        pureDarkRatio: 0,
      };

  const width = exif.width ?? raw.samplePixels?.width ?? 1200;
  const height = exif.height ?? raw.samplePixels?.height ?? 900;
  const aspectRatio = Number((width / Math.max(1, height)).toFixed(3));

  let city = raw.cityOverride;
  let country = raw.countryOverride;
  if (!city && exif.gps) {
    const resolved = resolveCityOffline(exif.gps);
    if (resolved) {
      city = resolved.city;
      country = resolved.country;
    }
  }

  const noise = detectNoise({
    filename: raw.filename,
    width,
    height,
    exif,
    colors,
    screenshotHint: raw.screenshotHint,
  });

  const sharpnessScore = computeSharpness(raw.samplePixels);
  const exposureScore = computeExposureBalance(colors);
  const compositionScore = computeCompositionScore({
    pixels: raw.samplePixels,
    colors,
    exif,
    hour: date.getHours(),
    hasCity: Boolean(city),
  });
  const aestheticScore = scorePhotoAesthetic({
    sharpnessScore,
    exposureScore,
    compositionScore,
    isScreenshotLikely: noise.isScreenshotLikely,
    hasCameraExif: exif.hasCameraExif,
  });

  const preview = raw.previewDataUrl ?? raw.thumbDataUrl ?? '';
  const thumb = raw.thumbDataUrl ?? preview;

  return {
    id: raw.id,
    filename: raw.filename,
    capturedAt: date.toISOString(),
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    weekday: date.getDay(),
    width,
    height,
    aspectRatio,
    cameraMake: exif.cameraMake,
    cameraModel: exif.cameraModel,
    lensModel: exif.lensModel,
    focalLength35mm: exif.focalLength35mm,
    aperture: exif.aperture,
    shutterSpeed: exif.shutterSpeed,
    iso: exif.iso,
    gps: exif.gps,
    city,
    country,
    palette: colors.palette,
    dominantHex: colors.dominantHex,
    hsl: colors.hsl,
    brightness: colors.brightness,
    contrast: colors.contrast,
    warmth: colors.warmth,
    sharpnessScore,
    exposureScore,
    compositionScore,
    aestheticScore,
    isScreenshotLikely: noise.isScreenshotLikely,
    noiseReason: noise.reason,
    thumbDataUrl: thumb,
    previewDataUrl: preview,
    tag: raw.tag,
    enTag: raw.enTag,
  };
}

function buildRhythm(photos: PhotoMeta[]): RhythmData {
  const matrix12x24: number[][] = Array.from({ length: 12 }, () =>
    Array(24).fill(0)
  );
  const cellBestScore = new Map<string, number>();
  const cellLeadPhotoId: Record<string, string> = {};
  const hourlyCounts = Array(24).fill(0);
  const monthlyCounts = Array(12).fill(0);
  const weekdayCounts = Array(7).fill(0);

  let lateNightCount = 0;
  let goldenHourCount = 0;
  let dawnCount = 0;
  let duskCount = 0;

  for (const p of photos) {
    const mIdx = p.month - 1;
    const hIdx = p.hour;
    matrix12x24[mIdx][hIdx] += 1;
    hourlyCounts[hIdx] += 1;
    monthlyCounts[mIdx] += 1;
    weekdayCounts[p.weekday] += 1;

    const key = `${mIdx}-${hIdx}`;
    const prevBest = cellBestScore.get(key) ?? -1;
    if (p.aestheticScore > prevBest) {
      cellBestScore.set(key, p.aestheticScore);
      cellLeadPhotoId[key] = p.id;
    }

    if (hIdx >= 22 || hIdx <= 4) lateNightCount++;
    if (hIdx >= 5 && hIdx <= 7) dawnCount++;
    if (hIdx >= 17 && hIdx <= 19) duskCount++;
    const mins = hIdx * 60 + p.minute;
    if ((mins >= 330 && mins <= 480) || (mins >= 990 && mins <= 1170)) {
      goldenHourCount++;
    }
  }

  let peakHour = 18;
  let peakHourVal = -1;
  for (let h = 0; h < 24; h++) {
    if (hourlyCounts[h] > peakHourVal) {
      peakHourVal = hourlyCounts[h];
      peakHour = h;
    }
  }

  const peakHourPhotos = photos.filter((p) => p.hour === peakHour);
  const avgMin =
    peakHourPhotos.length > 0
      ? Math.round(
          peakHourPhotos.reduce((s, p) => s + p.minute, 0) / peakHourPhotos.length
        )
      : 30;
  const peakHourLabel = `${pad2(peakHour)}:${pad2(avgMin)}`;

  let peakMonth = 1;
  let peakMonthVal = -1;
  for (let m = 0; m < 12; m++) {
    if (monthlyCounts[m] > peakMonthVal) {
      peakMonthVal = monthlyCounts[m];
      peakMonth = m + 1;
    }
  }

  return {
    matrix12x24,
    cellLeadPhotoId,
    hourlyCounts,
    monthlyCounts,
    weekdayCounts,
    peakHour,
    peakHourLabel,
    peakMonth,
    lateNightCount,
    goldenHourCount,
    dawnCount,
    duskCount,
  };
}

function buildMoments(
  photos: PhotoMeta[],
  topCamera?: GearItem,
  topFocalLength?: GearItem
): MomentsData {
  const byDay = new Map<string, PhotoMeta[]>();
  for (const p of photos) {
    const key = toDateKey(new Date(p.capturedAt));
    const list = byDay.get(key) ?? [];
    list.push(p);
    byDay.set(key, list);
  }

  let bestDayKey = '';
  let bestDayPhotos: PhotoMeta[] = [];
  for (const [k, list] of byDay.entries()) {
    if (list.length > bestDayPhotos.length) {
      bestDayKey = k;
      bestDayPhotos = list;
    }
  }

  const burstCover =
    [...bestDayPhotos].sort((a, b) => b.aestheticScore - a.aestheticScore)[0] ??
    photos[0];
  const burstDateObj = burstCover ? new Date(burstCover.capturedAt) : new Date();

  // 计算相邻活跃日期的最长留白间隔
  const sortedDays = Array.from(byDay.keys()).sort();
  let maxGap = 0;
  let gapFrom = sortedDays[0] ?? '';
  let gapTo = sortedDays[sortedDays.length - 1] ?? '';
  for (let i = 1; i < sortedDays.length; i++) {
    const d1 = new Date(sortedDays[i - 1]).getTime();
    const d2 = new Date(sortedDays[i]).getTime();
    const diff = Math.max(0, Math.round((d2 - d1) / 86400000) - 1);
    if (diff > maxGap) {
      maxGap = diff;
      gapFrom = sortedDays[i - 1];
      gapTo = sortedDays[i];
    }
  }

  const clean = photos.filter((p) => !p.isScreenshotLikely);
  const target = clean.length > 0 ? clean : photos;

  // 清晨最早快门 (05:00 - 10:59)
  const dawnPool = target.filter((p) => p.hour >= 5 && p.hour <= 10);
  const earliest = (dawnPool.length > 0 ? dawnPool : target).reduce(
    (best, cur) => {
      const bm = best.hour * 60 + best.minute;
      const cm = cur.hour * 60 + cur.minute;
      return cm < bm ? cur : best;
    }
  );

  // 深夜最晚快门（优先 21:00 - 04:59 暗夜窗口，把 00:00-04:59 视为 24:00-28:59）
  const nightPool = target.filter(
    (p) => (p.hour >= 21 || p.hour <= 4) && p.id !== earliest?.id
  );
  const nightRank = (p: PhotoMeta) =>
    (p.hour < 5 ? p.hour + 24 : p.hour) * 60 + p.minute;
  const latest = (nightPool.length > 0 ? nightPool : target).reduce(
    (best, cur) => (nightRank(cur) > nightRank(best) ? cur : best)
  );

  const fmtGap = (iso: string) => {
    if (!iso) return '--';
    const [, m, d] = iso.split('-');
    return `${m}.${d}`;
  };

  return {
    burstDay: {
      date: bestDayKey,
      displayDate: toShortDate(burstDateObj),
      count: bestDayPhotos.length,
      city: burstCover?.city,
      coverPhotoId: burstCover?.id ?? '',
      coverThumb: burstCover?.thumbDataUrl ?? '',
      coverHex: burstCover?.dominantHex ?? '#C8A878',
    },
    quietestGapDays: {
      days: maxGap,
      fromDate: fmtGap(gapFrom),
      toDate: fmtGap(gapTo),
    },
    earliestShot: earliest
      ? {
          timeLabel: `${pad2(earliest.hour)}:${pad2(earliest.minute)}`,
          dateLabel: toShortDate(new Date(earliest.capturedAt)),
          photoId: earliest.id,
          thumb: earliest.thumbDataUrl,
          hex: earliest.dominantHex,
        }
      : undefined,
    latestNightShot: latest
      ? {
          timeLabel: `${pad2(latest.hour)}:${pad2(latest.minute)}`,
          dateLabel: toShortDate(new Date(latest.capturedAt)),
          photoId: latest.id,
          thumb: latest.thumbDataUrl,
          hex: latest.dominantHex,
        }
      : undefined,
    topCamera,
    topFocalLength,
    screenshotCount: photos.filter((p) => p.isScreenshotLikely).length,
  };
}

function classifyArchetype(params: {
  rhythm: RhythmData;
  chroma: YearReport['chroma'];
  atlas: YearReport['atlas'];
  totalPhotos: number;
  activeDays: number;
}): ArchetypeProfile {
  const { rhythm, chroma, atlas, totalPhotos, activeDays } = params;
  const safeTotal = Math.max(1, totalPhotos);
  const lateRatio = rhythm.lateNightCount / safeTotal;
  const goldenRatio = rhythm.goldenHourCount / safeTotal;
  const cityCount = atlas.cities.length;
  const primaryHex = chroma.palette[0]?.hex ?? '#C8A878';
  const secondaryHex = chroma.palette[1]?.hex ?? '#4E7CA8';

  if (cityCount >= 5 || atlas.totalDistanceKm >= 4500) {
    return {
      id: 'nomad-lens',
      code: 'ARCHETYPE · 03',
      enTitle: 'NOMAD LENS',
      zhTitle: '流动坐标',
      tags: ['TRANSIT', 'HORIZON', 'WIDE'],
      oneLine: '以经纬为刻度，把远方折进取景器。',
      accentHex: primaryHex,
      secondaryHex,
    };
  }

  if (lateRatio >= 0.28 || rhythm.peakHour >= 21 || rhythm.peakHour <= 3) {
    return {
      id: 'nocturne',
      code: 'ARCHETYPE · 02',
      enTitle: 'NOCTURNE',
      zhTitle: '暗夜捕手',
      tags: ['AFTER DARK', 'NEON', 'SILENT'],
      oneLine: '城市落幕之后，真正的光才显影。',
      accentHex: '#6366F1',
      secondaryHex: '#22D3EE',
    };
  }

  if (goldenRatio >= 0.34 && chroma.warmRatio >= 0.5) {
    return {
      id: 'chaser-of-dusk',
      code: 'ARCHETYPE · 01',
      enTitle: 'CHASER OF DUSK',
      zhTitle: '追光者',
      tags: ['GOLDEN HOUR', 'WARMTH', 'POETIC'],
      oneLine: '偏爱太阳落山前最后二十分钟。',
      accentHex: '#E09F5A',
      secondaryHex: '#9C5B42',
    };
  }

  if (chroma.avgSaturation >= 0.45) {
    return {
      id: 'chroma-poet',
      code: 'ARCHETYPE · 04',
      enTitle: 'CHROMA POET',
      zhTitle: '色彩诗人',
      tags: ['SPECTRUM', 'VIVID', 'TACTILE'],
      oneLine: '先看见颜色的情绪，再按下快门。',
      accentHex: primaryHex,
      secondaryHex,
    };
  }

  if (rhythm.dawnCount / safeTotal >= 0.2) {
    return {
      id: 'golden-seeker',
      code: 'ARCHETYPE · 05',
      enTitle: 'FIRST LIGHT',
      zhTitle: '拾晨人',
      tags: ['DAWN', 'CLEAR', 'BREATH'],
      oneLine: '在世界醒来之前，收藏第一缕雾光。',
      accentHex: '#7FA9C9',
      secondaryHex: '#E6C29F',
    };
  }

  if (activeDays >= 60 && totalPhotos >= 180) {
    return {
      id: 'urban-drifter',
      code: 'ARCHETYPE · 07',
      enTitle: 'URBAN DRIFTER',
      zhTitle: '城市漫游',
      tags: ['DAILY', 'STREET', 'RHYTHM'],
      oneLine: '日常里微小的秩序，皆是值得留档的帧。',
      accentHex: primaryHex,
      secondaryHex,
    };
  }

  if (chroma.avgBrightness < 0.44) {
    return {
      id: 'still-observer',
      code: 'ARCHETYPE · 06',
      enTitle: 'STILL OBSERVER',
      zhTitle: '静物纪',
      tags: ['CONTRAST', 'FRAME', 'QUIET'],
      oneLine: '少即是多，克制构图里的长久余韵。',
      accentHex: '#A6B1C2',
      secondaryHex: '#5C6470',
    };
  }

  return {
    id: 'light-keeper',
    code: 'ARCHETYPE · 08',
    enTitle: 'LIGHT KEEPER',
    zhTitle: '留光人',
    tags: ['ARCHIVE', 'MEMORY', 'FILM'],
    oneLine: '时间易逝，而快门替这一年留住了证词。',
    accentHex: primaryHex,
    secondaryHex,
  };
}

/** 跨月份与色彩差异化精选年度 Top 5 代表作（用于物理挂饰链 / 3D 光盘 / 阶梯层叠画册） */
function selectTopFiveFrames(
  photos: PhotoMeta[],
  highlights: MonthlyHighlight[]
): PhotoMeta[] {
  const clean = photos.filter((p) => !p.isScreenshotLikely);
  const pool = clean.length > 0 ? clean : photos;
  const picks: PhotoMeta[] = [];
  const usedIds = new Set<string>();
  const usedMonths = new Set<number>();

  // 第一轮：优先从各月 Hero 中按得分挑选不同月份且色调有差异的佳作
  const heroSorted = highlights
    .map((h) => h.hero)
    .sort((a, b) => b.aestheticScore - a.aestheticScore);
  for (const h of heroSorted) {
    if (picks.length >= 5) break;
    if (
      picks.length === 0 ||
      picks.every((kept) => colorDistanceRgb(kept.dominantHex, h.dominantHex) > 22)
    ) {
      picks.push(h);
      usedIds.add(h.id);
      usedMonths.add(h.month);
    }
  }
  // 补齐不同月份
  for (const h of heroSorted) {
    if (picks.length >= 5) break;
    if (!usedIds.has(h.id) && !usedMonths.has(h.month)) {
      picks.push(h);
      usedIds.add(h.id);
      usedMonths.add(h.month);
    }
  }
  // 仍不足 5 张则从全量高分池补齐
  const sortedAll = [...pool].sort((a, b) => b.aestheticScore - a.aestheticScore);
  for (const p of sortedAll) {
    if (picks.length >= 5) break;
    if (!usedIds.has(p.id)) {
      picks.push(p);
      usedIds.add(p.id);
    }
  }
  return picks;
}

/** 构造 4 张高饱和糖果/杂志色策展解读卡（对标 QQ 音乐纵贯/声轨/深潜） */
function buildHeroInsights(params: {
  hero?: PhotoMeta;
  reportYear: number;
  rhythm: RhythmData;
  chroma: YearReport['chroma'];
  moments: MomentsData;
  atlas: YearReport['atlas'];
  totalPhotos: number;
}): CuratedInsightCard[] {
  const { hero, rhythm, chroma, moments, atlas, totalPhotos } = params;
  const heroDate = hero ? new Date(hero.capturedAt) : new Date();
  const heroDateStr = `${pad2(heroDate.getMonth() + 1)}.${pad2(heroDate.getDate())} ${pad2(heroDate.getHours())}:${pad2(heroDate.getMinutes())}`;
  const mainCam = moments.topCamera?.label ?? hero?.cameraModel ?? 'Mobile Lens';
  const mainFocal = moments.topFocalLength?.label ?? (hero?.focalLength35mm ? `${hero.focalLength35mm}mm` : '28mm');
  const goldenPct = Math.round((rhythm.goldenHourCount / Math.max(1, totalPhotos)) * 100);
  const nightPct = Math.round((rhythm.lateNightCount / Math.max(1, totalPhotos)) * 100);
  const topSw = chroma.palette[0];
  const secSw = chroma.palette[1];

  return [
    {
      index: '1',
      enTitle: 'Timeline',
      zhTitle: '纵贯',
      headline: `${heroDateStr}${hero?.city ? ` · ${hero.city}` : ''}`,
      body: `年度最高分诞生于此，记录 ${params.reportYear} 光影流转。`,
      bgHex: '#C9A875',
      inkHex: '#F4EFE6',
    },
    {
      index: '2',
      enTitle: 'Optics',
      zhTitle: '焦段',
      headline: `${mainFocal} · ${mainCam}`,
      body: `偏爱 ${mainFocal} 视角，${moments.topFocalLength ? `全年凝视 ${moments.topFocalLength.count} 帧熟悉构图。` : '凝练最舒服的呼吸比例。'}`,
      bgHex: '#8FA6BA',
      inkHex: '#F4EFE6',
    },
    {
      index: '3',
      enTitle: 'Chroma',
      zhTitle: '色谱',
      headline: `${chroma.moodZh} · ${topSw?.zhLabel ?? '光影'}`,
      body: `主色 ${topSw?.hex ?? '#C8A878'}，暖调占 ${Math.round(chroma.warmRatio * 100)}%，构成专属显影底色。`,
      bgHex: '#A88974',
      inkHex: '#F4EFE6',
    },
    {
      index: '4',
      enTitle: 'Rhythm',
      zhTitle: '节律',
      headline: `峰值 ${rhythm.peakHourLabel} · 黄金 ${goldenPct}%`,
      body: `入夜快门占 ${nightPct}%${atlas.hasGps ? `，跨越 ${atlas.cities.length} 城、${atlas.totalDistanceKm.toLocaleString()} km。` : '。'}`,
      bgHex: '#8E99A8',
      inkHex: '#F4EFE6',
    },
  ];
}

/** 构造四季锯齿邮票精选 */
function buildSeasons(photos: PhotoMeta[]): SeasonHighlight[] {
  const clean = photos.filter((p) => !p.isScreenshotLikely);
  const pool = clean.length > 0 ? clean : photos;
  const defs: Array<{
    id: SeasonHighlight['id'];
    zhName: string;
    enName: string;
    months: number[];
    keyword: string;
    gradientHexes: [string, string];
    fallbackHex: string;
  }> = [
    {
      id: 'spring',
      zhName: '春日',
      enName: 'SPRING',
      months: [3, 4, 5],
      keyword: '烟岚',
      gradientHexes: ['#6F877B', '#B8C4BA'],
      fallbackHex: '#7A9085',
    },
    {
      id: 'summer',
      zhName: '夏日',
      enName: 'SUMMER',
      months: [6, 7, 8],
      keyword: '澄明',
      gradientHexes: ['#4B708A', '#9CB7C9'],
      fallbackHex: '#567B96',
    },
    {
      id: 'autumn',
      zhName: '秋日',
      enName: 'AUTUMN',
      months: [9, 10, 11],
      keyword: '琥珀',
      gradientHexes: ['#8F5B3C', '#CFA27A'],
      fallbackHex: '#A66D49',
    },
    {
      id: 'winter',
      zhName: '冬日',
      enName: 'WINTER',
      months: [12, 1, 2],
      keyword: '静谧',
      gradientHexes: ['#354A6B', '#8FA4C2'],
      fallbackHex: '#465F82',
    },
  ];

  return defs.map((d) => {
    const matched = pool
      .filter((p) => d.months.includes(p.month))
      .sort((a, b) => b.aestheticScore - a.aestheticScore);
    const hero = matched[0];
    return {
      id: d.id,
      zhName: d.zhName,
      enName: d.enName,
      keyword: d.keyword,
      count: matched.length,
      hero,
      dominantHex: hero?.dominantHex ?? d.fallbackHex,
      gradientHexes: d.gradientHexes,
    };
  });
}

/** 构造 4 枚真实动态解锁的鎏金浮雕成就勋章 */
function buildAchievements(params: {
  rhythm: RhythmData;
  chroma: YearReport['chroma'];
  atlas: YearReport['atlas'];
  moments: MomentsData;
  totalPhotos: number;
  activeDays: number;
}): AchievementBadge[] {
  const { rhythm, chroma, atlas, moments, totalPhotos, activeDays } = params;
  const list: AchievementBadge[] = [];

  if (rhythm.goldenHourCount >= 6) {
    list.push({
      id: 'golden-chaser',
      zhTitle: '暮光捕手',
      enTitle: 'GOLDEN CHASER',
      metric: `${rhythm.goldenHourCount} FRAMES`,
      detail: '总能卡住落日前后最温柔的色温',
      tier: 'gold',
    });
  }
  if (atlas.cities.length >= 3) {
    list.push({
      id: 'city-nomad',
      zhTitle: '经纬旅人',
      enTitle: 'ATLAS NOMAD',
      metric: `${atlas.cities.length} CITIES`,
      detail: `跨越 ${atlas.totalDistanceKm.toLocaleString()} km 收集光影`,
      tier: 'prism',
    });
  }
  if (rhythm.lateNightCount >= 6) {
    list.push({
      id: 'night-owl',
      zhTitle: '暗夜观察家',
      enTitle: 'NOCTURNE EYE',
      metric: `${rhythm.lateNightCount} SHOTS`,
      detail: '霓虹与月色是你的第二取景器',
      tier: 'platinum',
    });
  }
  if (moments.topFocalLength) {
    list.push({
      id: 'prime-loyalty',
      zhTitle: '焦段偏执狂',
      enTitle: 'OPTIC SIGNATURE',
      metric: moments.topFocalLength.label,
      detail: `占比 ${Math.round(moments.topFocalLength.ratio * 100)}% 的肌肉记忆`,
      tier: 'gold',
    });
  }
  if (moments.burstDay.count >= 5) {
    list.push({
      id: 'burst-moment',
      zhTitle: '高光爆发日',
      enTitle: 'PEAK SHUTTER',
      metric: `${moments.burstDay.displayDate}`,
      detail: `单日定格 ${moments.burstDay.count} 帧心动瞬间`,
      tier: 'prism',
    });
  }
  if (chroma.palette.length >= 5) {
    list.push({
      id: 'chroma-collector',
      zhTitle: '光谱收藏家',
      enTitle: 'CHROMA CURATOR',
      metric: `${chroma.palette.length} TONES`,
      detail: `${chroma.moodZh} · 色彩情绪完整成谱`,
      tier: 'platinum',
    });
  }
  if (activeDays >= 20 || totalPhotos >= 40) {
    list.push({
      id: 'quiet-archivist',
      zhTitle: '年度留光人',
      enTitle: 'LIGHT KEEPER',
      metric: `${activeDays} DAYS`,
      detail: `一年里坚持按下 ${totalPhotos} 次快门`,
      tier: 'gold',
    });
  }
  // 确保至少返回 4 枚
  if (list.length < 4) {
    list.push({
      id: 'film-silence',
      zhTitle: '留白哲学家',
      enTitle: 'STILL ARCHIVE',
      metric: `${moments.quietestGapDays.days}D GAP`,
      detail: '懂得按下快门，也懂得安静凝视',
      tier: 'platinum',
    });
  }
  return list.slice(0, 4);
}

/** 构造 4 块异形果冻光学基因卡（对标 QQ 音乐 23.4 岁音乐年龄影响成分） */
function buildGenome(params: {
  rhythm: RhythmData;
  chroma: YearReport['chroma'];
  moments: MomentsData;
  totalPhotos: number;
  avgScore: number;
}): PhotoGenome {
  const { rhythm, chroma, moments, totalPhotos, avgScore } = params;
  const goldenPct = Math.round((rhythm.goldenHourCount / Math.max(1, totalPhotos)) * 100);
  const warmPct = Math.round(chroma.warmRatio * 100);
  const nightPct = Math.round((rhythm.lateNightCount / Math.max(1, totalPhotos)) * 100);
  // 用照片色彩活力与黄金时刻推导极具辨识度的「光影审美指数」
  const scoreAge = Number(
    Math.max(18.0, Math.min(39.9, 19.2 + (1 - chroma.avgSaturation) * 10 + (1 - chroma.avgBrightness) * 6 + nightPct * 0.08)).toFixed(1)
  );

  return {
    scoreAge,
    label: avgScore >= 85 ? '电影级凝视' : '松弛感构图',
    traits: [
      {
        enLabel: 'GOLDEN HOUR',
        zhLabel: '黄金时刻浓度',
        value: `${goldenPct}%`,
        shape: 'scallop',
        bgHex: '#C8A377',
        inkHex: '#231D16',
      },
      {
        enLabel: 'WARM RATIO',
        zhLabel: '暖调情绪占比',
        value: `${warmPct}%`,
        shape: 'cloud',
        bgHex: '#7E9683',
        inkHex: '#18241C',
      },
      {
        enLabel: 'SIGNATURE LENS',
        zhLabel: '本命视觉焦段',
        value: moments.topFocalLength?.label ?? '28mm',
        shape: 'clover',
        bgHex: '#6F8CA6',
        inkHex: '#14202C',
      },
      {
        enLabel: 'CURATION SCORE',
        zhLabel: '平均美学质感',
        value: `${Math.round(avgScore)}`,
        shape: 'diamond',
        bgHex: '#8A81A6',
        inkHex: '#1D182B',
      },
    ],
  };
}

/** 汇总台灯光束照亮的年度摄影词典 */
function buildTopKeywords(params: {
  photos: PhotoMeta[];
  chroma: YearReport['chroma'];
  atlas: YearReport['atlas'];
  rhythm: RhythmData;
}): KeywordItem[] {
  const { photos, chroma, atlas, rhythm } = params;
  const items: KeywordItem[] = [];

  for (const sw of chroma.palette.slice(0, 3)) {
    items.push({ text: sw.zhLabel, count: sw.count, sub: sw.label });
  }
  for (const c of atlas.cities.slice(0, 3)) {
    items.push({ text: c.name, count: c.count, sub: 'CITY' });
  }
  const tagMap = new Map<string, number>();
  for (const p of photos) {
    if (p.tag && !p.isScreenshotLikely) {
      tagMap.set(p.tag, (tagMap.get(p.tag) ?? 0) + 1);
    }
  }
  for (const [tag, cnt] of Array.from(tagMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)) {
    items.push({ text: tag, count: cnt, sub: 'SCENE' });
  }

  if (rhythm.goldenHourCount > 0) {
    items.push({ text: '余晖', count: rhythm.goldenHourCount, sub: 'GOLDEN' });
  }
  if (rhythm.lateNightCount > 0) {
    items.push({ text: '夜色', count: rhythm.lateNightCount, sub: 'NOCTURNE' });
  }
  if (items.length < 6) {
    items.push({
      text: describeColor(chroma.palette[0]?.hex ?? '#C8A878').zhLabel,
      count: Math.max(1, photos.length),
      sub: 'TONE',
    });
  }

  // 去重并排序取 Top 8
  const seen = new Set<string>();
  return items
    .filter((it) => {
      if (seen.has(it.text)) return false;
      seen.add(it.text);
      return true;
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
}

export interface BuildReportOptions {
  /** 'auto' 自动选取照片最多且较近的年份；'all' 保留全部年份；或指定如 2026 */
  year?: number | 'auto' | 'all';
  templateId?: TemplateId;
  titleOverride?: string;
  subtitleOverride?: string;
  isDemo?: boolean;
}

/**
 * 主入口：将任意一组 RawPhotoInput 生成完整的 8 幕 YearReport
 */
export function buildYearReport(
  inputs: RawPhotoInput[],
  options: BuildReportOptions = {}
): YearReport {
  const analyzed = inputs.map(analyzeSinglePhoto);

  // 年份筛选
  let chosenYear: number | 'all' = new Date().getFullYear();
  if (options.year === 'all') {
    chosenYear = 'all';
  } else if (typeof options.year === 'number') {
    chosenYear = options.year;
  } else if (analyzed.length > 0) {
    const yearCounts = new Map<number, number>();
    for (const p of analyzed) {
      yearCounts.set(p.year, (yearCounts.get(p.year) ?? 0) + 1);
    }
    const sortedYears = Array.from(yearCounts.entries()).sort((a, b) =>
      b[1] !== a[1] ? b[1] - a[1] : b[0] - a[0]
    );
    chosenYear = sortedYears[0][0];
  }

  const scoped =
    chosenYear === 'all'
      ? analyzed
      : analyzed.filter((p) => p.year === chosenYear);
  const working = scoped.length > 0 ? scoped : analyzed;
  const sortedByTime = [...working].sort((a, b) =>
    a.capturedAt.localeCompare(b.capturedAt)
  );

  const reportYear =
    chosenYear === 'all'
      ? sortedByTime[sortedByTime.length - 1]?.year ?? new Date().getFullYear()
      : chosenYear;

  const uniqueDays = new Set(
    sortedByTime.map((p) => toDateKey(new Date(p.capturedAt)))
  );
  const uniqueMonths = new Set(sortedByTime.map((p) => p.month));

  const startDate = sortedByTime[0]
    ? new Date(sortedByTime[0].capturedAt)
    : new Date(reportYear, 0, 1);
  const endDate = sortedByTime[sortedByTime.length - 1]
    ? new Date(sortedByTime[sortedByTime.length - 1].capturedAt)
    : new Date(reportYear, 11, 31);

  const rhythm = buildRhythm(sortedByTime);
  const chroma = buildAnnualChroma(sortedByTime);
  const monthlyHighlights = selectMonthlyHighlights(sortedByTime);
  const travel = buildTravelAtlas(sortedByTime);

  const cameras = sortedByTime
    .map((p) => p.cameraModel)
    .filter((v): v is string => Boolean(v));
  const focals = sortedByTime
    .map((p) => (p.focalLength35mm ? `${p.focalLength35mm}mm` : undefined))
    .filter((v): v is string => Boolean(v));
  const apertures = sortedByTime
    .map((p) => (p.aperture ? `f/${p.aperture}` : undefined))
    .filter((v): v is string => Boolean(v));

  const topCameras = topItems(cameras, 5);
  const topFocalLengths = topItems(focals, 6);
  const topApertures = topItems(apertures, 5);

  const atlas = {
    ...travel,
    gearFallback: {
      topCameras,
      topFocalLengths,
      topApertures,
    },
  };

  const moments = buildMoments(sortedByTime, topCameras[0], topFocalLengths[0]);
  const archetype = classifyArchetype({
    rhythm,
    chroma,
    atlas,
    totalPhotos: sortedByTime.length,
    activeDays: uniqueDays.size,
  });

  // 轻量索引（仅收录代表作、候选、色盘切片、热力图首图、高光日封面，避免 JSON 过于庞大）
  const topFiveFrames = selectTopFiveFrames(sortedByTime, monthlyHighlights);
  const heroOfYear = topFiveFrames[0] ?? monthlyHighlights[0]?.hero;
  const cleanPool = sortedByTime.filter((p) => !p.isScreenshotLikely);
  const avgScore =
    (cleanPool.length > 0 ? cleanPool : sortedByTime).reduce(
      (s, p) => s + p.aestheticScore,
      0
    ) / Math.max(1, (cleanPool.length > 0 ? cleanPool : sortedByTime).length);
  const heroInsights = buildHeroInsights({
    hero: heroOfYear,
    reportYear,
    rhythm,
    chroma,
    moments,
    atlas,
    totalPhotos: sortedByTime.length,
  });
  const seasons = buildSeasons(sortedByTime);
  const achievements = buildAchievements({
    rhythm,
    chroma,
    atlas,
    moments,
    totalPhotos: sortedByTime.length,
    activeDays: uniqueDays.size,
  });
  const genome = buildGenome({
    rhythm,
    chroma,
    moments,
    totalPhotos: sortedByTime.length,
    avgScore,
  });
  const topKeywords = buildTopKeywords({
    photos: sortedByTime,
    chroma,
    atlas,
    rhythm,
  });

  const neededIds = new Set<string>();
  for (const h of monthlyHighlights) {
    neededIds.add(h.hero.id);
    for (const c of h.candidates) neededIds.add(c.id);
  }
  for (const p of topFiveFrames) neededIds.add(p.id);
  for (const s of seasons) if (s.hero) neededIds.add(s.hero.id);
  for (const sw of chroma.palette) {
    for (const id of sw.photoIds) neededIds.add(id);
  }
  for (const id of Object.values(rhythm.cellLeadPhotoId)) {
    neededIds.add(id);
  }
  if (moments.burstDay.coverPhotoId) neededIds.add(moments.burstDay.coverPhotoId);
  if (moments.earliestShot?.photoId) neededIds.add(moments.earliestShot.photoId);
  if (moments.latestNightShot?.photoId) neededIds.add(moments.latestNightShot.photoId);
  for (const city of atlas.cities) neededIds.add(city.coverPhotoId);

  const photoIndex: YearReport['photoIndex'] = {};
  for (const p of sortedByTime) {
    if (!neededIds.has(p.id)) continue;
    photoIndex[p.id] = {
      id: p.id,
      filename: p.filename,
      capturedAt: p.capturedAt,
      month: p.month,
      hour: p.hour,
      city: p.city,
      dominantHex: p.dominantHex,
      thumbDataUrl: p.thumbDataUrl,
      previewDataUrl: p.previewDataUrl,
      cameraModel: p.cameraModel,
      focalLength35mm: p.focalLength35mm,
      aperture: p.aperture,
      shutterSpeed: p.shutterSpeed,
      iso: p.iso,
      aestheticScore: p.aestheticScore,
      tag: p.tag,
      enTag: p.enTag,
    };
  }

  return {
    version: '1.0.0',
    year: reportYear,
    yearLabel: chosenYear === 'all' ? 'ALL YEARS' : String(reportYear),
    generatedAt: new Date().toISOString(),
    totalPhotos: sortedByTime.length,
    cleanPhotos: sortedByTime.filter((p) => !p.isScreenshotLikely).length,
    activeDays: uniqueDays.size,
    activeMonths: uniqueMonths.size,
    dateSpan: {
      start: startDate.toISOString(),
      end: endDate.toISOString(),
      display: `${toShortDate(startDate)} — ${toShortDate(endDate)}`,
    },
    rhythm,
    chroma,
    monthlyHighlights,
    atlas,
    moments,
    archetype,
    heroOfYear,
    heroInsights,
    topFiveFrames,
    seasons,
    achievements,
    genome,
    topKeywords,
    templateId: options.templateId ?? 'lumen26',
    titleOverride: options.titleOverride,
    subtitleOverride: options.subtitleOverride,
    photoIndex,
    isDemo: options.isDemo,
  };
}

/** 替换某个月份的代表封面（用户从当月 Top 5 候选池切换后即时重算关联主色） */
export function replaceMonthlyHero(
  report: YearReport,
  month: number,
  photoId: string
): YearReport {
  const nextHighlights = report.monthlyHighlights.map((h) => {
    if (h.month !== month) return h;
    const found = h.candidates.find((c) => c.id === photoId);
    if (!found) return h;
    return {
      ...h,
      hero: found,
      dominantHex: found.dominantHex,
    };
  });
  return {
    ...report,
    monthlyHighlights: nextHighlights,
  };
}
