import {
  analyzeSinglePhoto,
  parsePhotoExif,
  type ExifParsed,
  type RawPhotoInput,
} from '@lumenyear/core';

export interface AnalysisProgress {
  phase: 'EXIF' | 'CHROMA' | 'CURATE';
  current: number;
  total: number;
  previewThumb?: string;
}

/** 从 File / Blob 生成缩放后的预览 DataURL、小缩略图与打分采样 RGBA 像素流 */
async function decodeImageForAnalysis(file: Blob): Promise<{
  width: number;
  height: number;
  samplePixels: { data: Uint8ClampedArray; width: number; height: number };
  thumbDataUrl: string;
  previewDataUrl: string;
}> {
  const bitmap = await createImageBitmap(file);
  const srcW = bitmap.width;
  const srcH = bitmap.height;

  const drawScaled = (maxEdge: number) => {
    const scale = Math.min(1, maxEdge / Math.max(srcW, srcH, 1));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(bitmap, 0, 0, w, h);
    }
    return { canvas, ctx, w, h };
  };

  // 采样图（140px，极速色彩 + 清晰度计算）
  const sample = drawScaled(140);
  const imgData = sample.ctx
    ? sample.ctx.getImageData(0, 0, sample.w, sample.h)
    : new ImageData(1, 1);

  // 缩略图（240px，矩阵/色带）
  const thumb = drawScaled(240);
  const thumbDataUrl = thumb.canvas.toDataURL('image/jpeg', 0.72);

  // 预览图（840px，12 月画廊/灯箱/海报导出）
  const preview = drawScaled(840);
  const previewDataUrl = preview.canvas.toDataURL('image/jpeg', 0.84);

  bitmap.close?.();

  return {
    width: srcW,
    height: srcH,
    samplePixels: {
      data: imgData.data,
      width: sample.w,
      height: sample.h,
    },
    thumbDataUrl,
    previewDataUrl,
  };
}

/** 从 dataURL（如桌面扫码同步传回的压缩图）提取 RGBA 采样像素流 */
export async function analyzeSyncedPhotoPayload(payload: {
  id: string;
  filename: string;
  previewDataUrl: string;
  thumbDataUrl?: string;
  exifHeaderBase64?: string;
  exif?: {
    capturedAt?: string;
    width?: number;
    height?: number;
    cameraMake?: string;
    cameraModel?: string;
    focalLength35mm?: number;
    aperture?: number;
    shutterSpeed?: string;
    iso?: number;
    gps?: { lat: number; lng: number };
    hasCameraExif?: boolean;
  };
}): Promise<RawPhotoInput> {
  const img = new Image();
  img.src = payload.previewDataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('decode synced image failed'));
  });

  const maxEdge = 140;
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height, 1));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx?.drawImage(img, 0, 0, w, h);
  const imgData = ctx ? ctx.getImageData(0, 0, w, h) : new ImageData(1, 1);

  let parsedFromHeader: ExifParsed | undefined;
  if (payload.exifHeaderBase64) {
    try {
      const bin = atob(payload.exifHeaderBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      parsedFromHeader = await parsePhotoExif(bytes, payload.filename);
    } catch {
      parsedFromHeader = undefined;
    }
  }

  const exif: ExifParsed = {
    capturedAt:
      parsedFromHeader?.capturedAt ??
      (payload.exif?.capturedAt
        ? new Date(payload.exif.capturedAt)
        : undefined),
    width: parsedFromHeader?.width ?? payload.exif?.width ?? img.width,
    height: parsedFromHeader?.height ?? payload.exif?.height ?? img.height,
    cameraMake: parsedFromHeader?.cameraMake ?? payload.exif?.cameraMake,
    cameraModel: parsedFromHeader?.cameraModel ?? payload.exif?.cameraModel,
    lensModel: parsedFromHeader?.lensModel,
    focalLength35mm:
      parsedFromHeader?.focalLength35mm ?? payload.exif?.focalLength35mm,
    aperture: parsedFromHeader?.aperture ?? payload.exif?.aperture,
    shutterSpeed:
      parsedFromHeader?.shutterSpeed ?? payload.exif?.shutterSpeed,
    iso: parsedFromHeader?.iso ?? payload.exif?.iso,
    gps: parsedFromHeader?.gps ?? payload.exif?.gps,
    hasCameraExif: Boolean(
      parsedFromHeader?.hasCameraExif || payload.exif?.hasCameraExif
    ),
  };

  return {
    id: payload.id,
    filename: payload.filename,
    exif,
    samplePixels: { data: imgData.data, width: w, height: h },
    thumbDataUrl: payload.thumbDataUrl ?? payload.previewDataUrl,
    previewDataUrl: payload.previewDataUrl,
  };
}

/** 分片并发分析浏览器选中的 File 列表（不阻塞 UI，实时回调进度与快闪胶卷缩略图） */
export async function analyzeBrowserFiles(
  files: File[],
  onProgress?: (progress: AnalysisProgress) => void
): Promise<RawPhotoInput[]> {
  const imageFiles = files.filter(
    (f) =>
      f.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|heic|heif|avif)$/i.test(f.name)
  );
  const total = imageFiles.length;
  const results: RawPhotoInput[] = [];
  const concurrency = 4;
  let completed = 0;

  const queue = [...imageFiles];
  const worker = async () => {
    while (queue.length > 0) {
      const file = queue.shift();
      if (!file) break;
      try {
        const exif = await parsePhotoExif(file, file.name, file.lastModified);
        const decoded = await decodeImageForAnalysis(file);
        const mergedExif: ExifParsed = {
          ...exif,
          width: exif.width ?? decoded.width,
          height: exif.height ?? decoded.height,
        };
        const raw: RawPhotoInput = {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          lastModified: file.lastModified,
          exif: mergedExif,
          samplePixels: decoded.samplePixels,
          thumbDataUrl: decoded.thumbDataUrl,
          previewDataUrl: decoded.previewDataUrl,
        };
        results.push(raw);
        completed++;
        onProgress?.({
          phase: completed / Math.max(1, total) < 0.5 ? 'EXIF' : 'CHROMA',
          current: completed,
          total,
          previewThumb: decoded.thumbDataUrl,
        });
      } catch {
        // 忽略个别损坏或浏览器无法解码的文件
        completed++;
        onProgress?.({
          phase: 'EXIF',
          current: completed,
          total,
        });
      }
      // 主动让出微任务帧保证动画丝滑
      await new Promise((r) => setTimeout(r, 0));
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, total)) }, () =>
      worker()
    )
  );

  // 轻量校验
  if (results.length > 0) {
    analyzeSinglePhoto(results[0]);
  }
  onProgress?.({ phase: 'CURATE', current: total, total });
  return results;
}
