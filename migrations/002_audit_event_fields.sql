-- 002_audit_event_fields.sql
-- Adiciona campos mínimos de resultado, código de motivo e chave de idempotência na trilha de auditoria

ALTER TABLE audit_events
  ADD COLUMN IF NOT EXISTS outcome TEXT NOT NULL DEFAULT 'SUCCESS'
    CHECK (outcome IN ('SUCCESS', 'DENIED', 'BLOCKED', 'ERROR')),
  ADD COLUMN IF NOT EXISTS reason_code TEXT NOT NULL DEFAULT 'OK',
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_events_action_occurred
  ON audit_events (action, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_events_idempotency_key
  ON audit_events (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

