CREATE TABLE IF NOT EXISTS hold_still_weekly_scores (
  account_id BIGINT NOT NULL REFERENCES hold_still_accounts(id) ON DELETE CASCADE,
  week INTEGER NOT NULL,
  board TEXT NOT NULL,
  username TEXT NOT NULL,
  players INTEGER NOT NULL DEFAULT 1,
  depth INTEGER NOT NULL DEFAULT 0,
  clean_escapes INTEGER NOT NULL DEFAULT 0,
  active_ms INTEGER NOT NULL DEFAULT 0,
  seed BIGINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (account_id, week, board)
);

CREATE INDEX IF NOT EXISTS hold_still_weekly_board ON hold_still_weekly_scores (week, board, depth DESC, clean_escapes DESC, active_ms ASC);

CREATE TABLE IF NOT EXISTS hold_still_gauntlet_depth (
  account_id BIGINT NOT NULL REFERENCES hold_still_accounts(id) ON DELETE CASCADE,
  board TEXT NOT NULL,
  username TEXT NOT NULL,
  depth INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (account_id, board)
);

CREATE INDEX IF NOT EXISTS hold_still_gauntlet_board ON hold_still_gauntlet_depth (board, depth DESC);
