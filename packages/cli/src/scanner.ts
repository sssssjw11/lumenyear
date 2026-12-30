import fs from 'node:fs/promises';
import path from 'node:path';
import { Jimp } from 'jimp';
import exifr from 'exifr';
import {
  parsePhotoExif,
  type RawPhotoInput,
} from '@lumenyear/core';

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|bmp|gif|tiff?)$/i;

/** 递归收集目录内所有受支持的图像文件路径 */
export async function collectImagePaths(
  rootDir: string,
  maxCount = 500
): Promise<string[]> {
  const results: string[] = [];

  const walk = async (dir: string, depth: number) => {
    if (depth > 5 || results.length >= maxCount) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (results.length >= maxCount) break;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name.startsWith('.') || ent.name === 'node_modules') continue;
        await walk(full, depth + 1);
      } else if (ent.isFile() && IMAGE_EXT_RE.test(ent.name)) {
        results.push(full);
      }
    }
  };

  await walk(rootDir, 0);
  return results.sort();
}

/**
 * 纯 JS Node 图像解码与特征采样（零 native sharp/canvas 依赖）
 * - 使用 exifr 读取拍摄时间 / GPS / 相机参数
 * - 使用 jimp 生成 140px RGBA 像素流 + 缩略图/预览图 JPEG DataURL
 */
export async function scanDirectoryToPhotoInputs(
  dir: string,
  options: { maxCount?: number; onProgress?: (cur: number, total: number, file: string) => void } = {}
): Promise<RawPhotoInput[]> {
  const paths = await collectImagePaths(dir, options.maxCount ?? 500);
  const inputs: RawPhotoInput[] = [];

  for (let i = 0; i < paths.length; i++) {
    const filePath = paths[i];
    const filename = path.basename(filePath);
    try {
      const [buf, stat] = await Promise.all([
        fs.readFile(filePath),
        fs.stat(filePath),
      ]);
      const exif = await parsePhotoExif(buf, filename, stat.mtimeMs);
      let img;
      try {
        img = await Jimp.read(buf);
      } catch {
        // 对 HEIC/HEIF 等 Jimp 不直接支持的格式，尝试提取内嵌 JPEG 缩略图
        const thumbBytes = await exifr.thumbnail(buf).catch(() => undefined);
        if (!thumbBytes) {
          throw new Error('unsupported image format');
        }
        img = await Jimp.read(Buffer.from(thumbBytes));
      }
      const origW = img.width;
      const origH = img.height;

      // 采样图（140px）
      const sample = img.clone().scaleToFit({ w: 140, h: 140 });
      const samplePixels = {
        data: new Uint8ClampedArray(sample.bitmap.data),
        width: sample.bitmap.width,
        height: sample.bitmap.height,
      };

      // 缩略图（240px）
      const thumbImg = img.clone().scaleToFit({ w: 240, h: 240 });
      const thumbBuf = await thumbImg.getBuffer('image/jpeg', { quality: 72 });
      const thumbDataUrl = `data:image/jpeg;base64,${thumbBuf.toString('base64')}`;

      // 预览图（760px）
      const previewImg = img.clone().scaleToFit({ w: 760, h: 760 });
      const previewBuf = await previewImg.getBuffer('image/jpeg', { quality: 82 });
      const previewDataUrl = `data:image/jpeg;base64,${previewBuf.toString('base64')}`;

      inputs.push({
        id: `cli-${i + 1}`,
        filename,
        sizeBytes: stat.size,
        lastModified: stat.mtimeMs,
        exif: {
          ...exif,
          width: exif.width ?? origW,
          height: exif.height ?? origH,
        },
        samplePixels,
        thumbDataUrl,
        previewDataUrl,
      });
    } catch {
      // 跳过损坏或不支持的图片
    }
    options.onProgress?.(i + 1, paths.length, filename);
  }

  return inputs;
}
