CREATE TABLE IF NOT EXISTS site_media_assets (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  original_name TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  width INTEGER,
  height INTEGER,
  duration_seconds REAL,
  checksum_sha256 TEXT NOT NULL UNIQUE,
  storage_path TEXT NOT NULL,
  variants TEXT NOT NULL DEFAULT '{}',
  alt_text TEXT NOT NULL DEFAULT '',
  focal_x REAL NOT NULL DEFAULT 0.5 CHECK (focal_x >= 0 AND focal_x <= 1),
  focal_y REAL NOT NULL DEFAULT 0.5 CHECK (focal_y >= 0 AND focal_y <= 1),
  poster_asset_id TEXT REFERENCES site_media_assets(id) ON DELETE SET NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_pages (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  draft_content TEXT NOT NULL DEFAULT '{}',
  published_content TEXT NOT NULL DEFAULT '{}',
  draft_version INTEGER NOT NULL DEFAULT 1,
  published_version INTEGER NOT NULL DEFAULT 0,
  draft_updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_collections (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  draft_content TEXT NOT NULL DEFAULT '{}',
  published_content TEXT NOT NULL DEFAULT '{}',
  draft_version INTEGER NOT NULL DEFAULT 1,
  published_version INTEGER NOT NULL DEFAULT 0,
  draft_updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_business_facts (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  fact_key TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  draft_value TEXT NOT NULL DEFAULT '{}',
  published_value TEXT NOT NULL DEFAULT '{}',
  is_public INTEGER NOT NULL DEFAULT 1,
  shared_with_bot INTEGER NOT NULL DEFAULT 0,
  draft_version INTEGER NOT NULL DEFAULT 1,
  published_version INTEGER NOT NULL DEFAULT 0,
  draft_updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_stores (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  store_key TEXT NOT NULL UNIQUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  draft_content TEXT NOT NULL DEFAULT '{}',
  published_content TEXT NOT NULL DEFAULT '{}',
  draft_version INTEGER NOT NULL DEFAULT 1,
  published_version INTEGER NOT NULL DEFAULT 0,
  draft_updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_publications (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  version_number INTEGER NOT NULL UNIQUE,
  snapshot TEXT NOT NULL,
  validation_report TEXT NOT NULL DEFAULT '{}',
  change_summary TEXT NOT NULL DEFAULT '{}',
  source_publication_id TEXT REFERENCES site_publications(id) ON DELETE SET NULL,
  publication_kind TEXT NOT NULL DEFAULT 'publish' CHECK (publication_kind IN ('seed', 'publish', 'rollback')),
  published_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  published_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_publication_state (
  singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
  active_publication_id TEXT REFERENCES site_publications(id) ON DELETE RESTRICT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_page_revisions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  page_id TEXT NOT NULL REFERENCES site_pages(id) ON DELETE CASCADE,
  publication_id TEXT REFERENCES site_publications(id) ON DELETE SET NULL,
  version_number INTEGER NOT NULL,
  content TEXT NOT NULL,
  revision_status TEXT NOT NULL CHECK (revision_status IN ('draft', 'published', 'rolled_back')),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(page_id, version_number, revision_status)
);

CREATE INDEX IF NOT EXISTS idx_site_media_active_created ON site_media_assets(is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_pages_updated ON site_pages(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_collections_order ON site_collections(is_visible, display_order, title);
CREATE INDEX IF NOT EXISTS idx_site_business_facts_category ON site_business_facts(category, fact_key);
CREATE INDEX IF NOT EXISTS idx_site_stores_order ON site_stores(is_visible, display_order, store_key);
CREATE INDEX IF NOT EXISTS idx_site_publications_version ON site_publications(version_number DESC);
CREATE INDEX IF NOT EXISTS idx_site_page_revisions_page ON site_page_revisions(page_id, created_at DESC);
