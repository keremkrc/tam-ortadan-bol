/**
 * Pure state & scoring helpers for Daily Mode (UTC seed + streak)
 * and Endless Survival Mode (>= 90.0% accuracy + x2 combo >= 98.0%).
 */

export const DAILY_STORAGE_KEY = 'split50_daily';
export const ENDLESS_STORAGE_KEY = 'split50_endless_best';
export const ENDLESS_THRESHOLD = 90.0;
export const COMBO_THRESHOLD = 98.0;

/**
 * Returns YYYYMMDD in UTC.
 * @param {Date} [date]
 * @returns {string}
 */
export function getUtcDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * Formats YYYYMMDD as YYYY-MM-DD.
 * @param {string} dateKey
 * @returns {string}
 */
export function formatDateKey(dateKey) {
  const s = String(dateKey || '');
  if (!/^\d{8}$/.test(s)) return s;
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

/**
 * Deterministic Daily seed string: DAILY_YYYYMMDD (UTC).
 * @param {Date} [date]
 * @returns {string}
 */
export function getDailySeed(date = new Date()) {
  return `DAILY_${getUtcDateKey(date)}`;
}

/**
 * Returns the UTC YYYYMMDD immediately before the provided YYYYMMDD key.
 * @param {string} dateKey
 * @returns {string}
 */
export function getPreviousUtcDateKey(dateKey) {
  const s = String(dateKey || '');
  if (!/^\d{8}$/.test(s)) return '';
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(4, 6));
  const d = Number(s.slice(6, 8));
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  return getUtcDateKey(prev);
}

/**
 * Milliseconds remaining until next UTC 00:00:00.
 * @param {Date} [now]
 * @returns {number}
 */
export function msUntilNextUtcMidnight(now = new Date()) {
  const next = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, next - now.getTime());
}

/**
 * Formats milliseconds into HH:MM:SS.
 * @param {number} ms
 * @returns {string}
 */
export function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const s = String(totalSeconds % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function resolveStorage(storage) {
  if (storage) return storage;
  return typeof localStorage !== 'undefined' ? localStorage : null;
}

export function defaultDailyState() {
  return {
    lastDate: null,
    streak: 0,
    maxStreak: 0,
    history: [],
    todayResult: null,
  };
}

export function loadDailyState(storage) {
  const store = resolveStorage(storage);
  if (!store) return defaultDailyState();
  try {
    const raw = store.getItem(DAILY_STORAGE_KEY);
    if (!raw) return defaultDailyState();
    const parsed = JSON.parse(raw);
    return {
      lastDate: typeof parsed.lastDate === 'string' ? parsed.lastDate : null,
      streak: Number.isFinite(parsed.streak) ? Math.max(0, parsed.streak) : 0,
      maxStreak: Number.isFinite(parsed.maxStreak)
        ? Math.max(0, parsed.maxStreak)
        : 0,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      todayResult: parsed.todayResult || null,
    };
  } catch {
    return defaultDailyState();
  }
}

export function saveDailyState(state, storage) {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota/private errors
  }
}

export function isDailyCompletedToday(dailyState, todayKey) {
  return Boolean(dailyState && dailyState.lastDate === todayKey);
}

/**
 * Returns active streak if last completed date is today or yesterday UTC; 0 if broken.
 */
export function getEffectiveStreak(dailyState, todayKey) {
  if (!dailyState || !dailyState.lastDate) return 0;
  if (dailyState.lastDate === todayKey) return dailyState.streak || 0;
  if (dailyState.lastDate === getPreviousUtcDateKey(todayKey)) {
    return dailyState.streak || 0;
  }
  return 0;
}

/**
 * Records completion of a Daily 5-round run. Idempotent if already completed on dateKey.
 */
export function recordDailyCompletion(prevState, dateKey, summary) {
  const base = prevState || defaultDailyState();
  if (base.lastDate === dateKey) {
    return base;
  }

  const yesterdayKey = getPreviousUtcDateKey(dateKey);
  const nextStreak =
    base.lastDate === yesterdayKey ? (base.streak || 0) + 1 : 1;
  const nextMax = Math.max(base.maxStreak || 0, nextStreak);

  const entry = {
    date: dateKey,
    avg: summary.avg,
    rounds: Array.isArray(summary.rounds) ? summary.rounds : [],
  };

  const history = Array.isArray(base.history) ? base.history.slice(-59) : [];
  history.push(entry);

  return {
    lastDate: dateKey,
    streak: nextStreak,
    maxStreak: nextMax,
    history,
    todayResult: entry,
  };
}

// --- Endless Mode ---

export function createEndlessRun() {
  return {
    roundsCleared: 0,
    totalScore: 0,
    comboStreak: 0,
    bestCombo: 0,
    gameOver: false,
  };
}

/**
 * Evaluates a single round cut in Endless mode.
 * Survives iff roundAccuracy >= 90.0.
 * Awards x2 multiplier when roundAccuracy >= 98.0.
 */
export function evaluateEndlessRound(run, roundAccuracy) {
  const baseRun = run || createEndlessRun();
  const acc = Math.round(roundAccuracy * 10) / 10;
  const survived = acc >= ENDLESS_THRESHOLD;

  if (!survived) {
    return {
      survived: false,
      isCombo: false,
      multiplier: 1,
      roundPoints: 0,
      nextRun: {
        ...baseRun,
        comboStreak: 0,
        gameOver: true,
      },
    };
  }

  const isCombo = acc >= COMBO_THRESHOLD;
  const multiplier = isCombo ? 2 : 1;
  const roundPoints = Math.round(acc * multiplier * 10) / 10;
  const comboStreak = isCombo ? baseRun.comboStreak + 1 : 0;

  return {
    survived: true,
    isCombo,
    multiplier,
    roundPoints,
    nextRun: {
      roundsCleared: baseRun.roundsCleared + 1,
      totalScore: Math.round((baseRun.totalScore + roundPoints) * 10) / 10,
      comboStreak,
      bestCombo: Math.max(baseRun.bestCombo, comboStreak),
      gameOver: false,
    },
  };
}

export function loadEndlessBest(storage) {
  const store = resolveStorage(storage);
  if (!store) return { bestScore: 0, bestRounds: 0 };
  try {
    const raw = store.getItem(ENDLESS_STORAGE_KEY);
    if (!raw) return { bestScore: 0, bestRounds: 0 };
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'number') {
      return { bestScore: parsed, bestRounds: 0 };
    }
    return {
      bestScore: Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
      bestRounds: Number.isFinite(parsed.bestRounds) ? parsed.bestRounds : 0,
    };
  } catch {
    return { bestScore: 0, bestRounds: 0 };
  }
}

export function saveEndlessBest(best, storage) {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(ENDLESS_STORAGE_KEY, JSON.stringify(best));
  } catch {
    // Ignore storage errors
  }
}
