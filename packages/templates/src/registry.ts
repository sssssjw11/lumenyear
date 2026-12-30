import type { TemplateId } from '@lumenyear/core';

export type ParticlePreset = 'bokeh' | 'aurora' | 'warmdust' | 'constellation';

export type FrameStyle =
  | 'atelier'
  | 'film35mm'
  | 'nocturne'
  | 'cotton-mat'
  | 'optical-reticle';

export type KeepsakeStyle =
  | 'obsidian'
  | 'silver-gelatin'
  | 'aurora-glass'
  | 'cotton-letterpress'
  | 'leica-plate';

export interface TemplateTokens {
  bg: string;
  bgElevated: string;
  surface: string;
  ink: string;
  inkMuted: string;
  line: string;
  accent: string;
  accentSecondary: string;
  fontDisplay: string;
  fontSans: string;
  fontMono: string;
  cardRadius: string;
  isLight: boolean;
}

export interface TemplateDefinition {
  id: TemplateId;
  shortLabel: string;
  enName: string;
  zhName: string;
  badge: string;
  tagline: string;
  materialNote: string;
  particlePreset: ParticlePreset;
  /** 是否允许第 4/9/10 幕覆盖为昼夜暗幕（仅典藏画展启用，其余流派保持完整材质一贯性） */
  allowMoodOverride: boolean;
  /** 摄影作品装裱语汇 */
  frameStyle: FrameStyle;
  /** 终章典藏卡物理材质 */
  keepsakeStyle: KeepsakeStyle;
  tokens: TemplateTokens;
  poster: {
    bgTop: string;
    bgBottom: string;
    ink: string;
    muted: string;
    frameBg: string;
    frameBorder: string;
    accent: string;
    accentAlt: string;
    isLight: boolean;
  };
}

const SERIF_DISPLAY =
  "'Cormorant Garamond', 'Noto Serif SC', 'Songti SC', 'STSong', 'Source Han Serif SC', Georgia, serif";
const PRECISION_DISPLAY =
  "'Plus Jakarta Sans', 'Noto Sans SC', 'PingFang SC', 'Hiragino Sans GB', system-ui, sans-serif";
const CLEAN_SANS =
  "'Plus Jakarta Sans', 'Noto Sans SC', 'PingFang SC', 'Hiragino Sans GB', system-ui, sans-serif";
const CLEAN_MONO =
  "'JetBrains Mono', 'Cascadia Mono', ui-monospace, SFMono-Regular, Consolas, monospace";

/**
 * 5 套美术馆级高定视觉模板（DESIGN.md v3.0 五种独立流派人格）
 * 每套模板拥有独立的字偶性格、装裱语汇、暗幕策略与典藏卡物理材质，严禁 AI 紫蓝与纯黑白硬对撞
 */
