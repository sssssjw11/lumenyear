import { buildDemoPhotoInputs } from '@lumenyear/core';
import type { AtelierPhotoItem } from './types';

const CURATED_NOTES: Record<number, { title: string; note: string; accent: string }> = {
  1: {
    title: '雪夜街灯',
    note: '零下二十度的深冬街口，琥珀灯影将落雪染成柔和的胶片颗粒。',
    accent: '#E2B46E',
  },
  2: {
    title: '暮巷灯笼',
    note: '细雨打湿窄巷石板，朱砂纸灯在靛蓝子夜拉出温润的倒影光河。',
    accent: '#E26A46',
  },
  3: {
    title: '枯山枝樱',
    note: '清晨薄雾未散的青石古庭，一树淡樱在银蓝天光里悄然苏醒。',
    accent: '#DDA7AC',
  },
  4: {
    title: '烟雨镜湖',
    note: '山岚贴着湖面低回不散，天地退成水墨与银灰两道安静的留白。',
    accent: '#82A2B8',
  },
  5: {
    title: '江畔暮霞',
    note: '落日沉入江面前的最后五分钟，晚霞把云层烧成厚重的赤金缎带。',
    accent: '#DF8B57',
  },
  6: {
    title: '夏至灯塔',
    note: '海风把盛夏吹得格外澄澈，白色灯塔在蔚蓝天际线刻下几何刻度。',
    accent: '#599EC4',
  },
  7: {
    title: '洱海晚霞',
    note: '暮色像一层薄绸覆过水面，木栈道把黄昏引向群山深处的粉紫余晖。',
    accent: '#C99893',
  },
  8: {
    title: '翡翠白沙',
    note: '正午阳光穿过澄净海湾，在浅礁与浪沫间折射出流动的碎钻焦散。',
    accent: '#3FA7BA',
  },
  9: {
    title: '竹影茶光',
    note: '午后斜阳穿过老木窗格落在茶盏边缘，时间慢得可以听见尘埃飘落。',
    accent: '#C4A879',
  },
  10: {
    title: '雪峰镜湖',
    note: '海拔四千米的清晨无风无浪，雪山完整沉进冰蓝湖心形成镜像宇宙。',
    accent: '#5D8BB8',
  },
  11: {
    title: '梧桐秋廊',
    note: '低斜金光斜穿百米梧桐穹顶，深秋长廊像一座正在发光的教堂。',
    accent: '#D89E4A',
  },
  12: {
    title: '星夜极光',
    note: '极夜旷野万籁俱寂，一道克制的翡翠极光弧线静静悬于星穹之下。',
    accent: '#5AC49A',
  },
};

let cachedDefaultPhotos: AtelierPhotoItem[] | null = null;

/**
 * 提取 @lumenyear/core 内置的 12 帧大师级离线实拍年度摄影（0 毫秒离线瞬时加载，零外链依赖）
 */
export function getDefaultAtelierPhotos(): AtelierPhotoItem[] {
  if (cachedDefaultPhotos) return cachedDefaultPhotos;

  const raws = buildDemoPhotoInputs(2026);
  const byMonth = new Map<number, (typeof raws)[number]>();

  for (const item of raws) {
    if (item.screenshotHint) continue;
    const dt = item.exif?.capturedAt;
    if (!dt) continue;
    const m = dt.getMonth() + 1;
    if (!byMonth.has(m)) {
      byMonth.set(m, item);
    }
  }

  const ordered: AtelierPhotoItem[] = [];
  for (let m = 1; m <= 12; m++) {
    const raw = byMonth.get(m);
    if (!raw) continue;
    const exif = raw.exif;
    const dt = exif?.capturedAt ?? new Date(2026, m - 1, 15);
    const meta = CURATED_NOTES[m];
    ordered.push({
      id: raw.id,
      src: raw.previewDataUrl || raw.thumbDataUrl || '',
      title: meta?.title || raw.tag || `${m} 月光影`,
      subtitle: raw.enTag || `FRAME ${String(m).padStart(2, '0')}`,
      location: `${raw.cityOverride || '远方'} · ${String(m).padStart(2, '0')}月`,
      date: `2026.${String(m).padStart(2, '0')}.${String(dt.getDate()).padStart(2, '0')}`,
      camera: exif?.cameraModel || 'LEICA M11',
      lens: exif?.focalLength35mm ? `${exif.focalLength35mm}mm` : '50mm',
      aperture: exif?.aperture ? `f/${exif.aperture.toFixed(1)}` : 'f/2.0',
      shutter: exif?.shutterSpeed ? `${exif.shutterSpeed}s` : '1/250s',
      iso: exif?.iso ? `ISO ${exif.iso}` : 'ISO 100',
      accentHex: meta?.accent || '#D8A25E',
      poeticNote:
        meta?.note || '一次克制而真实的快门定格，记录彼时空气中的光线密度。',
    });
  }

  cachedDefaultPhotos = ordered;
  return ordered;
}

