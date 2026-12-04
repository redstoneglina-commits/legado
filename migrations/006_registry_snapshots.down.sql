DROP TABLE IF EXISTS beneficiary_guardian_designations;
ALTER TABLE beneficiary_claims DROP COLUMN IF EXISTS blocked_from_state;
DROP TRIGGER IF EXISTS trg_capture_beneficiary_snapshot ON registry_allocations;
DROP FUNCTION IF EXISTS capture_registry_beneficiary_snapshot();
ALTER TABLE registry_allocations DROP COLUMN IF EXISTS beneficiary_snapshot;
