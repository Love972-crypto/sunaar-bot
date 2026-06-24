CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name TEXT UNIQUE NOT NULL,
  access_rank INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role_id TEXT NOT NULL REFERENCES roles(id),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  source_file_name TEXT NOT NULL,
  storage_path TEXT,
  source_type TEXT NOT NULL,
  uploaded_by TEXT REFERENCES users(id),
  document_category TEXT NOT NULL,
  business_area TEXT NOT NULL,
  access_level TEXT NOT NULL DEFAULT 'staff' CHECK (access_level IN ('public', 'staff', 'manager', 'owner', 'admin_only')),
  version TEXT NOT NULL DEFAULT '1',
  is_active INTEGER NOT NULL DEFAULT 1,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  embedding_status TEXT NOT NULL DEFAULT 'queued' CHECK (embedding_status IN ('queued', 'processing', 'completed', 'failed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS document_chunks (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  source_file_name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  uploaded_by TEXT REFERENCES users(id),
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  document_category TEXT NOT NULL,
  business_area TEXT NOT NULL,
  access_level TEXT NOT NULL CHECK (access_level IN ('public', 'staff', 'manager', 'owner', 'admin_only')),
  page_number INTEGER,
  row_number INTEGER,
  version TEXT NOT NULL DEFAULT '1',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(document_id, chunk_index)
);

CREATE VIRTUAL TABLE IF NOT EXISTS document_chunks_fts USING fts5(
  chunk_id UNINDEXED,
  content,
  source_file_name UNINDEXED,
  document_category UNINDEXED,
  business_area UNINDEXED,
  access_level UNINDEXED
);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id TEXT REFERENCES users(id),
  mode TEXT NOT NULL CHECK (mode IN ('public', 'internal')),
  title TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  citations TEXT NOT NULL DEFAULT '[]',
  confidence REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT,
  interest_category TEXT,
  budget_range TEXT,
  preferred_visit_date TEXT,
  preferred_showroom TEXT,
  message TEXT,
  source_page TEXT,
  consent_flag INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bot_feedback (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  message_id TEXT REFERENCES chat_messages(id) ON DELETE SET NULL,
  user_id TEXT REFERENCES users(id),
  rating TEXT NOT NULL CHECK (rating IN ('correct', 'incorrect', 'needs_update')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ingestion_jobs (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  document_id TEXT REFERENCES documents(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  error_message TEXT,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  actor_user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS analytics_queries (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  user_id TEXT REFERENCES users(id),
  template_name TEXT NOT NULL,
  parameters TEXT NOT NULL DEFAULT '{}',
  row_count INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bot_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_document_chunks_access_active ON document_chunks(access_level, is_active);
CREATE INDEX IF NOT EXISTS idx_document_chunks_document ON document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_documents_access_active ON documents(access_level, is_active);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user ON chat_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at DESC);

INSERT INTO roles(name, access_rank) VALUES
  ('sales_staff', 1),
  ('customer_support', 1),
  ('marketing_team', 1),
  ('hr_team', 1),
  ('vendor_team', 1),
  ('showroom_manager', 2),
  ('manager', 2),
  ('owner', 3),
  ('super_admin', 4)
ON CONFLICT(name) DO NOTHING;

INSERT INTO bot_settings(key, value) VALUES
  ('public_widget', '{"brandName":"Sunaar The Jeweller","welcomeMessage":"Namaste. How can I help you with jewellery today?","quickQuestions":["What offers are available?","Where is the showroom?","Can I book an appointment?","I want diamond jewellery guidance"],"whatsappHandoffAvailable":true}'),
  ('system_prompt', '{"text":"You are Sunaar Bot, the AI assistant for Sunaar The Jeweller. You have two modes: public customer mode and internal company intelligence mode. Use verified company data retrieved from the knowledge base whenever the question is company-specific. Never invent prices, offers, policies, stock, customer records, vendor details, or internal reports. If verified data is unavailable, say that you do not have enough verified company data. In public mode, help customers understand jewellery categories, offers, store information, appointments, and buying guidance. Collect leads politely. Do not reveal internal data. In internal mode, help staff and management analyze sales, stock, vendors, customers, offers, SOPs, and operations. Be direct, practical, and data-driven. Show assumptions, source, and confidence. Do not modify business data unless explicitly approved. Always protect customer data, employee data, vendor data, margins, and internal business information."}')
ON CONFLICT(key) DO NOTHING;
