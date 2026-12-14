import {
  evaluateCut,
  generateEndlessShape,
  generateSeed,
  generateShapes,
  linePolygonIntersections,
} from './geometry.js';
import {
  isMuted,
  playFinish,
  playInvalid,
  playPerfect,
  playSlice,
  toggleMute,
} from './audio.js';
import {
  detectDefaultLang,
  getSavedLang,
  saveLang,
  t,
} from './i18n.js';
import {
  createEndlessRun,
  evaluateEndlessRound,
  formatCountdown,
  formatDateKey,
  getDailySeed,
  getEffectiveStreak,
  getUtcDateKey,
  isDailyCompletedToday,
  loadDailyState,
  loadEndlessBest,
  msUntilNextUtcMidnight,
  recordDailyCompletion,
  saveDailyState,
  saveEndlessBest,
} from './modes.js';
import {
  renderShareCardCanvas,
  shareOrDownloadCard,
} from './share-card.js';

const SPLIT_DISTANCE = 18;
const SPLIT_DURATION_MS = 280;
const SLICE_FLASH_MS = 250;
const ROUND_ENTER_MS = 200;
const SCORE_COUNT_MS = 300;

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const stageEl = document.getElementById('stage');
const roundLabelEl = document.getElementById('round-label');
const dotsEl = document.getElementById('progress-dots');
const endlessHudEl = document.getElementById('endless-hud');
const endlessScorePillEl = document.getElementById('endless-score-pill');
const endlessBestPillEl = document.getElementById('endless-best-pill');
const comboBadgeEl = document.getElementById('combo-badge');
const streakBadgeEl = document.getElementById('streak-badge');
const targetBadgeEl = document.getElementById('target-badge');
const langBtnEl = document.getElementById('lang-btn');
const muteBtnEl = document.getElementById('mute-btn');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');

const modeTabsEl = document.getElementById('mode-tabs');
const instructionEl = document.getElementById('instruction');
const perfectBannerEl = document.getElementById('perfect-banner');
const actionBarEl = document.getElementById('action-bar');
const nextBtnEl = document.getElementById('next-btn');

const dailyLockPanelEl = document.getElementById('daily-lock-panel');
const dailyLockDateEl = document.getElementById('daily-lock-date');
const dailyLockTitleEl = document.getElementById('daily-lock-title');
const dailyLockScoreLabelEl = document.getElementById('daily-lock-score-label');
const dailyLockScoreEl = document.getElementById('daily-lock-score');
const dailyLockStreakLabelEl = document.getElementById('daily-lock-streak-label');
const dailyLockStreakEl = document.getElementById('daily-lock-streak');
const dailyLockBestLabelEl = document.getElementById('daily-lock-best-label');
const dailyLockBestEl = document.getElementById('daily-lock-best');
const dailyLockCountdownLabelEl = document.getElementById('daily-lock-countdown-label');
const dailyLockCountdownEl = document.getElementById('daily-lock-countdown');
const lockSharePngBtnEl = document.getElementById('lock-share-png-btn');
const lockShareBtnEl = document.getElementById('lock-share-btn');
const lockPlayFreeBtnEl = document.getElementById('lock-play-free-btn');
const lockPlayEndlessBtnEl = document.getElementById('lock-play-endless-btn');

const resultsOverlayEl = document.getElementById('results-overlay');
const resultsEyebrowEl = document.getElementById('results-eyebrow');
const resultsScoreEl = document.getElementById('results-title');
const resultsSubtitleEl = document.getElementById('results-subtitle');
const targetResultEl = document.getElementById('target-result');
const resultsExtraEl = document.getElementById('results-extra');
const roundsBreakdownEl = document.getElementById('rounds-breakdown');
const sharePngBtnEl = document.getElementById('share-png-btn');
const shareBtnEl = document.getElementById('share-btn');
const newGameBtnEl = document.getElementById('new-game-btn');
const toastEl = document.getElementById('toast');

const state = {
  lang: detectDefaultLang(
    typeof navigator !== 'undefined' ? navigator.language : 'en',
    getSavedLang()
  ),
  mode: 'daily', // 'daily' | 'free' | 'endless'
  seed: '',
  dailyDateKey: '',
  targetScore: null,
  shapes: [],
  roundIndex: 0,
  phase: 'aiming', // 'aiming' | 'sliced' | 'finished' | 'locked'
  results: [],
  dailyState: loadDailyState(),
  endlessRun: createEndlessRun(),
  endlessBest: loadEndlessBest(),
  endlessNewRecord: false,
  drag: {
    active: false,
    pointerId: null,
    start: null,
    end: null,
  },
  slice: null,
  sliceAnimStart: 0,
  sliceUnlockedAt: 0,
  roundEnterStart: 0,
  particles: [],
  view: {
    width: 0,
    height: 0,
    dpr: 1,
    cx: 0,
    cy: 0,
    scale: 100,
  },
  warnTimeout: null,
  toastTimeout: null,
  countdownTimerId: null,
  rafId: null,
  scoreAnimRafId: null,
};

function formatPct(num) {
  const val = Number(num).toFixed(1);
  return state.lang === 'tr' ? `%${val}` : `${val}%`;
}

function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const rawSeed = (params.get('seed') || '').trim();
  const hasSeed = rawSeed.length > 0;

  const rawTarget = params.get('target');
  let targetScore = null;
  if (rawTarget !== null && rawTarget.trim() !== '') {
    const parsed = Number(rawTarget);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
      targetScore = Math.round(parsed * 10) / 10;
    }
  }

  return { hasSeed, seed: rawSeed, targetScore };
}

