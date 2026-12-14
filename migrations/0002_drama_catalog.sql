CREATE TABLE IF NOT EXISTS drama_catalog (
  section TEXT NOT NULL CHECK (section IN ('trending', 'foryou')),
  collection_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  total_episodes INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  categories TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  is_limited_free INTEGER NOT NULL DEFAULT 0,
  label_hot INTEGER NOT NULL DEFAULT 0,
  label_new INTEGER NOT NULL DEFAULT 0,
  cover TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'manual',
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (section, collection_id)
);
CREATE INDEX IF NOT EXISTS idx_drama_catalog_published
  ON drama_catalog(section, is_published, sort_order);
