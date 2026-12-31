import { defaultScoreStore, MemoryScoreStore } from '../src/weekly/boardStore.js';
import { betterScore, scorePayload } from '../src/weekly/leaderboard.js';
import { boardForPlayers, GAUNTLET_LEVELS } from '../src/gauntlet/config.js';

export { MemoryScoreStore, defaultScoreStore };

export class PgScoreStore {
  constructor(pool) {
    this.pool = pool;
  }

  async submitWeekly(raw) {
    const score = scorePayload(raw);
    if (!score.accountId) return { ok: false, reason: 'account' };
    const { rows } = await this.pool.query(
      `select depth, clean_escapes as "cleanEscapes", active_ms as "activeMs"
       from hold_still_weekly_scores where account_id = $1 and week = $2 and board = $3`,
      [score.accountId, score.week, score.board],
    );
    const prev = rows[0];
    if (prev && !betterScore(score, prev)) return { ok: true, kept: { ...score, ...prev }, improved: false };
    await this.pool.query(
      `insert into hold_still_weekly_scores
        (account_id, week, board, username, players, depth, clean_escapes, active_ms, seed, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9, now())
       on conflict (account_id, week, board) do update set
         username = excluded.username,
         players = excluded.players,
         depth = excluded.depth,
         clean_escapes = excluded.clean_escapes,
         active_ms = excluded.active_ms,
         seed = excluded.seed,
         updated_at = now()`,
      [score.accountId, score.week, score.board, score.username, score.players, score.depth,
        score.cleanEscapes, score.activeMs, score.seed],
    );
    return { ok: true, kept: score, improved: true };
  }

  async listWeekly(week, board) {
    const { rows } = await this.pool.query(
      `select account_id as "accountId", username, week, board, players, depth,
              clean_escapes as "cleanEscapes", active_ms as "activeMs", seed
       from hold_still_weekly_scores where week = $1 and board = $2
       order by depth desc, clean_escapes desc, active_ms asc`,
      [week, board],
    );
    return rows.map((row, i) => ({ ...row, rank: i + 1 }));
  }

  async submitGauntletDepth({ accountId, username, board, players, depth }) {
    if (!accountId) return { ok: false, reason: 'account' };
    const b = board || boardForPlayers(players);
    const d = Math.max(0, Math.min(GAUNTLET_LEVELS, Math.floor(Number(depth) || 0)));
    const { rows } = await this.pool.query(
      'select depth from hold_still_gauntlet_depth where account_id = $1 and board = $2',
      [accountId, b],
    );
    if (rows[0] && rows[0].depth >= d) {
      return { ok: true, kept: { accountId, username, board: b, depth: rows[0].depth }, improved: false };
    }
    await this.pool.query(
      `insert into hold_still_gauntlet_depth (account_id, board, username, depth, updated_at)
       values ($1,$2,$3,$4, now())
       on conflict (account_id, board) do update set username = excluded.username, depth = excluded.depth, updated_at = now()`,
      [accountId, b, username, d],
    );
    return { ok: true, kept: { accountId, username, board: b, depth: d }, improved: true };
  }

  async listGauntlet(board) {
    const { rows } = await this.pool.query(
      `select account_id as "accountId", username, board, depth
       from hold_still_gauntlet_depth where board = $1 order by depth desc, username asc`,
      [board],
    );
    return rows;
  }

  async submitCampaignScore({ accountId, username, board, players, chapters, bestSeconds }) {
    if (!accountId) return { ok: false, reason: 'account' };
    const b = board || boardForPlayers(players);
    const c = Math.max(0, Math.min(20, Math.floor(Number(chapters) || 0)));
    const t = Number.isFinite(Number(bestSeconds)) ? Math.max(0, Number(bestSeconds)) : null;
    const { rows } = await this.pool.query(
      'select chapters, best_seconds as "bestSeconds" from hold_still_campaign_scores where account_id = $1 and board = $2',
      [accountId, b],
    );
    const prev = rows[0];
    if (prev && (prev.chapters > c || (prev.chapters === c && (prev.bestSeconds ?? 1e9) <= (t ?? 1e9)))) {
      return { ok: true, kept: { accountId, username, board: b, ...prev }, improved: false };
    }
    await this.pool.query(
      `insert into hold_still_campaign_scores (account_id, board, username, chapters, best_seconds, updated_at)
       values ($1,$2,$3,$4,$5, now())
       on conflict (account_id, board) do update set
         username = excluded.username, chapters = excluded.chapters, best_seconds = excluded.best_seconds, updated_at = now()`,
      [accountId, b, username, c, t],
    );
    return { ok: true, kept: { accountId, username, board: b, chapters: c, bestSeconds: t }, improved: true };
  }

  async listCampaign(board) {
    const { rows } = await this.pool.query(
      `select account_id as "accountId", username, board, chapters, best_seconds as "bestSeconds"
       from hold_still_campaign_scores where board = $1
       order by chapters desc, best_seconds asc nulls last, username asc`,
      [board],
    );
    return rows.map((row, i) => ({ ...row, rank: i + 1 }));
  }
}

export function scoreStoreFromAccounts(accountStore) {
  if (accountStore?.pool) return new PgScoreStore(accountStore.pool);
  return defaultScoreStore;
}
