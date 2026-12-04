-- 001_initial_schema.sql
-- Modelo de dados inicial do Cartório Digital D-6 (dados 100% sintéticos)

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Titular / Investidor
CREATE TABLE holders (
  id TEXT PRIMARY KEY,
  synthetic_name TEXT NOT NULL,
  synthetic_doc_ref TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Estrutura patrimonial fictícia vinculada ao titular
CREATE TABLE structures (
  id TEXT PRIMARY KEY,
  holder_id TEXT NOT NULL REFERENCES holders(id) ON DELETE RESTRICT,
  structure_code TEXT NOT NULL UNIQUE,
  jurisdiction_code TEXT NOT NULL,
  total_credits NUMERIC(18, 2) NOT NULL CHECK (total_credits > 0),
  investment_months INTEGER NOT NULL CHECK (investment_months >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Beneficiário (apenas dados sintéticos)
CREATE TABLE beneficiaries (
  id TEXT PRIMARY KEY,
  synthetic_name TEXT NOT NULL,
  synthetic_doc_ref TEXT NOT NULL UNIQUE,
  residence_jurisdiction_code TEXT NOT NULL,
  fictitious_age INTEGER NOT NULL CHECK (fictitious_age >= 0 AND fictitious_age <= 130),
  synthetic_contact_channel TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Pessoa de Confiança (identificador estável witness_id)
CREATE TABLE trusted_persons (
  id TEXT PRIMARY KEY, -- witnessId estável (ex: wit-oliv-01)
  synthetic_name TEXT NOT NULL,
  relationship_label TEXT NOT NULL,
  synthetic_contact_channel TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Conjunto de regras / versionamento de jurisdição
CREATE TABLE jurisdiction_rule_sets (
  id TEXT PRIMARY KEY,
  jurisdiction_code TEXT NOT NULL,
  version TEXT NOT NULL,
  display_name TEXT NOT NULL,
  confirmation_quorum INTEGER NOT NULL DEFAULT 2 CHECK (confirmation_quorum = 2),
  contestation_window_hours INTEGER NOT NULL CHECK (contestation_window_hours > 0),
  requires_mandatory_analyst BOOLEAN NOT NULL,
  minor_majority_age INTEGER NOT NULL DEFAULT 18 CHECK (minor_majority_age > 0),
  resgate_penalty_months_threshold INTEGER NOT NULL CHECK (resgate_penalty_months_threshold >= 0),
  resgate_penalty_rate_bps INTEGER NOT NULL CHECK (resgate_penalty_rate_bps >= 0 AND resgate_penalty_rate_bps <= 10000),
  allows_personal_wallet_portability BOOLEAN NOT NULL,
  rules_payload JSONB NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (jurisdiction_code, version)
);

-- 3. Versão do registro de beneficiários
CREATE TABLE registry_versions (
  id TEXT PRIMARY KEY,
  structure_id TEXT NOT NULL REFERENCES structures(id) ON DELETE RESTRICT,
  version_number INTEGER NOT NULL CHECK (version_number > 0),
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'ACTIVE', 'SUPERSEDED', 'REVOKED', 'FROZEN_FOR_CASE')),
  instructions_note TEXT NOT NULL DEFAULT '',
  revocation_reason TEXT,
  created_by_actor_id TEXT NOT NULL,
  activated_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  frozen_at TIMESTAMPTZ,
  lock_version INTEGER NOT NULL DEFAULT 1 CHECK (lock_version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (structure_id, version_number)
);

-- Garante no máximo uma versão ACTIVE por estrutura
CREATE UNIQUE INDEX idx_registry_versions_single_active
  ON registry_versions (structure_id)
  WHERE status = 'ACTIVE';

-- 4. Parcela / percentual por beneficiário em uma versão do registro
CREATE TABLE registry_allocations (
  id TEXT PRIMARY KEY,
  registry_version_id TEXT NOT NULL REFERENCES registry_versions(id) ON DELETE RESTRICT,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id) ON DELETE RESTRICT,
  percentage NUMERIC(5, 2) NOT NULL CHECK (percentage > 0 AND percentage <= 100),
  unaware_of_investment BOOLEAN NOT NULL DEFAULT FALSE,
  instruction_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (registry_version_id, beneficiary_id)
);

-- Vínculo das 3 pessoas de confiança distintas em uma versão do registro
CREATE TABLE registry_trusted_persons (
  id TEXT PRIMARY KEY,
  registry_version_id TEXT NOT NULL REFERENCES registry_versions(id) ON DELETE RESTRICT,
  trusted_person_id TEXT NOT NULL REFERENCES trusted_persons(id) ON DELETE RESTRICT,
  slot_order INTEGER NOT NULL CHECK (slot_order IN (1, 2, 3)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (registry_version_id, trusted_person_id),
  UNIQUE (registry_version_id, slot_order)
);

-- 11. Guardião e vínculo com menor
CREATE TABLE guardians (
  id TEXT PRIMARY KEY,
  synthetic_name TEXT NOT NULL,
  synthetic_doc_ref TEXT NOT NULL UNIQUE,
  synthetic_contact_channel TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Caso sucessório (aponta para snapshot congelado e versões exatas de regras)
CREATE TABLE succession_cases (
  id TEXT PRIMARY KEY,
  structure_id TEXT NOT NULL REFERENCES structures(id) ON DELETE RESTRICT,
  registry_version_id TEXT NOT NULL REFERENCES registry_versions(id) ON DELETE RESTRICT,
  structure_rule_set_id TEXT NOT NULL REFERENCES jurisdiction_rule_sets(id) ON DELETE RESTRICT,
  structure_jurisdiction_code TEXT NOT NULL,
  structure_rule_version TEXT NOT NULL,
  frozen_snapshot JSONB NOT NULL,
  state TEXT NOT NULL CHECK (
    state IN (
      'EVENT_REPORTED',
      'EVENT_EVIDENCE_PENDING',
      'EVENT_VALIDATED',
      'BENEFICIARIES_NOTIFIED',
      'CLAIMS_IN_PROGRESS',
      'CONFIRMATIONS_PENDING',
      'CONTESTATION_OPEN',
      'CONTESTED',
      'COMPLIANCE_REVIEW',
      'REQUEST_DOCUMENTS',
      'REJECTED',
      'APPROVED',
      'CLOSED'
    )
  ),
  reported_by_actor_id TEXT NOT NULL,
  reported_by_role TEXT NOT NULL,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  contestation_deadline_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  lock_version INTEGER NOT NULL DEFAULT 1 CHECK (lock_version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Impede mais de um caso sucessório aberto simultaneamente na mesma estrutura
CREATE UNIQUE INDEX idx_succession_cases_single_open_per_structure
  ON succession_cases (structure_id)
  WHERE state NOT IN ('CLOSED', 'REJECTED');

-- 7. Solicitação individual do beneficiário
CREATE TABLE beneficiary_claims (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES succession_cases(id) ON DELETE RESTRICT,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id) ON DELETE RESTRICT,
  state TEXT NOT NULL CHECK (
    state IN (
      'NOTIFIED',
      'CLAIM_STARTED',
      'IDENTITY_PENDING',
      'IDENTITY_VERIFIED',
      'GUARDIAN_REVIEW_PENDING',
      'CHOICE_PENDING',
      'READY_TO_EXECUTE',
      'EXECUTED_PORTABILITY',
      'EXECUTED_REDEMPTION',
      'BLOCKED',
      'REJECTED'
    )
  ),
  unaware_of_investment BOOLEAN NOT NULL DEFAULT FALSE,
  reference_code TEXT NOT NULL UNIQUE,
  destination_jurisdiction_code TEXT NOT NULL,
  destination_rule_set_id TEXT NOT NULL REFERENCES jurisdiction_rule_sets(id) ON DELETE RESTRICT,
  destination_rule_version TEXT NOT NULL,
  snapshot_percentage NUMERIC(5, 2) NOT NULL CHECK (snapshot_percentage > 0 AND snapshot_percentage <= 100),
  snapshot_gross_credits NUMERIC(18, 2) NOT NULL CHECK (snapshot_gross_credits > 0),
  is_minor_at_open BOOLEAN NOT NULL,
  identity_verified_by_actor_id TEXT,
  identity_verified_at TIMESTAMPTZ,
  lock_version INTEGER NOT NULL DEFAULT 1 CHECK (lock_version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, beneficiary_id),
  CHECK (identity_verified_by_actor_id IS NULL OR identity_verified_by_actor_id <> beneficiary_id)
);

-- 8. Evidência sintética e status de validação
CREATE TABLE evidences (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES succession_cases(id) ON DELETE RESTRICT,
  claim_id TEXT REFERENCES beneficiary_claims(id) ON DELETE RESTRICT,
  evidence_kind TEXT NOT NULL CHECK (evidence_kind IN ('EVENT', 'IDENTITY', 'GUARDIAN', 'CONTESTATION', 'ADDITIONAL')),
  synthetic_label TEXT NOT NULL DEFAULT 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO' CHECK (synthetic_label = 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO'),
  document_code TEXT NOT NULL,
  declared_hash TEXT NOT NULL,
  computed_hash TEXT NOT NULL,
  integrity_status TEXT NOT NULL CHECK (integrity_status IN ('PENDING', 'VERIFIED', 'DIVERGENT', 'INVALID')),
  validation_status TEXT NOT NULL CHECK (validation_status IN ('PENDING', 'VALIDATED', 'HUMAN_REVIEW_REQUIRED', 'REJECTED')),
  submitted_by_actor_id TEXT NOT NULL,
  validated_by_actor_id TEXT,
  metadata_redacted JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  validated_at TIMESTAMPTZ
);

-- Vínculo entre guardião, beneficiário menor e solicitação
CREATE TABLE guardian_links (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES succession_cases(id) ON DELETE RESTRICT,
  claim_id TEXT NOT NULL UNIQUE REFERENCES beneficiary_claims(id) ON DELETE RESTRICT,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id) ON DELETE RESTRICT,
  guardian_id TEXT NOT NULL REFERENCES guardians(id) ON DELETE RESTRICT,
  evidence_id TEXT REFERENCES evidences(id) ON DELETE RESTRICT,
  validation_status TEXT NOT NULL CHECK (validation_status IN ('PENDING', 'HUMAN_VERIFIED', 'REJECTED')),
  verified_by_actor_id TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (guardian_id <> beneficiary_id)
);

-- 9. Confirmação 2-de-3 (unicidade estrita por caso + pessoa de confiança)
CREATE TABLE witness_confirmations (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES succession_cases(id) ON DELETE RESTRICT,
  trusted_person_id TEXT NOT NULL REFERENCES trusted_persons(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('CONFIRM', 'REJECT')),
  channel TEXT NOT NULL,
  submitted_by_actor_id TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, trusted_person_id),
  CHECK (submitted_by_actor_id = trusted_person_id)
);

-- 10. Contestação
CREATE TABLE contestations (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES succession_cases(id) ON DELETE RESTRICT,
  claim_id TEXT REFERENCES beneficiary_claims(id) ON DELETE RESTRICT,
  opened_by_actor_id TEXT NOT NULL,
  opened_by_role TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence_id TEXT REFERENCES evidences(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'RESOLVED_DISMISSED', 'RESOLVED_UPHELD', 'RESOLVED_NEEDS_EVIDENCE')),
  is_post_execution BOOLEAN NOT NULL DEFAULT FALSE,
  resolution_notes TEXT,
  resolved_by_actor_id TEXT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- 13. Parecer de compliance
CREATE TABLE compliance_opinions (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES succession_cases(id) ON DELETE RESTRICT,
  claim_id TEXT REFERENCES beneficiary_claims(id) ON DELETE RESTRICT,
  outcome TEXT NOT NULL CHECK (outcome IN ('APPROVE', 'REJECT', 'REQUEST_DOCUMENTS')),
  rationale TEXT NOT NULL,
  pending_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  human_legal_note TEXT NOT NULL,
  structure_rule_code TEXT NOT NULL,
  structure_rule_version TEXT NOT NULL,
  destination_rule_code TEXT NOT NULL,
  destination_rule_version TEXT NOT NULL,
  issued_by_actor_id TEXT NOT NULL,
  issued_by_role TEXT NOT NULL,
  is_deterministic_auto BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Escolha do beneficiário
CREATE TABLE beneficiary_choices (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES succession_cases(id) ON DELETE RESTRICT,
  claim_id TEXT NOT NULL UNIQUE REFERENCES beneficiary_claims(id) ON DELETE RESTRICT,
  option_type TEXT NOT NULL CHECK (option_type IN ('PORTABILITY', 'REDEMPTION')),
  destination_type TEXT NOT NULL CHECK (
    destination_type IN (
      'PERSONAL_WALLET_SIMULATED',
      'CUSTODIAL_LOCAL_SIMULATED',
      'CUSTODIAL_SUBACCOUNT_SIMULATED',
      'REDEMPTION_SIMULATED'
    )
  ),
  destination_ref TEXT NOT NULL,
  chosen_by_actor_id TEXT NOT NULL,
  chosen_by_role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Execução simulada (unicidade estrita por caso+beneficiário / solicitação + chave de idempotência + segregação Analista ≠ Executor)
CREATE TABLE payout_executions (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES succession_cases(id) ON DELETE RESTRICT,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id) ON DELETE RESTRICT,
  claim_id TEXT NOT NULL UNIQUE REFERENCES beneficiary_claims(id) ON DELETE RESTRICT,
  choice_id TEXT NOT NULL UNIQUE REFERENCES beneficiary_choices(id) ON DELETE RESTRICT,
  opinion_id TEXT NOT NULL REFERENCES compliance_opinions(id) ON DELETE RESTRICT,
  execution_type TEXT NOT NULL CHECK (execution_type IN ('PORTABILITY', 'REDEMPTION')),
  idempotency_key TEXT NOT NULL UNIQUE,
  gross_credits NUMERIC(18, 2) NOT NULL CHECK (gross_credits > 0),
  penalty_rate_bps INTEGER NOT NULL CHECK (penalty_rate_bps >= 0 AND penalty_rate_bps <= 10000),
  penalty_credits NUMERIC(18, 2) NOT NULL CHECK (penalty_credits >= 0),
  net_credits NUMERIC(18, 2) NOT NULL CHECK (net_credits >= 0),
  structure_rule_version TEXT NOT NULL,
  destination_rule_version TEXT NOT NULL,
  approved_by_actor_id TEXT,
  executed_by_actor_id TEXT NOT NULL,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, beneficiary_id, execution_type),
  CHECK (approved_by_actor_id IS NULL OR approved_by_actor_id <> executed_by_actor_id),
  CHECK (gross_credits - penalty_credits = net_credits)
);

-- 16. Evento de auditoria (append-only, sem PII)
CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  correlation_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  case_id TEXT REFERENCES succession_cases(id) ON DELETE RESTRICT,
  claim_id TEXT REFERENCES beneficiary_claims(id) ON DELETE RESTRICT,
  previous_state TEXT,
  new_state TEXT,
  rule_version TEXT,
  summary_redacted JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX idx_audit_events_case_id ON audit_events (case_id, occurred_at);
CREATE INDEX idx_audit_events_correlation_id ON audit_events (correlation_id);
CREATE INDEX idx_beneficiary_claims_case_id ON beneficiary_claims (case_id);
CREATE INDEX idx_contestations_case_status ON contestations (case_id, status);

-- Proteção append-only da tabela de auditoria no nível do banco
CREATE OR REPLACE FUNCTION prevent_audit_events_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only: % is forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_events_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_events_mutation();

-- Proteção contra alteração de parcelas/testemunhas após versão sair de DRAFT
CREATE OR REPLACE FUNCTION prevent_non_draft_registry_child_mutation()
RETURNS TRIGGER AS $$
DECLARE
  parent_status TEXT;
  target_version_id TEXT;
BEGIN
  target_version_id := COALESCE(NEW.registry_version_id, OLD.registry_version_id);
  SELECT status INTO parent_status FROM registry_versions WHERE id = target_version_id;
  IF parent_status IS DISTINCT FROM 'DRAFT' THEN
    RAISE EXCEPTION 'Cannot mutate registry child rows when parent status is %', parent_status;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_registry_allocations_only_draft
  BEFORE INSERT OR UPDATE OR DELETE ON registry_allocations
  FOR EACH ROW
  EXECUTE FUNCTION prevent_non_draft_registry_child_mutation();

CREATE TRIGGER trg_registry_trusted_persons_only_draft
  BEFORE INSERT OR UPDATE OR DELETE ON registry_trusted_persons
  FOR EACH ROW
  EXECUTE FUNCTION prevent_non_draft_registry_child_mutation();

-- Proteção de imutabilidade do snapshot congelado e versões de regras do caso
CREATE OR REPLACE FUNCTION prevent_case_snapshot_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.frozen_snapshot IS DISTINCT FROM OLD.frozen_snapshot
     OR NEW.registry_version_id IS DISTINCT FROM OLD.registry_version_id
     OR NEW.structure_rule_version IS DISTINCT FROM OLD.structure_rule_version THEN
    RAISE EXCEPTION 'frozen_snapshot, registry_version_id and structure_rule_version are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_succession_cases_immutable_snapshot
  BEFORE UPDATE ON succession_cases
  FOR EACH ROW
  EXECUTE FUNCTION prevent_case_snapshot_mutation();
