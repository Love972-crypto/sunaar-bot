ALTER TABLE leads ADD COLUMN source_channel TEXT;
ALTER TABLE leads ADD COLUMN language TEXT;
ALTER TABLE leads ADD COLUMN original_message TEXT;
ALTER TABLE leads ADD COLUMN lead_status TEXT NOT NULL DEFAULT 'new';
ALTER TABLE leads ADD COLUMN chat_session_id TEXT REFERENCES chat_sessions(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN chat_message_id TEXT REFERENCES chat_messages(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN external_thread_id TEXT;
ALTER TABLE leads ADD COLUMN external_message_id TEXT;
ALTER TABLE leads ADD COLUMN external_sender_id TEXT;
ALTER TABLE leads ADD COLUMN channel_payload TEXT;

CREATE TABLE IF NOT EXISTS channel_threads (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  source_channel TEXT NOT NULL CHECK (source_channel IN ('web_widget', 'public_chat', 'whatsapp', 'facebook', 'instagram')),
  external_thread_id TEXT NOT NULL,
  external_sender_id TEXT,
  chat_session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(source_channel, external_thread_id)
);

CREATE INDEX IF NOT EXISTS idx_leads_source_channel_created ON leads(source_channel, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_language_created ON leads(language, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_channel_threads_lookup ON channel_threads(source_channel, external_thread_id);