function updateMuteIcon() {
  const muted = isMuted();
  iconSoundOn.classList.toggle('hidden', muted);
  iconSoundOff.classList.toggle('hidden', !muted);
}

function setInstruction(text, tone = '') {
  clearTimeout(state.warnTimeout);
  instructionEl.textContent = text;
  instructionEl.className = 'instruction-bar' + (tone ? ` ${tone}` : '');
}

function getDefaultInstruction() {
  return state.mode === 'endless'
    ? t(state.lang, 'instructionEndless')
    : t(state.lang, 'instructionDefault');
}

function applyTranslations() {
  document.documentElement.lang = state.lang;
  document.title = t(state.lang, 'appTitle');

  langBtnEl.textContent = state.lang.toUpperCase();
  langBtnEl.title = t(state.lang, 'langToggleTitle');
  muteBtnEl.setAttribute('aria-label', t(state.lang, 'muteAria'));
  muteBtnEl.title = t(state.lang, 'muteAria');
  perfectBannerEl.textContent = t(state.lang, 'perfectBanner');

  const tabLabels = {
    daily: t(state.lang, 'modeDaily'),
    free: t(state.lang, 'modeFree'),
    endless: t(state.lang, 'modeEndless'),
  };
  modeTabsEl.querySelectorAll('.mode-tab').forEach((btn) => {
    const m = btn.dataset.mode;
    if (tabLabels[m]) btn.textContent = tabLabels[m];
    btn.classList.toggle('active', m === state.mode);
  });

  // Daily lock panel strings
  dailyLockTitleEl.textContent = t(state.lang, 'dailyLockTitle');
  dailyLockScoreLabelEl.textContent = t(state.lang, 'dailyLockScoreLabel');
  dailyLockStreakLabelEl.textContent = t(state.lang, 'dailyLockStreakLabel');
  dailyLockBestLabelEl.textContent = t(state.lang, 'dailyLockBestLabel');
  dailyLockCountdownLabelEl.textContent = t(
    state.lang,
    'dailyLockCountdownLabel'
  );
  lockSharePngBtnEl.textContent = t(state.lang, 'sharePngBtn');
  lockShareBtnEl.textContent = t(state.lang, 'shareBtnDaily');
  lockPlayFreeBtnEl.textContent = t(state.lang, 'playFreeBtn');
  lockPlayEndlessBtnEl.textContent = t(state.lang, 'playEndlessBtn');

  sharePngBtnEl.textContent = t(state.lang, 'sharePngBtn');
  if (state.mode === 'daily') {
    shareBtnEl.textContent = t(state.lang, 'shareBtnDaily');
    newGameBtnEl.textContent = t(state.lang, 'playFreeBtn');
  } else if (state.mode === 'endless') {
    shareBtnEl.textContent = t(state.lang, 'shareBtnEndless');
    newGameBtnEl.textContent = t(state.lang, 'playAgainBtn');
  } else {
    shareBtnEl.textContent = t(state.lang, 'shareBtnChallenge');
    newGameBtnEl.textContent = t(state.lang, 'newGameBtn');
  }

  updateHud();
  if (state.phase === 'aiming') {
    setInstruction(getDefaultInstruction());
  } else if (state.phase === 'sliced' && state.results.length > 0) {
    const last = state.results[state.results.length - 1];
    updateSlicedInstruction(last);
    updateNextBtnLabel();
  } else if (state.phase === 'locked') {
    setInstruction(t(state.lang, 'dailyLockTitle'), 'good');
    renderDailyLockPanel();
  } else if (state.phase === 'finished') {
    renderResultsContent(false);
  }
}

function updateNextBtnLabel() {
  if (state.mode === 'endless') {
    nextBtnEl.textContent = state.endlessRun.gameOver
      ? t(state.lang, 'seeResultsBtn')
      : t(state.lang, 'nextShapeBtn');
  } else {
    nextBtnEl.textContent =
      state.roundIndex < 4
        ? t(state.lang, 'nextShapeBtn')
        : t(state.lang, 'seeResultsBtn');
  }
}

function updateHud() {
  if (state.mode === 'endless') {
    roundLabelEl.textContent = t(state.lang, 'endlessRoundPill', {
      n: state.roundIndex + 1,
    });
    dotsEl.classList.add('hidden');
    endlessHudEl.classList.remove('hidden');

    endlessScorePillEl.textContent = t(state.lang, 'endlessScoreBadge', {
      score: state.endlessRun.totalScore.toFixed(1),
    });
    endlessBestPillEl.textContent = t(state.lang, 'endlessBestBadge', {
      score: state.endlessBest.bestScore.toFixed(1),
    });

    if (state.endlessRun.comboStreak > 0) {
      comboBadgeEl.textContent = `${t(state.lang, 'comboBadge')} (${
        state.endlessRun.comboStreak
      })`;
      comboBadgeEl.classList.remove('hidden');
    } else {
      comboBadgeEl.classList.add('hidden');
    }
  } else {
    const displayRound = Math.min(state.roundIndex + 1, 5);
    roundLabelEl.textContent = t(state.lang, 'roundPill', { n: displayRound });
    dotsEl.classList.remove('hidden');
    endlessHudEl.classList.add('hidden');

    const dots = dotsEl.querySelectorAll('.dot');
    dots.forEach((dot, idx) => {
      dot.className = 'dot';
      if (idx < state.results.length) {
        dot.classList.add(state.results[idx].isPerfect ? 'perfect' : 'done');
      } else if (idx === state.roundIndex && state.phase !== 'finished') {
        dot.classList.add('active');
      }
    });
  }

  const todayKey = getUtcDateKey();
  const streak = getEffectiveStreak(state.dailyState, todayKey);
  if (streak > 0 && state.mode === 'daily') {
    streakBadgeEl.textContent = `🔥 ${streak}`;
    streakBadgeEl.classList.remove('hidden');
  } else {
    streakBadgeEl.classList.add('hidden');
  }

  if (state.mode === 'free' && state.targetScore !== null) {
    targetBadgeEl.textContent = t(state.lang, 'targetBadge', {
      score: state.targetScore.toFixed(1),
    });
    targetBadgeEl.classList.remove('hidden');
  } else {
    targetBadgeEl.classList.add('hidden');
  }
}

