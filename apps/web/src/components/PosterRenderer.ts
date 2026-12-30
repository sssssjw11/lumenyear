import type { TemplateId, YearReport } from '@lumenyear/core';
import { getTemplate } from '@lumenyear/templates';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 0
) {
  ctx.save();
  if (radius > 0) {
    drawRoundedRect(ctx, x, y, w, h, radius);
    ctx.clip();
  }
  const scale = Math.max(
    w / Math.max(1, img.width),
    h / Math.max(1, img.height)
  );
  const sw = img.width * scale;
  const sh = img.height * scale;
  const sx = x + (w - sw) / 2;
  const sy = y + (h - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh);
  ctx.restore();
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))),
      'image/png'
    );
  });
}

const POSTER_SERIF =
  '"Cormorant Garamond", "Noto Serif SC", "Songti SC", "STSong", Georgia, serif';
const POSTER_SANS =
  '"Plus Jakarta Sans", "Noto Sans SC", "PingFang SC", system-ui, sans-serif';
const POSTER_MONO = '"JetBrains Mono", Consolas, ui-monospace, monospace';

/** 按 5 套流派绘制专属海报装饰框与材质细节 */
function drawTemplatePosterDecor(
  ctx: CanvasRenderingContext2D,
  templateId: TemplateId,
  W: number,
  H: number,
  frameBorder: string,
  accent: string
) {
  // 外围 1px 美术馆精装边线框
  ctx.strokeStyle = frameBorder;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(42, 42, W - 84, H - 84);

  // 纸本流派：双细线内框 + 右上朱砂印章微标
  if (templateId === 'polaroid') {
    ctx.strokeStyle = 'rgba(31,27,23,0.09)';
    ctx.lineWidth = 1;
    ctx.strokeRect(52, 52, W - 104, H - 104);
    // 顶部极简朱砂方印
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(W - 122, 166, 34, 34);
    ctx.fillStyle = accent;
    ctx.font = `400 18px ${POSTER_SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('光', W - 105, 190);
    ctx.textAlign = 'left';
    return;
  }

  // 电影胶片：顶部与底部 35mm 精致齿孔带
  if (templateId === 'cinema') {
    ctx.strokeStyle = 'rgba(207, 169, 112, 0.25)';
    ctx.lineWidth = 1;
    const holeW = 24;
    const holeH = 14;
    const count = Math.floor((W - 140) / 52);
    const startX = (W - (count - 1) * 52 - holeW) / 2;
    for (let i = 0; i < count; i++) {
      const x = startX + i * 52;
      drawRoundedRect(ctx, x, 14, holeW, holeH, 3);
      ctx.stroke();
      drawRoundedRect(ctx, x, H - 28, holeW, holeH, 3);
      ctx.stroke();
    }
  }

  // 德系光学：精密仪器 72px 微网格 + 取景器十字角标
  if (templateId === 'exiflab') {
    ctx.strokeStyle = 'rgba(234,240,244,0.04)';
    ctx.lineWidth = 1;
    for (let x = 72; x < W; x += 72) {
      ctx.beginPath();
      ctx.moveTo(x, 42);
      ctx.lineTo(x, H - 42);
      ctx.stroke();
    }
    for (let y = 72; y < H; y += 72) {
      ctx.beginPath();
      ctx.moveTo(42, y);
      ctx.lineTo(W - 42, y);
      ctx.stroke();
    }
  }

  // 四角精密定位裁切微角标
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  const cm = 22;
  const corners: Array<[number, number, number, number]> = [
    [42, 42, 1, 1],
    [W - 42, 42, -1, 1],
    [42, H - 42, 1, -1],
    [W - 42, H - 42, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * cm);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * cm, cy);
    ctx.stroke();
  }
}

/** 渲染 1080×1920（9:16 博物馆典藏级分享海报 PNG — 五套流派差异化 + 底部三等分均衡排版） */
export async function renderSharePoster(
  report: YearReport,
  templateId: TemplateId
): Promise<Blob> {
  const tpl = getTemplate(templateId);
  const p = tpl.poster;
  const displayFont = templateId === 'exiflab' ? POSTER_SANS : POSTER_SERIF;
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 优雅丝绒 / 棉纸渐变基底
  const grad = ctx.createLinearGradient(0, 0, W * 0.4, H);
  grad.addColorStop(0, p.bgTop);
  grad.addColorStop(1, p.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 克制环境微光
  const auraColor = report.archetype.accentHex || p.accent;
  const aura1 = ctx.createRadialGradient(180, 320, 20, 180, 320, 620);
  aura1.addColorStop(0, `${p.accent}${p.isLight ? '16' : '22'}`);
  aura1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura1;
  ctx.fillRect(0, 0, W, H);

  const aura2 = ctx.createRadialGradient(880, 1520, 20, 880, 1520, 580);
  aura2.addColorStop(0, `${p.accentAlt}${p.isLight ? '14' : '20'}`);
  aura2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura2;
  ctx.fillRect(0, 0, W, H);

  drawTemplatePosterDecor(ctx, templateId, W, H, p.frameBorder, p.accent);

  // 顶部策展眉标
  ctx.fillStyle = p.muted;
  ctx.font = `400 20px ${POSTER_MONO}`;
  ctx.fillText(`LUMENYEAR · ${report.yearLabel}`, 88, 118);
  ctx.textAlign = 'right';
  ctx.fillStyle = p.accent;
  ctx.fillText(tpl.enName.toUpperCase(), W - 88, 118);
  ctx.textAlign = 'left';

  ctx.strokeStyle = p.frameBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(88, 146);
  ctx.lineTo(W - 88, 146);
  ctx.stroke();

  // 主标题区
  ctx.fillStyle = p.accent;
  ctx.font = `400 20px ${POSTER_MONO}`;
  ctx.fillText(report.archetype.code, 88, 222);

  ctx.fillStyle = p.ink;
  ctx.font = `300 100px ${displayFont}`;
  ctx.fillText(report.archetype.zhTitle, 88, 338);

  ctx.fillStyle = p.accent;
  ctx.font =
    templateId === 'exiflab'
      ? `400 28px ${POSTER_MONO}`
      : `italic 400 36px ${POSTER_SERIF}`;
  ctx.fillText(report.archetype.enTitle, 88, 398);

  ctx.fillStyle = p.muted;
  ctx.font = `300 26px ${POSTER_SANS}`;
  ctx.fillText(
    report.subtitleOverride ||
      report.archetype.aiPoem ||
      report.archetype.oneLine,
    88,
    460
  );

  // 精选 3 帧大片（年度主片 + 两枚精选月度大片）
  const picks = report.monthlyHighlights.slice(0, 12);
  const heroPhoto = report.heroOfYear ?? picks[0]?.hero;
  const heroMonth =
    picks.find((m) => m.hero.id === heroPhoto?.id) ??
    picks[Math.min(6, picks.length - 1)] ??
    picks[0];
  const others = picks.filter((m) => m.month !== heroMonth?.month);
  const subA = others[0] ?? picks[0];
  const subB =
    others[Math.min(others.length - 1, 7)] ?? picks[picks.length - 1];

  const [imgHero, imgSubA, imgSubB] = await Promise.all([
    loadImage(heroPhoto?.previewDataUrl || heroMonth?.hero.previewDataUrl || ''),
    loadImage(subA?.hero.previewDataUrl || ''),
    loadImage(subB?.hero.previewDataUrl || ''),
  ]);

  const cardRad =
    templateId === 'polaroid' || templateId === 'exiflab' ? 3 : 8;

  // 主精裱画框
  drawRoundedRect(ctx, 88, 514, W - 176, 568, cardRad);
  ctx.fillStyle = p.frameBg;
  ctx.fill();
  ctx.strokeStyle = p.frameBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (imgHero) {
    drawCoverImage(
      ctx,
      imgHero,
      108,
      534,
      W - 216,
      478,
      Math.max(0, cardRad - 3)
    );
  }
  ctx.fillStyle = p.ink;
  ctx.font = `400 22px ${displayFont}`;
  ctx.fillText(
    `${heroMonth?.monthShort ?? ''} · ${heroPhoto?.city || heroPhoto?.tag || ''}`,
    112,
    1052
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = p.muted;
  ctx.font = `400 18px ${POSTER_MONO}`;
  ctx.fillText(
    heroPhoto?.cameraModel || heroPhoto?.dominantHex || auraColor,
    W - 112,
    1052
  );
  ctx.textAlign = 'left';

  // 下方双副画框
  const subY = 1114;
  const subW = (W - 204) / 2;
  const subH = 296;
  for (const [idx, pair] of [
    [imgSubA, subA],
    [imgSubB, subB],
  ].entries()) {
    const [img, m] = pair as [HTMLImageElement | null, typeof subA];
    const x = 88 + idx * (subW + 28);
    drawRoundedRect(ctx, x, subY, subW, subH, cardRad);
    ctx.fillStyle = p.frameBg;
    ctx.fill();
    ctx.strokeStyle = p.frameBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (img) {
      drawCoverImage(
        ctx,
        img,
        x + 14,
        subY + 14,
        subW - 28,
        subH - 62,
        Math.max(0, cardRad - 3)
      );
    }
    ctx.fillStyle = p.muted;
    ctx.font = `400 18px ${displayFont}`;
    ctx.fillText(
      `${m?.monthShort ?? ''} · ${m?.hero.city || m?.hero.tag || ''}`,
      x + 16,
      subY + subH - 18
    );
  }

  // 年度光谱色带
  ctx.fillStyle = p.muted;
  ctx.font = `400 18px ${POSTER_MONO}`;
  ctx.fillText('年度光谱 · ANNUAL CHROMA', 88, 1474);
  const swW = (W - 176 - 5 * 14) / 6;
  report.chroma.palette.slice(0, 6).forEach((sw, i) => {
    const sx = 88 + i * (swW + 14);
    drawRoundedRect(ctx, sx, 1496, swW, 52, 3);
    ctx.fillStyle = sw.hex;
    ctx.fill();
    ctx.strokeStyle = p.frameBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = p.muted;
    ctx.font = `400 15px ${POSTER_MONO}`;
    ctx.fillText(sw.hex, sx, 1574);
  });

  // 底部三等分精密刻度网格（彻底修复左偏不均衡与中英基线不齐）
  const metrics: Array<{ num: string; unit?: string; k: string }> = [
    { num: String(report.totalPhotos), k: '定格快门' },
    { num: report.rhythm.peakHourLabel, k: '活跃峰值' },
    report.atlas.hasGps
      ? { num: String(report.atlas.cities.length), unit: '城', k: '足迹坐标' }
      : {
          num:
            report.moments.topFocalLength?.label || String(report.activeDays),
          unit: report.moments.topFocalLength ? undefined : '天',
          k: report.moments.topFocalLength ? '本命焦段' : '记录天数',
        },
  ];
  const gridLeft = 88;
  const gridW = W - 176;
  const colW = gridW / 3;
  const rowTop = 1630;

  ctx.strokeStyle = p.frameBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gridLeft, rowTop);
  ctx.lineTo(W - gridLeft, rowTop);
  ctx.stroke();

  metrics.forEach((mt, i) => {
    const centerX = gridLeft + colW * i + colW / 2;
    if (i > 0) {
      ctx.strokeStyle = p.frameBorder;
      ctx.beginPath();
      ctx.moveTo(gridLeft + colW * i, rowTop + 20);
      ctx.lineTo(gridLeft + colW * i, rowTop + 142);
      ctx.stroke();
    }

    ctx.fillStyle = p.ink;
    ctx.font = `300 58px ${displayFont}`;
    const numW = ctx.measureText(mt.num).width;
    let unitW = 0;
    if (mt.unit) {
      ctx.font = `300 24px ${POSTER_SANS}`;
      unitW = ctx.measureText(mt.unit).width + 8;
    }
    const startX = centerX - (numW + unitW) / 2;

    ctx.font = `300 58px ${displayFont}`;
    ctx.fillStyle = p.ink;
    ctx.fillText(mt.num, startX, rowTop + 86);

    if (mt.unit) {
      ctx.font = `300 24px ${POSTER_SANS}`;
      ctx.fillStyle = p.accent;
      ctx.fillText(mt.unit, startX + numW + 8, rowTop + 83);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = p.muted;
    ctx.font = `400 18px ${POSTER_SANS}`;
    ctx.fillText(mt.k, centerX, rowTop + 126);
    ctx.textAlign = 'left';
  });

  // 极静落款
  ctx.strokeStyle = p.frameBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(88, 1796);
  ctx.lineTo(W - 88, 1796);
  ctx.stroke();

  ctx.fillStyle = p.muted;
  ctx.font = `400 19px ${displayFont}`;
  ctx.fillText(
    `${report.titleOverride || `光年纪 · ${report.yearLabel}`}`,
    88,
    1844
  );
  ctx.textAlign = 'right';
  ctx.font = `400 17px ${POSTER_MONO}`;
  ctx.fillText('LOCAL FIRST · LUMENYEAR', W - 88, 1844);
  ctx.textAlign = 'left';

  return canvasToPngBlob(canvas);
}

/** 渲染 1600×2200（12 月代表佳作 3×4 高清策展画册长图 PNG） */
export async function renderMonthlyGridPoster(
  report: YearReport,
  templateId: TemplateId
): Promise<Blob> {
  const tpl = getTemplate(templateId);
  const p = tpl.poster;
  const displayFont = templateId === 'exiflab' ? POSTER_SANS : POSTER_SERIF;
  const W = 1600;
  const H = 2200;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, p.bgTop);
  grad.addColorStop(1, p.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  drawTemplatePosterDecor(ctx, templateId, W, H, p.frameBorder, p.accent);

  // 标题区
  ctx.fillStyle = p.muted;
  ctx.font = `400 20px ${POSTER_MONO}`;
  ctx.fillText(`LUMENYEAR · TWELVE FRAMES · ${report.yearLabel}`, 92, 118);
  ctx.textAlign = 'right';
  ctx.fillStyle = p.accent;
  ctx.font =
    templateId === 'exiflab'
      ? `400 20px ${POSTER_MONO}`
      : `italic 400 24px ${POSTER_SERIF}`;
  ctx.fillText(
    `${report.archetype.zhTitle} · ${report.archetype.enTitle}`,
    W - 92,
    118
  );
  ctx.textAlign = 'left';

  ctx.fillStyle = p.ink;
  ctx.font = `300 74px ${displayFont}`;
  ctx.fillText(
    report.titleOverride || `${report.yearLabel} · 光影十二帧`,
    92,
    214
  );

  ctx.strokeStyle = p.frameBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(92, 254);
  ctx.lineTo(W - 92, 254);
  ctx.stroke();

  // 3 × 4 策展网格
  const cols = 3;
  const gapX = 36;
  const gapY = 36;
  const cellW = (W - 184 - gapX * (cols - 1)) / cols;
  const cellH = 404;
  const startY = 296;
  const rad = templateId === 'polaroid' || templateId === 'exiflab' ? 3 : 6;

  const imgs = await Promise.all(
    report.monthlyHighlights.slice(0, 12).map((m) =>
      loadImage(m.hero.previewDataUrl || m.hero.thumbDataUrl)
    )
  );

  report.monthlyHighlights.slice(0, 12).forEach((m, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 92 + col * (cellW + gapX);
    const y = startY + row * (cellH + gapY);

    drawRoundedRect(ctx, x, y, cellW, cellH, rad);
    ctx.fillStyle = p.frameBg;
    ctx.fill();
    ctx.strokeStyle = p.frameBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const img = imgs[i];
    if (img) {
      drawCoverImage(
        ctx,
        img,
        x + 14,
        y + 14,
        cellW - 28,
        cellH - 86,
        Math.max(0, rad - 3)
      );
    }

    ctx.beginPath();
    ctx.arc(x + 28, y + cellH - 36, 5, 0, Math.PI * 2);
    ctx.fillStyle = m.dominantHex;
    ctx.fill();

    ctx.fillStyle = p.ink;
    ctx.font = `400 19px ${POSTER_MONO}`;
    ctx.fillText(
      `${String(m.month).padStart(2, '0')} ${m.monthShort}`,
      x + 44,
      y + cellH - 30
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = p.muted;
    ctx.font = `400 20px ${displayFont}`;
    const rightText =
      m.aiCaption ||
      m.hero.city ||
      m.hero.tag ||
      (m.hero.focalLength35mm ? `${m.hero.focalLength35mm}mm` : '');
    ctx.fillText(rightText, x + cellW - 18, y + cellH - 30);
    ctx.textAlign = 'left';
  });

  // 底部年度色条与落款
  const barY = 2070;
  const segW = (W - 184) / Math.max(1, report.chroma.palette.length);
  report.chroma.palette.forEach((sw, i) => {
    ctx.fillStyle = sw.hex;
    ctx.fillRect(92 + i * segW, barY, segW + 1, 7);
  });

  ctx.fillStyle = p.muted;
  ctx.font = `400 18px ${POSTER_MONO}`;
  ctx.fillText(
    `${report.totalPhotos} FRAMES · ${report.activeDays} DAYS · ${report.chroma.moodZh}`,
    92,
    2130
  );
  ctx.textAlign = 'right';
  ctx.fillText('LUMENYEAR · OPEN SOURCE ARCHIVE', W - 92, 2130);
  ctx.textAlign = 'left';

  return canvasToPngBlob(canvas);
}
