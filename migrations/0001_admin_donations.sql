-- Drax admin and donations schema
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS donation_transactions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  donor_name TEXT,
  donor_email TEXT,
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'IDR',
  payment_type TEXT,
  transaction_status TEXT NOT NULL DEFAULT 'pending',
  fraud_status TEXT,
  snap_token TEXT,
  snap_redirect_url TEXT,
  midtrans_transaction_id TEXT,
  raw_notification TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_donation_status_created ON donation_transactions(transaction_status, created_at);
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_email TEXT,
  action TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO site_settings (key, value) VALUES
 ('donation_enabled', 'true'),
 ('donation_title_id', 'Dukung Drax'),
 ('donation_description_id', 'Bantu kami menjaga Drax tetap berjalan.'),
 ('donation_minimum_idr', '10000'),
 ('midtrans_environment', 'sandbox'),
 ('midtrans_enabled', 'false');