function updateCanvasMetrics() {
  const rect = stageEl.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = Math.max(1, rect.width);
  const h = Math.max(1, rect.height);

  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const minDim = Math.min(w, h);
  const scale = Math.min(minDim * 0.45, 230);

  state.view = {
    width: w,
    height: h,
    dpr,
    cx: w * 0.5,
    cy: h * 0.5,
    scale,
  };
}

function toScreenPoints(normPts) {
  const { cx, cy, scale } = state.view;
  return normPts.map((p) => ({
    x: cx + p.x * scale,
    y: cy + p.y * scale,
  }));
}

function getPointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };
}

function easeOutCubic(tVal) {
  return 1 - Math.pow(1 - tVal, 3);
}

function easeOutSpring(tVal) {
  const c1 = 1.25;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(tVal - 1, 3) + c1 * Math.pow(tVal - 1, 2);
}

function vibrate(pattern) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration errors
    }
  }
}

function spawnParticles(cx, cy, color) {
  const count = 32;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const speed = 1.6 + Math.random() * 4.2;
    state.particles.push({
      x: cx + (Math.random() - 0.5) * 24,
      y: cy + (Math.random() - 0.5) * 24,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.8,
      size: 2.5 + Math.random() * 3.5,
      alpha: 1,
      decay: 0.016 + Math.random() * 0.014,
      color: i % 3 === 0 ? '#fde68a' : i % 2 === 0 ? '#ffffff' : color,
    });
  }
}

function drawPolygonPath(pts, offsetX = 0, offsetY = 0) {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x + offsetX, pts[0].y + offsetY);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x + offsetX, pts[i].y + offsetY);
  }
  ctx.closePath();
}

function drawEdgeSegments(edges, offsetX = 0, offsetY = 0) {
  if (!edges || edges.length === 0) return;
  ctx.beginPath();
  for (const [a, b] of edges) {
    ctx.moveTo(a.x + offsetX, a.y + offsetY);
    ctx.lineTo(b.x + offsetX, b.y + offsetY);
  }
  ctx.stroke();
}

function drawPctLabel(text, pos, offsetX, offsetY, progress) {
  if (progress <= 0.05) return;
  const x = pos.x + offsetX;
  const y = pos.y + offsetY;
  const scale = 0.75 + 0.25 * easeOutCubic(progress);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, progress * 1.4);

  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const metrics = ctx.measureText(text);
  const pillW = Math.max(70, metrics.width + 20);
  const pillH = 30;

  ctx.fillStyle = 'rgba(9, 14, 26, 0.78)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1.25;

  const r = 15;
  ctx.beginPath();
  ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, r);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

