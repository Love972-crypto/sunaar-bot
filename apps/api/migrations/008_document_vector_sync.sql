CREATE TABLE IF NOT EXISTS document_vector_sync (
  document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
  requested_revision INTEGER NOT NULL DEFAULT 1 CHECK (requested_revision > 0),
  applied_revision INTEGER NOT NULL DEFAULT 0 CHECK (applied_revision >= 0),
  sync_mode TEXT NOT NULL DEFAULT 'metadata' CHECK (sync_mode IN ('metadata', 'replace')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'failed', 'synced')),
  last_error TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  attempted_at TEXT,
  synced_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_document_vector_sync_status
  ON document_vector_sync(status, requested_revision, applied_revision);
