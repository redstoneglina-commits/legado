-- LEGADO 0.3.0 — atualização do banco da demonstração existente.
-- Execute no editor SQL do PostgreSQL configurado em DATABASE_URL.
-- Pré-requisito: migrations originais 001 a 005 já aplicadas.
-- Este arquivo é idempotente, transacional e não apaga os dados existentes.
-- Para instalação nova, use npm run migrate:up.
BEGIN;
SET LOCAL search_path TO public;
SELECT pg_advisory_xact_lock(hashtext('legado:public:migrations'));
DO $legado_guard$ BEGIN
  IF to_regclass('public.schema_migrations') IS NULL THEN
    RAISE EXCEPTION 'Banco sem migrations originais. Para instalar do zero, use npm run migrate:up.';
  END IF;
  IF (SELECT count(*) FROM public.schema_migrations WHERE version IN ('001_initial_schema','002_audit_event_fields','003_demo_sessions','004_registry_version_protection','005_simulated_notifications')) <> 5 THEN
    RAISE EXCEPTION 'As migrations originais 001 a 005 precisam estar aplicadas antes desta atualização.';
  END IF;
END $legado_guard$;

-- 006_registry_snapshots.sql
DO $legado_migration_006$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '006_registry_snapshots') THEN
    EXECUTE $legado_sql_006$
-- Preserve the attributes visible when a distribution was recorded.
ALTER TABLE registry_allocations ADD COLUMN beneficiary_snapshot JSONB;
ALTER TABLE registry_allocations DISABLE TRIGGER USER;
UPDATE registry_allocations a SET beneficiary_snapshot=jsonb_build_object(
  'syntheticName',b.synthetic_name,'syntheticDocRef',b.synthetic_doc_ref,
  'residenceJurisdictionCode',b.residence_jurisdiction_code,'fictitiousAge',b.fictitious_age,
  'syntheticContactChannel',b.synthetic_contact_channel
) FROM beneficiaries b WHERE b.id=a.beneficiary_id;
ALTER TABLE registry_allocations ENABLE TRIGGER USER;
ALTER TABLE registry_allocations ALTER COLUMN beneficiary_snapshot SET NOT NULL;
CREATE OR REPLACE FUNCTION capture_registry_beneficiary_snapshot() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.beneficiary_snapshot IS NULL THEN
    SELECT jsonb_build_object('syntheticName',b.synthetic_name,'syntheticDocRef',b.synthetic_doc_ref,
      'residenceJurisdictionCode',b.residence_jurisdiction_code,'fictitiousAge',b.fictitious_age,
      'syntheticContactChannel',b.synthetic_contact_channel)
      INTO NEW.beneficiary_snapshot FROM beneficiaries b WHERE b.id=NEW.beneficiary_id;
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_capture_beneficiary_snapshot BEFORE INSERT ON registry_allocations
  FOR EACH ROW EXECUTE FUNCTION capture_registry_beneficiary_snapshot();

-- Restore the exact guarded stage after a contestation is dismissed.
ALTER TABLE beneficiary_claims ADD COLUMN blocked_from_state TEXT;

-- A recorded contact relationship permits submitting representation evidence;
-- it does not authorize receiving funds without human verification.
CREATE TABLE beneficiary_guardian_designations (
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id),
  guardian_id TEXT NOT NULL REFERENCES guardians(id),
  designation_note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (beneficiary_id, guardian_id)
);

$legado_sql_006$;
    INSERT INTO public.schema_migrations(version) VALUES ('006_registry_snapshots');
  END IF;
END $legado_migration_006$;

-- 007_demo_isolation.sql
DO $legado_migration_007$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '007_demo_isolation') THEN
    EXECUTE $legado_sql_007$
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

$legado_sql_007$;
    INSERT INTO public.schema_migrations(version) VALUES ('007_demo_isolation');
  END IF;
END $legado_migration_007$;

-- 008_rule_version_protection.sql
DO $legado_migration_008$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '008_rule_version_protection') THEN
    EXECUTE $legado_sql_008$
-- A case freezes a rule version. That version's parameters must never be edited.
-- Publish a new row/version to change policy; is_active controls new cases only.
CREATE OR REPLACE FUNCTION protect_jurisdiction_rule_version()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Versões de regras são imutáveis; desative a versão para novos casos.';
  END IF;
  IF (to_jsonb(OLD) - 'is_active') IS DISTINCT FROM (to_jsonb(NEW) - 'is_active') THEN
    RAISE EXCEPTION 'Parâmetros de regra são imutáveis; registre uma nova versão.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER jurisdiction_rules_immutable
BEFORE UPDATE OR DELETE ON jurisdiction_rule_sets
FOR EACH ROW EXECUTE FUNCTION protect_jurisdiction_rule_version();

$legado_sql_008$;
    INSERT INTO public.schema_migrations(version) VALUES ('008_rule_version_protection');
  END IF;
END $legado_migration_008$;

-- 009_workspace_accounts.sql
DO $legado_migration_009$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '009_workspace_accounts') THEN
    EXECUTE $legado_sql_009$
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

$legado_sql_009$;
    INSERT INTO public.schema_migrations(version) VALUES ('009_workspace_accounts');
  END IF;
END $legado_migration_009$;

-- 010_synthetic_documents.sql
DO $legado_migration_010$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '010_synthetic_documents') THEN
    EXECUTE $legado_sql_010$
-- Text only; no real documents, biometrics or object storage.
CREATE TABLE IF NOT EXISTS synthetic_documents (
  evidence_id TEXT PRIMARY KEY REFERENCES evidences(id) ON DELETE RESTRICT,
  content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 12000),
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

$legado_sql_010$;
    INSERT INTO public.schema_migrations(version) VALUES ('010_synthetic_documents');
  END IF;
END $legado_migration_010$;

-- 011_scenario_clock.sql
DO $legado_migration_011$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '011_scenario_clock') THEN
    EXECUTE $legado_sql_011$
-- Public control plane: clocks for each scenario are independent.
ALTER TABLE demo_instances ADD COLUMN IF NOT EXISTS clock_offset_hours INTEGER NOT NULL DEFAULT 0 CHECK (clock_offset_hours BETWEEN 0 AND 8760);
-- Preserve the clock previously shared by already existing scenarios during the upgrade.
UPDATE demo_instances i SET clock_offset_hours=s.clock_offset_hours FROM demo_sessions s WHERE s.id=i.session_id;

$legado_sql_011$;
    INSERT INTO public.schema_migrations(version) VALUES ('011_scenario_clock');
  END IF;
END $legado_migration_011$;

-- 012_contact_messages.sql
DO $legado_migration_012$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '012_contact_messages') THEN
    EXECUTE $legado_sql_012$
-- Simulated internal mailbox only; never sends messages to real channels.
CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  recipient_role TEXT NOT NULL,
  topic TEXT NOT NULL CHECK (topic IN ('ASSISTED','ORIENTATION','CONTACT','REVIEW','RECEIVED')),
  protocol_code TEXT NOT NULL UNIQUE,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS contact_messages_recipient_idx ON contact_messages(recipient_id,created_at DESC);
CREATE INDEX IF NOT EXISTS contact_messages_sender_idx ON contact_messages(sender_id,created_at DESC);

$legado_sql_012$;
    INSERT INTO public.schema_migrations(version) VALUES ('012_contact_messages');
  END IF;
END $legado_migration_012$;

COMMIT;
-- Atualização concluída. As sessões privadas serão criadas ao entrar na demonstração.
