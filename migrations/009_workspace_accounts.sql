-- Public control plane only; excluded from private schema creation.
ALTER TABLE demo_sessions ADD COLUMN IF NOT EXISTS workspace_name TEXT;
CREATE TABLE IF NOT EXISTS workspace_accounts (
  alias TEXT PRIMARY KEY CHECK (alias ~ '^[a-z0-9_-]{3,40}$'),
  session_id TEXT NOT NULL UNIQUE REFERENCES demo_sessions(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS workspace_tokens (
  token_hash TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES workspace_accounts(session_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workspace_tokens_session ON workspace_tokens(session_id);
