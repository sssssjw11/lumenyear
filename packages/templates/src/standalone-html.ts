import type { TemplateId, YearReport } from '@lumenyear/core';
import { getTemplate } from './registry.js';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

/** 轻量离线世界各大洲点阵 [lat, lng]（供单文件离线地球仪球面投影，零外链） */
const OFFLINE_LAND_DOTS: ReadonlyArray<readonly [number, number]> = [
  [46, 126], [40, 116], [36, 120], [34, 108], [31, 121], [30, 104], [25, 103],
  [23, 113], [20, 110], [24, 121], [35, 95], [43, 88], [30, 91], [48, 106],
  [36, 140], [35, 136], [43, 142], [37, 127], [55, 114], [62, 135], [54, 158],
  [21, 106], [13, 101], [2, 103], [-6, 107], [14, 121], [28, 77], [22, 78],
  [19, 73], [11, 78], [24, 68], [55, 83], [60, 62], [51, 71], [41, 69],
  [35, 51], [25, 55], [24, 46], [31, 35], [40, 29], [64, -22], [65, -18],
  [60, 5], [69, 18], [60, 25], [56, 13], [55, 37], [52, 21], [52, 13],
  [48, 2], [43, 12], [38, 23], [40, -4], [51, 0], [54, -2], [36, 3],
  [30, 31], [24, 12], [18, -15], [10, 2], [15, 32], [6, 46], [-2, 34],
  [-12, 40], [-18, 47], [-26, 28], [-33, 18], [-15, 13], [0, 20], [-12, 131],
  [-16, 145], [-27, 153], [-33, 151], [-38, 145], [-32, 116], [-24, 134],
  [-37, 175], [-43, 171], [68, -42], [64, -150], [58, -128], [50, -124],
  [41, -124], [34, -118], [24, -110], [20, -104], [26, -98], [30, -86],
  [26, -80], [38, -76], [43, -70], [46, -64], [45, -80], [40, -106],
  [52, -106], [58, -76], [10, -75], [6, -60], [-2, -44], [-12, -38],
  [-23, -43], [-34, -56], [-48, -68], [-38, -73], [-22, -70], [-6, -80],
  [-12, -56],
];

function splitHonorMetric(metric: string): { main: string; unit: string } {
  const m = metric.trim().match(/^([0-9.,]+(?:mm|%|km)?)\s*(.*)$/i);
  if (m) {
    const raw = m[1];
    return {
      main: /^\d$/.test(raw) ? `0${raw}` : raw,
      unit: (m[2] || 'EDITION').toUpperCase(),
    };
  }
  return { main: metric.slice(0, 6), unit: 'HONOR' };
}

/**
 * 生成 100% 离线、零外链依赖的完整 12 幕独立交互单文件 HTML 年终画展（DESIGN.md v3.0）
 */
