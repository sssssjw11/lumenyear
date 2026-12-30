#!/usr/bin/env node
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  applyAiEnrichment,
  buildDemoReport,
  buildYearReport,
  enrichReportWithAi,
  exportReportToJson,
  exportReportToMarkdown,
  type AiProviderKind,
  type TemplateId,
  type YearReport,
} from '@lumenyear/core';
import {
  generateStandaloneHtml,
  TEMPLATE_LIST,
} from '@lumenyear/templates';
import {
  findAdbBinary,
  listAdbDevices,
  pullAdbPhotos,
  type UsbManifest,
} from './adbScanner.js';
import { scanDirectoryToPhotoInputs } from './scanner.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function isValidTemplate(v?: string): v is TemplateId {
  return (
    v === 'lumen26' ||
    v === 'cinema' ||
    v === 'wrapped' ||
    v === 'polaroid' ||
    v === 'exiflab'
  );
}

function printHelp() {
  console.log(`
LumenYear（光年纪）CLI — 本地优先相册年终总结工具

用法:
  lumenyear usb [options]            数据线直连手机自动读取相册（ADB 极速优先 + MTP 兜底）
  lumenyear scan <dir> [options]     扫描本地相册目录并导出三合一产物
  lumenyear demo [options]           使用内置 2026 示例相册生成演示报告
  lumenyear templates                列出所有内置视觉模板

选项:
  --year <2026|all|auto>             筛选年份（默认 auto）
  --template <id>                    模板: cinema | wrapped | polaroid | exiflab（默认 cinema）
  --all-flagships                    同时导出 wrapped 与 cinema 两套旗舰离线 HTML
  --out <dir>                        输出目录（默认 ./lumenyear-out）
  --title <text>                     自定义主标题
  --max <n>                          最大分析/拉取张数（默认 scan=500 / usb=240）
  --include-weixin                   usb 模式下同时扫描微信图片目录
  --keep-cache                       usb 模式下保留临时拉取缓存
  --ai-provider <ollama|openai|gemini>
  --ai-base-url <url>
  --ai-model <model>
  --ai-key <key>
`);
}

async function writeBundle(
  report: YearReport,
  outDir: string,
  templateId: TemplateId,
  options: { allFlagships?: boolean; usbManifest?: UsbManifest } = {}
) {
  await fs.mkdir(outDir, { recursive: true });
  const base = `LumenYear-${report.yearLabel.replace(/\s+/g, '-')}-${templateId}`;

  const htmlTargets: TemplateId[] = options.allFlagships
    ? Array.from(new Set<TemplateId>([templateId, 'lumen26', 'wrapped', 'cinema']))
    : [templateId];

  const htmlPaths: string[] = [];
  for (const tpl of htmlTargets) {
    const html = generateStandaloneHtml({ ...report, templateId: tpl }, tpl);
    const hp = path.join(
      outDir,
      `LumenYear-${report.yearLabel.replace(/\s+/g, '-')}-${tpl}.html`
    );
    await fs.writeFile(hp, html, 'utf-8');
    htmlPaths.push(hp);
  }

  const json = exportReportToJson(report, { stripImages: true, pretty: true });
  let md = exportReportToMarkdown(report);
  if (options.usbManifest) {
    const m = options.usbManifest;
    const monthSummary = Object.entries(m.monthlyCounts)
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([mo, cnt]) => `${mo}月:${cnt}`)
      .join(' · ');
    md += `\n\n## Device Archive Stats\n\n- **设备**：${m.device}（通道: \`${m.engine.toUpperCase()}\`）\n- **手机全量照片**：${m.totalDevicePhotos} 张（${m.year} 年共 ${m.totalYearPhotos} 张，本次分层精选分析 ${m.pulledCount} 张）\n- **已过滤噪声**：截屏 ${m.screenshotCount} 张${m.rawCount > 0 ? `，独立 RAW 原片 ${m.rawCount} 张` : ''}\n- **${m.year} 年原始月度分布**：${monthSummary || '--'}\n`;
  }

  const jsonPath = path.join(outDir, `${base}-report.json`);
  const mdPath = path.join(outDir, `${base}-summary.md`);

  await Promise.all([
    fs.writeFile(jsonPath, json, 'utf-8'),
    fs.writeFile(mdPath, md, 'utf-8'),
  ]);

  console.log(`\n✓ 已生成年终总结（模板: ${htmlTargets.join(' + ')}）`);
  for (const hp of htmlPaths) {
    console.log(`  - HTML 离线交互年鉴 : ${hp}`);
  }
  console.log(`  - JSON 结构化归档   : ${jsonPath}`);
  console.log(`  - Markdown 年报摘要 : ${mdPath}`);
  console.log(
    `  - 分析样本 ${report.totalPhotos} | 有效 ${report.cleanPhotos} | 代表佳作 ${report.monthlyHighlights.length} 月 | 峰值 ${report.rhythm.peakHourLabel} | 人格 ${report.archetype.zhTitle} (${report.archetype.enTitle})\n`
  );
}

