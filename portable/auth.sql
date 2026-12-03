CREATE TABLE IF NOT EXISTS local_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  login TEXT UNIQUE NOT NULL,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS local_sessions (
  digest TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES local_accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS local_sessions_expiry ON local_sessions(expires_at);
