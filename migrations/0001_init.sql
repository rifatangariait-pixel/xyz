CREATE TABLE IF NOT EXISTS submissions (
  token TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  trx TEXT NOT NULL,
  sender TEXT NOT NULL,
  applicant_name TEXT NOT NULL,
  project_type TEXT NOT NULL,
  pct INTEGER NOT NULL DEFAULT 0,
  form_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  download_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_submissions_created ON submissions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_phone_trx ON submissions(phone, trx);

CREATE TABLE IF NOT EXISTS admin_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  passcode_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS server_secrets (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  session_secret TEXT NOT NULL,
  created_at TEXT NOT NULL
);
