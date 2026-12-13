import {
  evaluateCut,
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

const DEFAULT_INSTRUCTION = 'Tek çizgiyle tam %50 - %50 böl';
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
const targetBadgeEl = document.getElementById('target-badge');
const instructionEl = document.getElementById('instruction');
const perfectBannerEl = document.getElementById('perfect-banner');
const actionBarEl = document.getElementById('action-bar');
const nextBtnEl = document.getElementById('next-btn');
const muteBtnEl = document.getElementById('mute-btn');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');

const resultsOverlayEl = document.getElementById('results-overlay');
const resultsScoreEl = document.getElementById('results-title');
const targetResultEl = document.getElementById('target-result');
const roundsBreakdownEl = document.getElementById('rounds-breakdown');
const shareBtnEl = document.getElementById('share-btn');
const newGameBtnEl = document.getElementById('new-game-btn');
const toastEl = document.getElementById('toast');

const state = {
  seed: '',
  targetScore: null,
  shapes: [],
  roundIndex: 0,
  phase: 'aiming', // 'aiming' | 'sliced' | 'finished'
  results: [],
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
  rafId: null,
  scoreAnimRafId: null,
};

function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const rawSeed = (params.get('seed') || '').trim();
  const seed = rawSeed.length > 0 ? rawSeed : generateSeed();

  const rawTarget = params.get('target');
  let targetScore = null;
  if (rawTarget !== null && rawTarget.trim() !== '') {
    const parsed = Number(rawTarget);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
      targetScore = Math.round(parsed * 10) / 10;
    }
  }

  return { seed, targetScore };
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

