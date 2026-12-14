/**
 * Generates a 1080x1920 (9:16) Story / WhatsApp shareable PNG card on Canvas
 * showing the game title, mode badge, 5 mini cut previews, final score, and watermark.
 */

import { evaluateCut } from './geometry.js';
import { t } from './i18n.js';
import { formatDateKey } from './modes.js';

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}

function drawPolygon(ctx, pts, ox = 0, oy = 0) {
  if (!pts || pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x + ox, pts[0].y + oy);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x + ox, pts[i].y + oy);
  }
  ctx.closePath();
}

function drawEdges(ctx, edges, ox = 0, oy = 0) {
  if (!edges || edges.length === 0) return;
  ctx.beginPath();
  for (const [a, b] of edges) {
    ctx.moveTo(a.x + ox, a.y + oy);
    ctx.lineTo(b.x + ox, b.y + oy);
  }
  ctx.stroke();
}

function drawMiniPreview(ctx, item, box) {
  const { x, y, w, h } = box;
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const scale = Math.min(w, h) * 0.42;

  const normPts = item.points;
  const theme = item.theme;
  if (!normPts || !theme) return;

  const poly = normPts.map((p) => ({
    x: cx + p.x * scale,
    y: cy + p.y * scale,
  }));

  let cut = null;
  if (item.normP1 && item.normP2) {
    const p1 = { x: cx + item.normP1.x * scale, y: cy + item.normP1.y * scale };
    const p2 = { x: cx + item.normP2.x * scale, y: cy + item.normP2.y * scale };
    const res = evaluateCut(poly, p1, p2, 4);
    if (res && res.valid) cut = res;
  }

  if (!cut) {
    ctx.save();
    drawPolygon(ctx, poly);
    ctx.fillStyle = theme.baseFill;
    ctx.fill();
    ctx.strokeStyle = theme.stroke;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    return;
  }

  const sep = 7;
  const lx = cut.normal.x * sep;
  const ly = cut.normal.y * sep;
  const rx = -cut.normal.x * sep;
  const ry = -cut.normal.y * sep;

  ctx.save();
  drawPolygon(ctx, cut.leftPoly, lx, ly);
  ctx.fillStyle = theme.leftFill;
  ctx.fill();
  ctx.strokeStyle = theme.stroke;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  drawEdges(ctx, cut.leftOriginalEdges, lx, ly);
  drawEdges(ctx, cut.cutSegments, lx, ly);

  drawPolygon(ctx, cut.rightPoly, rx, ry);
  ctx.fillStyle = theme.rightFill;
  ctx.fill();
  ctx.strokeStyle = theme.stroke;
  drawEdges(ctx, cut.rightOriginalEdges, rx, ry);
  drawEdges(ctx, cut.cutSegments, rx, ry);
  ctx.restore();
}

/**
 * Renders the 1080x1920 PNG card onto a newly created (or provided) canvas.
 */
