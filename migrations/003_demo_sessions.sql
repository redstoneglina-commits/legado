-- 003_demo_sessions.sql
-- Sessões isoladas do modo demonstração (exclusivamente para dados sintéticos)

CREATE TABLE IF NOT EXISTS demo_sessions (
  id TEXT PRIMARY KEY,
  scenario_id TEXT NOT NULL CHECK (scenario_id IN ('familia-oliveira', 'familia-nascimento')),
  active_actor_id TEXT NOT NULL,
  active_actor_role TEXT NOT NULL CHECK (
    active_actor_role IN (
      'HOLDER',
      'BENEFICIARY',
      'TRUSTED_PERSON',
      'ADVISOR',
      'ANALYST',
      'GUARDIAN',
      'EXECUTOR',
      'AUDITOR'
    )
  ),
  reset_count INTEGER NOT NULL DEFAULT 0 CHECK (reset_count >= 0),
  is_simulation BOOLEAN NOT NULL DEFAULT TRUE CHECK (is_simulation = TRUE),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_demo_sessions_updated_at
  ON demo_sessions (updated_at DESC);

