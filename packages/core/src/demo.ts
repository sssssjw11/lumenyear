import { buildYearReport } from './analytics.js';
import { hexToRgb } from './color.js';
import { DEMO_PHOTO_ASSETS } from './demoPhotos.js';
import type { RawPhotoInput, RgbaBuffer, TemplateId, YearReport } from './types.js';

interface DemoScene {
  month: number;
  day: number;
  hour: number;
  minute: number;
  city: string;
  country: string;
  lat: number;
  lng: number;
  tag: string;
  enTag: string;
  cameraMake: string;
  cameraModel: string;
  focal: number;
  aperture: number;
  shutter: string;
  iso: number;
  skyTop: string;
  skyMid: string;
  horizon: string;
  sun: string;
}

const DEMO_SCENES: DemoScene[] = [
  {
    month: 1, day: 6, hour: 19, minute: 42,
    city: '哈尔滨', country: 'CN', lat: 45.8038, lng: 126.535,
    tag: '雪夜街灯', enTag: 'FROST NOCTURNE',
    cameraMake: 'LEICA', cameraModel: 'LEICA M11', focal: 35, aperture: 1.4, shutter: '1/60', iso: 1600,
    skyTop: '#0E243B', skyMid: '#234464', horizon: '#8E8476', sun: '#F2C57C',
  },
  {
    month: 2, day: 14, hour: 22, minute: 15,
    city: '东京', country: 'JP', lat: 35.6762, lng: 139.6503,
    tag: '暮巷灯笼', enTag: 'LANTERN ALLEY',
    cameraMake: 'FUJIFILM', cameraModel: 'Fujifilm X100VI', focal: 35, aperture: 2.0, shutter: '1/125', iso: 2000,
    skyTop: '#0D1829', skyMid: '#1C2E45', horizon: '#8C3E2B', sun: '#F49D5A',
  },
  {
    month: 3, day: 24, hour: 6, minute: 38,
    city: '京都', country: 'JP', lat: 35.0116, lng: 135.7681,
    tag: '枯山枝樱', enTag: 'ZEN SAKURA',
    cameraMake: 'FUJIFILM', cameraModel: 'Fujifilm GFX100S', focal: 50, aperture: 2.8, shutter: '1/500', iso: 200,
    skyTop: '#4A594B', skyMid: '#9B8F8E', horizon: '#E3CDD1', sun: '#F2B8C6',
  },
  {
    month: 4, day: 12, hour: 6, minute: 28,
    city: '杭州', country: 'CN', lat: 30.2741, lng: 120.1551,
    tag: '烟雨镜湖', enTag: 'MISTY LAKE',
    cameraMake: 'HASSELBLAD', cameraModel: 'Hasselblad X2D', focal: 55, aperture: 2.5, shutter: '1/320', iso: 100,
    skyTop: '#465F78', skyMid: '#859EB3', horizon: '#CFDCE6', sun: '#E5EDF2',
  },
  {
    month: 5, day: 18, hour: 18, minute: 52,
    city: '上海', country: 'CN', lat: 31.2304, lng: 121.4737,
    tag: '江畔暮霞', enTag: 'RIVER DUSK',
    cameraMake: 'LEICA', cameraModel: 'LEICA Q3', focal: 28, aperture: 2.0, shutter: '1/200', iso: 400,
    skyTop: '#3B2834', skyMid: '#A64D42', horizon: '#E0925E', sun: '#F5C484',
  },
  {
    month: 6, day: 21, hour: 16, minute: 10,
    city: '青岛', country: 'CN', lat: 36.0671, lng: 120.3826,
    tag: '夏至灯塔', enTag: 'COAST LIGHTHOUSE',
    cameraMake: 'HASSELBLAD', cameraModel: 'Hasselblad X2D', focal: 38, aperture: 4.0, shutter: '1/1200', iso: 64,
    skyTop: '#246B9C', skyMid: '#5A9BC2', horizon: '#DCE4DF', sun: '#F5EFE2',
  },
  {
    month: 7, day: 19, hour: 19, minute: 36,
    city: '大理', country: 'CN', lat: 25.6065, lng: 100.2676,
    tag: '洱海晚霞', enTag: 'ERHAI AFTERGLOW',
    cameraMake: 'SONY', cameraModel: 'SONY A7C II', focal: 35, aperture: 2.8, shutter: '1/640', iso: 160,
    skyTop: '#6A657A', skyMid: '#C79F9A', horizon: '#EBD0BF', sun: '#F2DAC9',
  },
  {
    month: 8, day: 14, hour: 14, minute: 45,
    city: '三亚', country: 'CN', lat: 18.2528, lng: 109.5119,
    tag: '翡翠白沙', enTag: 'EMERALD TIDE',
    cameraMake: 'APPLE', cameraModel: 'iPhone 16 Pro', focal: 24, aperture: 1.8, shutter: '1/2400', iso: 50,
    skyTop: '#164B8A', skyMid: '#28A6B8', horizon: '#E4E2DC', sun: '#FAF8F2',
  },
  {
    month: 9, day: 9, hour: 15, minute: 55,
    city: '成都', country: 'CN', lat: 30.5728, lng: 104.0668,
    tag: '竹影茶光', enTag: 'BAMBOO SUNBEAM',
    cameraMake: 'LEICA', cameraModel: 'LEICA M11', focal: 50, aperture: 1.4, shutter: '1/250', iso: 200,
    skyTop: '#2A231D', skyMid: '#6E5C49', horizon: '#B8A27A', sun: '#E5D3AD',
  },
  {
    month: 10, day: 4, hour: 8, minute: 18,
    city: '稻城亚丁', country: 'CN', lat: 28.46, lng: 100.34,
    tag: '雪峰镜湖', enTag: 'ALPINE MIRROR',
    cameraMake: 'SONY', cameraModel: 'SONY A7C II', focal: 35, aperture: 5.6, shutter: '1/800', iso: 100,
    skyTop: '#1D4170', skyMid: '#4D7AA6', horizon: '#2A4E59', sun: '#E6EEF5',
  },
  {
    month: 11, day: 22, hour: 16, minute: 32,
    city: '南京', country: 'CN', lat: 32.0603, lng: 118.7969,
    tag: '梧桐秋廊', enTag: 'AUTUMN COLONNADE',
    cameraMake: 'LEICA', cameraModel: 'LEICA Q3', focal: 28, aperture: 2.8, shutter: '1/500', iso: 200,
    skyTop: '#4A3621', skyMid: '#9B7534', horizon: '#D9B664', sun: '#F2DE9B',
  },
  {
    month: 12, day: 25, hour: 23, minute: 18,
    city: '雷克雅未克', country: 'IS', lat: 64.1466, lng: -21.9426,
    tag: '星夜极光', enTag: 'SOLSTICE AURORA',
    cameraMake: 'SONY', cameraModel: 'SONY A7C II', focal: 24, aperture: 1.8, shutter: '4.0s', iso: 1600,
    skyTop: '#0B121C', skyMid: '#244A30', horizon: '#6EA346', sun: '#A8D87A',
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(hexA: string, hexB: string, t: number): [number, number, number] {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return [lerp(r1, r2, t), lerp(g1, g2, t), lerp(b1, b2, t)];
}

/** 构造真实色域分布的 96×72 采样像素，让示例完整运行色彩、锐度与构图评分管线 */
function synthesizePixels(scene: DemoScene, variantSeed: number): RgbaBuffer {
  const width = 96;
  const height = 72;
  const data = new Uint8ClampedArray(width * height * 4);
  const cx = width * (0.3 + ((variantSeed * 19 + scene.month * 7) % 42) / 100);
  const cy = height * 0.36;

  for (let y = 0; y < height; y++) {
    const ny = y / (height - 1);
    const [br, bg, bb] =
      ny < 0.52
        ? lerpRgb(scene.skyTop, scene.skyMid, ny / 0.52)
        : lerpRgb(scene.skyMid, scene.horizon, (ny - 0.52) / 0.48);
    const [sr, sg, sb] = hexToRgb(scene.sun);

    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const dist = Math.hypot(x - cx, y - cy) / (width * 0.52);
      const glow = Math.max(0, 1 - dist * 1.45);

      let r = br + (sr - br) * glow * 0.65;
      let g = bg + (sg - bg) * glow * 0.65;
      let b = bb + (sb - bb) * glow * 0.65;

      const ridge =
        height *
        (0.6 +
          Math.sin(x * 0.14 + variantSeed) * 0.08 +
          Math.cos(x * 0.33 + scene.month) * 0.04);
      if (y > ridge) {
        // 让主构图 (variantSeed === 0) 具备最佳黄金对比与细腻纹理，优先当选当月代表佳作
        const shade = variantSeed === 0 ? 0.22 : 0.48;
        r *= shade;
        g *= shade;
        b *= shade;
        if (variantSeed === 0 && (x + y) % 5 === 0) {
          r += 34;
          g += 28;
          b += 22;
        }
      }

      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx + 3] = 255;
    }
  }
  return { data, width, height };
}

