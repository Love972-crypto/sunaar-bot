CREATE TABLE IF NOT EXISTS learning_models (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  status TEXT NOT NULL CHECK (status IN ('candidate', 'shadow_active', 'archived', 'rejected')),
  mode TEXT NOT NULL DEFAULT 'observe_only' CHECK (mode = 'observe_only'),
  artifact_dir TEXT NOT NULL UNIQUE,
  model_sha256 TEXT NOT NULL CHECK (length(model_sha256) = 64),
  summary_sha256 TEXT NOT NULL CHECK (length(summary_sha256) = 64),
  evidence_round TEXT NOT NULL,
  source_fingerprint TEXT NOT NULL CHECK (length(source_fingerprint) = 64),
  embedding_signature TEXT NOT NULL,
  macro_f1 REAL NOT NULL,
  candidate_precision REAL NOT NULL,
  candidate_coverage REAL NOT NULL,
  privacy_violations INTEGER NOT NULL DEFAULT 0,
  accepted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  activated_at TEXT,
  archived_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_learning_models_one_shadow_active
  ON learning_models(status)
  WHERE status = 'shadow_active';

CREATE INDEX IF NOT EXISTS idx_learning_models_created
  ON learning_models(created_at DESC);

CREATE TABLE IF NOT EXISTS learning_shadow_predictions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  assistant_message_id TEXT REFERENCES chat_messages(id) ON DELETE SET NULL,
  model_id TEXT NOT NULL REFERENCES learning_models(id) ON DELETE RESTRICT,
  question_hash TEXT NOT NULL CHECK (length(question_hash) = 64),
  predicted_route TEXT NOT NULL,
  current_route TEXT,
  disposition TEXT NOT NULL CHECK (disposition IN ('candidate', 'review')),
  comparison TEXT NOT NULL CHECK (comparison IN ('agree', 'disagree', 'review', 'unknown')),
  confidence REAL NOT NULL,
  decision_score REAL NOT NULL,
  nearest_similarity REAL NOT NULL,
  out_of_distribution INTEGER NOT NULL DEFAULT 0,
  trusted_for_retraining INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(assistant_message_id, model_id)
);

CREATE INDEX IF NOT EXISTS idx_learning_shadow_comparison_created
  ON learning_shadow_predictions(comparison, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_learning_shadow_trusted_created
  ON learning_shadow_predictions(trusted_for_retraining, created_at DESC);

CREATE TABLE IF NOT EXISTS learning_review_decisions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  assistant_message_id TEXT NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
  reviewer_user_id TEXT NOT NULL REFERENCES users(id),
  decision TEXT NOT NULL CHECK (decision IN ('correct', 'incorrect', 'needs_update')),
  corrected_route TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_learning_review_message_created
  ON learning_review_decisions(assistant_message_id, created_at DESC);

CREATE TABLE IF NOT EXISTS learning_automation_runs (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('manual', 'startup', 'interval')),
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed', 'skipped')),
  qa_summary_path TEXT,
  artifact_dir TEXT,
  model_id TEXT REFERENCES learning_models(id) ON DELETE SET NULL,
  error_message TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_learning_automation_status_started
  ON learning_automation_runs(status, started_at DESC);
