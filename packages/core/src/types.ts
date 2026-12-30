/**
 * @lumenyear/core 核心强类型定义
 * 所有算法模块均保持纯 TypeScript，可在 Browser / Electron / Capacitor / Node CLI 双端运行
 */

export type TemplateId = 'lumen26' | 'cinema' | 'wrapped' | 'polaroid' | 'exiflab';

export interface CuratedInsightCard {
  index: string;
  enTitle: string;
  zhTitle: string;
  headline: string;
  body: string;
  bgHex: string;
  inkHex: string;
}

export interface SeasonHighlight {
  id: 'spring' | 'summer' | 'autumn' | 'winter';
  zhName: string;
  enName: string;
  keyword: string;
  count: number;
  hero?: PhotoMeta;
  dominantHex: string;
  gradientHexes: [string, string];
}

export interface AchievementBadge {
  id: string;
  zhTitle: string;
  enTitle: string;
  metric: string;
  detail: string;
  tier: 'gold' | 'platinum' | 'prism';
}

export interface PhotoGenomeTrait {
  enLabel: string;
  zhLabel: string;
  value: string;
  shape: 'scallop' | 'cloud' | 'clover' | 'diamond';
  bgHex: string;
  inkHex: string;
}

export interface PhotoGenome {
  scoreAge: number;
  label: string;
  traits: PhotoGenomeTrait[];
}

export interface KeywordItem {
  text: string;
  count: number;
  sub: string;
}

