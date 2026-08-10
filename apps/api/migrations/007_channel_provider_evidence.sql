ALTER TABLE channel_events ADD COLUMN inbound_provenance TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE channel_events ADD COLUMN inbound_signature_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE channel_events ADD COLUMN inbound_payload_sha256 TEXT;
ALTER TABLE channel_events ADD COLUMN delivery_signature_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE channel_events ADD COLUMN delivery_payload_sha256 TEXT;

CREATE INDEX IF NOT EXISTS idx_channel_events_live_evidence
  ON channel_events(source_channel, inbound_provenance, delivery_status, delivered_at);