function updateHud() {
  const displayRound = Math.min(state.roundIndex + 1, 5);
  roundLabelEl.textContent = `Tur ${displayRound}/5`;

  const dots = dotsEl.querySelectorAll('.dot');
  dots.forEach((dot, idx) => {
    dot.className = 'dot';
    if (idx < state.results.length) {
      dot.classList.add(state.results[idx].isPerfect ? 'perfect' : 'done');
    } else if (idx === state.roundIndex && state.phase !== 'finished') {
      dot.classList.add('active');
    }
  });

  if (state.targetScore !== null) {
    targetBadgeEl.textContent = `Hedef: %${state.targetScore.toFixed(1)}`;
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

  // Normalized shape fits in [-0.82, 0.82] (span 1.64).
  // Scale so shape fills ~80% of mobile width while staying balanced on desktop.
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

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutSpring(t) {
  const c1 = 1.25;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function vibrate(pattern) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration errors on restricted contexts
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
  const { width, height } = state.view;
  ctx.clearRect(0, 0, width, height);
  drawSubtleGrid();

  const currentShape = state.shapes[state.roundIndex];
  if (!currentShape) return;

  const theme = currentShape.theme;
  const screenPoly = toScreenPoints(currentShape.points);

  const { cx, cy } = state.view;

  if (state.phase === 'aiming') {
    const enterElapsed = Math.max(0, now - state.roundEnterStart);
    const enterT = Math.min(1, enterElapsed / ROUND_ENTER_MS);
    const enterEased = easeOutCubic(enterT);
    const enterScale = 0.86 + 0.14 * enterEased;

    // Base shape with 200ms scale+opacity entry and subtle glow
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

    // Dashed guide line while dragging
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

      // Intersection dots on polygon edges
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

      // Endpoints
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

    // Left half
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

    // Right half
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

    // 250ms slice flash along cut line (bright white/neon glow thinning out)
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

    drawPctLabel(`%${displayLeft.toFixed(1)}`, leftLabelPos, lx, ly, animT);
    drawPctLabel(`%${displayRight.toFixed(1)}`, rightLabelPos, rx, ry, animT);
  }

  // Particles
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
  const maxSliceAnim = Math.max(SPLIT_DURATION_MS, SLICE_FLASH_MS, SCORE_COUNT_MS);
  const animatingSplit =
    state.phase === 'sliced' &&
    now - state.sliceAnimStart < maxSliceAnim + 32;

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

  setInstruction('Şekli baştan sona kes!', 'warn');
  state.warnTimeout = setTimeout(() => {
    if (state.phase === 'aiming') {
      setInstruction(DEFAULT_INSTRUCTION);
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

function handleValidCut(cut) {
  state.phase = 'sliced';
  state.slice = { ...cut, flashLine: buildFlashLine(cut.cutSegments) };
  state.sliceAnimStart = performance.now();
  state.sliceUnlockedAt = state.sliceAnimStart + 420;

  const theme = state.shapes[state.roundIndex].theme;
  state.results.push({
    round: state.roundIndex + 1,
    leftPct: cut.leftPct,
    rightPct: cut.rightPct,
    accuracy: cut.accuracy,
    isPerfect: cut.isPerfect,
    themeName: theme.name,
  });

  playSlice();
  if (cut.isPerfect) {
    playPerfect();
    vibrate([20, 40, 35]);
    perfectBannerEl.classList.remove('hidden');
    setInstruction(`MÜKEMMEL! Doğruluk: %${cut.accuracy.toFixed(1)}`, 'perfect');
    spawnParticles(state.view.cx, state.view.cy, theme.stroke);
  } else {
    vibrate(15);
    perfectBannerEl.classList.add('hidden');
    setInstruction(
      `Tur ${state.roundIndex + 1} Doğruluğu: %${cut.accuracy.toFixed(1)}`,
      cut.accuracy >= 92 ? 'good' : ''
    );
  }

  nextBtnEl.textContent =
    state.roundIndex < 4 ? 'Sonraki Şekil →' : 'Sonuçları Gör';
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

  if (state.roundIndex < 4) {
    state.roundIndex += 1;
    state.phase = 'aiming';
    state.roundEnterStart = performance.now();
    setInstruction(DEFAULT_INSTRUCTION);
    updateHud();
    scheduleRender();
  } else {
    showResults();
  }
}

function computeAverageAccuracy() {
  if (state.results.length === 0) return 0;
  const total = state.results.reduce((acc, r) => acc + r.accuracy, 0);
  return Math.round((total / state.results.length) * 10) / 10;
}

function buildSharePayload(avgScore) {
  const avgStr = avgScore.toFixed(1);
  const url = `${window.location.origin}${window.location.pathname}?seed=${encodeURIComponent(
    state.seed
  )}&target=${avgStr}`;

  const emojis = state.results
    .map((r) => {
      if (r.isPerfect) return '🎯';
      if (r.accuracy >= 94) return '🟩';
      if (r.accuracy >= 84) return '🟨';
      return '🟥';
    })
    .join('');

  const text = `Tam Ortadan Böl (50/50)\nOrtalama: %${avgStr}\n${emojis}\nAynı 5 şekli sen böl:\n${url}`;
  return { url, text };
}

function showToast(msg) {
  clearTimeout(state.toastTimeout);
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  state.toastTimeout = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2000);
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

function animateResultsScore(targetAvg) {
  if (state.scoreAnimRafId) {
    cancelAnimationFrame(state.scoreAnimRafId);
    state.scoreAnimRafId = null;
  }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / SCORE_COUNT_MS);
    const val = targetAvg * easeOutCubic(t);
    resultsScoreEl.textContent = `%${(t >= 1 ? targetAvg : val).toFixed(1)}`;
    if (t < 1) {
      state.scoreAnimRafId = requestAnimationFrame(step);
    } else {
      state.scoreAnimRafId = null;
    }
  };
  resultsScoreEl.textContent = '%0.0';
  state.scoreAnimRafId = requestAnimationFrame(step);
}

function showResults() {
  state.phase = 'finished';
  updateHud();
  playFinish();

  const avg = computeAverageAccuracy();
  animateResultsScore(avg);

  if (state.targetScore !== null) {
    const diff = Math.round((avg - state.targetScore) * 10) / 10;
    targetResultEl.classList.remove('hidden', 'win', 'tie', 'lose');
    if (diff > 0) {
      targetResultEl.classList.add('win');
      targetResultEl.textContent = `Hedefi Geçtin! 🏆 (+%${diff.toFixed(1)})`;
    } else if (diff === 0) {
      targetResultEl.classList.add('tie');
      targetResultEl.textContent = `Hedefle Tam Berabere! 🤝 (%${state.targetScore.toFixed(1)})`;
    } else {
      targetResultEl.classList.add('lose');
      targetResultEl.textContent = `Hedefi Geçemedin (-%${Math.abs(diff).toFixed(1)})`;
    }
  } else {
    targetResultEl.classList.add('hidden');
  }

  roundsBreakdownEl.innerHTML = '';
  for (const r of state.results) {
    const li = document.createElement('li');
    li.className = 'round-row';

    const icon = r.isPerfect
      ? '🎯'
      : r.accuracy >= 94
        ? '🟩'
        : r.accuracy >= 84
          ? '🟨'
          : '🟥';

    const leftSpan = document.createElement('span');
    leftSpan.className = 'round-row-left';
    leftSpan.textContent = `${icon} Tur ${r.round}`;

    const splitSpan = document.createElement('span');
    splitSpan.className = 'round-row-split';
    splitSpan.textContent = `%${r.leftPct.toFixed(1)} / %${r.rightPct.toFixed(1)}`;

    const accSpan = document.createElement('span');
    accSpan.className = 'round-row-acc' + (r.isPerfect ? ' perfect' : '');
    accSpan.textContent = `%${r.accuracy.toFixed(1)}`;

    li.append(leftSpan, splitSpan, accSpan);
    roundsBreakdownEl.appendChild(li);
  }

  resultsOverlayEl.classList.remove('hidden');
}

function startNewGame({ seed, targetScore }) {
  if (state.scoreAnimRafId) {
    cancelAnimationFrame(state.scoreAnimRafId);
    state.scoreAnimRafId = null;
  }
  state.seed = seed;
  state.targetScore = targetScore;
  state.shapes = generateShapes(seed);
  state.roundIndex = 0;
  state.phase = 'aiming';
  state.results = [];
  state.slice = null;
  state.roundEnterStart = performance.now();
  state.particles = [];
  state.drag = { active: false, pointerId: null, start: null, end: null };

  perfectBannerEl.classList.add('hidden');
  actionBarEl.classList.add('is-hidden');
  resultsOverlayEl.classList.add('hidden');
  setInstruction(DEFAULT_INSTRUCTION);
  updateHud();
  updateCanvasMetrics();
  render();
  scheduleRender();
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
    // Ignore if synthetic event without active pointer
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

  handleValidCut(result);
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

shareBtnEl.addEventListener('click', async () => {
  const avg = computeAverageAccuracy();
  const { url, text } = buildSharePayload(avg);
  const isTouch = window.matchMedia('(pointer: coarse)').matches;

  if (isTouch && navigator.share) {
    try {
      await navigator.share({
        title: 'Tam Ortadan Böl (50/50)',
        text,
        url,
      });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  const copied = await copyTextFallback(text);
  showToast(copied ? 'Kopyalandı!' : 'Paylaşım metni hazır');
});

newGameBtnEl.addEventListener('click', () => {
  window.history.replaceState(null, '', window.location.pathname);
  startNewGame({ seed: generateSeed(), targetScore: null });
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

// Read-only state accessor for deterministic automated verification
Object.defineProperty(window, '__GAME_STATE__', {
  get() {
    return {
      seed: state.seed,
      targetScore: state.targetScore,
      roundIndex: state.roundIndex,
      phase: state.phase,
      shapes: state.shapes,
      results: state.results,
      view: state.view,
    };
  },
});

updateMuteIcon();
startNewGame(parseUrlParams());

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