/** 从单张图片快速抽样平均强调色 */
async function extractPhotoAccentHex(img: HTMLImageElement): Promise<string> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '#D4A56A';
    ctx.drawImage(img, 0, 0, 24, 24);
    const data = ctx.getImageData(0, 0, 24, 24).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let weightSum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const pr = data[i];
      const pg = data[i + 1];
      const pb = data[i + 2];
      const sat = Math.max(pr, pg, pb) - Math.min(pr, pg, pb);
      const w = 1 + (sat / 255) * 3;
      r += pr * w;
      g += pg * w;
      b += pb * w;
      weightSum += w;
    }
    const hex = (v: number) =>
      Math.max(36, Math.min(228, Math.round(v / Math.max(1, weightSum))))
        .toString(16)
        .padStart(2, '0');
    return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
  } catch {
    return '#D4A56A';
  }
}

/** 将用户拖入或选取的本地真实照片快速转换为四大 3D 宇宙可直接渲染的纹理列表 */
export async function buildUserAtelierPhotos(
  files: File[]
): Promise<{ items: AtelierPhotoItem[]; objectUrls: string[] }> {
  const valid = files
    .filter(
      (f) =>
        f.type.startsWith('image/') ||
        /\.(jpe?g|png|webp|avif)$/i.test(f.name)
    )
    .slice(0, 12);

  if (valid.length === 0) {
    return { items: [], objectUrls: [] };
  }

  const objectUrls: string[] = [];
  const items: AtelierPhotoItem[] = [];

  for (let i = 0; i < valid.length; i++) {
    const file = valid[i];
    const url = URL.createObjectURL(file);
    objectUrls.push(url);

    let accentHex = '#D4A56A';
    try {
      const img = new Image();
      img.src = url;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('load failed'));
      });
      accentHex = await extractPhotoAccentHex(img);
    } catch {
      // 保留默认暖金色
    }

    const baseName =
      file.name.replace(/\.[^.]+$/, '').slice(0, 18) || `底片 ${i + 1}`;
    const dt = new Date(file.lastModified || Date.now());
    const dateStr = `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, '0')}.${String(dt.getDate()).padStart(2, '0')}`;

    items.push({
      id: `user-${Date.now()}-${i}`,
      src: url,
      title: baseName,
      subtitle: `LOCAL ARCHIVE · FRAME ${String(i + 1).padStart(2, '0')}`,
      location: '本地私藏相册',
      date: dateStr,
      camera: 'LOCAL OPTICS',
      lens: 'NATIVE',
      aperture: 'f/2.0',
      shutter: '1/250s',
      iso: 'ISO 100',
      accentHex,
      poeticNote:
        '来自你本地相册的真实影像，100% 离线实时注入 3D 光学渲染引擎。',
      isUserUploaded: true,
    });
  }

  // 若用户拖入不足 12 张，循环补足至 12 槽位保持 3D 隧道/弧廊饱满度
  const padded: AtelierPhotoItem[] = [];
  const targetCount = Math.max(12, items.length);
  for (let i = 0; i < targetCount; i++) {
    const srcItem = items[i % items.length];
    padded.push(
      i < items.length
        ? srcItem
        : { ...srcItem, id: `${srcItem.id}-rep-${i}` }
    );
  }

  return { items: padded, objectUrls };
}
