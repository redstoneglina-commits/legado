-- 001_initial_schema.down.sql
-- Reversão limpa do modelo de dados inicial do Cartório Digital D-6

DROP TRIGGER IF EXISTS trg_succession_cases_immutable_snapshot ON succession_cases;
DROP FUNCTION IF EXISTS prevent_case_snapshot_mutation();

DROP TRIGGER IF EXISTS trg_registry_trusted_persons_only_draft ON registry_trusted_persons;
DROP TRIGGER IF EXISTS trg_registry_allocations_only_draft ON registry_allocations;
DROP FUNCTION IF EXISTS prevent_non_draft_registry_child_mutation();

DROP TRIGGER IF EXISTS trg_audit_events_no_update_delete ON audit_events;
DROP FUNCTION IF EXISTS prevent_audit_events_mutation();

DROP TABLE IF EXISTS audit_events;
DROP TABLE IF EXISTS payout_executions;
DROP TABLE IF EXISTS beneficiary_choices;
DROP TABLE IF EXISTS compliance_opinions;
DROP TABLE IF EXISTS contestations;
DROP TABLE IF EXISTS guardian_links;
DROP TABLE IF EXISTS evidences;
DROP TABLE IF EXISTS beneficiary_claims;
DROP TABLE IF EXISTS witness_confirmations;
DROP TABLE IF EXISTS succession_cases;
DROP TABLE IF EXISTS guardians;
DROP TABLE IF EXISTS registry_trusted_persons;
DROP TABLE IF EXISTS registry_allocations;
DROP TABLE IF EXISTS registry_versions;
DROP TABLE IF EXISTS jurisdiction_rule_sets;
DROP TABLE IF EXISTS trusted_persons;
DROP TABLE IF EXISTS beneficiaries;
DROP TABLE IF EXISTS structures;
DROP TABLE IF EXISTS holders;

