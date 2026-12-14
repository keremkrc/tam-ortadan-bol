/**
 * Lightweight zero-dependency i18n dictionary and helpers (TR / EN).
 */

export const SUPPORTED_LANGS = ['tr', 'en'];
export const LANG_STORAGE_KEY = 'split50_lang';

export const TRANSLATIONS = {
  tr: {
    appTitle: 'Tam Ortadan Böl (50/50)',
    modeDaily: 'Günlük',
    modeFree: 'Serbest',
    modeEndless: 'Sonsuz',
    roundPill: 'Tur {n}/5',
    endlessRoundPill: 'Tur #{n}',
    targetBadge: 'Hedef: %{score}',
    endlessScoreBadge: 'Skor: {score}',
    endlessBestBadge: 'Rekor: {score}',
    comboBadge: 'x2 KOMBO',
    muteAria: 'Sesi aç veya kapat',
    langToggleTitle: 'Dili değiştir (TR / EN)',
    instructionDefault: 'Tek çizgiyle tam %50 - %50 böl',
    instructionEndless: 'Devam etmek için en az %90.0 doğruluk yap!',
    instructionInvalid: 'Şekli baştan sona kes!',
    perfectBanner: 'MÜKEMMEL!',
    roundAccuracy: 'Tur {n} Doğruluğu: %{score}',
    endlessRoundSurvived: 'Tur #{n} Geçildi: %{score} (+{pts} puan)',
    endlessRoundCombo: 'x2 KOMBO! Tur #{n}: %{score} (+{pts} puan)',
    endlessGameOver: '%90.0 altı! (%{score}) Oyun bitti',
    nextShapeBtn: 'Sonraki Şekil →',
    seeResultsBtn: 'Sonuçları Gör',
    resultsEyebrowDaily: 'Günlük Seri Tamamlandı',
    resultsEyebrowFree: '5 Tur Tamamlandı',
    resultsEyebrowEndless: 'Sonsuz Mod Bitti',
    resultsSubtitleAvg: 'Ortalama Doğruluk',
    resultsSubtitleEndless: 'Toplam Skor ({rounds} tur geçildi)',
    targetWin: 'Hedefi Geçtin! 🏆 (+%{diff})',
    targetTie: 'Hedefle Tam Berabere! 🤝 (%{target})',
    targetLose: 'Hedefi Geçemedin (-%{diff})',
    endlessNewRecord: 'Yeni Rekor! 🏆 ({score} puan)',
    endlessSummaryMeta: 'Ortalama: %{avg} • En İyi Kombo: {combo}x • Rekor: {best}',
    dailyCountdownMeta: 'Yeni Günlük: {time}',
    dailyStreakMeta: 'Seri: 🔥 {streak} • En İyi Seri: {max}',
    roundRowLabel: 'Tur {n}',
    shareBtnChallenge: 'Arkadaşına Meydan Oku',
    shareBtnDaily: 'Sonucu Paylaş',
    shareBtnEndless: 'Skoru Paylaş',
    sharePngBtn: 'Hikaye Kartı (PNG)',
    newGameBtn: 'Yeni Oyun',
    playAgainBtn: 'Tekrar Oyna',
    playFreeBtn: 'Serbest Oyna',
    playEndlessBtn: 'Sonsuz Oyna',
    dailyLockTitle: 'Bugünün Günlük Turunu Tamamladın!',
    dailyLockScoreLabel: 'Bugünkü Ortalama',
    dailyLockStreakLabel: 'Güncel Seri',
    dailyLockBestLabel: 'En İyi Seri',
    dailyLockCountdownLabel: 'Sonraki Günlük',
    toastCopied: 'Kopyalandı!',
    toastShareReady: 'Paylaşım metni hazır',
    toastPngDownloaded: 'PNG Kartı İndirildi!',
    toastPngShared: 'Kart paylaşıldı!',
    shareDailyText:
      'Tam Ortadan Böl (50/50) • Günlük {date}\nOrtalama: %{avg} | Seri: 🔥 {streak}\n{emojis}\nSen de oyna:\n{url}',
    shareFreeText:
      'Tam Ortadan Böl (50/50)\nOrtalama: %{avg}\n{emojis}\nAynı 5 şekli sen böl:\n{url}',
    shareEndlessText:
      'Tam Ortadan Böl (50/50) • Sonsuz Mod\nSkor: {score} ({rounds} tur, Ort. %{avg})\n{emojis}\nSen de dene:\n{url}',
    cardTitle: 'TAM ORTADAN BÖL',
    cardSubtitle: '50 / 50 KESİM MEYDAN OKUMASI',
    cardModeDaily: 'GÜNLÜK • {date}',
    cardModeFree: 'SERBEST • {seed}',
    cardModeEndless: 'SONSUZ • {rounds} TUR',
    cardStreakBadge: '🔥 {n} GÜNLÜK SERİ',
    cardAvgLabel: 'ORTALAMA DOĞRULUK',
    cardEndlessLabel: 'TOPLAM SKOR • ORT. %{avg}',
    cardRoundPrefix: 'TUR {n}',
    cardWatermark: 'keremkrc.github.io/tam-ortadan-bol',
    cardCta: 'Tek çizgiyle tam %50-%50 bölebilir misin?',
  },
  en: {
    appTitle: 'Split 50/50',
    modeDaily: 'Daily',
    modeFree: 'Free',
    modeEndless: 'Endless',
    roundPill: 'Round {n}/5',
    endlessRoundPill: 'Round #{n}',
    targetBadge: 'Target: {score}%',
    endlessScoreBadge: 'Score: {score}',
    endlessBestBadge: 'Best: {score}',
    comboBadge: 'x2 COMBO',
    muteAria: 'Toggle sound',
    langToggleTitle: 'Switch language (TR / EN)',
    instructionDefault: 'Split the shape 50% - 50% with one line',
    instructionEndless: 'Score at least 90.0% accuracy to survive!',
    instructionInvalid: 'Slice all the way through!',
    perfectBanner: 'PERFECT!',
    roundAccuracy: 'Round {n} Accuracy: {score}%',
    endlessRoundSurvived: 'Round #{n} Cleared: {score}% (+{pts} pts)',
    endlessRoundCombo: 'x2 COMBO! Round #{n}: {score}% (+{pts} pts)',
    endlessGameOver: 'Under 90.0%! ({score}%) Game over',
    nextShapeBtn: 'Next Shape →',
    seeResultsBtn: 'See Results',
    resultsEyebrowDaily: 'Daily Challenge Complete',
    resultsEyebrowFree: '5 Rounds Complete',
    resultsEyebrowEndless: 'Endless Run Over',
    resultsSubtitleAvg: 'Average Accuracy',
    resultsSubtitleEndless: 'Total Score ({rounds} rounds cleared)',
    targetWin: 'Target Beaten! 🏆 (+{diff}%)',
    targetTie: 'Exact Tie! 🤝 ({target}%)',
    targetLose: 'Missed Target (-{diff}%)',
    endlessNewRecord: 'New High Score! 🏆 ({score} pts)',
    endlessSummaryMeta: 'Avg: {avg}% • Best Combo: {combo}x • Best: {best}',
    dailyCountdownMeta: 'Next Daily: {time}',
    dailyStreakMeta: 'Streak: 🔥 {streak} • Best Streak: {max}',
    roundRowLabel: 'Round {n}',
    shareBtnChallenge: 'Challenge a Friend',
    shareBtnDaily: 'Share Result',
    shareBtnEndless: 'Share Score',
    sharePngBtn: 'Story Card (PNG)',
    newGameBtn: 'New Game',
    playAgainBtn: 'Play Again',
    playFreeBtn: 'Play Free',
    playEndlessBtn: 'Play Endless',
    dailyLockTitle: "You Completed Today's Daily!",
    dailyLockScoreLabel: "Today's Average",
    dailyLockStreakLabel: 'Current Streak',
    dailyLockBestLabel: 'Best Streak',
    dailyLockCountdownLabel: 'Next Daily',
    toastCopied: 'Copied!',
    toastShareReady: 'Share text ready',
    toastPngDownloaded: 'PNG Card Downloaded!',
    toastPngShared: 'Card shared!',
    shareDailyText:
      'Split 50/50 • Daily {date}\nAverage: {avg}% | Streak: 🔥 {streak}\n{emojis}\nPlay today:\n{url}',
    shareFreeText:
      'Split 50/50\nAverage: {avg}%\n{emojis}\nTry the exact same 5 shapes:\n{url}',
    shareEndlessText:
      'Split 50/50 • Endless Mode\nScore: {score} ({rounds} rounds, Avg {avg}%)\n{emojis}\nBeat my run:\n{url}',
    cardTitle: 'SPLIT 50/50',
    cardSubtitle: 'ONE-LINE PRECISION CHALLENGE',
    cardModeDaily: 'DAILY • {date}',
    cardModeFree: 'FREE • {seed}',
    cardModeEndless: 'ENDLESS • {rounds} ROUNDS',
    cardStreakBadge: '🔥 {n} DAY STREAK',
    cardAvgLabel: 'AVERAGE ACCURACY',
    cardEndlessLabel: 'TOTAL SCORE • AVG {avg}%',
    cardRoundPrefix: 'ROUND {n}',
    cardWatermark: 'keremkrc.github.io/tam-ortadan-bol',
    cardCta: 'Can you slice an exact 50%-50% split?',
  },
};

export function detectDefaultLang(navLang, storedLang) {
  if (storedLang === 'tr' || storedLang === 'en') {
    return storedLang;
  }
  const normalized = String(navLang || '').toLowerCase();
  return normalized.startsWith('tr') ? 'tr' : 'en';
}

export function getSavedLang(storage) {
  const store =
    storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return null;
  try {
    const val = store.getItem(LANG_STORAGE_KEY);
    return val === 'tr' || val === 'en' ? val : null;
  } catch {
    return null;
  }
}

export function saveLang(lang, storage) {
  if (lang !== 'tr' && lang !== 'en') return;
  const store =
    storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return;
  try {
    store.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function t(lang, key, params = {}) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.tr;
  const fallback = TRANSLATIONS.tr;
  let template = dict[key] !== undefined ? dict[key] : fallback[key];
  if (template === undefined) return key;

  return String(template).replace(/\{(\w+)\}/g, (_, token) =>
    params[token] !== undefined ? String(params[token]) : `{${token}}`
  );
}
