import { betterScore, rankWeeklyEntries, scorePayload } from './leaderboard.js';
import { boardForPlayers, GAUNTLET_LEVELS } from '../gauntlet/config.js';

function weeklyKey(s) {
  return `${s.week}|${s.board}|${s.accountId}`;
}

export class MemoryScoreStore {
  constructor() {
    this.weekly = new Map();
    this.gauntlet = new Map();
    this.campaign = new Map();
  }

  async submitWeekly(raw) {
    const score = scorePayload(raw);
    if (!score.accountId) return { ok: false, reason: 'account' };
    const key = weeklyKey(score);
    const prev = this.weekly.get(key);
    if (!betterScore(score, prev)) return { ok: true, kept: prev, improved: false };
    this.weekly.set(key, score);
    return { ok: true, kept: score, improved: true };
  }

  async listWeekly(week, board) {
    const rows = [...this.weekly.values()].filter((s) => s.week === week && s.board === board);
    return rankWeeklyEntries(rows);
  }

  async submitGauntletDepth({ accountId, username, board, players, depth }) {
    if (!accountId) return { ok: false, reason: 'account' };
    const b = board || boardForPlayers(players);
    const d = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(depth) || 0)));
    const key = `${b}|${accountId}`;
    const prev = this.gauntlet.get(key);
    if (prev && prev.depth >= d) return { ok: true, kept: prev, improved: false };
    const row = { accountId, username, board: b, depth: d };
    this.gauntlet.set(key, row);
    return { ok: true, kept: row, improved: true };
  }

  async listGauntlet(board) {
    const rows = [...this.gauntlet.values()].filter((s) => s.board === board);
    return rows.sort((a, b) => b.depth - a.depth || String(a.username).localeCompare(String(b.username)));
  }

  async submitCampaignScore({ accountId, username, board, players, chapters, bestSeconds }) {
    if (!accountId) return { ok: false, reason: 'account' };
    const b = board || boardForPlayers(players);
    const c = Math.max(0, Math.min(20, Math.floor(Number(chapters) || 0)));
    const t = Number.isFinite(Number(bestSeconds)) ? Math.max(0, Number(bestSeconds)) : null;
    const key = `${b}|${accountId}`;
    const prev = this.campaign.get(key);
    if (prev && (prev.chapters > c || (prev.chapters === c && (prev.bestSeconds ?? 1e9) <= (t ?? 1e9)))) {
      return { ok: true, kept: prev, improved: false };
    }
    const row = { accountId, username, board: b, chapters: c, bestSeconds: t };
    this.campaign.set(key, row);
    return { ok: true, kept: row, improved: true };
  }

  async listCampaign(board) {
    const rows = [...this.campaign.values()].filter((s) => s.board === board);
    return rows.sort((a, b) => b.chapters - a.chapters
      || (a.bestSeconds ?? 1e9) - (b.bestSeconds ?? 1e9)
      || String(a.username).localeCompare(String(b.username)))
      .map((row, i) => ({ ...row, rank: i + 1 }));
  }
}

export const defaultScoreStore = new MemoryScoreStore();