function drawSubtleGrid() {
  const { width, height } = state.view;
  const step = 36;
  ctx.save();
  ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
  for (let x = (width % step) * 0.5; x < width; x += step) {
    for (let y = (height % step) * 0.5; y < height; y += step) {
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
  ctx.restore();
}

function render(now = performance.now()) {
  const { width, height, cx, cy } = state.view;
  ctx.clearRect(0, 0, width, height);
  drawSubtleGrid();

  const currentShape = state.shapes[state.roundIndex];
  if (!currentShape || state.phase === 'locked') return;

  const theme = currentShape.theme;
  const screenPoly = toScreenPoints(currentShape.points);

  if (state.phase === 'aiming') {
    const enterElapsed = Math.max(0, now - state.roundEnterStart);
    const enterT = Math.min(1, enterElapsed / ROUND_ENTER_MS);
    const enterEased = easeOutCubic(enterT);
    const enterScale = 0.86 + 0.14 * enterEased;

    ctx.save();
    ctx.globalAlpha = enterEased;
    ctx.translate(cx, cy);
    ctx.scale(enterScale, enterScale);
    ctx.translate(-cx, -cy);

    ctx.save();
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 24;
    drawPolygonPath(screenPoly);
    ctx.fillStyle = theme.baseFill;
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawPolygonPath(screenPoly);
    ctx.strokeStyle = theme.stroke;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    if (state.drag.active && state.drag.start && state.drag.end) {
      const p1 = state.drag.start;
      const p2 = state.drag.end;

      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (Math.hypot(p2.x - p1.x, p2.y - p1.y) > 8) {
        const { hits } = linePolygonIntersections(screenPoly, p1, p2);
        for (const h of hits) {
          if (h.t >= 0 && h.t <= 1) {
            ctx.beginPath();
            ctx.arc(h.x, h.y, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = '#fbbf24';
            ctx.fill();
          }
        }
      }

      for (const pt of [p1, p2]) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }
  } else if (state.slice) {
    const elapsed = Math.max(0, now - state.sliceAnimStart);
    const animT = Math.min(1, elapsed / SPLIT_DURATION_MS);
    const eased = easeOutSpring(animT);
    const offset = SPLIT_DISTANCE * eased;

    const {
      leftPoly,
      rightPoly,
      leftOriginalEdges,
      rightOriginalEdges,
      cutSegments,
      flashLine,
      normal,
      leftPct,
      rightPct,
      leftLabelPos,
      rightLabelPos,
    } = state.slice;

    const lx = normal.x * offset;
    const ly = normal.y * offset;
    const rx = -normal.x * offset;
    const ry = -normal.y * offset;

    ctx.save();
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 18;
    drawPolygonPath(leftPoly, lx, ly);
    ctx.fillStyle = theme.leftFill;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = theme.stroke;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    drawEdgeSegments(leftOriginalEdges, lx, ly);
    drawEdgeSegments(cutSegments, lx, ly);
    ctx.restore();

    ctx.save();
    ctx.shadowColor = theme.glow;
    ctx.shadowBlur = 18;
    drawPolygonPath(rightPoly, rx, ry);
    ctx.fillStyle = theme.rightFill;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = theme.stroke;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    drawEdgeSegments(rightOriginalEdges, rx, ry);
    drawEdgeSegments(cutSegments, rx, ry);
    ctx.restore();

    if (elapsed < SLICE_FLASH_MS && flashLine) {
      const flashT = elapsed / SLICE_FLASH_MS;
      const fade = 1 - easeOutCubic(flashT);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = fade * 0.65;
      ctx.shadowColor = theme.stroke;
      ctx.shadowBlur = 18 * fade;
      ctx.strokeStyle = theme.baseFill;
      ctx.lineWidth = Math.max(0.5, 10 * fade);
      ctx.beginPath();
      ctx.moveTo(flashLine.a.x, flashLine.a.y);
      ctx.lineTo(flashLine.b.x, flashLine.b.y);
      ctx.stroke();

      ctx.globalAlpha = fade * 0.95;
      ctx.shadowBlur = 8 * fade;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.4, 4.5 * fade);
      ctx.beginPath();
      ctx.moveTo(flashLine.a.x, flashLine.a.y);
      ctx.lineTo(flashLine.b.x, flashLine.b.y);
      ctx.stroke();
      ctx.restore();
    }

    const countT = Math.min(1, elapsed / SCORE_COUNT_MS);
    const countEased = easeOutCubic(countT);
    const displayLeft = countT >= 1 ? leftPct : leftPct * countEased;
    const displayRight = countT >= 1 ? rightPct : rightPct * countEased;

    drawPctLabel(formatPct(displayLeft), leftLabelPos, lx, ly, animT);
    drawPctLabel(formatPct(displayRight), rightLabelPos, rx, ry, animT);
  }

  let hasLiveParticles = false;
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.08;
    p.alpha -= p.decay;
    if (p.alpha <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    hasLiveParticles = true;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const animatingEnter =
    state.phase === 'aiming' &&
    now - state.roundEnterStart < ROUND_ENTER_MS + 16;
  const maxSliceAnim = Math.max(
    SPLIT_DURATION_MS,
    SLICE_FLASH_MS,
    SCORE_COUNT_MS
  );
  const animatingSplit =
    state.phase === 'sliced' && now - state.sliceAnimStart < maxSliceAnim + 32;

  if (animatingEnter || animatingSplit || hasLiveParticles) {
    state.rafId = requestAnimationFrame(render);
  } else {
    state.rafId = null;
  }
}

function scheduleRender() {
  if (!state.rafId) {
    state.rafId = requestAnimationFrame(render);
  }
}

function triggerInvalidFeedback() {
  playInvalid();
  vibrate([30, 20, 30]);
  stageEl.classList.remove('shake');
  void stageEl.offsetWidth;
  stageEl.classList.add('shake');

  setInstruction(t(state.lang, 'instructionInvalid'), 'warn');
  state.warnTimeout = setTimeout(() => {
    if (state.phase === 'aiming') {
      setInstruction(getDefaultInstruction());
    }
  }, 1500);
}

function buildFlashLine(cutSegments) {
  if (!cutSegments || cutSegments.length === 0) return null;
  const first = cutSegments[0][0];
  const last = cutSegments[cutSegments.length - 1][1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const len = Math.hypot(dx, dy) || 1;
  const pad = 28;
  return {
    a: { x: first.x - (dx / len) * pad, y: first.y - (dy / len) * pad },
    b: { x: last.x + (dx / len) * pad, y: last.y + (dy / len) * pad },
  };
}

function updateSlicedInstruction(record) {
  if (state.mode === 'endless') {
    if (!record.survived) {
      setInstruction(
        t(state.lang, 'endlessGameOver', { score: record.accuracy.toFixed(1) }),
        'warn'
      );
    } else if (record.isCombo) {
      setInstruction(
        t(state.lang, 'endlessRoundCombo', {
          n: record.round,
          score: record.accuracy.toFixed(1),
          pts: record.roundPoints.toFixed(1),
        }),
        'perfect'
      );
    } else {
      setInstruction(
        t(state.lang, 'endlessRoundSurvived', {
          n: record.round,
          score: record.accuracy.toFixed(1),
          pts: record.roundPoints.toFixed(1),
        }),
        'good'
      );
    }
    return;
  }

  if (record.isPerfect) {
    setInstruction(
      `${t(state.lang, 'perfectBanner')} ${t(state.lang, 'roundAccuracy', {
        n: record.round,
        score: record.accuracy.toFixed(1),
      })}`,
      'perfect'
    );
  } else {
    setInstruction(
      t(state.lang, 'roundAccuracy', {
        n: record.round,
        score: record.accuracy.toFixed(1),
      }),
      record.accuracy >= 92 ? 'good' : ''
    );
  }
}

function handleValidCut(cut, startPt, endPt) {
  state.phase = 'sliced';
  state.slice = { ...cut, flashLine: buildFlashLine(cut.cutSegments) };
  state.sliceAnimStart = performance.now();
  state.sliceUnlockedAt = state.sliceAnimStart + 420;

  const currentShape = state.shapes[state.roundIndex];
  const { cx, cy, scale } = state.view;
  const normP1 = { x: (startPt.x - cx) / scale, y: (startPt.y - cy) / scale };
  const normP2 = { x: (endPt.x - cx) / scale, y: (endPt.y - cy) / scale };

  let record = {
    round: state.roundIndex + 1,
    leftPct: cut.leftPct,
    rightPct: cut.rightPct,
    accuracy: cut.accuracy,
    isPerfect: cut.isPerfect,
    isCombo: false,
    survived: true,
    roundPoints: cut.accuracy,
    points: currentShape.points,
    theme: currentShape.theme,
    normP1,
    normP2,
  };

  if (state.mode === 'endless') {
    const evalRes = evaluateEndlessRound(state.endlessRun, cut.accuracy);
    state.endlessRun = evalRes.nextRun;
    record = {
      ...record,
      survived: evalRes.survived,
      isCombo: evalRes.isCombo,
      roundPoints: evalRes.roundPoints,
    };

    if (evalRes.survived) {
      playSlice();
      if (cut.isPerfect || evalRes.isCombo) {
        playPerfect();
        vibrate([20, 40, 35]);
        perfectBannerEl.classList.remove('hidden');
        spawnParticles(cx, cy, currentShape.theme.stroke);
      } else {
        vibrate(15);
        perfectBannerEl.classList.add('hidden');
      }

      if (state.endlessRun.totalScore > state.endlessBest.bestScore) {
        state.endlessNewRecord = true;
        state.endlessBest = {
          bestScore: state.endlessRun.totalScore,
          bestRounds: Math.max(
            state.endlessBest.bestRounds,
            state.endlessRun.roundsCleared
          ),
        };
        saveEndlessBest(state.endlessBest);
      }
    } else {
      playInvalid();
      vibrate([30, 20, 30]);
      perfectBannerEl.classList.add('hidden');
    }
  } else {
    playSlice();
    if (cut.isPerfect) {
      playPerfect();
      vibrate([20, 40, 35]);
      perfectBannerEl.classList.remove('hidden');
      spawnParticles(cx, cy, currentShape.theme.stroke);
    } else {
      vibrate(15);
      perfectBannerEl.classList.add('hidden');
    }
  }

  state.results.push(record);
  updateSlicedInstruction(record);
  updateNextBtnLabel();
  actionBarEl.classList.remove('is-hidden');
  updateHud();
  scheduleRender();
}

function advanceRound() {
  if (state.phase !== 'sliced') return;

  perfectBannerEl.classList.add('hidden');
  actionBarEl.classList.add('is-hidden');
  state.slice = null;
  state.particles = [];

  if (state.mode === 'endless') {
    if (state.endlessRun.gameOver) {
      showResults();
      return;
    }
    state.roundIndex += 1;
    state.shapes.push(generateEndlessShape(state.seed, state.roundIndex));
    state.phase = 'aiming';
    state.roundEnterStart = performance.now();
    setInstruction(getDefaultInstruction());
    updateHud();
    scheduleRender();
    return;
  }

  if (state.roundIndex < 4) {
    state.roundIndex += 1;
    state.phase = 'aiming';
    state.roundEnterStart = performance.now();
    setInstruction(getDefaultInstruction());
    updateHud();
    scheduleRender();
  } else {
    showResults();
  }
}

function computeAverageAccuracy(resultsList = state.results) {
  if (!resultsList || resultsList.length === 0) return 0;
  const total = resultsList.reduce((acc, r) => acc + r.accuracy, 0);
  return Math.round((total / resultsList.length) * 10) / 10;
}

function buildEmojis(resultsList) {
  return resultsList
    .map((r) => {
      if (r.isPerfect) return '🎯';
      if (r.accuracy >= 94) return '🟩';
      if (r.accuracy >= 90) return '🟨';
      return '🟥';
    })
    .join('');
}

function getShareSourceData() {
  if (
    state.mode === 'daily' &&
    state.dailyState.todayResult &&
    state.results.length === 0
  ) {
    const saved = state.dailyState.todayResult;
    return {
      rounds: saved.rounds || [],
      avg: saved.avg || 0,
      dateKey: saved.date || state.dailyDateKey || getUtcDateKey(),
    };
  }
  return {
    rounds: state.results,
    avg: computeAverageAccuracy(),
    dateKey: state.dailyDateKey || getUtcDateKey(),
  };
}

function buildSharePayload() {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const { rounds, avg, dateKey } = getShareSourceData();
  const avgStr = avg.toFixed(1);
  const emojis = buildEmojis(rounds);

  if (state.mode === 'daily') {
    const streak = getEffectiveStreak(state.dailyState, dateKey);
    const text = t(state.lang, 'shareDailyText', {
      date: formatDateKey(dateKey),
      avg: avgStr,
      streak,
      emojis,
      url: baseUrl,
    });
    return { url: baseUrl, text };
  }

  if (state.mode === 'endless') {
    const text = t(state.lang, 'shareEndlessText', {
      score: state.endlessRun.totalScore.toFixed(1),
      rounds: state.endlessRun.roundsCleared,
      avg: avgStr,
      emojis,
      url: baseUrl,
    });
    return { url: baseUrl, text };
  }

  const url = `${baseUrl}?seed=${encodeURIComponent(
    state.seed
  )}&target=${avgStr}`;
  const text = t(state.lang, 'shareFreeText', {
    avg: avgStr,
    emojis,
    url,
  });
  return { url, text };
}

function showToast(msg) {
  clearTimeout(state.toastTimeout);
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  state.toastTimeout = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2200);
}

async function copyTextFallback(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

function animateResultsScore(targetVal, asPercent) {
  if (state.scoreAnimRafId) {
    cancelAnimationFrame(state.scoreAnimRafId);
    state.scoreAnimRafId = null;
  }
  const start = performance.now();
  const formatVal = (v) =>
    asPercent ? formatPct(v) : v.toFixed(1);

  const step = (now) => {
    const tVal = Math.min(1, (now - start) / SCORE_COUNT_MS);
    const val = targetVal * easeOutCubic(tVal);
    resultsScoreEl.textContent = formatVal(tVal >= 1 ? targetVal : val);
    if (tVal < 1) {
      state.scoreAnimRafId = requestAnimationFrame(step);
    } else {
      state.scoreAnimRafId = null;
    }
  };
  resultsScoreEl.textContent = formatVal(0);
  state.scoreAnimRafId = requestAnimationFrame(step);
}

function startCountdownTimer() {
  clearInterval(state.countdownTimerId);
  const updateCountdownText = () => {
    const text = formatCountdown(msUntilNextUtcMidnight());
    dailyLockCountdownEl.textContent = text;
    if (state.phase === 'finished' && state.mode === 'daily') {
      const todayKey = state.dailyDateKey || getUtcDateKey();
      const streak = getEffectiveStreak(state.dailyState, todayKey);
      resultsExtraEl.textContent = `${t(state.lang, 'dailyStreakMeta', {
        streak,
        max: state.dailyState.maxStreak || streak,
      })} • ${t(state.lang, 'dailyCountdownMeta', { time: text })}`;
    }
  };
  updateCountdownText();
  state.countdownTimerId = setInterval(updateCountdownText, 1000);
}

function stopCountdownTimer() {
  clearInterval(state.countdownTimerId);
  state.countdownTimerId = null;
}

function renderDailyLockPanel() {
  const todayKey = state.dailyDateKey || getUtcDateKey();
  const saved = state.dailyState.todayResult;
  const avg = saved ? saved.avg : 0;
  const streak = getEffectiveStreak(state.dailyState, todayKey);
  const maxStreak = state.dailyState.maxStreak || streak;

  dailyLockDateEl.textContent = formatDateKey(todayKey);
  dailyLockScoreEl.textContent = formatPct(avg);
  dailyLockStreakEl.textContent = `🔥 ${streak}`;
  dailyLockBestEl.textContent = String(maxStreak);
  startCountdownTimer();
}

function renderResultsContent(animate = true) {
  const avg = computeAverageAccuracy();
  const isEndless = state.mode === 'endless';

  if (state.mode === 'daily') {
    resultsEyebrowEl.textContent = t(state.lang, 'resultsEyebrowDaily');
    resultsSubtitleEl.textContent = t(state.lang, 'resultsSubtitleAvg');
    shareBtnEl.textContent = t(state.lang, 'shareBtnDaily');
    newGameBtnEl.textContent = t(state.lang, 'playFreeBtn');
  } else if (isEndless) {
    resultsEyebrowEl.textContent = t(state.lang, 'resultsEyebrowEndless');
    resultsSubtitleEl.textContent = t(state.lang, 'resultsSubtitleEndless', {
      rounds: state.endlessRun.roundsCleared,
    });
    shareBtnEl.textContent = t(state.lang, 'shareBtnEndless');
    newGameBtnEl.textContent = t(state.lang, 'playAgainBtn');
  } else {
    resultsEyebrowEl.textContent = t(state.lang, 'resultsEyebrowFree');
    resultsSubtitleEl.textContent = t(state.lang, 'resultsSubtitleAvg');
    shareBtnEl.textContent = t(state.lang, 'shareBtnChallenge');
    newGameBtnEl.textContent = t(state.lang, 'newGameBtn');
  }

  sharePngBtnEl.textContent = t(state.lang, 'sharePngBtn');

  const heroTarget = isEndless ? state.endlessRun.totalScore : avg;
  if (animate) {
    animateResultsScore(heroTarget, !isEndless);
  } else {
    resultsScoreEl.textContent = isEndless
      ? heroTarget.toFixed(1)
      : formatPct(heroTarget);
  }

  if (state.mode === 'free' && state.targetScore !== null) {
    const diff = Math.round((avg - state.targetScore) * 10) / 10;
    targetResultEl.classList.remove('hidden', 'win', 'tie', 'lose');
    if (diff > 0) {
      targetResultEl.classList.add('win');
      targetResultEl.textContent = t(state.lang, 'targetWin', {
        diff: diff.toFixed(1),
      });
    } else if (diff === 0) {
      targetResultEl.classList.add('tie');
      targetResultEl.textContent = t(state.lang, 'targetTie', {
        target: state.targetScore.toFixed(1),
      });
    } else {
      targetResultEl.classList.add('lose');
      targetResultEl.textContent = t(state.lang, 'targetLose', {
        diff: Math.abs(diff).toFixed(1),
      });
    }
  } else if (isEndless && state.endlessNewRecord && state.endlessRun.totalScore > 0) {
    targetResultEl.classList.remove('hidden', 'win', 'tie', 'lose');
    targetResultEl.classList.add('win');
    targetResultEl.textContent = t(state.lang, 'endlessNewRecord', {
      score: state.endlessRun.totalScore.toFixed(1),
    });
  } else {
    targetResultEl.classList.add('hidden');
  }

  if (state.mode === 'daily') {
    resultsExtraEl.classList.remove('hidden');
    startCountdownTimer();
  } else if (isEndless) {
    resultsExtraEl.classList.remove('hidden');
    resultsExtraEl.textContent = t(state.lang, 'endlessSummaryMeta', {
      avg: avg.toFixed(1),
      combo: state.endlessRun.bestCombo > 0 ? 2 : 1,
      best: state.endlessBest.bestScore.toFixed(1),
    });
  } else {
    resultsExtraEl.classList.add('hidden');
  }

  roundsBreakdownEl.innerHTML = '';
  const listToRender = isEndless ? state.results.slice(-5) : state.results;
  for (const r of listToRender) {
    const li = document.createElement('li');
    li.className = 'round-row';

    const icon = r.isPerfect
      ? '🎯'
      : r.accuracy >= 94
        ? '🟩'
        : r.accuracy >= 90
          ? '🟨'
          : '🟥';

    const leftSpan = document.createElement('span');
    leftSpan.className = 'round-row-left';
    leftSpan.textContent = `${icon} ${t(state.lang, 'roundRowLabel', {
      n: r.round,
    })}`;

    const splitSpan = document.createElement('span');
    splitSpan.className = 'round-row-split';
    splitSpan.textContent = `${formatPct(r.leftPct)} / ${formatPct(
      r.rightPct
    )}`;

    const accSpan = document.createElement('span');
    accSpan.className = 'round-row-acc' + (r.isPerfect ? ' perfect' : '');
    accSpan.textContent = formatPct(r.accuracy);

    li.append(leftSpan, splitSpan, accSpan);
    roundsBreakdownEl.appendChild(li);
  }
}

function showResults() {
  state.phase = 'finished';
  playFinish();

  if (state.mode === 'daily') {
    const avg = computeAverageAccuracy();
    const dateKey = state.dailyDateKey || getUtcDateKey();
    state.dailyState = recordDailyCompletion(state.dailyState, dateKey, {
      avg,
      rounds: state.results.map((r) => ({
        round: r.round,
        leftPct: r.leftPct,
        rightPct: r.rightPct,
        accuracy: r.accuracy,
        isPerfect: r.isPerfect,
        points: r.points,
        theme: r.theme,
        normP1: r.normP1,
        normP2: r.normP2,
      })),
    });
    saveDailyState(state.dailyState);
  }

  updateHud();
  renderResultsContent(true);
  resultsOverlayEl.classList.remove('hidden');
}

function startMode(mode, opts = {}) {
  if (state.scoreAnimRafId) {
    cancelAnimationFrame(state.scoreAnimRafId);
    state.scoreAnimRafId = null;
  }
  stopCountdownTimer();

  state.mode = mode;
  state.roundIndex = 0;
  state.results = [];
  state.slice = null;
  state.particles = [];
  state.drag = { active: false, pointerId: null, start: null, end: null };
  state.endlessRun = createEndlessRun();
  state.endlessNewRecord = false;
  state.endlessBest = loadEndlessBest();

  perfectBannerEl.classList.add('hidden');
  actionBarEl.classList.add('is-hidden');
  resultsOverlayEl.classList.add('hidden');
  dailyLockPanelEl.classList.add('hidden');

  if (mode === 'daily') {
    const todayKey = getUtcDateKey();
    state.dailyDateKey = todayKey;
    state.dailyState = loadDailyState();
    state.seed = getDailySeed();
    state.targetScore = null;
    state.shapes = generateShapes(state.seed);

    if (isDailyCompletedToday(state.dailyState, todayKey)) {
      state.phase = 'locked';
      dailyLockPanelEl.classList.remove('hidden');
      renderDailyLockPanel();
      applyTranslations();
      updateCanvasMetrics();
      render();
      return;
    }
  } else if (mode === 'endless') {
    state.seed = opts.seed || generateSeed();
    state.targetScore = null;
    state.shapes = [generateEndlessShape(state.seed, 0)];
  } else {
    state.seed = opts.seed || generateSeed();
    state.targetScore =
      opts.targetScore !== undefined ? opts.targetScore : null;
    state.shapes = generateShapes(state.seed);
  }

  state.phase = 'aiming';
  state.roundEnterStart = performance.now();
  applyTranslations();
  updateCanvasMetrics();
  render();
  scheduleRender();
}

async function handleShareText() {
  const { url, text } = buildSharePayload();
  const isTouch = window.matchMedia('(pointer: coarse)').matches;

  if (isTouch && navigator.share) {
    try {
      await navigator.share({
        title: t(state.lang, 'appTitle'),
        text,
        url,
      });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  const copied = await copyTextFallback(text);
  showToast(
    copied ? t(state.lang, 'toastCopied') : t(state.lang, 'toastShareReady')
  );
}

async function handleSharePngCard() {
  const { rounds, avg, dateKey } = getShareSourceData();
  const streak =
    state.mode === 'daily'
      ? getEffectiveStreak(state.dailyState, dateKey)
      : 0;

  const cardCanvas = renderShareCardCanvas({
    lang: state.lang,
    mode: state.mode,
    dateKey,
    seed: state.seed,
    avgScore: avg,
    endlessStats: state.mode === 'endless' ? state.endlessRun : null,
    streak,
    rounds,
  });

  const suffix =
    state.mode === 'daily'
      ? dateKey
      : state.mode === 'endless'
        ? `endless-${state.endlessRun.roundsCleared}`
        : state.seed;

  const { text } = buildSharePayload();
  const outcome = await shareOrDownloadCard(cardCanvas, {
    filename: `split50-${suffix}.png`,
    title: t(state.lang, 'appTitle'),
    text,
  });

  if (outcome === 'downloaded') {
    showToast(t(state.lang, 'toastPngDownloaded'));
  } else if (outcome === 'shared') {
    showToast(t(state.lang, 'toastPngShared'));
  }
}

// Pointer controls on canvas
canvas.addEventListener('pointerdown', (e) => {
  if (state.phase === 'sliced') {
    if (performance.now() >= state.sliceUnlockedAt) {
      advanceRound();
    }
    return;
  }
  if (state.phase !== 'aiming') return;

  e.preventDefault();
  const pos = getPointerPos(e);
  state.drag = {
    active: true,
    pointerId: e.pointerId,
    start: pos,
    end: pos,
  };
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // Ignore if synthetic event
  }
  scheduleRender();
});

canvas.addEventListener('pointermove', (e) => {
  if (!state.drag.active || e.pointerId !== state.drag.pointerId) return;
  e.preventDefault();
  state.drag.end = getPointerPos(e);
  scheduleRender();
});

function finishPointerDrag(e) {
  if (!state.drag.active || e.pointerId !== state.drag.pointerId) return;
  e.preventDefault();

  const start = state.drag.start;
  const end = getPointerPos(e);
  state.drag = { active: false, pointerId: null, start: null, end: null };

  if (state.phase !== 'aiming') return;

  const currentShape = state.shapes[state.roundIndex];
  const screenPoly = toScreenPoints(currentShape.points);
  const result = evaluateCut(screenPoly, start, end, 20);

  if (!result.valid) {
    triggerInvalidFeedback();
    scheduleRender();
    return;
  }

  handleValidCut(result, start, end);
}

canvas.addEventListener('pointerup', finishPointerDrag);
canvas.addEventListener('pointercancel', () => {
  state.drag = { active: false, pointerId: null, start: null, end: null };
  scheduleRender();
});

nextBtnEl.addEventListener('click', advanceRound);

muteBtnEl.addEventListener('click', () => {
  toggleMute();
  updateMuteIcon();
});

langBtnEl.addEventListener('click', () => {
  state.lang = state.lang === 'tr' ? 'en' : 'tr';
  saveLang(state.lang);
  applyTranslations();
  render();
});

modeTabsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.mode-tab');
  if (!btn) return;
  const targetMode = btn.dataset.mode;
  if (!targetMode || targetMode === state.mode) return;
  if (window.location.search) {
    window.history.replaceState(null, '', window.location.pathname);
  }
  startMode(targetMode);
});

shareBtnEl.addEventListener('click', handleShareText);
sharePngBtnEl.addEventListener('click', handleSharePngCard);
lockShareBtnEl.addEventListener('click', handleShareText);
lockSharePngBtnEl.addEventListener('click', handleSharePngCard);

lockPlayFreeBtnEl.addEventListener('click', () => startMode('free'));
lockPlayEndlessBtnEl.addEventListener('click', () => startMode('endless'));

newGameBtnEl.addEventListener('click', () => {
  if (window.location.search) {
    window.history.replaceState(null, '', window.location.pathname);
  }
  if (state.mode === 'daily') {
    startMode('free');
  } else if (state.mode === 'endless') {
    startMode('endless');
  } else {
    startMode('free', { seed: generateSeed(), targetScore: null });
  }
});

window.addEventListener('keydown', (e) => {
  if (state.phase === 'sliced' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    advanceRound();
  }
});

if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(() => {
    updateCanvasMetrics();
    render();
    scheduleRender();
  });
  ro.observe(stageEl);
} else {
  window.addEventListener('resize', () => {
    updateCanvasMetrics();
    render();
    scheduleRender();
  });
}

Object.defineProperty(window, '__GAME_STATE__', {
  get() {
    return {
      mode: state.mode,
      lang: state.lang,
      seed: state.seed,
      targetScore: state.targetScore,
      roundIndex: state.roundIndex,
      phase: state.phase,
      shapes: state.shapes,
      results: state.results,
      dailyState: state.dailyState,
      endlessRun: state.endlessRun,
      view: state.view,
    };
  },
});

updateMuteIcon();
const initialParams = parseUrlParams();
if (initialParams.hasSeed) {
  startMode('free', {
    seed: initialParams.seed,
    targetScore: initialParams.targetScore,
  });
} else {
  startMode('daily');
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
