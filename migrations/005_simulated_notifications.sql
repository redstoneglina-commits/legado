-- 005_simulated_notifications.sql
-- Registro de notificações simuladas neutras por beneficiário do snapshot

CREATE TABLE IF NOT EXISTS simulated_notifications (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES succession_cases(id) ON DELETE RESTRICT,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id) ON DELETE RESTRICT,
  reference_code TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL CHECK (channel IN ('EMAIL_SIMULATED', 'SMS_SIMULATED', 'IN_APP_SIMULATED')),
  masked_recipient TEXT NOT NULL,
  neutral_message TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PREPARED', 'SENT_SIMULATED', 'DELIVERED_SIMULATED', 'FAILED_SIMULATED')),
  attempt_count INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  last_idempotency_key TEXT,
  last_error_code TEXT,
  assisted_advisor_path TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, beneficiary_id)
);

CREATE INDEX IF NOT EXISTS idx_simulated_notifications_case_id
  ON simulated_notifications (case_id);

