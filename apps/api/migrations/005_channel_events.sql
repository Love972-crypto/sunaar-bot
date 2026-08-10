CREATE TABLE IF NOT EXISTS channel_events (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  source_channel TEXT NOT NULL CHECK (source_channel IN ('whatsapp', 'facebook', 'instagram')),
  external_message_id TEXT NOT NULL,
  external_thread_id TEXT NOT NULL,
  external_sender_id TEXT,
  chat_session_id TEXT REFERENCES chat_sessions(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'received',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(source_channel, external_message_id)
);

CREATE INDEX IF NOT EXISTS idx_channel_events_lookup ON channel_events(source_channel, external_message_id);
CREATE INDEX IF NOT EXISTS idx_channel_events_thread_created ON channel_events(source_channel, external_thread_id, created_at DESC);
