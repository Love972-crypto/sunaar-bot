ALTER TABLE leads ADD COLUMN normalized_intent TEXT;

CREATE INDEX IF NOT EXISTS idx_leads_normalized_intent_created ON leads(normalized_intent, created_at DESC);
