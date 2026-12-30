import type { YearReport } from './types.js';

/** 导出干净结构化 JSON（默认省略冗余重复大字段时可选 stripImages） */
export function exportReportToJson(
  report: YearReport,
  options: { stripImages?: boolean; pretty?: boolean } = {}
): string {
  const { stripImages = false, pretty = true } = options;
  if (!stripImages) {
    return JSON.stringify(report, null, pretty ? 2 : 0);
  }
  const slim = {
    ...report,
    monthlyHighlights: report.monthlyHighlights.map((h) => ({
      ...h,
      hero: { ...h.hero, thumbDataUrl: '', previewDataUrl: '' },
      candidates: h.candidates.map((c) => ({
        ...c,
        thumbDataUrl: '',
        previewDataUrl: '',
      })),
    })),
    chroma: {
      ...report.chroma,
      palette: report.chroma.palette.map((s) => ({
        ...s,
        samples: s.samples.map((x) => ({ ...x, thumbDataUrl: '' })),
      })),
    },
    atlas: {
      ...report.atlas,
      cities: report.atlas.cities.map((c) => ({ ...c, coverThumb: '' })),
    },
    photoIndex: {},
  };
  return JSON.stringify(slim, null, pretty ? 2 : 0);
}

/** 导出克制高雅的 Markdown 年终归档（方便配合 Agent Skill 复用） */
export function exportReportToMarkdown(report: YearReport): string {
  const title = report.titleOverride || `LumenYear ${report.yearLabel}`;
  const cities = report.atlas.cities.map((c) => c.name).join(' · ');
  const lines: string[] = [
    `# ${title} · 光年纪`,
    '',
    `> ${report.archetype.aiPoem || report.archetype.oneLine}`,
    '',
    '## 01 / Overview',
    '',
    `| 指标 | 数值 |`,
    `| --- | --- |`,
    `| 总快门数 | **${report.totalPhotos}** |`,
    `| 有效摄影帧 | ${report.cleanPhotos}（已过滤 ${report.moments.screenshotCount} 张截屏） |`,
    `| 活跃天数 | ${report.activeDays} 天 / ${report.activeMonths} 个月 |`,
    `| 时间跨度 | ${report.dateSpan.display} |`,
    `| 峰值时刻 | ${report.rhythm.peakHourLabel} |`,
    `| 年度色温 | ${report.chroma.moodZh} (${report.chroma.moodEn}) |`,
    `| 年度人格 | **${report.archetype.zhTitle}** · ${report.archetype.enTitle} |`,
    report.atlas.hasGps
      ? `| 足迹里程 | ${report.atlas.cities.length} 城 · ${report.atlas.totalDistanceKm.toLocaleString()} km |`
      : `| 主力焦段 | ${report.moments.topFocalLength?.label ?? '--'} |`,
    '',
    '## 02 / Annual Palette',
    '',
    report.chroma.palette
      .map(
        (s) =>
          `- \`${s.hex}\` **${s.zhLabel}** · ${s.label} (${Math.round(s.ratio * 100)}%)`
      )
      .join('\n'),
    '',
    '## 03 / 12 Frames',
    '',
    '| 月份 | 城市 / 意象 | 拍摄时刻 | 光学参数 | 主色 | 美学分 |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  for (const m of report.monthlyHighlights) {
    const h = m.hero;
    const label = m.aiCaption || h.tag || h.city || h.filename;
    const dt = new Date(h.capturedAt);
    const timeStr = `${String(dt.getMonth() + 1).padStart(2, '0')}.${String(dt.getDate()).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    const opt = [
      h.focalLength35mm ? `${h.focalLength35mm}mm` : '',
      h.aperture ? `f/${h.aperture}` : '',
      h.shutterSpeed ?? '',
    ]
      .filter(Boolean)
      .join(' ');
    lines.push(
      `| ${m.monthShort} | ${label} | ${timeStr} | ${opt || '--'} | \`${h.dominantHex}\` | ${h.aestheticScore} |`
    );
  }

  lines.push('');
  if (report.atlas.hasGps && cities) {
    lines.push('## 04 / Atlas', '', cities, '');
  }

  lines.push(
    '## 05 / Moments',
    '',
    `- **爆发日**：${report.moments.burstDay.displayDate}（${report.moments.burstDay.count} 张${report.moments.burstDay.city ? ` · ${report.moments.burstDay.city}` : ''}）`,
    `- **最长留白**：${report.moments.quietestGapDays.days} 天（${report.moments.quietestGapDays.fromDate} — ${report.moments.quietestGapDays.toDate}）`,
    report.moments.topCamera
      ? `- **主力设备**：${report.moments.topCamera.label}（${report.moments.topCamera.count} 张）`
      : '',
    report.moments.topFocalLength
      ? `- **偏好焦段**：${report.moments.topFocalLength.label}`
      : '',
    '',
    `---`,
    `_Generated locally by LumenYear · Template: \`${report.templateId}\` · Zero cloud upload._`
  );

  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}