/** 模拟白底聊天记录/截屏，用于验证去噪过滤管线 */
function synthesizeScreenshot(id: string, month: number, day: number): RawPhotoInput {
  const width = 90;
  const height = 195;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const isLine = i % (width * 18) < width * 3;
    const v = isLine ? 210 : 250;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 640" width="360" height="640"><rect width="360" height="640" fill="#FAFAFA"/><rect x="30" y="90" width="220" height="44" rx="12" fill="#E5E7EB"/><rect x="110" y="160" width="220" height="44" rx="12" fill="#D1FAE5"/><rect x="30" y="240" width="260" height="18" rx="6" fill="#F3F4F6"/></svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return {
    id,
    filename: `Screenshot_2026${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}_140211.png`,
    mimeType: 'image/png',
    exif: {
      capturedAt: new Date(2026, month - 1, day, 14, 2, 11),
      width: 1179,
      height: 2556,
      hasCameraExif: false,
    },
    samplePixels: { data, width, height },
    thumbDataUrl: url,
    previewDataUrl: url,
    tag: '截屏归档',
    enTag: 'SCREENSHOT',
    screenshotHint: true,
  };
}

/**
 * 构建 57 帧真实大师摄影示例输入（12 个月主片 + 备选实拍大片 + 爆发日 + 4 张截屏去噪测试样本）
 */
