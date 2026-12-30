import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { listFolderImages, type ScannedFileItem } from './folderScanner';

const execFileAsync = promisify(execFile);

export interface UsbPhoneDevice {
  id: string;
  name: string;
  mode: 'adb' | 'mtp';
}

const activeTempDirs = new Set<string>();

async function findAdbBinary(): Promise<string | undefined> {
  const home = os.homedir();
  const candidates = [
    process.env.ADB_PATH,
    process.env.ANDROID_HOME
      ? path.join(process.env.ANDROID_HOME, 'platform-tools', 'adb.exe')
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
  try {
    const { stdout } = await execFileAsync('where.exe', ['adb'], {
      timeout: 3000,
      windowsHide: true,
    });
    const first = stdout.trim().split(/\r?\n/)[0]?.trim();
    if (first) {
      await fs.access(first);
      return first;
    }
  } catch {
    // skip
  }
  return undefined;
}

function getMtpExePath(): string {
  const packaged = path.join(process.resourcesPath ?? '', 'mtp', 'lumen-mtp.exe');
  const dev = path.resolve(__dirname, '../../../tools/win-mtp/dist/lumen-mtp.exe');
  try {
    if (require('node:fs').existsSync(packaged)) return packaged;
  } catch {
    // ignore
  }
  return dev;
}

/** 统一探测 USB 直连手机（ADB 极速优先 + Windows MTP 兜底） */
export async function listUsbDevices(): Promise<UsbPhoneDevice[]> {
  const adbBin = await findAdbBinary();
  if (adbBin) {
    try {
      const { stdout } = await execFileAsync(adbBin, ['devices', '-l'], {
        timeout: 6000,
        windowsHide: true,
      });
      const devices: UsbPhoneDevice[] = [];
      for (const line of stdout.split(/\r?\n/).slice(1)) {
        const trimmed = line.trim();
        if (!trimmed || !/\sdevice(\s|$)/.test(trimmed)) continue;
        const serial = trimmed.split(/\s+/)[0];
        const modelMatch = trimmed.match(/model:(\S+)/);
        let name = modelMatch?.[1]?.replace(/_/g, ' ') || serial;
        try {
          const { stdout: mkt } = await execFileAsync(
            adbBin,
            ['-s', serial, 'shell', 'getprop', 'ro.product.marketname'],
            { timeout: 3000, windowsHide: true }
          );
          if (mkt.trim()) name = mkt.trim();
        } catch {
          // ignore
        }
        devices.push({ id: serial, name, mode: 'adb' });
      }
      if (devices.length > 0) return devices;
    } catch {
      // fallthrough to MTP
    }
  }

  const mtpExe = getMtpExePath();
  try {
    await fs.access(mtpExe);
    const { stdout } = await execFileAsync(mtpExe, ['list'], {
      timeout: 8000,
      windowsHide: true,
    });
    const parsed = JSON.parse(stdout) as {
      ok: boolean;
      devices?: Array<{ id: string; friendlyName: string }>;
    };
    if (parsed.ok && parsed.devices?.length) {
      return parsed.devices.map((d) => ({
        id: d.id,
        name: d.friendlyName || 'USB Phone',
        mode: 'mtp',
      }));
    }
  } catch {
    // none found
  }

  return [];
}

/** 将 USB 手机照片按年份均衡分层拉取至系统临时目录，并返回本地文件列表 */
export async function pullUsbPhotos(options: {
  deviceId?: string;
  mode?: 'adb' | 'mtp';
  year?: number | 'auto' | 'all';
  max?: number;
}): Promise<{
  ok: boolean;
  deviceName?: string;
  mode?: 'adb' | 'mtp';
  files: ScannedFileItem[];
  error?: string;
}> {
  const devices = await listUsbDevices();
  const target =
    (options.deviceId ? devices.find((d) => d.id === options.deviceId) : undefined) ??
    devices[0];
  if (!target) {
    return {
      ok: false,
      files: [],
      error: '未检测到 USB 直连手机，请确认已解锁并选择「传输文件」或开启 USB 调试。',
    };
  }

  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lumenyear-desktop-usb-'));
  activeTempDirs.add(tmpRoot);
  const photosDir = path.join(tmpRoot, 'photos');
  await fs.mkdir(photosDir, { recursive: true });
  const maxCount = options.max ?? 180;
  const yearOpt = options.year ?? 'auto';

  try {
    if (target.mode === 'adb') {
      const adbBin = await findAdbBinary();
      if (!adbBin) throw new Error('未找到 ADB 工具');
      const dirs = [
        '/sdcard/DCIM/Camera',
        '/sdcard/DCIM/Creative',
        '/sdcard/DCIM/DJI Album',
        '/sdcard/Pictures/RearDisplay',
      ];
      interface Item { remote: string; name: string; dateMs: number; month: number; year: number }
      const list: Item[] = [];
      for (const dir of dirs) {
        try {
          const { stdout } = await execFileAsync(
            adbBin,
            [
              '-s',
              target.id,
              'shell',
              `if [ -d "${dir}" ]; then find "${dir}" -maxdepth 1 -type f -exec stat -c '%s|%Y|%n' {} + 2>/dev/null; fi`,
            ],
            { timeout: 20000, maxBuffer: 16 * 1024 * 1024, windowsHide: true }
          );
          for (const line of stdout.split(/\r?\n/)) {
            const p1 = line.indexOf('|');
            const p2 = line.indexOf('|', p1 + 1);
            if (p1 < 0 || p2 < 0) continue;
            const size = parseInt(line.slice(0, p1), 10) || 0;
            const mtime = parseInt(line.slice(p1 + 1, p2), 10) || 0;
            const remote = line.slice(p2 + 1).trim();
            const name = path.posix.basename(remote);
            if (!/\.(jpe?g|png|webp)$/i.test(name) || name.startsWith('.') || size < 20480)
              continue;
            const m = name.match(/(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/);
            const dt = m
              ? new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0)
              : new Date(mtime * 1000);
            list.push({
              remote,
              name,
              dateMs: dt.getTime(),
              year: dt.getFullYear(),
              month: dt.getMonth() + 1,
            });
          }
        } catch {
          // ignore missing dir
        }
      }

      let chosenYear: number | 'all' = 'all';
      if (typeof yearOpt === 'number') {
        chosenYear = yearOpt;
      } else if (yearOpt === 'auto' && list.length > 0) {
        const yMap = new Map<number, number>();
        for (const it of list) yMap.set(it.year, (yMap.get(it.year) ?? 0) + 1);
        chosenYear = Array.from(yMap.entries()).sort((a, b) => b[1] - a[1])[0][0];
      }

      const scoped =
        chosenYear === 'all' ? list : list.filter((it) => it.year === chosenYear);
      // 按月份均匀抽样
      const selected: Item[] = [];
      if (scoped.length <= maxCount) {
        selected.push(...scoped);
      } else {
        const byM = new Map<number, Item[]>();
        for (const it of scoped) {
          const arr = byM.get(it.month) ?? [];
          arr.push(it);
          byM.set(it.month, arr);
        }
        const quota = Math.max(2, Math.floor(maxCount / Math.max(1, byM.size)));
        for (const arr of byM.values()) {
          arr.sort((a, b) => a.dateMs - b.dateMs);
          const take = Math.min(arr.length, quota);
          const step = arr.length / take;
          for (let i = 0; i < take; i++) {
            selected.push(arr[Math.min(arr.length - 1, Math.floor(i * step))]);
          }
        }
      }

      let seq = 0;
      const queue = [...selected];
      const worker = async () => {
        while (queue.length > 0) {
          const it = queue.shift();
          if (!it) break;
          const dest = path.join(photosDir, `${String(seq++).padStart(4, '0')}_${it.name}`);
          try {
            await execFileAsync(adbBin, ['-s', target.id, 'pull', it.remote, dest], {
              timeout: 25000,
              windowsHide: true,
            });
          } catch {
            // skip single failure
          }
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      const files = await listFolderImages(photosDir, maxCount + 20);
      return { ok: true, deviceName: target.name, mode: 'adb', files };
    }

    // MTP 兜底
    const mtpExe = getMtpExePath();
    const { stdout } = await execFileAsync(
      mtpExe,
      ['pull', '--device', target.id, '--year', String(yearOpt), '--out', tmpRoot, '--max', String(maxCount)],
      { timeout: 240000, windowsHide: true }
    );
    const parsed = JSON.parse(stdout) as { ok: boolean; photosDir?: string; error?: string };
    if (!parsed.ok || !parsed.photosDir) {
      throw new Error(parsed.error || 'MTP 读取失败');
    }
    const files = await listFolderImages(parsed.photosDir, maxCount + 20);
    return { ok: true, deviceName: target.name, mode: 'mtp', files };
  } catch (err) {
    return {
      ok: false,
      files: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function cleanupUsbTempDirs(): Promise<void> {
  for (const dir of Array.from(activeTempDirs)) {
    activeTempDirs.delete(dir);
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
