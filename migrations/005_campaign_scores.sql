CREATE TABLE IF NOT EXISTS hold_still_campaign_scores (
  account_id BIGINT NOT NULL REFERENCES hold_still_accounts(id) ON DELETE CASCADE,
  board TEXT NOT NULL,
  username TEXT NOT NULL,
  chapters INTEGER NOT NULL DEFAULT 0,
  best_seconds DOUBLE PRECISION,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (account_id, board)
);

CREATE INDEX IF NOT EXISTS hold_still_campaign_board ON hold_still_campaign_scores (board, chapters DESC, best_seconds ASC);