export function renderShareCardCanvas(payload, targetCanvas) {
  const canvas =
    targetCanvas ||
    (typeof document !== 'undefined' ? document.createElement('canvas') : null);
  if (!canvas) {
    throw new Error('Canvas is unavailable in this environment');
  }

  const W = 1080;
  const H = 1920;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const {
    lang = 'tr',
    mode = 'free',
    dateKey = '',
    seed = '',
    avgScore = 0,
    endlessStats = null,
    streak = 0,
    rounds = [],
  } = payload;

  // 1. Background gradient + subtle dots
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.22, 60, W * 0.5, H * 0.45, 1180);
  bg.addColorStop(0, '#18274a');
  bg.addColorStop(0.55, '#0d1528');
  bg.addColorStop(1, '#070b15');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.11)';
  for (let gx = 48; gx < W; gx += 54) {
    for (let gy = 48; gy < H; gy += 54) {
      ctx.fillRect(gx - 2, gy - 2, 4, 4);
    }
  }

  const fontStack =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  // 2. Header Title & Mode Badge
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 62px ${fontStack}`;
  ctx.fillText(t(lang, 'cardTitle'), W * 0.5, 132);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `700 24px ${fontStack}`;
  ctx.fillText(t(lang, 'cardSubtitle'), W * 0.5, 192);

  let modeLabel = '';
  if (mode === 'daily') {
    modeLabel = t(lang, 'cardModeDaily', { date: formatDateKey(dateKey) });
  } else if (mode === 'endless') {
    modeLabel = t(lang, 'cardModeEndless', {
      rounds: endlessStats ? endlessStats.roundsCleared : rounds.length,
    });
  } else {
    modeLabel = t(lang, 'cardModeFree', { seed });
  }

  ctx.font = `800 26px ${fontStack}`;
  const modePillW = Math.max(300, ctx.measureText(modeLabel).width + 64);
  const modePillX = (W - modePillW) * 0.5;
  drawRoundedRect(ctx, modePillX, 240, modePillW, 56, 28);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.stroke();

  ctx.fillStyle = '#bae6fd';
  ctx.fillText(modeLabel, W * 0.5, 269);

  if (mode === 'daily' && streak > 0) {
    const streakLabel = t(lang, 'cardStreakBadge', { n: streak });
    ctx.font = `800 24px ${fontStack}`;
    const sw = Math.max(240, ctx.measureText(streakLabel).width + 54);
    drawRoundedRect(ctx, (W - sw) * 0.5, 314, sw, 48, 24);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.fillText(streakLabel, W * 0.5, 339);
  }

  // 3. Hero Score Panel
  const heroY = mode === 'daily' && streak > 0 ? 394 : 344;
  drawRoundedRect(ctx, 84, heroY, W - 168, 224, 34);
  ctx.fillStyle = 'rgba(23, 35, 61, 0.85)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.stroke();

  const heroValue =
    mode === 'endless' && endlessStats
      ? String(endlessStats.totalScore.toFixed(1))
      : lang === 'tr'
        ? `%${avgScore.toFixed(1)}`
        : `${avgScore.toFixed(1)}%`;

  const heroCaption =
    mode === 'endless'
      ? t(lang, 'cardEndlessLabel', { avg: avgScore.toFixed(1) })
      : t(lang, 'cardAvgLabel');

  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 112px ${fontStack}`;
  ctx.fillText(heroValue, W * 0.5, heroY + 96);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `700 26px ${fontStack}`;
  ctx.fillText(heroCaption, W * 0.5, heroY + 176);

  // 4. Up to 5 Mini Cut Previews
  const previewRounds = rounds.slice(-5);
  const listStartY = heroY + 260;
  const rowH = 186;
  const rowGap = 20;

  previewRounds.forEach((item, idx) => {
    const ry = listStartY + idx * (rowH + rowGap);
    const rx = 84;
    const rw = W - 168;

    drawRoundedRect(ctx, rx, ry, rw, rowH, 26);
    ctx.fillStyle = 'rgba(12, 19, 36, 0.86)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = item.isPerfect
      ? 'rgba(251, 191, 36, 0.65)'
      : 'rgba(148, 163, 184, 0.18)';
    ctx.stroke();

    // Left mini cut canvas box
    drawMiniPreview(ctx, item, {
      x: rx + 24,
      y: ry + 15,
      w: 156,
      h: 156,
    });

    // Middle info
    ctx.textAlign = 'left';
    const textX = rx + 214;
    ctx.fillStyle = item.isPerfect ? '#fde68a' : '#94a3b8';
    ctx.font = `800 24px ${fontStack}`;
    const roundTitle = t(lang, 'cardRoundPrefix', { n: item.round });
    const badgeSuffix = item.isPerfect
      ? ` • ★ ${t(lang, 'perfectBanner')}`
      : item.isCombo
        ? ` • ${t(lang, 'comboBadge')}`
        : '';
    ctx.fillText(roundTitle + badgeSuffix, textX, ry + 62);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 34px ${fontStack}`;
    const splitStr =
      lang === 'tr'
        ? `%${item.leftPct.toFixed(1)}  /  %${item.rightPct.toFixed(1)}`
        : `${item.leftPct.toFixed(1)}%  /  ${item.rightPct.toFixed(1)}%`;
    ctx.fillText(splitStr, textX, ry + 122);

    // Right accuracy pill
    ctx.textAlign = 'right';
    ctx.fillStyle = item.isPerfect
      ? '#fbbf24'
      : item.accuracy >= 94
        ? '#34d399'
        : item.accuracy >= 90
          ? '#f8fafc'
          : '#fb7185';
    ctx.font = `900 48px ${fontStack}`;
    const accText =
      lang === 'tr'
        ? `%${item.accuracy.toFixed(1)}`
        : `${item.accuracy.toFixed(1)}%`;
    ctx.fillText(accText, rx + rw - 34, ry + rowH * 0.52);
  });

  // 5. Footer CTA & URL Watermark
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `700 30px ${fontStack}`;
  ctx.fillText(t(lang, 'cardCta'), W * 0.5, 1756);

  drawRoundedRect(ctx, 210, 1796, W - 420, 62, 31);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.font = `800 28px ${fontStack}`;
  ctx.fillText(t(lang, 'cardWatermark'), W * 0.5, 1828);

  return canvas;
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG export failed'));
    }, 'image/png');
  });
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Shares the PNG card via Web Share API (files) when supported,
 * falling back to downloading the PNG file directly.
 * @returns {Promise<'shared' | 'downloaded' | 'cancelled'>}
 */
export async function shareOrDownloadCard(canvas, { filename, title, text }) {
  const blob = await canvasToPngBlob(canvas);
  const file =
    typeof File !== 'undefined'
      ? new File([blob], filename, { type: 'image/png' })
      : null;

  if (
    file &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    typeof navigator.share === 'function'
  ) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title, text });
        return 'shared';
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to download below
    }
  }

  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
