-- Session control stays in public; business records live in private demo schemas.
ALTER TABLE demo_sessions ADD COLUMN IF NOT EXISTS clock_offset_hours INTEGER NOT NULL DEFAULT 0
  CHECK (clock_offset_hours >= 0 AND clock_offset_hours <= 8760);
ALTER TABLE demo_sessions ADD COLUMN IF NOT EXISTS starting_point TEXT NOT NULL DEFAULT 'case-study'
  CHECK (starting_point IN ('registration', 'case-study'));

CREATE TABLE IF NOT EXISTS demo_instances (
  session_id TEXT NOT NULL REFERENCES demo_sessions(id) ON DELETE CASCADE,
  scenario_id TEXT NOT NULL CHECK (scenario_id IN ('familia-oliveira', 'familia-nascimento')),
  schema_name TEXT NOT NULL UNIQUE CHECK (schema_name ~ '^legado_demo_[a-f0-9]{32}$'),
  starting_point TEXT NOT NULL DEFAULT 'case-study' CHECK (starting_point IN ('registration', 'case-study')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, scenario_id)
);
