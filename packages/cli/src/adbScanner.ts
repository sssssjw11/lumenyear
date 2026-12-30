import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { parseDateFromFilename } from '@lumenyear/core';

const execFileAsync = promisify(execFile);

export interface UsbDeviceInfo {
  id: string;
  name: string;
  mode: 'adb' | 'mtp';
  manufacturer?: string;
}

export interface UsbManifest {
  engine: 'adb' | 'mtp';
  device: string;
  deviceId: string;
  year: string;
  totalDevicePhotos: number;
  totalYearPhotos: number;
  pulledCount: number;
  failedCount: number;
  screenshotCount: number;
  rawCount: number;
  monthlyCounts: Record<string, number>;
  folders: Record<string, number>;
}

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|heic|heif|avif)$/i;
const RAW_EXT_RE = /\.(rw2|dng|arw|cr2|cr3|nef|raf)$/i;

/** 自动发现本机可用的 adb.exe */
export async function findAdbBinary(): Promise<string | undefined> {
  const home = os.homedir();
  const candidates = [
    process.env.ADB_PATH,
    process.env.ANDROID_HOME
      ? path.join(process.env.ANDROID_HOME, 'platform-tools', 'adb.exe')
      : undefined,
    process.env.ANDROID_SDK_ROOT
      ? path.join(process.env.ANDROID_SDK_ROOT, 'platform-tools', 'adb.exe')
      : undefined,
    path.join(home, '.codex', 'toolchains', 'android-sdk', 'platform-tools', 'adb.exe'),
    path.join(home, 'AppData', 'Local', 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
    'C:\\Program Files\\ASUS\\GlideX\\adb.exe',
  ].filter((v): v is string => Boolean(v));

  for (const p of candidates) {
    try {
      await fs.access(p);
      return p;
    } catch {
      // continue
    }
  }

  // 检查系统 PATH
  try {
    const { stdout } = await execFileAsync('where.exe', ['adb'], {
      timeout: 4000,
    });
    const first = stdout.trim().split(/\r?\n/)[0]?.trim();
    if (first) {
      await fs.access(first);
      return first;
    }
  } catch {
    // not in PATH
  }
  return undefined;
}

/** 列出已授权连接的 ADB Android 手机 */
export async function listAdbDevices(adbPath?: string): Promise<UsbDeviceInfo[]> {
  const bin = adbPath ?? (await findAdbBinary());
  if (!bin) return [];
  try {
    const { stdout } = await execFileAsync(bin, ['devices', '-l'], {
      timeout: 8000,
      windowsHide: true,
    });
    const lines = stdout.split(/\r?\n/).slice(1);
    const devices: UsbDeviceInfo[] = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !/\sdevice(\s|$)/.test(trimmed)) continue;
      const serial = trimmed.split(/\s+/)[0];
      const modelMatch = trimmed.match(/model:(\S+)/);
      const prodMatch = trimmed.match(/product:(\S+)/);
      let friendly = modelMatch?.[1]?.replace(/_/g, ' ') || prodMatch?.[1] || serial;
      // 尝试获取手机市场名（如 Xiaomi 17 Pro）
      try {
        const { stdout: mkt } = await execFileAsync(
          bin,
          ['-s', serial, 'shell', 'getprop', 'ro.product.marketname'],
          { timeout: 4000, windowsHide: true }
        );
        const market = mkt.trim();
        if (market) friendly = market;
      } catch {
        // fallback to model
      }
      devices.push({
        id: serial,
        name: friendly,
        mode: 'adb',
      });
    }
    return devices;
  } catch {
    return [];
  }
}

interface RemotePhotoItem {
  remotePath: string;
  folder: string;
  filename: string;
  size: number;
  mtimeSec: number;
  date: Date;
  year: number;
  month: number;
  priority: number;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
}

/**
 * 通过 ADB 极速枚举并按 12 个月均衡分层拉取手机照片到本地临时目录
 */