export function buildDemoPhotoInputs(year = 2026): RawPhotoInput[] {
  const inputs: RawPhotoInput[] = [];

  for (const scene of DEMO_SCENES) {
    const asset = DEMO_PHOTO_ASSETS[scene.month];
    for (let v = 0; v < 4; v++) {
      // 避免清晨场景减 2 小时误落入凌晨 04:00，让入夜最晚定格真实指向子夜极光/东京灯笼
      const hourOffset = v === 0 ? 0 : v === 1 ? 1 : v === 2 ? (scene.hour <= 8 ? 2 : -1) : 2;
      const h = (scene.hour + hourOffset + 24) % 24;
      const d = Math.min(28, scene.day + v * 2);
      const minute = (scene.minute + v * 17) % 60;
      const useAlt = v % 2 === 1 && Boolean(asset?.altPreview);
      const previewUrl = useAlt ? asset.altPreview : asset.preview;
      const thumbUrl = useAlt ? asset.altThumb : asset.thumb;
      const pixels = synthesizePixels(scene, v);

      inputs.push({
        id: `demo-${scene.month}-${v}`,
        filename: `LUMEN_${year}${String(scene.month).padStart(2, '0')}${String(d).padStart(2, '0')}_${String(h).padStart(2, '0')}${String(minute).padStart(2, '0')}.jpg`,
        mimeType: 'image/jpeg',
        exif: {
          capturedAt: new Date(year, scene.month - 1, d, h, minute, v * 12),
          width: 4032,
          height: 3024,
          cameraMake: scene.cameraMake,
          cameraModel: scene.cameraModel,
          focalLength35mm: scene.focal,
          aperture: scene.aperture,
          shutterSpeed: scene.shutter,
          iso: scene.iso,
          gps: {
            lat: scene.lat + v * 0.008,
            lng: scene.lng + v * 0.008,
          },
          hasCameraExif: true,
        },
        samplePixels: pixels,
        thumbDataUrl: thumbUrl,
        previewDataUrl: previewUrl,
        tag: scene.tag,
        enTag: scene.enTag,
        cityOverride: scene.city,
        countryOverride: scene.country,
      });
    }
  }

  // 年度爆发日：8 月 14 日增加 5 帧高光
  const peakScene = DEMO_SCENES[7];
  const peakAsset = DEMO_PHOTO_ASSETS[8];
  for (let extra = 0; extra < 5; extra++) {
    const useAlt = extra % 2 === 1;
    inputs.push({
      id: `demo-peak-${extra}`,
      filename: `LUMEN_${year}0814_${String(15 + extra).padStart(2, '0')}20.jpg`,
      mimeType: 'image/jpeg',
      exif: {
        capturedAt: new Date(year, 7, 14, 15 + extra, 20, 0),
        width: 4032,
        height: 3024,
        cameraMake: 'APPLE',
        cameraModel: 'iPhone 16 Pro',
        focalLength35mm: 24,
        aperture: 1.8,
        shutterSpeed: '1/1800',
        iso: 64,
        gps: { lat: peakScene.lat + 0.01, lng: peakScene.lng - 0.01 },
        hasCameraExif: true,
      },
      samplePixels: synthesizePixels(peakScene, 10 + extra),
      thumbDataUrl: useAlt ? peakAsset.altThumb : peakAsset.thumb,
      previewDataUrl: useAlt ? peakAsset.altPreview : peakAsset.preview,
      tag: '翡翠白沙',
      enTag: 'EMERALD TIDE',
      cityOverride: peakScene.city,
      countryOverride: peakScene.country,
    });
  }

  // 混入 4 张白底截屏以验证去噪管线
  inputs.push(synthesizeScreenshot('demo-scr-1', 2, 3));
  inputs.push(synthesizeScreenshot('demo-scr-2', 5, 29));
  inputs.push(synthesizeScreenshot('demo-scr-3', 9, 12));
  inputs.push(synthesizeScreenshot('demo-scr-4', 11, 8));

  return inputs;
}

/** 一键生成完整示例年终报告（无需外网、无需选图） */
export function buildDemoReport(
  templateId: TemplateId = 'lumen26',
  year = 2026
): YearReport {
  return buildYearReport(buildDemoPhotoInputs(year), {
    year,
    templateId,
    isDemo: true,
  });
}