export function generateStandaloneHtml(
  report: YearReport,
  templateId?: TemplateId
): string {
  const tpl = getTemplate(templateId ?? report.templateId);
  const t = tpl.tokens;
  const title = report.titleOverride || `光年纪 · ${report.yearLabel}`;
  const subtitle =
    report.subtitleOverride ||
    report.archetype.aiPoem ||
    report.archetype.oneLine;

  const slimData = {
    yearLabel: report.yearLabel,
    title,
    subtitle,
    totalPhotos: report.totalPhotos,
    cleanPhotos: report.cleanPhotos,
    activeDays: report.activeDays,
    activeMonths: report.activeMonths,
    dateSpan: report.dateSpan.display.replace(/\s*—\s*/g, ' - '),
    peakHourLabel: report.rhythm.peakHourLabel,
    moodZh: report.chroma.moodZh,
    moodEn: report.chroma.moodEn,
    warmRatio: report.chroma.warmRatio,
    genome: {
      scoreAge: report.genome.scoreAge,
      label: report.genome.label,
      traits: report.genome.traits.slice(0, 4).map((tr) => ({
        enLabel: tr.enLabel,
        zhLabel: tr.zhLabel,
        value: tr.value,
      })),
    },
    palette: report.chroma.palette.slice(0, 6).map((s) => ({
      hex: s.hex,
      label: s.label,
      zhLabel: s.zhLabel,
      ratio: s.ratio,
      count: s.count,
    })),
    topFive: (report.topFiveFrames ?? []).slice(0, 5).map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      label: p.city || p.tag || p.filename.slice(0, 14),
      score: p.aestheticScore,
      hex: p.dominantHex,
      meta: [
        p.cameraModel ?? '',
        p.focalLength35mm ? `${p.focalLength35mm}mm` : '',
        p.aperture ? `f/${p.aperture}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      img: p.previewDataUrl || p.thumbDataUrl,
    })),
    months: report.monthlyHighlights.map((m) => ({
      month: m.month,
      short: m.monthShort,
      total: m.totalCount,
      hex: m.dominantHex,
      city: m.hero.city ?? '',
      tag: m.aiCaption ?? m.hero.tag ?? m.hero.enTag ?? '',
      score: m.hero.aestheticScore,
      img: m.hero.previewDataUrl || m.hero.thumbDataUrl,
    })),
    seasons: (report.seasons ?? []).map((s) => ({
      id: s.id,
      zhName: s.zhName,
      enName: s.enName,
      keyword: s.keyword,
      count: s.count,
      city: s.hero?.city ?? '',
      hex: s.dominantHex,
      img: s.hero ? s.hero.previewDataUrl || s.hero.thumbDataUrl : '',
    })),
    keywords: (report.topKeywords ?? []).slice(0, 8),
    earliestMorning: report.moments.earliestShot
      ? {
          time: report.moments.earliestShot.timeLabel,
          date: report.moments.earliestShot.dateLabel,
          img:
            report.photoIndex[report.moments.earliestShot.photoId]
              ?.previewDataUrl || report.moments.earliestShot.thumb,
        }
      : null,
    quietestGap: report.moments.quietestGapDays,
    latestNight: report.moments.latestNightShot
      ? {
          time: report.moments.latestNightShot.timeLabel,
          date: report.moments.latestNightShot.dateLabel,
          img:
            report.photoIndex[report.moments.latestNightShot.photoId]
              ?.previewDataUrl || report.moments.latestNightShot.thumb,
        }
      : null,
    atlas: {
      hasGps: report.atlas.hasGps,
      totalDistanceKm: report.atlas.totalDistanceKm,
      farthestLeg: report.atlas.farthestLeg ?? null,
      cities: report.atlas.cities.map((c) => ({
        name: c.name,
        lat: c.lat,
        lng: c.lng,
        count: c.count,
        hex: c.coverHex,
        img: c.coverThumb,
      })),
    },
    honors: (report.achievements ?? []).slice(0, 4).map((b) => {
      const sp = splitHonorMetric(b.metric);
      return {
        enTitle: b.enTitle,
        zhTitle: b.zhTitle,
        detail: b.detail,
        main: sp.main,
        unit: sp.unit,
      };
    }),
    archetype: {
      code: report.archetype.code,
      enTitle: report.archetype.enTitle,
      zhTitle: report.archetype.zhTitle,
      tags: report.archetype.tags,
      line: subtitle,
    },
    template: {
      id: tpl.id,
      name: tpl.zhName,
      enName: tpl.enName,
      isLight: t.isLight,
      allowMoodOverride: tpl.allowMoodOverride,
      keepsakeStyle: tpl.keepsakeStyle,
      accent: t.accent,
      accentAlt: t.accentSecondary,
    },
    landDots: OFFLINE_LAND_DOTS,
  };

  const displayFontCss =
    tpl.id === 'exiflab'
      ? "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', system-ui, sans-serif"
      : "'Songti SC', 'STSong', 'Noto Serif SC', 'Source Han Serif SC', Georgia, serif";

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  :root {
    --bg: ${t.bg};
    --elevated: ${t.bgElevated};
    --surface: ${t.surface};
    --ink: ${t.ink};
    --muted: ${t.inkMuted};
    --line: ${t.line};
    --accent: ${t.accent};
    --accent-alt: ${t.accentSecondary};
    --font-display: ${displayFontCss};
    --font-sans: 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', system-ui, sans-serif;
    --font-mono: ui-monospace, 'Cascadia Mono', Consolas, monospace;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    background: var(--bg); color: var(--ink);
    font-family: var(--font-sans);
    transition: background 680ms cubic-bezier(.22,1,.36,1), color 520ms cubic-bezier(.22,1,.36,1);
    -webkit-font-smoothing: antialiased;
  }
  body.mood-noir { background: #0B0B0E; color: #F4EFE6; --elevated: #141419; --surface: #14141B; --line: rgba(244,239,230,.14); --muted: #B3ABA0; --accent: #D6BC92; }
  body.mood-midnight { background: linear-gradient(155deg, #091022, #101B38); color: #F2F4FA; --elevated: #101B36; --surface: #101B36; --line: rgba(242,244,250,.15); --muted: #A7B8DB; --accent: #EBD096; }
  body.mood-cosmos { background: radial-gradient(circle at 50% 42%, #132A5E, #070D1F 76%); color: #F2F6FC; --elevated: #0E1A3A; --surface: #0E1A3A; --line: rgba(242,246,252,.15); --muted: #A3B9E2; --accent: #B8D8F8; }
  body.mood-season { background: #121318; color: #F6F2EA; --elevated: #181A22; --line: rgba(246,242,234,.2); --muted: #C6C0B6; --accent: #E6D2B2; }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 4px; }
  @media (prefers-reduced-motion: reduce) {
    section.act, .dot, .keepsake-card, .lamp-rig { transition: none !important; }
  }
  @media (prefers-reduced-transparency: reduce) {
    .ctrl-pill, .lamp-board, .frames-mini figure { background: var(--elevated) !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
  }
  .aura {
    position: fixed; inset: 0; z-index: 0; pointer-events: none;
    transition: background 900ms ease;
    background:
      radial-gradient(54% 46% at 14% 18%, color-mix(in srgb, var(--accent) 11%, transparent), transparent 74%),
      radial-gradient(52% 48% at 86% 82%, color-mix(in srgb, var(--accent-alt) 10%, transparent), transparent 76%);
  }
  .hud {
    position: fixed; top: 0; left: 0; right: 0; z-index: 30;
    display: flex; justify-content: space-between; align-items: center;
    padding: 18px 32px; font-family: var(--font-display); font-size: 14px; letter-spacing: .16em;
  }
  .hud-muted { opacity: .68; font-family: var(--font-mono); font-size: 11px; letter-spacing: .2em; }
  .dots {
    position: fixed; right: 22px; top: 50%; transform: translateY(-50%);
    z-index: 30; display: flex; flex-direction: column; gap: 9px;
  }
  .dot {
    width: 1.5px; height: 6px; border-radius: 99px; border: none; background: currentColor; opacity: .24; cursor: pointer;
    transition: all 300ms cubic-bezier(.22,1,.36,1);
  }
  .dot.active { height: 22px; opacity: .94; background: var(--accent); }
  main#deck { position: relative; z-index: 10; width: 100%; height: 100%; }
  section.act {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 68px 6vw 68px; opacity: 0; transform: translate3d(0, 34px, 0) scale(0.975); filter: blur(4px); pointer-events: none;
    transition: opacity 540ms cubic-bezier(.22,1,.36,1), transform 540ms cubic-bezier(.22,1,.36,1), filter 540ms cubic-bezier(.22,1,.36,1);
  }
  section.act.active { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0); pointer-events: auto; }
  .eyebrow {
    display: inline-flex; align-items: center; gap: 10px;
    font-family: var(--font-mono); font-size: 11px; letter-spacing: .24em; color: var(--muted); margin-bottom: 12px;
  }
  .eyebrow-accent { color: var(--accent); }
  .eyebrow-line { display: inline-block; width: 22px; height: 1px; background: var(--line); }
  .hero-num { font-family: var(--font-display); font-size: clamp(72px, 12.5vw, 148px); font-weight: 300; line-height: .96; letter-spacing: -.02em; }
  .title-lg { font-family: var(--font-display); font-size: clamp(28px, 4.4vw, 50px); font-weight: 300; letter-spacing: .12em; text-align: center; }
  .sub { color: var(--muted); font-size: 14px; line-height: 1.8; letter-spacing: .08em; margin-top: 12px; text-align: center; max-width: 560px; }
  /* 非对称两栏容器 */
  .split { width: min(980px, 94vw); display: grid; grid-template-columns: 5fr 7fr; gap: 44px; align-items: center; }
  .genome-grid { display: grid; grid-template-columns: repeat(2, 1fr); border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
  .genome-cell { padding: 24px 22px; text-align: left; }
  .genome-cell:nth-child(2n) { border-left: 1px solid var(--line); }
  .genome-cell:nth-child(n+3) { border-top: 1px solid var(--line); }
  .genome-val { font-family: var(--font-display); font-size: clamp(32px, 4vw, 48px); font-weight: 300; margin-top: 10px; }
  .genome-lbl { font-size: 14px; margin-top: 6px; opacity: .88; letter-spacing: .06em; }
  .swatches { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-top: 20px; width: 100%; max-width: 340px; }
  .swatch-btn { border: 1px solid var(--line); background: transparent; padding: 4px; border-radius: 3px; cursor: pointer; text-align: left; color: var(--muted); }
  .swatch-btn span { display: block; height: 18px; border-radius: 2px; }
  .swatch-btn small { display: block; margin-top: 4px; font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* 十二月建筑比例尺 */
  .cal-bars { width: min(700px, 96%); display: flex; flex-direction: column; border-bottom: 1px solid var(--line); }
  .cal-row { display: flex; align-items: center; gap: 14px; padding: 7px 2px; border-top: 1px solid color-mix(in srgb, var(--line) 65%, transparent); font-family: var(--font-mono); font-size: 11px; }
  .cal-track { position: relative; flex: 1; height: 1px; background: var(--line); }
  .cal-fill { position: absolute; left: 0; top: -1px; height: 2.5px; border-radius: 99px; background: var(--accent); }
  /* 精准香槟金悬链挂饰 */
  .charm-stage { position: relative; width: min(860px, 94vw); height: 344px; }
  .charm { position: absolute; display: flex; flex-direction: column; align-items: center; transform-origin: top center; cursor: grab; user-select: none; }
  .charm-wire { width: 1px; background: linear-gradient(to bottom, rgba(196,164,112,.92), rgba(196,164,112,.45)); }
  .charm-frame { padding: 6px; border-radius: 5px; background: #FAF7F0; border: 1px solid rgba(196,164,112,.6); box-shadow: 0 20px 44px rgba(18,16,14,.22); }
  .charm-frame img { display: block; border-radius: 2px; object-fit: cover; }
  .charm-cap { margin-top: 5px; font-family: var(--font-mono); font-size: 9.5px; color: #5A544B; display: flex; justify-content: space-between; gap: 8px; }
  /* 黑胶珍珠母贝旋转盘 */
  .disc-wrap { perspective: 1000px; cursor: grab; position: relative; }
  .disc {
    width: clamp(224px, 30vw, 310px); height: clamp(224px, 30vw, 310px); border-radius: 50%;
    position: relative; padding: 24px;
    background: conic-gradient(from 32deg, #181920 0%, #2C2F3B 15%, #D9CFC0 24%, #252730 38%, #16171E 54%, #9AB1C9 66%, #23252F 80%, #CBB89D 92%, #181920 100%);
    box-shadow: 0 32px 76px rgba(14,14,18,.32);
    transform-style: preserve-3d;
  }
  .disc img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; border: 1px solid rgba(216,197,165,.55); }
  .disc::after { content: ''; position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); width: 34px; height: 34px; border-radius: 50%; background: var(--bg); border: 1px solid rgba(216,197,165,.75); }
  /* 四季高斯氛围 + 真实齿孔邮票 */
  .season-blur-bg { position: absolute; inset: 0; z-index: 0; overflow: hidden; }
  .season-blur-bg img { width: 100%; height: 100%; object-fit: cover; transform: scale(1.25); filter: blur(64px) saturate(1.1); opacity: .74; }
  .season-blur-bg::after { content: ''; position: absolute; inset: 0; background: radial-gradient(circle at 50% 42%, rgba(16,18,24,.28), rgba(11,12,17,.78)); }
  .season-fg { position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; }
  .season-tabs { display: flex; gap: 24px; margin-top: 20px; }
  .tab-line { background: none; border: none; border-bottom: 1.5px solid transparent; padding: 4px 2px; color: inherit; opacity: .55; font-family: var(--font-display); font-size: 15px; letter-spacing: .2em; cursor: pointer; transition: all .25s; }
  .tab-line.active { opacity: 1; border-bottom-color: #E6D2B2; }
  /* 通顶包豪斯吊灯 + 锥形暖光束 */
  .lamp-board { position: relative; width: min(820px, 94vw); min-height: 330px; border-radius: 10px; border: 1px solid rgba(235,208,150,.2); background: #0C152B; color: #F2F4FA; overflow: hidden; padding: 38px 34px; display: flex; align-items: center; gap: 36px; }
  .lamp-rig { position: absolute; right: 16%; top: 0; transform-origin: top center; pointer-events: none; transition: transform 320ms ease-out; }
  .lamp-cone-beam { width: 380px; height: 340px; margin-top: -12px; margin-left: -130px; clip-path: polygon(41% 0%, 59% 0%, 98% 100%, 2% 100%); background: linear-gradient(to bottom, rgba(252,224,158,.3), rgba(240,198,118,.12) 45%, transparent 100%); filter: blur(14px); }
  .kw-list { position: relative; z-index: 2; display: flex; flex-wrap: wrap; gap: 16px 24px; max-width: 440px; margin-top: 18px; }
  .kw-item { font-family: var(--font-display); font-weight: 300; color: #FAF3E0; }
  /* 年度铭章 2x2 */
  .honors-grid { width: min(880px, 94vw); display: grid; grid-template-columns: repeat(2, 1fr); border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
  .honor-cell { display: flex; align-items: center; gap: 20px; padding: 22px 24px; }
  .honor-cell:nth-child(2n) { border-left: 1px solid var(--line); }
  .honor-cell:nth-child(n+3) { border-top: 1px solid var(--line); }
  /* 五材质典藏卡 */
  .keepsake-card {
    width: min(380px, 88vw); border-radius: 12px; padding: 24px;
    position: relative; overflow: hidden; transform-style: preserve-3d; transition: transform 180ms ease-out;
    box-shadow: 0 32px 84px rgba(10,10,16,.38);
  }
  .ks-obsidian { background: radial-gradient(85% 75% at 12% 8%, rgba(214,188,146,.18), transparent 62%), linear-gradient(155deg, #111218 0%, #171923 50%, #0E1016 100%); border: 1px solid rgba(214,188,146,.34); color: #F4F0E8; --ks-accent: #D6BC92; --ks-muted: #B3ABA0; --ks-line: rgba(244,240,232,.14); }
  .ks-silver-gelatin { background: linear-gradient(160deg, #12100E 0%, #1A1714 52%, #0E0C0B 100%); border: 1px solid rgba(207,169,112,.34); color: #F3EDE2; --ks-accent: #CFA970; --ks-muted: #B2A99B; --ks-line: rgba(243,237,226,.14); }
  .ks-aurora-glass { background: radial-gradient(85% 75% at 15% 10%, rgba(102,199,180,.2), transparent 62%), linear-gradient(155deg, #091321 0%, #102036 52%, #08101C 100%); border: 1px solid rgba(102,199,180,.34); color: #EEF4FA; --ks-accent: #66C7B4; --ks-muted: #9CB3CF; --ks-line: rgba(238,244,250,.15); }
  .ks-cotton-letterpress { background: linear-gradient(160deg, #FCF9F2 0%, #F5EFE3 58%, #EFE7D9 100%); border: 1px solid rgba(31,27,23,.18); color: #1F1B17; --ks-accent: #A3473A; --ks-muted: #61584D; --ks-line: rgba(31,27,23,.14); box-shadow: inset 0 0 0 5px rgba(250,246,238,.85), 0 28px 72px rgba(26,22,18,.18); }
  .ks-leica-plate { background: linear-gradient(155deg, #10141A 0%, #181F28 50%, #0D1116 100%); border: 1px solid rgba(216,162,82,.36); color: #EAF0F4; --ks-accent: #D8A252; --ks-muted: #96A4B4; --ks-line: rgba(234,240,244,.15); }
  .ks-head { display: flex; justify-content: space-between; font-family: var(--font-mono); font-size: 9.5px; letter-spacing: .2em; color: var(--ks-accent); }
  .ks-photo { width: 100%; aspect-ratio: 16/10; object-fit: cover; border-radius: 4px; margin-top: 14px; border: 1px solid var(--ks-line); }
  .ks-title { font-family: var(--font-display); font-size: 36px; font-weight: 300; letter-spacing: .1em; margin: 14px 0 4px; }
  .ks-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 14px; padding: 12px 0; border-top: 1px solid var(--ks-line); border-bottom: 1px solid var(--ks-line); text-align: center; }
  .ks-grid b { display: block; font-family: var(--font-display); font-size: 18px; font-weight: 300; }
  .ks-grid span { font-size: 10.5px; color: var(--ks-muted); letter-spacing: .1em; }
  /* 底部精密进度标尺 + 同心圆角单光源控层 */
  .extremes-grid { width: min(860px, 94vw); display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
  .extreme-card { border: 1px solid var(--line); border-radius: 6px; padding: 14px; background: var(--elevated); }
  .extreme-card img { width: 100%; aspect-ratio: 16/10; object-fit: cover; border-radius: 3px; display: block; }
  .extreme-cap { margin-top: 10px; display: flex; justify-content: space-between; align-items: baseline; font-family: var(--font-mono); font-size: 11px; color: var(--muted); }
  .extreme-cap strong { font-family: var(--font-display); font-size: 26px; font-weight: 300; color: var(--ink); }
  .gap-card { width: min(560px, 92vw); text-align: center; border: 1px solid var(--line); border-radius: 8px; padding: 36px 28px; background: var(--elevated); }
  .gap-num { font-family: var(--font-display); font-size: clamp(64px, 10vw, 108px); font-weight: 300; line-height: 1; color: var(--accent); }
  .nav-bar {
    position: fixed; bottom: 16px; left: 28px; right: 28px; z-index: 30;
    display: flex; align-items: center; justify-content: space-between;
    font-family: var(--font-mono); font-size: 11px; letter-spacing: .18em;
  }
  .progress-wrap { display: flex; align-items: center; gap: 12px; }
  .progress-track { position: relative; width: 68px; height: 1.5px; background: color-mix(in srgb, currentColor 20%, transparent); overflow: hidden; border-radius: 99px; }
  .progress-fill { position: absolute; inset: 0 auto 0 0; background: var(--accent); transition: width 420ms ease; }
  .ctrl-pill {
    display: inline-flex; align-items: center; gap: 4px; padding: 4px; border-radius: 20px;
    background: color-mix(in srgb, var(--elevated) 78%, transparent);
    backdrop-filter: blur(16px) saturate(145%); -webkit-backdrop-filter: blur(16px) saturate(145%);
    border: 1px solid var(--line);
    box-shadow: inset 0 1px 0 rgba(255,253,248,.45), 0 8px 24px rgba(12,12,16,.14);
  }
  .nav-btn {
    background: none; border: none; color: inherit; width: 32px; height: 32px; border-radius: 16px;
    cursor: pointer; font-family: var(--font-mono); font-size: 14px; opacity: .78; transition: background .2s, opacity .2s;
  }
  .nav-btn:hover { opacity: 1; background: color-mix(in srgb, currentColor 10%, transparent); }
  .globe-wrap canvas { cursor: grab; display: block; border-radius: 50%; }
  .frames-mini { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; width: min(920px, 100%); max-height: 60vh; overflow-y: auto; }
  .frames-mini figure { border-radius: 5px; overflow: hidden; background: var(--surface); border: 1px solid var(--line); padding: 6px; }
  .frames-mini img { width: 100%; aspect-ratio: 4/3; object-fit: cover; display: block; border-radius: 3px; }
  .frames-mini figcaption { padding: 6px 2px 2px; font-family: var(--font-mono); font-size: 10.5px; display: flex; justify-content: space-between; opacity: .82; }
  .genome-score { font-family: var(--font-display); font-size: clamp(64px, 8vw, 108px); font-weight: 300; line-height: .95; }
  .genome-meta { font-family: var(--font-mono); font-size: 10.5px; color: var(--muted); letter-spacing: .18em; }
  .sub-left { text-align: left; margin-top: 12px; }
  .cal-short { width: 36px; color: var(--muted); }
  .cal-city { width: 84px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cal-cnt { width: 28px; text-align: right; color: var(--muted); }
  .hero-mat { padding: 12px; border-radius: 6px; border: 1px solid var(--line); background: var(--elevated); box-shadow: 0 28px 72px rgba(8,9,13,.45); }
  .hero-mat img { width: min(500px, 82vw); aspect-ratio: 4/3; object-fit: cover; display: block; border-radius: 3px; }
  .mt-18 { margin-top: 18px; }
  .mt-6 { margin-top: 6px; }
  .disc-title { margin-top: 20px; font-size: 30px; }
  .charm-svg { position: absolute; left: 0; top: 0; width: 100%; height: 92px; overflow: visible; }
  .season-act { padding: 0 !important; }
  .season-eyebrow { color: #E6D2B2; }
  .stamp-svg { width: min(404px, 82vw); filter: drop-shadow(0 28px 60px rgba(8,9,13,.5)); transform: rotate(-1deg); }
  .season-title { margin-top: 18px; color: #FAF7F0; }
  .lamp-svg { display: block; }
  .lamp-arch { width: 146px; height: 186px; object-fit: cover; border-radius: 999px 999px 4px 4px; border: 1px solid rgba(235,208,150,.32); flex-shrink: 0; }
  .lamp-copy { position: relative; z-index: 2; }
  .lamp-kicker { font-family: var(--font-mono); font-size: 11px; letter-spacing: .2em; color: #EBD096; }
  .kw-count { font-family: var(--font-mono); font-size: 11px; color: #EBD096; }
  .honor-svg { flex-shrink: 0; }
  .honor-en { font-family: var(--font-mono); font-size: 10px; letter-spacing: .18em; color: var(--muted); }
  .honor-zh { font-family: var(--font-display); font-size: 20px; margin-top: 4px; letter-spacing: .08em; }
  .honor-desc { font-size: 14px; line-height: 1.75; color: var(--muted); margin-top: 4px; }
  .ks-en { font-family: var(--font-display); font-style: italic; font-size: 14px; color: var(--ks-accent); letter-spacing: .14em; }
  .ks-line { margin-top: 14px; font-size: 13.5px; line-height: 1.75; color: var(--ks-muted); letter-spacing: .04em; }
  @media (max-width: 760px) {
    .split { grid-template-columns: 1fr; gap: 22px; }
    .honors-grid { grid-template-columns: 1fr; }
    .honor-cell:nth-child(2n) { border-left: none; }
    .honor-cell + .honor-cell { border-top: 1px solid var(--line); }
    .frames-mini { grid-template-columns: repeat(2, 1fr); }
    .lamp-board { flex-direction: column; padding: 24px; }
    .lamp-rig { display: none; }
  }
</style>
</head>
<body>
<div class="aura" aria-hidden="true"></div>
<header class="hud">
  <div>${escapeHtml(title)}</div>
  <div class="hud-muted">${escapeHtml(tpl.shortLabel)} · <span id="act-name">年度序幕</span></div>
</header>
<nav class="dots" id="dots" aria-label="章节导航"></nav>
<main id="deck"></main>
<footer class="nav-bar">
  <div class="progress-wrap">
    <span><span id="act-idx">01</span> / 14</span>
    <span class="progress-track"><span class="progress-fill" id="progress-fill" style="width:7.14%"></span></span>
  </div>
  <div class="ctrl-pill">
    <button type="button" class="nav-btn" id="prev-btn" aria-label="上一幕">&lt;</button>
    <button type="button" class="nav-btn" id="next-btn" aria-label="下一幕">&gt;</button>
  </div>
</footer>
<script>
const D = ${safeJsonForScript(slimData)};
const ACTS = [
  { name: '年度序幕', mood: '' },
  { name: '光学基因', mood: '' },
  { name: '时光月历', mood: '' },
  { name: '年度之帧', mood: 'mood-noir' },
  { name: '拾光挂饰', mood: '' },
  { name: '光学唱片', mood: '' },
  { name: '十二月帧', mood: '' },
  { name: '四季邮札', mood: 'mood-season' },
  { name: '晨昏两极', mood: 'mood-noir' },
  { name: '留白重逢', mood: 'mood-midnight' },
  { name: '子夜台灯', mood: 'mood-midnight' },
  { name: '经纬星图', mood: 'mood-cosmos' },
  { name: '年度铭章', mood: '' },
  { name: '典藏卡册', mood: '' },
];
const deck = document.getElementById('deck');
const topHero = D.topFive[0] || D.months[0] || { img: '', label: '', hex: '#8C6D46' };
const maxM = Math.max(1, ...D.months.map(m => m.total));

const bezY = t => (1-t)*(1-t)*16 + 2*(1-t)*t*86 + t*t*16;
const bezX = t => (1-t)*(1-t)*24 + 2*(1-t)*t*430 + t*t*836;
const charmSlots = [
  { i: 3, t: 0.10, wire: 42, w: 96, h: 118, rest: -1.6 },
  { i: 1, t: 0.30, wire: 56, w: 112, h: 136, rest: 0.9 },
  { i: 0, t: 0.50, wire: 74, w: 138, h: 168, rest: 0 },
  { i: 2, t: 0.70, wire: 56, w: 112, h: 136, rest: -1.0 },
  { i: 4, t: 0.90, wire: 42, w: 96, h: 118, rest: 1.5 },
].filter(s => D.topFive[s.i]);

const holesSvg = (() => {
  const W = 432, H = 352, list = [];
  for (let x = 18; x <= W - 18; x += 18) list.push(\`<circle cx="\${x}" cy="0" r="5" fill="#050505"/><circle cx="\${x}" cy="\${H}" r="5" fill="#050505"/>\`);
  for (let y = 18; y <= H - 18; y += 18) list.push(\`<circle cx="0" cy="\${y}" r="5" fill="#050505"/><circle cx="\${W}" cy="\${y}" r="5" fill="#050505"/>\`);
  return list.join('');
})();

const ksClass = 'ks-' + (D.template.keepsakeStyle || 'obsidian');
const medalTones = [
  ['#F3DFB4','#C59A5B','#181410'],
  ['#DCE7F2','#8EA6BF','#121720'],
  ['#EED6C8','#B98C76','#1B1514'],
  ['#DDE8E4','#84A89D','#111917']
];

const initSeason = D.seasons.find(function(s){ return Boolean(s.img); }) || D.seasons[0] || {};
const initSeasonImg = initSeason.img || topHero.img;

const html = [
  \`<section class="act active">
    <div class="eyebrow"><span class="eyebrow-accent">年度序幕</span><span class="eyebrow-line"></span><span>\${D.dateSpan}</span></div>
    <div class="hero-num">\${D.totalPhotos}</div>
    <div class="sub">全年定格快门 · \${D.activeDays} 天记录 · \${D.activeMonths} 个活跃月份 · 峰值 \${D.peakHourLabel}</div>
  </section>\`,
  \`<section class="act">
    <div class="split">
      <div>
        <div class="eyebrow"><span class="eyebrow-accent">光学基因</span><span class="eyebrow-line"></span><span>OPTICAL PROFILE</span></div>
        <div class="genome-score">\${D.genome.scoreAge.toFixed(1)}</div>
        <div class="sub sub-left">\${D.genome.label}。最常在 \${D.peakHourLabel} 按下快门，整体偏爱「\${D.moodZh}」显影基调。</div>
        <div class="swatches">\${D.palette.map(sw => \`<button type="button" class="swatch-btn" data-hex="\${sw.hex}" aria-label="切换氛围色为\${sw.zhLabel}"><span style="background:\${sw.hex}"></span><small>\${sw.zhLabel}</small></button>\`).join('')}</div>
      </div>
      <div class="genome-grid">\${D.genome.traits.map((tr,i) => \`
        <div class="genome-cell">
          <div class="genome-meta">0\${i+1} · \${tr.enLabel}</div>
          <div class="genome-val">\${tr.value}</div>
          <div class="genome-lbl">\${tr.zhLabel}</div>
        </div>\`).join('')}</div>
    </div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">时光月历</span><span class="eyebrow-line"></span><span>TWELVE MONTHS</span></div>
    <div class="cal-bars">\${D.months.map(m => \`
      <div class="cal-row">
        <span class="cal-short">\${m.short}</span>
        <span class="cal-city">\${m.city || m.tag}</span>
        <div class="cal-track"><div class="cal-fill" style="width:\${Math.max(12, Math.round(m.total/maxM*100))}%;background:\${m.hex}"></div></div>
        <span class="cal-cnt">\${String(m.total).padStart(2,'0')}</span>
      </div>\`).join('')}</div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">年度之帧</span><span class="eyebrow-line"></span><span>FRAME OF THE YEAR</span></div>
    <div class="hero-mat">
      <img src="\${topHero.img}" alt="\${topHero.label || '年度之帧'}" />
    </div>
    <div class="title-lg mt-18">\${topHero.label}</div>
    <div class="sub mt-6">\${topHero.meta || ''} · 美学指数 \${topHero.score || 95}</div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">拾光挂饰</span><span class="eyebrow-line"></span><span>拖拽轻拂挂画</span></div>
    <div class="charm-stage">
      <svg viewBox="0 0 860 92" preserveAspectRatio="none" class="charm-svg">
        <path d="M24 16 Q430 86 836 16" fill="none" stroke="#C4A470" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="24" cy="16" r="5.5" fill="var(--elevated)" stroke="#B89763" stroke-width="1.4"/>
        <circle cx="836" cy="16" r="5.5" fill="var(--elevated)" stroke="#B89763" stroke-width="1.4"/>
      </svg>
      \${charmSlots.map((s, idx) => {
        const p = D.topFive[s.i];
        return \`<div class="charm" data-ci="\${idx}" data-rest="\${s.rest}" style="left:\${(bezX(s.t)/860*100).toFixed(2)}%;top:\${bezY(s.t).toFixed(1)}px;transform:translateX(-50%) rotate(\${s.rest}deg)">
          <div class="charm-wire" style="height:\${s.wire}px"></div>
          <div class="charm-frame"><img src="\${p.img}" alt="\${p.label || '年度挂画'}" style="width:clamp(\${Math.round(s.w*0.5)}px,12vw,\${s.w}px);height:clamp(\${Math.round(s.h*0.5)}px,14vw,\${s.h}px)" />
          <div class="charm-cap"><span>0\${p.rank}</span><span>\${p.label.slice(0,6)}</span></div></div>
        </div>\`;
      }).join('')}
    </div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">光学唱片</span><span class="eyebrow-line"></span><span>拖拽自由旋转</span></div>
    <div class="disc-wrap" id="disc-wrap">
      <div class="disc" id="disc"><img src="\${topHero.img}" alt="\${topHero.label || '光学唱片封面'}" /></div>
    </div>
    <div class="title-lg disc-title">\${topHero.label}</div>
    <div class="sub mt-6">\${topHero.meta || ''} · 美学指数 \${topHero.score || 95}</div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">十二月帧</span><span class="eyebrow-line"></span><span>TWELVE FRAMES</span></div>
    <div class="frames-mini">\${D.months.map(m => \`
      <figure><img src="\${m.img}" alt="\${m.city || m.short}" /><figcaption><b>\${String(m.month).padStart(2,'0')} \${m.short}</b><span>\${m.city || m.tag}</span></figcaption></figure>\`).join('')}</div>
  </section>\`,
  \`<section class="act season-act" id="season-act">
    <div class="season-blur-bg"><img id="season-bg-img" src="\${initSeasonImg}" alt="" aria-hidden="true" /></div>
    <div class="season-fg">
      <div class="eyebrow season-eyebrow"><span>四季邮札</span><span class="eyebrow-line"></span><span id="season-en">SPRING</span></div>
      <svg viewBox="0 0 432 352" class="stamp-svg">
        <defs>
          <mask id="smask"><rect width="432" height="352" fill="#FAF7F0"/>\${holesSvg}</mask>
          <clipPath id="sclip"><rect x="24" y="34" width="384" height="264" rx="1.5"/></clipPath>
        </defs>
        <rect width="432" height="352" fill="#F9F5EC" mask="url(#smask)"/>
        <rect x="18" y="18" width="396" height="316" fill="none" stroke="rgba(32,29,25,.14)" stroke-width="0.9"/>
        <text x="24" y="28" fill="#71685D" font-size="8.5" font-family="monospace" letter-spacing="2">LUMEN POST · \${D.yearLabel}</text>
        <image id="season-img" href="\${initSeasonImg}" x="24" y="34" width="384" height="264" preserveAspectRatio="xMidYMid slice" clip-path="url(#sclip)"/>
        <text id="season-meta" x="24" y="324" fill="#5A544B" font-size="10" font-family="monospace" letter-spacing="2"></text>
      </svg>
      <div class="title-lg season-title" id="season-title"></div>
      <div class="season-tabs">\${D.seasons.map((s,i)=>\`<button type="button" class="tab-line \${i===0?'active':''}" data-si="\${i}">\${s.zhName}</button>\`).join('')}</div>
    </div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">晨昏两极</span><span class="eyebrow-line"></span><span>DAYBREAK &amp; MIDNIGHT</span></div>
    <div class="extremes-grid">
      <div class="extreme-card">
        \${D.earliestMorning && D.earliestMorning.img ? \`<img src="\${D.earliestMorning.img}" alt="最早晨光" />\` : ''}
        <div class="extreme-cap"><span>最早晨光 · \${D.earliestMorning ? D.earliestMorning.date : ''}</span><strong>\${D.earliestMorning ? D.earliestMorning.time : '--'}</strong></div>
      </div>
      <div class="extreme-card">
        \${D.latestNight && D.latestNight.img ? \`<img src="\${D.latestNight.img}" alt="最晚入夜" />\` : ''}
        <div class="extreme-cap"><span>最晚入夜 · \${D.latestNight ? D.latestNight.date : ''}</span><strong>\${D.latestNight ? D.latestNight.time : '--'}</strong></div>
      </div>
    </div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">留白重逢</span><span class="eyebrow-line"></span><span>STILLNESS</span></div>
    <div class="gap-card">
      <div class="gap-num">\${D.quietestGap.days}</div>
      <div class="sub mt-18">最长停拍静默天数 · \${D.quietestGap.fromDate} - \${D.quietestGap.toDate}</div>
      <div class="sub mt-6">懂得停顿的人，更懂得光再次落下时的重量</div>
    </div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">子夜台灯</span><span class="eyebrow-line"></span><span>AFTER DARK</span></div>
    <div class="lamp-board" id="lamp-stage">
      <div class="lamp-rig" id="lamp-rig">
        <svg viewBox="0 0 120 116" width="120" height="116" class="lamp-svg">
          <line x1="60" y1="0" x2="60" y2="72" stroke="rgba(235,208,150,.48)" stroke-width="1.3"/>
          <path d="M24 104 C30 74, 90 74, 96 104 Z" fill="#13203F" stroke="#C8A874" stroke-width="1.2"/>
          <ellipse cx="60" cy="104" rx="34" ry="4.5" fill="rgba(255,232,168,.85)"/>
        </svg>
        <div class="lamp-cone-beam"></div>
      </div>
      \${D.latestNight && D.latestNight.img ? \`<img class="lamp-arch" src="\${D.latestNight.img}" alt="子夜代表影像" />\` : ''}
      <div class="lamp-copy">
        <div class="lamp-kicker">\${D.latestNight ? '子夜定格 · ' + D.latestNight.time + ' · ' + D.latestNight.date : '年度摄影词典'}</div>
        <div class="kw-list">\${D.keywords.map((k,i)=>\`<span class="kw-item" style="font-size:\${Math.max(20, 40 - i*2.8)}px;opacity:\${Math.max(.62, 1-i*.05)}">\${k.text} <small class="kw-count">\${k.count}</small></span>\`).join('')}</div>
      </div>
    </div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">经纬星图</span><span class="eyebrow-line"></span><span>拖拽旋转地球仪</span></div>
    <div class="globe-wrap"><canvas id="globe" width="400" height="400"></canvas></div>
    <div class="sub">\${D.atlas.hasGps ? D.atlas.cities.length + ' 座城市 · ' + D.atlas.totalDistanceKm.toLocaleString() + ' km' + (D.atlas.farthestLeg ? ' · 最远 ' + D.atlas.farthestLeg.from + ' → ' + D.atlas.farthestLeg.to : '') : '光学经纬档案'}</div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">年度铭章</span><span class="eyebrow-line"></span><span>ANNUAL HONORS</span></div>
    <div class="honors-grid">\${D.honors.map((h,i) => {
      const [light, mid, face] = medalTones[i % medalTones.length];
      return \`<div class="honor-cell">
        <svg viewBox="0 0 110 110" width="84" height="84" class="honor-svg">
          <circle cx="55" cy="55" r="51" fill="\${mid}" stroke="\${light}" stroke-width="1.2"/>
          <circle cx="55" cy="55" r="45" fill="\${face}"/>
          <text x="55" y="61" text-anchor="middle" fill="\${light}" font-size="\${h.main.length > 3 ? 17 : 22}" font-family="Georgia,serif">\${h.main}</text>
          <text x="55" y="77" text-anchor="middle" fill="\${light}" font-size="7" font-family="monospace" opacity=".82">\${h.unit}</text>
        </svg>
        <div>
          <div class="honor-en">0\${i+1} · \${h.enTitle}</div>
          <div class="honor-zh">\${h.zhTitle}</div>
          <div class="honor-desc">\${h.detail}</div>
        </div>
      </div>\`;
    }).join('')}</div>
  </section>\`,
  \`<section class="act">
    <div class="eyebrow"><span class="eyebrow-accent">典藏卡册</span><span class="eyebrow-line"></span><span>KEEPSAKE EDITION</span></div>
    <div class="keepsake-card \${ksClass}" id="ssr-card">
      <div class="ks-head"><span>LUMENYEAR · \${D.yearLabel}</span><span>\${D.template.enName.toUpperCase()}</span></div>
      <img class="ks-photo" src="\${topHero.img}" alt="\${topHero.label || '年度典藏主片'}" />
      <div class="ks-title">\${D.archetype.zhTitle}</div>
      <div class="ks-en">\${D.archetype.enTitle}</div>
      <div class="ks-grid">
        <div><b>\${D.totalPhotos}</b><span>快门</span></div>
        <div><b>\${D.peakHourLabel}</b><span>峰值</span></div>
        <div><b>\${D.moodZh.slice(0,2)}</b><span>色温</span></div>
        <div><b>\${D.activeDays}</b><span>天数</span></div>
      </div>
      <div class="ks-line">\${D.archetype.line}</div>
    </div>
  </section>\`
];
deck.innerHTML = html.join('');

// 色谱交互切换空气光晕
document.querySelectorAll('.swatch-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const hex = btn.getAttribute('data-hex');
    if (hex) document.documentElement.style.setProperty('--accent', hex);
  });
});

// 物理挂饰阻尼摆动（围绕各自自然微倾角）
const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const charms = Array.from(document.querySelectorAll('.charm'));
const rests = charms.map(el => Number(el.dataset.rest || 0));
const angles = [...rests], vels = charms.map(() => 0);
charms.forEach((el, i) => {
  el.addEventListener('pointerdown', () => { vels[i] += (Math.random() > .5 ? 1 : -1) * 9; });
  el.addEventListener('pointerenter', () => { vels[i] += 4.2; });
});
function tickCharms() {
  if (!reducedMotion) {
    for (let i = 0; i < charms.length; i++) {
      vels[i] = (vels[i] - 0.08 * (angles[i] - rests[i])) * 0.945;
      angles[i] += vels[i];
      charms[i].style.transform = \`translateX(-50%) rotate(\${angles[i].toFixed(2)}deg)\`;
    }
  }
  requestAnimationFrame(tickCharms);
}
tickCharms();

// 3D 极坐标搓碟光学唱片
const disc = document.getElementById('disc');
let discAngle = 0, discSpin = 0.28, draggingDisc = false, discCx = 0, discCy = 0, lastRad = 0;
disc.parentElement.addEventListener('pointerdown', e => {
  const r = disc.getBoundingClientRect();
  discCx = r.left + r.width / 2; discCy = r.top + r.height / 2;
  lastRad = Math.atan2(e.clientY - discCy, e.clientX - discCx);
  draggingDisc = true;
});
window.addEventListener('pointermove', e => {
  if (!draggingDisc) return;
  const cur = Math.atan2(e.clientY - discCy, e.clientX - discCx);
  let d = cur - lastRad;
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  discSpin = d * 57.3;
  discAngle += discSpin;
  lastRad = cur;
});
window.addEventListener('pointerup', () => draggingDisc = false);
function tickDisc() {
  if (!draggingDisc && !reducedMotion) { discAngle += discSpin; discSpin = discSpin * 0.96 + 0.28 * 0.04; }
  disc.style.transform = \`rotateY(\${reducedMotion ? 0 : Math.sin(discAngle*0.02)*8}deg) rotateZ(\${discAngle.toFixed(1)}deg)\`;
  requestAnimationFrame(tickDisc);
}
tickDisc();

// 四季邮票
function showSeason(idx) {
  const s = D.seasons[idx] || D.seasons[0];
  if (!s) return;
  document.querySelectorAll('.season-tabs .tab-line').forEach((b,i)=>b.classList.toggle('active', i===idx));
  if (s.img) {
    document.getElementById('season-img').setAttribute('href', s.img);
    document.getElementById('season-bg-img').src = s.img;
  }
  document.getElementById('season-en').textContent = s.enName;
  document.getElementById('season-title').textContent = \`\${s.zhName} · \${s.keyword}\`;
  document.getElementById('season-meta').textContent = \`\${s.enName} · \${D.yearLabel} · \${s.city || s.count + ' FRAMES'}\`;
}
document.querySelectorAll('.season-tabs .tab-line').forEach(b => b.addEventListener('click', () => showSeason(Number(b.dataset.si))));
showSeason(0);

// 通顶吊灯二阶重力单摆
const lampStage = document.getElementById('lamp-stage');
const lampRig = document.getElementById('lamp-rig');
let lTheta = 0.08, lOmega = 0, lLastX = 0;
lampStage.addEventListener('pointermove', e => {
  if (reducedMotion) return;
  const dx = e.clientX - lLastX; lLastX = e.clientX;
  if (Math.abs(dx) < 80) lOmega += -dx * 0.002;
});
function tickLamp() {
  if (!reducedMotion && lampRig) {
    const acc = -0.22 * Math.sin(lTheta) - 0.028 * lOmega;
    lOmega += acc; lTheta += lOmega;
    lampRig.style.transform = \`rotate(\${(lTheta * 57.3).toFixed(2)}deg)\`;
  }
  requestAnimationFrame(tickLamp);
}
tickLamp();

// 3D 菲涅耳陆地微点阵地球仪（球面角动量惯性甩转）
const gCanvas = document.getElementById('globe');
const gCtx = gCanvas.getContext('2d');
let rotLng = D.atlas.cities[0] ? -D.atlas.cities[0].lng * Math.PI/180 : -2.1;
let rotLat = 0.45, vLng = 0, vLat = 0, gDrag = false, gx = 0, gy = 0;
gCanvas.addEventListener('pointerdown', e => { gDrag = true; vLng = 0; vLat = 0; gx = e.clientX; gy = e.clientY; });
window.addEventListener('pointermove', e => {
  if (!gDrag) return;
  const dl = (e.clientX - gx) * 0.0075, da = (e.clientY - gy) * 0.006;
  rotLng += dl; rotLat = Math.max(-1.15, Math.min(1.15, rotLat + da));
  vLng = dl * 0.85; vLat = da * 0.85;
  gx = e.clientX; gy = e.clientY;
});
window.addEventListener('pointerup', () => gDrag = false);
function proj(latDeg, lngDeg) {
  const lat = latDeg * Math.PI/180, lng = lngDeg * Math.PI/180 + rotLng;
  const x = Math.cos(lat) * Math.sin(lng), y0 = Math.sin(lat), z0 = Math.cos(lat) * Math.cos(lng);
  return { sx: 200 + x * 164, sy: 200 - (y0 * Math.cos(rotLat) - z0 * Math.sin(rotLat)) * 164, z: y0 * Math.sin(rotLat) + z0 * Math.cos(rotLat) };
}
function drawGlobe() {
  if (!gDrag && !reducedMotion) {
    vLng *= 0.945; vLat *= 0.945;
    rotLng += vLng + 0.0018;
    rotLat = Math.max(-1.15, Math.min(1.15, rotLat + vLat));
  }
  gCtx.clearRect(0, 0, 400, 400);
  const grd = gCtx.createRadialGradient(148, 138, 16, 200, 200, 166);
  grd.addColorStop(0, 'rgba(56,98,178,.62)'); grd.addColorStop(.7, 'rgba(16,32,76,.86)'); grd.addColorStop(1, 'rgba(148,196,255,.34)');
  gCtx.beginPath(); gCtx.arc(200, 200, 164, 0, Math.PI*2); gCtx.fillStyle = grd; gCtx.fill();
  gCtx.strokeStyle = 'rgba(196,222,255,.34)'; gCtx.lineWidth = 1; gCtx.stroke();
  gCtx.strokeStyle = 'rgba(186,214,250,.12)'; gCtx.lineWidth = .65;
  for (let lat = -60; lat <= 60; lat += 30) {
    gCtx.beginPath(); let first = true;
    for (let lng = -180; lng <= 180; lng += 5) {
      const p = proj(lat, lng);
      if (p.z > 0) { if (first) { gCtx.moveTo(p.sx, p.sy); first = false; } else gCtx.lineTo(p.sx, p.sy); } else first = true;
    }
    gCtx.stroke();
  }
  for (let lng = -180; lng < 180; lng += 30) {
    gCtx.beginPath(); let first = true;
    for (let lat = -84; lat <= 84; lat += 5) {
      const p = proj(lat, lng);
      if (p.z > 0) { if (first) { gCtx.moveTo(p.sx, p.sy); first = false; } else gCtx.lineTo(p.sx, p.sy); } else first = true;
    }
    gCtx.stroke();
  }
  // 离线陆地轮廓微点阵
  for (const [lat, lng] of D.landDots) {
    const p = proj(lat, lng);
    if (p.z > 0.05) {
      gCtx.fillStyle = \`rgba(202,228,255,\${(0.18 + p.z * 0.42).toFixed(2)})\`;
      gCtx.beginPath(); gCtx.arc(p.sx, p.sy, 1.3 + p.z * 0.6, 0, Math.PI*2); gCtx.fill();
    }
  }
  const vis = D.atlas.cities.map(c => ({ c, ...proj(c.lat, c.lng) })).filter(n => n.z > 0.1).sort((a,b) => b.z - a.z);
  const placed = [];
  vis.forEach(n => {
    gCtx.beginPath(); gCtx.arc(n.sx, n.sy, 3.4, 0, Math.PI*2); gCtx.fillStyle = '#F5DFA8'; gCtx.fill();
    if (placed.length < 4 && !placed.some(p => Math.hypot(p.x - n.sx, p.y - (n.sy - 14)) < 66)) {
      placed.push({ x: n.sx, y: n.sy - 14 });
      gCtx.font = '400 11.5px serif'; gCtx.textAlign = 'center'; gCtx.fillStyle = '#F7E7C0';
      gCtx.fillText(n.c.name, n.sx, n.sy - 12);
    }
  });
  requestAnimationFrame(drawGlobe);
}
drawGlobe();

// 典藏卡微倾反馈
const ssr = document.getElementById('ssr-card');
ssr.addEventListener('pointermove', e => {
  if (reducedMotion) return;
  const r = ssr.getBoundingClientRect();
  ssr.style.transform = \`perspective(900px) rotateX(\${-((e.clientY - r.top)/r.height - 0.5) * 12}deg) rotateY(\${((e.clientX - r.left)/r.width - 0.5) * 12}deg)\`;
});
ssr.addEventListener('pointerleave', () => ssr.style.transform = '');

// 12 幕导航（滚轮 + 键盘 + 触控）
const sections = Array.from(document.querySelectorAll('section.act'));
const dotsEl = document.getElementById('dots');
dotsEl.innerHTML = ACTS.map((a,i)=>\`<button type="button" class="dot \${i===0?'active':''}" data-i="\${i}" aria-label="跳转到\${a.name}"></button>\`).join('');
const dots = Array.from(dotsEl.querySelectorAll('.dot'));
let cur = 0;
function go(i) {
  cur = Math.max(0, Math.min(sections.length - 1, i));
  sections.forEach((s, idx) => s.classList.toggle('active', idx === cur));
  dots.forEach((d, idx) => d.classList.toggle('active', idx === cur));
  document.getElementById('act-idx').textContent = String(cur + 1).padStart(2, '0');
  document.getElementById('act-name').textContent = ACTS[cur].name;
  document.getElementById('progress-fill').style.width = ((cur + 1) / sections.length * 100).toFixed(2) + '%';
  const mood = ACTS[cur].mood;
  document.body.className = (mood === 'mood-season' || D.template.allowMoodOverride) ? mood : '';
}
dots.forEach(d => d.addEventListener('click', () => go(Number(d.dataset.i))));
document.getElementById('prev-btn').addEventListener('click', () => go(cur - 1));
document.getElementById('next-btn').addEventListener('click', () => go(cur + 1));
let wLock = false, touchY = null;
window.addEventListener('wheel', e => {
  if (wLock || Math.abs(e.deltaY) < 28) return;
  wLock = true; go(cur + (e.deltaY > 0 ? 1 : -1)); setTimeout(() => wLock = false, 520);
}, { passive: true });
window.addEventListener('touchstart', e => { touchY = e.touches[0] ? e.touches[0].clientY : null; }, { passive: true });
window.addEventListener('touchend', e => {
  if (touchY === null) return;
  const endY = e.changedTouches[0] ? e.changedTouches[0].clientY : touchY;
  if (Math.abs(touchY - endY) > 52) go(cur + (touchY > endY ? 1 : -1));
  touchY = null;
}, { passive: true });
window.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(cur + 1); }
  if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); go(cur - 1); }
});
</script>
</body>
</html>`;
}
