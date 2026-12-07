import { FORMAT_DIMENSIONS, PosterFormat, PosterTextConfig, SelectedBoss } from './types';

export function getDefaultBossLayout(
  count: number,
  index: number,
  format: PosterFormat
): { x: number; y: number; scale: number } {
  if (format === 'landscape') {
    if (count === 1) return { x: 0.5, y: 0.47, scale: 1.05 };
    if (count === 2) {
      return index === 0 ? { x: 0.27, y: 0.48, scale: 0.98 } : { x: 0.73, y: 0.48, scale: 0.98 };
    }
    if (count === 3) {
      const xs = [0.21, 0.5, 0.79];
      const ys = [0.49, 0.43, 0.49];
      return { x: xs[index] ?? 0.5, y: ys[index] ?? 0.48, scale: 0.85 };
    }
    const t = count > 1 ? index / (count - 1) : 0.5;
    return {
      x: 0.16 + t * 0.68,
      y: index % 2 === 0 ? 0.45 : 0.51,
      scale: Math.max(0.55, 0.9 - count * 0.06),
    };
  }

  // Portrait (720 x 1280)
  if (count === 1) return { x: 0.5, y: 0.42, scale: 1.0 };
  if (count === 2) {
    return index === 0 ? { x: 0.31, y: 0.31, scale: 0.9 } : { x: 0.69, y: 0.47, scale: 0.9 };
  }
  if (count === 3) {
    const pos = [
      { x: 0.3, y: 0.27, scale: 0.78 },
      { x: 0.72, y: 0.36, scale: 0.78 },
      { x: 0.46, y: 0.51, scale: 0.82 },
    ];
    return pos[index] ?? { x: 0.5, y: 0.4, scale: 0.75 };
  }
  const cols = 2;
  const col = index % cols;
  const row = Math.floor(index / cols);
  const rows = Math.ceil(count / cols);
  return {
    x: col === 0 ? 0.3 : 0.7,
    y: 0.24 + (row / Math.max(1, rows - 1)) * 0.32,
    scale: Math.max(0.55, 0.85 - count * 0.04),
  };
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number
): void {
  const ir = img.naturalWidth / img.naturalHeight;
  const cr = w / h;
  let dw = w;
  let dh = h;
  let dx = 0;
  let dy = 0;
  if (ir > cr) {
    dh = h;
    dw = h * ir;
    dx = (w - dw) / 2;
  } else {
    dw = w;
    dh = w / ir;
    dy = (h - dh) / 2;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fillStyle: string,
  strokeWidth: number,
  maxWidth?: number
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 5;
  ctx.strokeStyle = 'rgba(14, 8, 4, 0.95)';
  ctx.lineWidth = strokeWidth;
  ctx.strokeText(text, x, y, maxWidth);
  ctx.shadowBlur = 6;
  ctx.fillStyle = fillStyle;
  ctx.fillText(text, x, y, maxWidth);
  ctx.restore();
}

export interface RenderAssets {
  parchment: HTMLImageElement | null;
  tornPaper: HTMLImageElement | null;
  bossImages: Map<string, HTMLImageElement>;
}

export function renderPoster(
  ctx: CanvasRenderingContext2D,
  format: PosterFormat,
  selectedBosses: SelectedBoss[],
  text: PosterTextConfig,
  assets: RenderAssets,
  activeBossId?: string | null
): void {
  const { width, height } = FORMAT_DIMENSIONS[format];

  // 1. Base parchment background
  ctx.fillStyle = '#241e17';
  ctx.fillRect(0, 0, width, height);

  if (assets.parchment && assets.parchment.complete && assets.parchment.naturalWidth > 0) {
    if (format === 'landscape') {
      ctx.drawImage(assets.parchment, 0, 0, width, height);
    } else {
      // For portrait, draw parchment cover from center (without cropping logo awkwardly),
      // then composite the "БЕЗУМИЕ" top-left corner cleanly at top-left.
      const p = assets.parchment;
      drawCover(ctx, p, width, height);
      // Darken edges slightly and composite top-left БЕЗУМИЕ logo from parchment
      const logoSrcW = 310;
      const logoSrcH = 120;
      const logoDstW = 240;
      const logoDstH = (logoSrcH / logoSrcW) * logoDstW;
      ctx.save();
      ctx.drawImage(p, 0, 0, logoSrcW, logoSrcH, 0, 0, logoDstW, logoDstH);
      ctx.restore();
    }
  }

  // Atmospheric dark vignette
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.42,
    Math.min(width, height) * 0.25,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(10, 6, 3, 0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // 2. Torn paper scrap in top-right + stamp text ("РЕЙД")
  if (assets.tornPaper && assets.tornPaper.complete && assets.tornPaper.naturalWidth > 0) {
    const tp = assets.tornPaper;
    const tpW = format === 'landscape' ? width * 0.62 : width * 0.76;
    const tpH = (tp.naturalHeight / tp.naturalWidth) * tpW;
    const tpX = width - tpW + 6;
    const tpY = -4;
    ctx.drawImage(tp, tpX, tpY, tpW, tpH);

    if (text.stampText.trim()) {
      ctx.save();
      const stampCenterX = format === 'landscape' ? width * 0.725 : width * 0.715;
      const stampCenterY = format === 'landscape' ? height * 0.068 : height * 0.042;
      ctx.translate(stampCenterX, stampCenterY);
      ctx.rotate((7.2 * Math.PI) / 180);
      const stampFontSize = format === 'landscape' ? 32 : 28;
      ctx.font = `700 ${stampFontSize}px "PT Mono", "Courier New", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(32, 24, 19, 0.88)';
      ctx.fillText(text.stampText.split('').join(' '), 0, 0);
      ctx.restore();
    }
  }

  // 3. Draw selected bosses
  const baseMaxH = format === 'landscape' ? height * 0.68 : height * 0.42;
  const baseMaxW = format === 'landscape' ? width * 0.44 : width * 0.64;

  for (const item of selectedBosses) {
    const img = assets.bossImages.get(item.boss.id);
    if (!img || !img.complete || img.naturalWidth === 0) continue;

    const fitScale = Math.min(baseMaxW / img.naturalWidth, baseMaxH / img.naturalHeight);
    const drawW = img.naturalWidth * fitScale * item.scale;
    const drawH = img.naturalHeight * fitScale * item.scale;
    const cx = item.x * width;
    const cy = item.y * height;

    ctx.save();
    ctx.translate(cx, cy);
    if (item.flipX) {
      ctx.scale(-1, 1);
    }
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 6;
    ctx.shadowOffsetY = 14;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

    if (activeBossId && activeBossId === item.boss.id) {
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(255, 214, 70, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(-drawW / 2, -drawH / 2, drawW, drawH);
    }
    ctx.restore();
  }

  // 4. Bottom gradient scrim for crisp text legibility
  const bottomGrad = ctx.createLinearGradient(0, height * 0.62, 0, height);
  bottomGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  bottomGrad.addColorStop(1, 'rgba(8, 5, 3, 0.62)');
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, height * 0.62, width, height * 0.38);

  // 5. Poster Text Block
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const titleScale = format === 'landscape' ? 1 : 1.18;
  const titleFontSize = Math.round(text.titleSize * titleScale);
  const targetFontSize = Math.round(text.targetSize * titleScale);
  const raiderFontSize = Math.round(text.raiderSize * titleScale);

  const hasRaider = text.raiderText.trim().length > 0;
  const bottomMargin = format === 'landscape' ? 38 : 68;
  const raiderY = height - bottomMargin;
  const targetLines = (text.targetText || '').split('\n').filter((l) => l.length > 0);
  const lineH = targetFontSize * 1.12;
  const targetBlockH = Math.max(1, targetLines.length) * lineH;

  const targetBottomY = hasRaider ? raiderY - raiderFontSize * 0.9 - 14 : height - bottomMargin + 6;
  const targetFirstLineY = targetBottomY - targetBlockH + lineH * 0.5;
  const titleY = targetFirstLineY - lineH * 0.5 - titleFontSize * 0.65 - 8;

  const maxTextWidth = width - 48;

  if (text.titleText.trim()) {
    ctx.font = `800 ${titleFontSize}px "Roboto Slab", Georgia, serif`;
    drawOutlinedText(
      ctx,
      text.titleText,
      width / 2,
      titleY,
      '#f4d98c',
      Math.max(5, titleFontSize * 0.13),
      maxTextWidth
    );
  }

  if (targetLines.length > 0) {
    ctx.font = `900 ${targetFontSize}px "Roboto Slab", Georgia, serif`;
    targetLines.forEach((line, i) => {
      drawOutlinedText(
        ctx,
        line,
        width / 2,
        targetFirstLineY + i * lineH,
        text.targetColor,
        Math.max(6, targetFontSize * 0.14),
        maxTextWidth
      );
    });
  }

  if (text.raiderText.trim()) {
    ctx.font = `600 ${raiderFontSize}px "Inter", Arial, sans-serif`;
    drawOutlinedText(
      ctx,
      text.raiderText,
      width / 2,
      raiderY,
      '#f2dfb6',
      Math.max(3, raiderFontSize * 0.14),
      maxTextWidth
    );
  }
}
