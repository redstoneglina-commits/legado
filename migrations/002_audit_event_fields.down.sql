-- 002_audit_event_fields.down.sql
-- Reversão dos campos adicionais da trilha de auditoria

DROP INDEX IF EXISTS idx_audit_events_idempotency_key;
DROP INDEX IF EXISTS idx_audit_events_action_occurred;

ALTER TABLE audit_events
  DROP COLUMN IF EXISTS idempotency_key,
  DROP COLUMN IF EXISTS reason_code,
  DROP COLUMN IF EXISTS outcome;

