import exifr from 'exifr';
import type { ExifParsed } from './types.js';

/** 将小数曝光时间格式化为摄影习惯的 1/250 或 2.5" */
export function formatShutterSpeed(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  if (value >= 0.5) {
    return value >= 10 ? `${Math.round(value)}s` : `${value.toFixed(1)}s`;
  }
  const denom = Math.max(1, Math.round(1 / value));
  return `1/${denom}`;
}

/** 从文件名中回退解析拍摄时间（IMG_20260814_192011 / PXL_... / Screenshot_... / 2026-08-14 等） */
export function parseDateFromFilename(filename: string): Date | undefined {
  const clean = filename.replace(/\.[a-z0-9]+$/i, '');

  // YYYYMMDD[_-]HHMMSS
  const m1 = clean.match(
    /(?:^|[^\d])(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[_\-\sT]?([01]\d|2[0-3])([0-5]\d)([0-5]\d)(?:[^\d]|$)/
  );
  if (m1) {
    const [, y, mo, d, h, mi, s] = m1;
    return new Date(+y, +mo - 1, +d, +h, +mi, +s);
  }

  // YYYY-MM-DD[_ ]HH.MM.SS 或 HH-MM-SS
  const m2 = clean.match(
    /(?:^|[^\d])(20\d{2})[-_./](0[1-9]|1[0-2])[-_./](0[1-9]|[12]\d|3[01])(?:[_\-\sT]+([01]\d|2[0-3])[-_.:]([0-5]\d)(?:[-_.:]([0-5]\d))?)?(?:[^\d]|$)/
  );
  if (m2) {
    const [, y, mo, d, h, mi, s] = m2;
    return new Date(+y, +mo - 1, +d, h ? +h : 12, mi ? +mi : 0, s ? +s : 0);
  }

  // 仅 YYYYMMDD
  const m3 = clean.match(
    /(?:^|[^\d])(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:[^\d]|$)/
  );
  if (m3) {
    const [, y, mo, d] = m3;
    return new Date(+y, +mo - 1, +d, 12, 0, 0);
  }

  // 微信/安卓时间戳 mmexport1700000000000
  const m4 = clean.match(/(?:mmexport|wx_camera_|IMG_|SAVE_)(\d{13})/i);
  if (m4) {
    const ts = Number(m4[1]);
    if (ts > 1400000000000 && ts < 2100000000000) {
      return new Date(ts);
    }
  }

  return undefined;
}

/** 清理品牌与型号重复前缀（如 "FUJIFILM FUJIFILM X100VI" -> "Fujifilm X100VI"） */
export function normalizeCameraModel(make?: unknown, model?: unknown): {
  cameraMake?: string;
  cameraModel?: string;
} {
  const mk = typeof make === 'string' ? make.trim() : '';
  const md = typeof model === 'string' ? model.trim() : '';
  if (!mk && !md) return {};

  const prettyMake = mk
    ? mk.length <= 4
      ? mk.toUpperCase()
      : mk.replace(/\b([A-Za-z])([A-Za-z]*)\b/g, (_, a, b) =>
          a.toUpperCase() + (b.length > 2 ? b.toLowerCase() : b)
        )
    : undefined;

  if (!md) return { cameraMake: prettyMake };

  let cleanModel = md;
  if (mk && md.toLowerCase().startsWith(mk.toLowerCase())) {
    cleanModel = md.slice(mk.length).trim();
  }
  const combined = prettyMake
    ? cleanModel.toLowerCase().startsWith(prettyMake.toLowerCase())
      ? cleanModel
      : `${prettyMake} ${cleanModel}`
    : cleanModel;

  return {
    cameraMake: prettyMake,
    cameraModel: combined.replace(/\s+/g, ' ').trim(),
  };
}

/** 使用 exifr 安全解析照片字节流或 Blob/File */
export async function parsePhotoExif(
  input: ArrayBuffer | Uint8Array | Buffer | Blob,
  filename: string,
  lastModified?: number
): Promise<ExifParsed> {
  let raw: Record<string, unknown> | undefined;
  try {
    raw = (await exifr.parse(input as Parameters<typeof exifr.parse>[0], {
      tiff: true,
      exif: true,
      gps: true,
      pick: [
        'DateTimeOriginal',
        'CreateDate',
        'ModifyDate',
        'Make',
        'Model',
        'LensModel',
        'FocalLengthIn35mmFormat',
        'FocalLength',
        'FNumber',
        'ExposureTime',
        'ISO',
        'ISOSpeedRatings',
        'ExifImageWidth',
        'ExifImageHeight',
        'ImageWidth',
        'ImageHeight',
        'latitude',
        'longitude',
      ],
    })) as Record<string, unknown> | undefined;
  } catch {
    raw = undefined;
  }

  let capturedAt: Date | undefined;
  const dateCandidate =
    raw?.DateTimeOriginal ?? raw?.CreateDate ?? raw?.ModifyDate;
  if (dateCandidate instanceof Date && !Number.isNaN(dateCandidate.getTime())) {
    capturedAt = dateCandidate;
  } else if (typeof dateCandidate === 'string') {
    const normalized = dateCandidate.replace(
      /^(\d{4}):(\d{2}):(\d{2})/,
      '$1-$2-$3'
    );
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) capturedAt = parsed;
  }

  if (!capturedAt) {
    capturedAt = parseDateFromFilename(filename);
  }
  if (!capturedAt && typeof lastModified === 'number' && lastModified > 0) {
    capturedAt = new Date(lastModified);
  }

  const { cameraMake, cameraModel } = normalizeCameraModel(raw?.Make, raw?.Model);
  const lensModel =
    typeof raw?.LensModel === 'string' && raw.LensModel.trim()
      ? raw.LensModel.trim()
      : undefined;

  const fl35 =
    typeof raw?.FocalLengthIn35mmFormat === 'number' &&
    raw.FocalLengthIn35mmFormat > 0
      ? Math.round(raw.FocalLengthIn35mmFormat)
      : typeof raw?.FocalLength === 'number' && raw.FocalLength > 0
        ? Math.round(raw.FocalLength)
        : undefined;

  const aperture =
    typeof raw?.FNumber === 'number' && raw.FNumber > 0
      ? Math.round(raw.FNumber * 10) / 10
      : undefined;

  const isoRaw = raw?.ISO ?? raw?.ISOSpeedRatings;
  const iso =
    typeof isoRaw === 'number' && isoRaw > 0
      ? Math.round(isoRaw)
      : Array.isArray(isoRaw) && typeof isoRaw[0] === 'number'
        ? Math.round(isoRaw[0])
        : undefined;

  const lat = raw?.latitude;
  const lng = raw?.longitude;
  const gps =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(Math.abs(lat) < 0.001 && Math.abs(lng) < 0.001)
      ? { lat, lng }
      : undefined;

  const width =
    typeof raw?.ExifImageWidth === 'number'
      ? raw.ExifImageWidth
      : typeof raw?.ImageWidth === 'number'
        ? raw.ImageWidth
        : undefined;
  const height =
    typeof raw?.ExifImageHeight === 'number'
      ? raw.ExifImageHeight
      : typeof raw?.ImageHeight === 'number'
        ? raw.ImageHeight
        : undefined;

  const hasCameraExif = Boolean(
    cameraMake || cameraModel || fl35 || aperture || iso
  );

  return {
    capturedAt,
    width,
    height,
    cameraMake,
    cameraModel,
    lensModel,
    focalLength35mm: fl35,
    aperture,
    shutterSpeed: formatShutterSpeed(raw?.ExposureTime),
    iso,
    gps,
    hasCameraExif,
  };
}