export async function pullAdbPhotos(options: {
  adbPath: string;
  device: UsbDeviceInfo;
  year: number | 'auto' | 'all';
  outDir: string;
  maxCount?: number;
  includeWeixin?: boolean;
  onProgress?: (msg: string) => void;
}): Promise<{ photosDir: string; manifest: UsbManifest }> {
  const {
    adbPath,
    device,
    year,
    outDir,
    maxCount = 240,
    includeWeixin = false,
    onProgress,
  } = options;
  const photosDir = path.join(outDir, 'photos');
  await fs.mkdir(photosDir, { recursive: true });

  const scanDirs: Array<{ path: string; label: string; priority: number }> = [
    { path: '/sdcard/DCIM/Camera', label: 'DCIM/Camera', priority: 10 },
    { path: '/sdcard/DCIM/Creative', label: 'DCIM/Creative', priority: 10 },
    { path: '/sdcard/DCIM/DJI Album', label: 'DCIM/DJI Album', priority: 9 },
    { path: '/sdcard/DCIM/Muse', label: 'DCIM/Muse', priority: 8 },
    { path: '/sdcard/DCIM/LUMIXLab', label: 'DCIM/LUMIXLab', priority: 9 },
    { path: '/sdcard/Pictures/RearDisplay', label: 'Pictures/RearDisplay', priority: 5 },
    { path: '/sdcard/Pictures/抖音图片', label: 'Pictures/抖音图片', priority: 4 },
  ];
  if (includeWeixin) {
    scanDirs.push({ path: '/sdcard/Pictures/WeiXin', label: 'Pictures/WeiXin', priority: 2 });
  }

  onProgress?.(`正在极速扫描 ${device.name} 相册目录...`);

  // 一次性统计截屏数量（仅计数不拉取）
  let screenshotCount = 0;
  try {
    const { stdout: scrOut } = await execFileAsync(
      adbPath,
      ['-s', device.id, 'shell', 'find /sdcard/DCIM/Screenshots -maxdepth 1 -type f 2>/dev/null | wc -l'],
      { timeout: 10000, windowsHide: true }
    );
    screenshotCount = parseInt(scrOut.trim(), 10) || 0;
  } catch {
    screenshotCount = 0;
  }

  const allPhotos: RemotePhotoItem[] = [];
  let rawCount = 0;

  for (const dir of scanDirs) {
    try {
      const cmd = `if [ -d "${dir.path}" ]; then find "${dir.path}" -maxdepth 1 -type f -exec stat -c '%s|%Y|%n' {} + 2>/dev/null; fi`;
      const { stdout } = await execFileAsync(
        adbPath,
        ['-s', device.id, 'shell', cmd],
        {
          timeout: 25000,
          maxBuffer: 16 * 1024 * 1024,
          windowsHide: true,
        }
      );
      const lines = stdout.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const firstPipe = trimmed.indexOf('|');
        const secondPipe = trimmed.indexOf('|', firstPipe + 1);
        if (firstPipe < 0 || secondPipe < 0) continue;
        const size = parseInt(trimmed.slice(0, firstPipe), 10) || 0;
        const mtimeSec = parseInt(trimmed.slice(firstPipe + 1, secondPipe), 10) || 0;
        const remotePath = trimmed.slice(secondPipe + 1).trim();
        const filename = path.posix.basename(remotePath);
        if (!filename || filename.startsWith('.')) continue;

        if (RAW_EXT_RE.test(filename)) {
          rawCount++;
          continue;
        }
        if (!IMAGE_EXT_RE.test(filename)) continue;
        // 跳过极小图标/缓存
        if (size > 0 && size < 20480) continue;

        const nameDate = parseDateFromFilename(filename);
        const dt = nameDate ?? (mtimeSec > 0 ? new Date(mtimeSec * 1000) : new Date());
        allPhotos.push({
          remotePath,
          folder: dir.label,
          filename,
          size,
          mtimeSec,
          date: dt,
          year: dt.getFullYear(),
          month: dt.getMonth() + 1,
          priority: dir.priority,
        });
      }
    } catch {
      // 目录不存在或无权限则跳过
    }
  }

  // 决定目标年份
  let targetYear: number | 'all' = new Date().getFullYear();
  if (year === 'all') {
    targetYear = 'all';
  } else if (typeof year === 'number') {
    targetYear = year;
  } else if (allPhotos.length > 0) {
    const counts = new Map<number, number>();
    for (const p of allPhotos) {
      if (p.year >= 2000 && p.year <= 2100) {
        counts.set(p.year, (counts.get(p.year) ?? 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries()).sort((a, b) =>
      b[1] !== a[1] ? b[1] - a[1] : b[0] - a[0]
    );
    if (sorted[0]) targetYear = sorted[0][0];
  }

  const scoped =
    targetYear === 'all'
      ? allPhotos
      : allPhotos.filter((p) => p.year === targetYear);

  // 按月份均衡分层抽样（确保全年每个有照片的月份均被覆盖）
  let selected: RemotePhotoItem[];
  if (scoped.length <= maxCount) {
    selected = [...scoped];
  } else {
    selected = [];
    const byMonth = new Map<number, RemotePhotoItem[]>();
    for (const p of scoped) {
      const list = byMonth.get(p.month) ?? [];
      list.push(p);
      byMonth.set(p.month, list);
    }
    const months = Array.from(byMonth.keys()).sort((a, b) => a - b);
    const baseQuota = Math.max(2, Math.floor(maxCount / Math.max(1, months.length)));
    const leftover: RemotePhotoItem[] = [];

    for (const m of months) {
      const sorted = byMonth
        .get(m)!
        .sort((a, b) =>
          b.priority !== a.priority
            ? b.priority - a.priority
            : a.date.getTime() - b.date.getTime()
        );
      const take = Math.min(sorted.length, baseQuota);
      const step = sorted.length > take ? sorted.length / take : 1;
      const picked = new Set<number>();
      for (let i = 0; i < take; i++) {
        const idx = Math.min(sorted.length - 1, Math.floor(i * step));
        if (!picked.has(idx)) {
          picked.add(idx);
          selected.push(sorted[idx]);
        }
      }
      sorted.forEach((item, idx) => {
        if (!picked.has(idx)) leftover.push(item);
      });
    }

    if (selected.length < maxCount && leftover.length > 0) {
      // 剩余名额优先补足高优先级且分散在时间轴上的照片
      leftover.sort((a, b) =>
        b.priority !== a.priority
          ? b.priority - a.priority
          : a.date.getTime() - b.date.getTime()
      );
      const need = maxCount - selected.length;
      const step = leftover.length / need;
      for (let i = 0; i < need && i * step < leftover.length; i++) {
        selected.push(leftover[Math.min(leftover.length - 1, Math.floor(i * step))]);
      }
    }
  }

  onProgress?.(
    `发现 ${targetYear === 'all' ? '全部年份' : `${targetYear} 年`} ${scoped.length} 张照片（另有 RAW ${rawCount} 张、截屏 ${screenshotCount} 张），开始拉取 ${selected.length} 张分层精选...`
  );

  // 4 路并发 adb pull
  let pulled = 0;
  let failed = 0;
  const queue = [...selected];
  let seq = 0;

  const worker = async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      if (!item) break;
      const mySeq = seq++;
      const safeName = sanitizeFileName(item.filename);
      const localPath = path.join(photosDir, `${String(mySeq).padStart(4, '0')}_${safeName}`);
      try {
        await execFileAsync(
          adbPath,
          ['-s', device.id, 'pull', item.remotePath, localPath],
          { timeout: 30000, windowsHide: true }
        );
        try {
          await fs.utimes(localPath, item.date, item.date);
        } catch {
          // ignore
        }
        pulled++;
      } catch {
        failed++;
      }
      if ((pulled + failed) % 20 === 0 || pulled + failed === selected.length) {
        onProgress?.(`已拉取 ${pulled}/${selected.length}`);
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(4, Math.max(1, selected.length)) }, () => worker())
  );

  const monthlyCounts: Record<string, number> = {};
  const folders: Record<string, number> = {};
  for (const p of scoped) {
    const mk = String(p.month);
    monthlyCounts[mk] = (monthlyCounts[mk] ?? 0) + 1;
    folders[p.folder] = (folders[p.folder] ?? 0) + 1;
  }

  const manifest: UsbManifest = {
    engine: 'adb',
    device: device.name,
    deviceId: device.id,
    year: targetYear === 'all' ? 'ALL' : String(targetYear),
    totalDevicePhotos: allPhotos.length,
    totalYearPhotos: scoped.length,
    pulledCount: pulled,
    failedCount: failed,
    screenshotCount,
    rawCount,
    monthlyCounts,
    folders,
  };

  await fs.writeFile(
    path.join(outDir, 'usb-manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf-8'
  );

  return { photosDir, manifest };
}
