import { utcDateKey } from './day.js';

export function emptyDailyAttempt() {
  return { date: '', scored: false, practice: 0 };
}

export function cleanDailyAttempt(raw) {
  const base = emptyDailyAttempt();
  if (!raw || typeof raw !== 'object') return base;
  return {
    date: typeof raw.date === 'string' ? raw.date.slice(0, 10) : '',
    scored: !!raw.scored,
    practice: Math.max(0, Math.floor(Number(raw.practice) || 0)),
  };
}

export function dailyAttemptForToday(raw, date = utcDateKey()) {
  const cleaned = cleanDailyAttempt(raw);
  if (cleaned.date !== date) return { ...emptyDailyAttempt(), date };
  return cleaned;
}

export function canScoreDaily(raw, date = utcDateKey()) {
  return !dailyAttemptForToday(raw, date).scored;
}