async function runUsbFlow(args: string[], templateId: TemplateId, outDir: string, titleOverride?: string) {
  const maxCount = Number(getArg(args, '--max') ?? 240) || 240;
  const yearArg = getArg(args, '--year') ?? 'auto';
  const yearOpt: number | 'all' | 'auto' =
    yearArg === 'all' || yearArg === 'auto'
      ? yearArg
      : /^\d{4}$/.test(yearArg)
        ? Number(yearArg)
        : 'auto';
  const includeWeixin = hasFlag(args, '--include-weixin');
  const keepCache = hasFlag(args, '--keep-cache');
  const allFlagships = hasFlag(args, '--all-flagships');

  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'lumenyear-usb-'));
  try {
    let photosDir = '';
    let manifest: UsbManifest | undefined;

    // 1. 优先尝试 ADB 极速直连通道（1 秒完成全相册扫描）
    const adbBin = await findAdbBinary();
    const adbDevices = adbBin ? await listAdbDevices(adbBin) : [];
    if (adbBin && adbDevices.length > 0) {
      const dev = adbDevices[0];
      console.log(`→ 检测到 USB 调试手机: ${dev.name} (${dev.id})，启用 ADB 极速通道`);
      const res = await pullAdbPhotos({
        adbPath: adbBin,
        device: dev,
        year: yearOpt,
        outDir: tmpRoot,
        maxCount,
        includeWeixin,
        onProgress: (msg) => console.log(`  ${msg}`),
      });
      photosDir = res.photosDir;
      manifest = res.manifest;
    } else {
      // 2. 回退 Windows MTP 桥接器（支持 iPhone 与未开调试 Android）
      const mtpExe = path.resolve(__dirname, '../../../tools/win-mtp/dist/lumen-mtp.exe');
      try {
        await fs.access(mtpExe);
      } catch {
        console.error('错误：未检测到已授权的 ADB 手机，且未找到 MTP 桥接器 tools/win-mtp/dist/lumen-mtp.exe。');
        process.exit(1);
      }
      console.log('→ 未检测到 ADB 授权设备，切换 Windows MTP 通道...');
      const { stdout } = await execFileAsync(
        mtpExe,
        [
          'pull',
          '--year',
          String(yearOpt),
          '--out',
          tmpRoot,
          '--max',
          String(maxCount),
          '--include-weixin',
          String(includeWeixin),
        ],
        { timeout: 300000, windowsHide: true }
      );
      const parsed = JSON.parse(stdout) as {
        ok: boolean;
        error?: string;
        photosDir?: string;
        manifestPath?: string;
      };
      if (!parsed.ok || !parsed.photosDir) {
        throw new Error(parsed.error || 'MTP 读取失败');
      }
      photosDir = parsed.photosDir;
      if (parsed.manifestPath) {
        const rawMan = JSON.parse(await fs.readFile(parsed.manifestPath, 'utf-8'));
        manifest = {
          engine: 'mtp',
          device: rawMan.device,
          deviceId: '',
          year: rawMan.year,
          totalDevicePhotos: rawMan.totalDevicePhotos ?? 0,
          totalYearPhotos: rawMan.totalYearPhotos ?? 0,
          pulledCount: rawMan.pulledCount ?? 0,
          failedCount: rawMan.failedCount ?? 0,
          screenshotCount: rawMan.screenshotCount ?? 0,
          rawCount: 0,
          monthlyCounts: rawMan.monthlyCounts ?? {},
          folders: rawMan.folders ?? {},
        };
      }
    }

    console.log(`→ 正在离线分析已提取的照片 (EXIF / 离线地理 / 色彩聚类 / 美学打分)...`);
    const inputs = await scanDirectoryToPhotoInputs(photosDir, {
      maxCount: maxCount + 20,
      onProgress: (cur, total, file) => {
        if (cur === total || cur % 15 === 0 || cur === 1) {
          process.stdout.write(`\r  [${cur}/${total}] ${file.slice(0, 38).padEnd(38)}`);
        }
      },
    });
    process.stdout.write('\n');

    if (inputs.length === 0) {
      console.error('错误：未能从手机读取到可分析的照片。');
      process.exit(1);
    }

    let report = buildYearReport(inputs, {
      year: yearOpt,
      templateId,
      titleOverride: titleOverride ?? (manifest ? `${manifest.device} · ${manifest.year}` : undefined),
    });

    // 若手机端实际统计了截屏数，合并真实截屏总数供年报展示
    if (manifest && manifest.screenshotCount > report.moments.screenshotCount) {
      report = {
        ...report,
        moments: {
          ...report.moments,
          screenshotCount: manifest.screenshotCount,
        },
      };
    }

    const aiProvider = getArg(args, '--ai-provider') as AiProviderKind | undefined;
    if (aiProvider) {
      try {
        console.log(`→ 正在调用可选 AI 题词润色 (${aiProvider})...`);
        const aiRes = await enrichReportWithAi(report, {
          enabled: true,
          provider: aiProvider,
          baseUrl: getArg(args, '--ai-base-url') ?? '',
          apiKey: getArg(args, '--ai-key') ?? process.env.LUMENYEAR_AI_KEY ?? '',
          model: getArg(args, '--ai-model') ?? '',
        });
        report = applyAiEnrichment(report, aiRes);
      } catch (err) {
        console.warn(`! AI 润色已跳过: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await writeBundle(report, outDir, templateId, {
      allFlagships,
      usbManifest: manifest,
    });
  } finally {
    if (!keepCache) {
      await fs.rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
    } else {
      console.log(`  (已保留临时缓存: ${tmpRoot})`);
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (!cmd || cmd === '-h' || cmd === '--help') {
    printHelp();
    return;
  }

  if (cmd === 'templates') {
    console.log('\nLumenYear 内置模板：\n');
    for (const t of TEMPLATE_LIST) {
      console.log(
        `  ${t.id.padEnd(10)} ${t.zhName} / ${t.enName} [${t.badge}] — ${t.tagline}`
      );
    }
    console.log('');
    return;
  }

  const tplArg = getArg(args, '--template');
  const templateId: TemplateId = isValidTemplate(tplArg) ? tplArg : 'cinema';
  const outDir = path.resolve(getArg(args, '--out') ?? './lumenyear-out');
  const titleOverride = getArg(args, '--title');

  if (cmd === 'demo') {
    const yearArg = getArg(args, '--year');
    const year = yearArg && /^\d{4}$/.test(yearArg) ? Number(yearArg) : 2026;
    let report = buildDemoReport(templateId, year);
    if (titleOverride) report = { ...report, titleOverride };
    await writeBundle(report, outDir, templateId, {
      allFlagships: hasFlag(args, '--all-flagships'),
    });
    return;
  }

  if (cmd === 'usb') {
    await runUsbFlow(args, templateId, outDir, titleOverride);
    return;
  }

  if (cmd === 'scan') {
    const targetDir = args[1];
    if (!targetDir || targetDir.startsWith('-')) {
      console.error('错误：请提供要扫描的相册目录路径，例如 lumenyear scan ./photos');
      process.exit(1);
    }
    const absDir = path.resolve(targetDir);
    const maxCount = Number(getArg(args, '--max') ?? 500) || 500;
    const yearArg = getArg(args, '--year') ?? 'auto';
    const yearOpt: number | 'all' | 'auto' =
      yearArg === 'all' || yearArg === 'auto'
        ? yearArg
        : /^\d{4}$/.test(yearArg)
          ? Number(yearArg)
          : 'auto';

    console.log(`→ 正在离线扫描: ${absDir} (上限 ${maxCount} 张)`);
    const inputs = await scanDirectoryToPhotoInputs(absDir, {
      maxCount,
      onProgress: (cur, total, file) => {
        if (cur === total || cur % 10 === 0 || cur === 1) {
          process.stdout.write(`\r  [${cur}/${total}] ${file.slice(0, 36).padEnd(36)}`);
        }
      },
    });
    process.stdout.write('\n');

    if (inputs.length === 0) {
      console.error('错误：目录中未找到可读取的图片文件。');
      process.exit(1);
    }

    let report = buildYearReport(inputs, {
      year: yearOpt,
      templateId,
      titleOverride,
    });

    const aiProvider = getArg(args, '--ai-provider') as AiProviderKind | undefined;
    if (aiProvider) {
      try {
        console.log(`→ 正在调用可选 AI 题词润色 (${aiProvider})...`);
        const aiRes = await enrichReportWithAi(report, {
          enabled: true,
          provider: aiProvider,
          baseUrl: getArg(args, '--ai-base-url') ?? '',
          apiKey: getArg(args, '--ai-key') ?? process.env.LUMENYEAR_AI_KEY ?? '',
          model: getArg(args, '--ai-model') ?? '',
        });
        report = applyAiEnrichment(report, aiRes);
      } catch (err) {
        console.warn(`! AI 润色已跳过（不影响本地报告）: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    await writeBundle(report, outDir, templateId, {
      allFlagships: hasFlag(args, '--all-flagships'),
    });
    return;
  }

  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
