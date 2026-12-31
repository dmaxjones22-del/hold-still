import { boardForPlayers, GAUNTLET_LEVELS } from '../gauntlet/config.js';
import { weekNumber } from './week.js';

export function weeklyTrophyId(week, rank) {
  return `trophy_week_${Math.floor(week)}_r${Math.floor(rank)}`;
}

export function weeklyBadgeId(week) {
  return `week_${Math.floor(week)}_top10`;
}

export function parseWeeklyTrophyId(id) {
  const m = /^trophy_week_(\d+)_r(\d+)$/.exec(String(id ?? ''));
  if (!m) return null;
  return { week: Number(m[1]), rank: Number(m[2]) };
}

export function weeklyTrophyDef(week, rank) {
  return {
    id: weeklyTrophyId(week, rank),
    monster: `Week ${week} · #${rank}`,
    kind: 'weekly',
    weekly: true,
    week,
    rank,
    beaten: null,
    conquered: null,
  };
}

export function compareWeeklyScores(a, b) {
  const depth = (b.depth || 0) - (a.depth || 0);
  if (depth) return depth;
  const clean = (b.cleanEscapes || 0) - (a.cleanEscapes || 0);
  if (clean) return clean;
  return (a.activeMs || 0) - (b.activeMs || 0);
}

export function rankWeeklyEntries(entries) {
  return [...entries].sort(compareWeeklyScores).map((e, i) => ({ ...e, rank: i + 1 }));
}

export function awardTop10(week, entries) {
  return rankWeeklyEntries(entries).slice(0, 10).map((e) => ({
    accountId: e.accountId,
    username: e.username,
    board: e.board,
    depth: e.depth,
    rank: e.rank,
    badgeId: weeklyBadgeId(week),
    trophyId: weeklyTrophyId(week, e.rank),
    trophy: weeklyTrophyDef(week, e.rank),
  }));
}

export function betterScore(incoming, stored) {
  if (!stored) return true;
  return compareWeeklyScores(incoming, stored) < 0;
}

export function scorePayload({
  accountId, username, week, board, players, depth, cleanEscapes, activeMs, seed,
}) {
  const w = Math.max(1, Math.floor(Number(week) || weekNumber()));
  const d = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(depth) || 0)));
  return {
    accountId,
    username: String(username || '').slice(0, 24),
    week: w,
    board: board || boardForPlayers(players),
    players: Math.min(4, Math.max(1, Math.floor(Number(players) || 1))),
    depth: d,
    cleanEscapes: Math.max(0, Math.floor(Number(cleanEscapes) || 0)),
    activeMs: Math.max(0, Math.floor(Number(activeMs) || 0)),
    seed: seed ?? null,
  };
}