export interface HSLColor {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface RgbaBuffer {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

export interface ExifParsed {
  capturedAt?: Date;
  width?: number;
  height?: number;
  cameraMake?: string;
  cameraModel?: string;
  lensModel?: string;
  focalLength35mm?: number;
  aperture?: number;
  shutterSpeed?: string;
  iso?: number;
  gps?: GeoPoint;
  hasCameraExif: boolean;
}

export interface RawPhotoInput {
  id: string;
  filename: string;
  mimeType?: string;
  sizeBytes?: number;
  lastModified?: number;
  /** 原始 EXIF（如果外部已经解析则直接复用） */
  exif?: ExifParsed;
  /** 用于色彩与美学打分的缩小 RGBA 像素缓冲区（建议 120-200px） */
  samplePixels?: RgbaBuffer;
  /** 缩略图 DataURL（建议 <= 260px，用于热力矩阵/色带小切片） */
  thumbDataUrl?: string;
  /** 预览图 DataURL（建议 720-960px，用于画廊/灯箱/海报导出） */
  previewDataUrl?: string;
  /** 可选场景中文短标签（用于示例相册或 AI 标注） */
  tag?: string;
  /** 可选场景英文副标题 */
  enTag?: string;
  /** 可选城市覆盖 */
  cityOverride?: string;
  countryOverride?: string;
  /** 可选显式标记是否截屏（仅 demo / 测试使用） */
  screenshotHint?: boolean;
}

export interface PhotoMeta {
  id: string;
  filename: string;
  capturedAt: string; // ISO string
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  weekday: number; // 0=Sun..6=Sat
  width: number;
  height: number;
  aspectRatio: number;
  cameraMake?: string;
  cameraModel?: string;
  lensModel?: string;
  focalLength35mm?: number;
  aperture?: number;
  shutterSpeed?: string;
  iso?: number;
  gps?: GeoPoint;
  city?: string;
  country?: string;
  palette: string[]; // Top 3 hex
  dominantHex: string;
  hsl: HSLColor;
  brightness: number; // 0-1
  contrast: number; // 0-1
  warmth: number; // -1 (极冷) .. +1 (极暖)
  sharpnessScore: number; // 0-100
  exposureScore: number; // 0-100
  compositionScore: number; // 0-100
  aestheticScore: number; // 0-100
  isScreenshotLikely: boolean;
  noiseReason?: string;
  thumbDataUrl: string;
  previewDataUrl: string;
  tag?: string;
  enTag?: string;
}

export interface MonthlyHighlight {
  month: number; // 1-12
  monthShort: string; // JAN..DEC
  hero: PhotoMeta;
  candidates: PhotoMeta[]; // Top 5 候选池（包含当前 hero）
  totalCount: number;
  cleanCount: number;
  avgWarmth: number;
  avgBrightness: number;
  dominantHex: string;
  aiCaption?: string;
}

export interface ChromaSwatch {
  id: string;
  hex: string;
  label: string; // 极简英文色名
  zhLabel: string; // 极简中文色名（<=3字）
  ratio: number; // 0-1 占比
  count: number;
  photoIds: string[]; // 关联照片 ID（6-12 张，用于前端色盘联动）
  samples: Array<{
    id: string;
    thumbDataUrl: string;
    month: number;
    capturedAt: string;
    dominantHex: string;
    tag?: string;
  }>;
}

export interface CityStop {
  name: string;
  country: string;
  lat: number;
  lng: number;
  count: number;
  firstDate: string;
  lastDate: string;
  coverPhotoId: string;
  coverThumb: string;
  coverHex: string;
}

export interface GearItem {
  label: string;
  count: number;
  ratio: number;
}

export interface RhythmData {
  /** 12 行（月 0..11） × 24 列（时 0..23） */
  matrix12x24: number[][];
  /** 每格对应的代表缩略图 ID（用于矩阵悬停联动预览） */
  cellLeadPhotoId: Record<string, string>;
  hourlyCounts: number[]; // 24
  monthlyCounts: number[]; // 12
  weekdayCounts: number[]; // 7 (0=Sun..6=Sat)
  peakHour: number;
  peakHourLabel: string; // 如 "18:42"
  peakMonth: number; // 1-12
  lateNightCount: number; // 22:00 - 04:59
  goldenHourCount: number; // 05:30 - 08:00 & 16:30 - 19:30
  dawnCount: number; // 05:00 - 07:59
  duskCount: number; // 17:00 - 19:59
}

export interface AtlasData {
  hasGps: boolean;
  cities: CityStop[];
  totalDistanceKm: number;
  farthestLeg?: {
    from: string;
    to: string;
    distanceKm: number;
  };
  gearFallback: {
    topCameras: GearItem[];
    topFocalLengths: GearItem[];
    topApertures: GearItem[];
  };
}

export interface MomentsData {
  burstDay: {
    date: string; // YYYY-MM-DD
    displayDate: string; // 如 "08.14"
    count: number;
    city?: string;
    coverPhotoId: string;
    coverThumb: string;
    coverHex: string;
  };
  quietestGapDays: {
    days: number;
    fromDate: string;
    toDate: string;
  };
  earliestShot?: {
    timeLabel: string;
    dateLabel: string;
    photoId: string;
    thumb: string;
    hex: string;
  };
  latestNightShot?: {
    timeLabel: string;
    dateLabel: string;
    photoId: string;
    thumb: string;
    hex: string;
  };
  topCamera?: GearItem;
  topFocalLength?: GearItem;
  screenshotCount: number;
}

export interface ArchetypeProfile {
  id:
    | 'chaser-of-dusk'
    | 'nocturne'
    | 'nomad-lens'
    | 'chroma-poet'
    | 'golden-seeker'
    | 'still-observer'
    | 'urban-drifter'
    | 'light-keeper';
  code: string; // 如 "NO.01"
  enTitle: string;
  zhTitle: string;
  tags: string[]; // 3 枚极简英文/短词徽章
  oneLine: string; // 极简短句（<= 16 字）
  accentHex: string;
  secondaryHex: string;
  aiPoem?: string;
}

export interface YearReport {
  version: string;
  year: number;
  yearLabel: string; // "2026" 或 "ALL"
  generatedAt: string;
  totalPhotos: number;
  cleanPhotos: number;
  activeDays: number;
  activeMonths: number;
  dateSpan: {
    start: string;
    end: string;
    display: string; // 如 "01.04 — 12.26"
  };
  rhythm: RhythmData;
  chroma: {
    palette: ChromaSwatch[];
    warmRatio: number; // 0-1
    avgBrightness: number; // 0-1
    avgSaturation: number; // 0-1
    moodEn: string;
    moodZh: string;
  };
  monthlyHighlights: MonthlyHighlight[];
  atlas: AtlasData;
  moments: MomentsData;
  archetype: ArchetypeProfile;
  heroOfYear?: PhotoMeta;
  heroInsights: CuratedInsightCard[];
  topFiveFrames: PhotoMeta[];
  seasons: SeasonHighlight[];
  achievements: AchievementBadge[];
  genome: PhotoGenome;
  topKeywords: KeywordItem[];
  templateId: TemplateId;
  titleOverride?: string;
  subtitleOverride?: string;
  /** 仅保存轻量缩略索引，供矩阵悬停与色盘联动弹窗快速检索 */
  photoIndex: Record<
    string,
    {
      id: string;
      filename: string;
      capturedAt: string;
      month: number;
      hour: number;
      city?: string;
      dominantHex: string;
      thumbDataUrl: string;
      previewDataUrl: string;
      cameraModel?: string;
      focalLength35mm?: number;
      aperture?: number;
      shutterSpeed?: string;
      iso?: number;
      aestheticScore: number;
      tag?: string;
      enTag?: string;
    }
  >;
  isDemo?: boolean;
}

export type AiProviderKind = 'ollama' | 'openai' | 'gemini';

export interface AiProviderConfig {
  enabled: boolean;
  provider: AiProviderKind;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface AiEnrichmentResult {
  aiPoem?: string;
  tags?: string[];
  monthlyCaptions: Record<number, string>;
  providerUsed: AiProviderKind;
}

export const MONTH_SHORT = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

export const MONTH_ZH = [
  '一月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '十一月',
  '十二月',
] as const;