export const TEMPLATES: Record<TemplateId, TemplateDefinition> = {
  lumen26: {
    id: 'lumen26',
    shortLabel: '典藏',
    enName: 'Atelier Silk',
    zhName: '光影典藏',
    badge: 'SIGNATURE',
    tagline: '暖宣丝绸纸本、古铜印章点缀与昼夜剧场',
    materialNote: '暖宣纸本与暗房昼夜协奏 · 古典人文衬线 · 黑曜珍珠母贝典藏卡',
    particlePreset: 'warmdust',
    allowMoodOverride: true,
    frameStyle: 'atelier',
    keepsakeStyle: 'obsidian',
    tokens: {
      bg: '#F5F2EB',
      bgElevated: '#FCFBF7',
      surface: '#FAF7F1',
      ink: '#161519',
      inkMuted: '#5F5950',
      line: 'rgba(22, 21, 25, 0.11)',
      accent: '#A1643A',
      accentSecondary: '#3C556E',
      fontDisplay: SERIF_DISPLAY,
      fontSans: CLEAN_SANS,
      fontMono: CLEAN_MONO,
      cardRadius: '8px',
      isLight: true,
    },
    poster: {
      bgTop: '#101116',
      bgBottom: '#181A22',
      ink: '#F4F0E8',
      muted: '#AEA69A',
      frameBg: '#161820',
      frameBorder: 'rgba(214, 188, 146, 0.28)',
      accent: '#D6BC92',
      accentAlt: '#8EAAC4',
      isLight: false,
    },
  },
  cinema: {
    id: 'cinema',
    shortLabel: '胶片',
    enName: '35mm Chiaroscuro',
    zhName: '电影胶片',
    badge: '35MM',
    tagline: '暗房暖银盐明暗、35mm 齿孔与琥珀片号',
    materialNote: '35mm 暗房银盐暖黑 · 齿孔与边码片号 · 全幕暗房静默聚焦',
    particlePreset: 'bokeh',
    allowMoodOverride: false,
    frameStyle: 'film35mm',
    keepsakeStyle: 'silver-gelatin',
    tokens: {
      bg: '#0B0A09',
      bgElevated: '#151311',
      surface: '#141210',
      ink: '#F3EDE2',
      inkMuted: '#ACA395',
      line: 'rgba(243, 237, 226, 0.13)',
      accent: '#CFA970',
      accentSecondary: '#7B8E9F',
      fontDisplay: SERIF_DISPLAY,
      fontSans: CLEAN_SANS,
      fontMono: CLEAN_MONO,
      cardRadius: '4px',
      isLight: false,
    },
    poster: {
      bgTop: '#0B0A09',
      bgBottom: '#171411',
      ink: '#F3EDE2',
      muted: '#ABA294',
      frameBg: '#141210',
      frameBorder: 'rgba(207, 169, 112, 0.30)',
      accent: '#CFA970',
      accentAlt: '#7B8E9F',
      isLight: false,
    },
  },
  wrapped: {
    id: 'wrapped',
    shortLabel: '夜幕',
    enName: 'Nocturne Aurora',
    zhName: '极夜微光',
    badge: 'NOCTURNE',
    tagline: '深海极夜丝绒与克制冰青天体折射',
    materialNote: '深海极夜丝绒蓝 · 冰青极光与霜银细线 · 极夜折射典藏卡',
    particlePreset: 'aurora',
    allowMoodOverride: false,
    frameStyle: 'nocturne',
    keepsakeStyle: 'aurora-glass',
    tokens: {
      bg: '#07101C',
      bgElevated: '#0F1B2E',
      surface: '#0E192A',
      ink: '#EEF4FA',
      inkMuted: '#99B0CC',
      line: 'rgba(238, 244, 250, 0.14)',
      accent: '#66C7B4',
      accentSecondary: '#7AAEE0',
      fontDisplay: SERIF_DISPLAY,
      fontSans: CLEAN_SANS,
      fontMono: CLEAN_MONO,
      cardRadius: '10px',
      isLight: false,
    },
    poster: {
      bgTop: '#07101C',
      bgBottom: '#102138',
      ink: '#EEF4FA',
      muted: '#99B0CC',
      frameBg: '#0E1B2E',
      frameBorder: 'rgba(102, 199, 180, 0.30)',
      accent: '#66C7B4',
      accentAlt: '#7AAEE0',
      isLight: false,
    },
  },
  polaroid: {
    id: 'polaroid',
    shortLabel: '纸本',
    enName: 'Archival Cotton',
    zhName: '纸本手账',
    badge: 'COTTON',
    tagline: '博物馆无酸棉纸、宽边卡纸装裱与朱砂印章',
    materialNote: '全程日光无酸棉纸 · 双线宽边卡纸 Passe-partout · 朱砂凸印典藏卡',
    particlePreset: 'warmdust',
    allowMoodOverride: false,
    frameStyle: 'cotton-mat',
    keepsakeStyle: 'cotton-letterpress',
    tokens: {
      bg: '#F2ECE0',
      bgElevated: '#FAF6EE',
      surface: '#FBF8F1',
      ink: '#1F1B17',
      inkMuted: '#61584D',
      line: 'rgba(31, 27, 23, 0.13)',
      accent: '#A3473A',
      accentSecondary: '#486858',
      fontDisplay: SERIF_DISPLAY,
      fontSans: CLEAN_SANS,
      fontMono: CLEAN_MONO,
      cardRadius: '3px',
      isLight: true,
    },
    poster: {
      bgTop: '#F4EFE4',
      bgBottom: '#EAE1D2',
      ink: '#1F1B17',
      muted: '#61584D',
      frameBg: '#FBF8F1',
      frameBorder: 'rgba(31, 27, 23, 0.14)',
      accent: '#A3473A',
      accentAlt: '#486858',
      isLight: true,
    },
  },
  exiflab: {
    id: 'exiflab',
    shortLabel: '光学',
    enName: 'Optical Monograph',
    zhName: '光学暗室',
    badge: 'OPTICAL',
    tagline: '德系徕卡仪器网格、取景器准星与琥珀标尺',
    materialNote: '精密几何无衬线与等宽数据 · 取景器十字准星 · 拉丝金属光学铭牌',
    particlePreset: 'constellation',
    allowMoodOverride: false,
    frameStyle: 'optical-reticle',
    keepsakeStyle: 'leica-plate',
    tokens: {
      bg: '#0A0D11',
      bgElevated: '#12171D',
      surface: '#11161C',
      ink: '#EAF0F4',
      inkMuted: '#92A0B0',
      line: 'rgba(234, 240, 244, 0.13)',
      accent: '#D8A252',
      accentSecondary: '#6DA4B8',
      fontDisplay: PRECISION_DISPLAY,
      fontSans: CLEAN_SANS,
      fontMono: CLEAN_MONO,
      cardRadius: '2px',
      isLight: false,
    },
    poster: {
      bgTop: '#0A0D11',
      bgBottom: '#121820',
      ink: '#EAF0F4',
      muted: '#92A0B0',
      frameBg: '#11161C',
      frameBorder: 'rgba(216, 162, 82, 0.30)',
      accent: '#D8A252',
      accentAlt: '#6DA4B8',
      isLight: false,
    },
  },
};

export const TEMPLATE_LIST: TemplateDefinition[] = [
  TEMPLATES.lumen26,
  TEMPLATES.cinema,
  TEMPLATES.wrapped,
  TEMPLATES.polaroid,
  TEMPLATES.exiflab,
];

export function getTemplate(id: TemplateId): TemplateDefinition {
  return TEMPLATES[id] ?? TEMPLATES.lumen26;
}
