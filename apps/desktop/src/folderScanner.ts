import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export interface ScannedFileItem {
  name: string;
  path: string;
  size: number;
  lastModified: number;
}

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|heic|heif|avif)$/i;

/** 探测 Windows 常见相册 / 手机同步目录 */
export async function detectQuickFolders(): Promise<
  Array<{ label: string; path: string }>
> {
  const home = os.homedir();
  const candidates = [
    { label: '图片 / Pictures', path: path.join(home, 'Pictures') },
    { label: '相机胶卷 / Camera Roll', path: path.join(home, 'Pictures', 'Camera Roll') },
    { label: '下载 / Downloads', path: path.join(home, 'Downloads') },
    { label: '桌面 / Desktop', path: path.join(home, 'Desktop') },
  ];
  const existing: Array<{ label: string; path: string }> = [];
  for (const c of candidates) {
    try {
      const stat = await fs.stat(c.path);
      if (stat.isDirectory()) existing.push(c);
    } catch {
      // 忽略不存在目录
    }
  }
  return existing;
}

/** 递归扫描本地文件夹中的所有支持图片（默认上限 1500 张防卡顿） */
export async function listFolderImages(
  folderPath: string,
  maxCount = 1500
): Promise<ScannedFileItem[]> {
  const results: ScannedFileItem[] = [];

  const walk = async (dir: string, depth: number) => {
    if (depth > 4 || results.length >= maxCount) return;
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
        try {
          const st = await fs.stat(full);
          if (st.size > 4096) {
            results.push({
              name: ent.name,
              path: full,
              size: st.size,
              lastModified: st.mtimeMs,
            });
          }
        } catch {
          // skip unreadable
        }
      }
    }
  };

  await walk(folderPath, 0);
  return results.sort((a, b) => b.lastModified - a.lastModified);
}
