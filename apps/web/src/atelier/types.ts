export type UniverseId =
  | 'prism-noir'
  | 'atelier-ivory'
  | 'leica-mechanica'
  | 'kinetic-press';

export type SceneIndex = 0 | 1 | 2;

export type AtelierSoundKind =
  | 'prism-shimmer'
  | 'prism-whoosh'
  | 'ivory-ripple'
  | 'ivory-chime'
  | 'leica-detent'
  | 'leica-shutter'
  | 'press-liquid'
  | 'press-burn'
  | 'switch-universe';

export interface AtelierPhotoItem {
  id: string;
  src: string;
  title: string;
  subtitle: string;
  location: string;
  date: string;
  camera: string;
  lens: string;
  aperture: string;
  shutter: string;
  iso: string;
  accentHex: string;
  poeticNote: string;
  isUserUploaded?: boolean;
}

export interface UniverseSceneMeta {
  index: SceneIndex;
  code: string;
  label: string;
  gestureHint: string;
}

export interface UniverseMeta {
  id: UniverseId;
  code: string;
  name: string;
  enName: string;
  tagline: string;
  benchmark: string;
  isLight: boolean;
  bgHex: string;
  inkHex: string;
  accentHex: string;
  scenes: [UniverseSceneMeta, UniverseSceneMeta, UniverseSceneMeta];
}

export interface UniverseStageProps {
  photos: AtelierPhotoItem[];
  activeScene: SceneIndex;
  onSceneChange: (next: SceneIndex) => void;
  reducedMotion: boolean;
  onSound: (kind: AtelierSoundKind, intensity?: number) => void;
}

export const UNIVERSES: UniverseMeta[] = [
  {
    id: 'prism-noir',
    code: '01',
    name: '棱镜暗房',
    enName: 'PRISM NOIR',
    tagline: '光学色散折射 · 浮游星云 · 3D 时空画廊隧道',
    benchmark: '数字艺术奇观',
    isLight: false,
    bgHex: '#080A0F',
    inkHex: '#F3EEE6',
    accentHex: '#E5A95C',
    scenes: [
      {
        index: 0,
        code: '01',
        label: '棱镜初醒',
        gestureHint: '移动光标扰动光学色散与星云涡流',
      },
      {
        index: 1,
        code: '02',
        label: '时空隧道',
        gestureHint: '滚轮或拖拽穿越 3D 螺旋照片画廊，点击任一底片出列',
      },
      {
        index: 2,
        code: '03',
        label: '晶体封神',
        gestureHint: '拖拽旋转 3D 光学水晶展台，360° 端详年度之帧',
      },
    ],
  },
  {
    id: 'atelier-ivory',
    code: '02',
    name: '白昼美术馆',
    enName: 'ATELIER IVORY',
    tagline: '高折射液态水晶雕塑 · 极简镜面曲面建筑长廊',
    benchmark: '奢品静谧质感',
    isLight: true,
    bgHex: '#F5F2EC',
    inkHex: '#161614',
    accentHex: '#9E6240',
    scenes: [
      {
        index: 0,
        code: '01',
        label: '液态雕塑',
        gestureHint: '轻滑液态水晶表面，感受实时物理光学折射与表面张力',
      },
      {
        index: 1,
        code: '02',
        label: '弧形展厅',
        gestureHint: '左右拖拽或滚轮漫游曲面悬空画廊，点击画作居中静赏',
      },
      {
        index: 2,
        code: '03',
        label: '天光装裱',
        gestureHint: '移动光标牵引美术馆斜射天光掠过卡纸浮雕压痕',
      },
    ],
  },
  {
    id: 'leica-mechanica',
    code: '03',
    name: '精密光学仪',
    enName: 'LEICA MECHANICA',
    tagline: 'PBR 金属拉丝定焦镜头 · 9 叶机械光圈暗箱',
    benchmark: '硬核器物工业',
    isLight: false,
    bgHex: '#121417',
    inkHex: '#EFECE6',
    accentHex: '#E04826',
    scenes: [
      {
        index: 0,
        code: '01',
        label: '前玉镀膜',
        gestureHint: '移动光标旋转 50mm f/1.4 镜头，端详蓝绿镀膜与滚花金属反光',
      },
      {
        index: 1,
        code: '02',
        label: '拧动光圈',
        gestureHint: '拖拽或滚轮拧动对焦环驱动 9 片金属光圈开合，按红色快门拍照',
      },
      {
        index: 2,
        code: '03',
        label: '暗箱胶片',
        gestureHint: '穿越镜组深入 35mm 暗箱联系表与拉丝钛金属年度铭牌',
      },
    ],
  },
  {
    id: 'kinetic-press',
    code: '04',
    name: '先锋显影画报',
    enName: 'KINETIC PRESS',
    tagline: 'GLSL 暗房定影液流体显影 · 巨幅速度倾斜排版',
    benchmark: '实验杂志锋芒',
    isLight: false,
    bgHex: '#0E0D0C',
    inkHex: '#F3EDE2',
    accentHex: '#D94626',
    scenes: [
      {
        index: 0,
        code: '01',
        label: '暗房显影',
        gestureHint: '在显影液面划过光标，指尖涟漪唤醒沉睡底片与弹性巨排版',
      },
      {
        index: 1,
        code: '02',
        label: '胶片飞轨',
        gestureHint: '横向疾甩触发速度倾斜与银盐错位，点击胶片帧展开赏析',
      },
      {
        index: 2,
        code: '03',
        label: '灼烧封面',
        gestureHint: '35mm 胶片过曝灼烧显影为先锋双年展跨页杂志封面',
      },
    ],
  },
];

export function getUniverseMeta(id: UniverseId): UniverseMeta {
  return UNIVERSES.find((u) => u.id === id) ?? UNIVERSES[0];
}
