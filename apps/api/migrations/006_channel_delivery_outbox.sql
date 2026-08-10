ALTER TABLE channel_events ADD COLUMN reply_payload TEXT;
ALTER TABLE channel_events ADD COLUMN outbound_status TEXT;
ALTER TABLE channel_events ADD COLUMN outbound_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE channel_events ADD COLUMN provider_message_id TEXT;
ALTER TABLE channel_events ADD COLUMN delivery_status TEXT;
ALTER TABLE channel_events ADD COLUMN last_error TEXT;
ALTER TABLE channel_events ADD COLUMN processed_at TEXT;
ALTER TABLE channel_events ADD COLUMN delivered_at TEXT;
ALTER TABLE channel_events ADD COLUMN delivery_payload TEXT;

CREATE INDEX IF NOT EXISTS idx_channel_events_outbound_status
  ON channel_events(outbound_status, updated_at);
CREATE INDEX IF NOT EXISTS idx_channel_events_provider_message
  ON channel_events(source_channel, provider_message_id);
