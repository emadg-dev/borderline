CREATE TABLE IF NOT EXISTS game_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_run_id TEXT NOT NULL,
  mode_id TEXT NOT NULL,
  rule_id TEXT,
  won INTEGER NOT NULL CHECK (won IN (0, 1)),
  score INTEGER NOT NULL CHECK (score >= 0),
  mistakes_used INTEGER NOT NULL CHECK (mistakes_used >= 0),
  correct_actions INTEGER NOT NULL CHECK (correct_actions >= 0),
  total_actions INTEGER NOT NULL CHECK (total_actions >= correct_actions),
  completed_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, client_run_id)
);

CREATE INDEX IF NOT EXISTS idx_game_runs_user_completed
  ON game_runs(user_id, completed_at DESC);
