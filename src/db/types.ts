export type ActorRole =
  | 'HOLDER'
  | 'BENEFICIARY'
  | 'TRUSTED_PERSON'
  | 'ADVISOR'
  | 'ANALYST'
  | 'GUARDIAN'
  | 'EXECUTOR'
  | 'AUDITOR'
  | 'SYSTEM';

export type RegistryStatus =
  | 'DRAFT'
  | 'ACTIVE'
  | 'SUPERSEDED'
  | 'REVOKED'
  | 'FROZEN_FOR_CASE';

export type CaseState =
  | 'EVENT_REPORTED'
  | 'EVENT_EVIDENCE_PENDING'
  | 'EVENT_VALIDATED'
  | 'BENEFICIARIES_NOTIFIED'
  | 'CLAIMS_IN_PROGRESS'
  | 'CONFIRMATIONS_PENDING'
  | 'CONTESTATION_OPEN'
  | 'CONTESTED'
  | 'COMPLIANCE_REVIEW'
  | 'REQUEST_DOCUMENTS'
  | 'REJECTED'
  | 'APPROVED'
  | 'CLOSED';

export type ClaimState =
  | 'NOTIFIED'
  | 'CLAIM_STARTED'
  | 'IDENTITY_PENDING'
  | 'IDENTITY_VERIFIED'
  | 'GUARDIAN_REVIEW_PENDING'
  | 'CHOICE_PENDING'
  | 'READY_TO_EXECUTE'
  | 'EXECUTED_PORTABILITY'
  | 'EXECUTED_REDEMPTION'
  | 'BLOCKED'
  | 'REJECTED';

export type EvidenceKind =
  | 'EVENT'
  | 'IDENTITY'
  | 'GUARDIAN'
  | 'CONTESTATION'
  | 'ADDITIONAL';

export type IntegrityStatus = 'PENDING' | 'VERIFIED' | 'DIVERGENT' | 'INVALID';

export type ValidationStatus =
  | 'PENDING'
  | 'VALIDATED'
  | 'HUMAN_REVIEW_REQUIRED'
  | 'REJECTED';

export type WitnessDecision = 'CONFIRM' | 'REJECT';

export type ContestationStatus =
  | 'OPEN'
  | 'RESOLVED_DISMISSED'
  | 'RESOLVED_UPHELD'
  | 'RESOLVED_NEEDS_EVIDENCE';

export type OpinionOutcome = 'APPROVE' | 'REJECT' | 'REQUEST_DOCUMENTS';

export type PayoutOptionType = 'PORTABILITY' | 'REDEMPTION';

export type DestinationType =
  | 'PERSONAL_WALLET_SIMULATED'
  | 'CUSTODIAL_LOCAL_SIMULATED'
  | 'CUSTODIAL_SUBACCOUNT_SIMULATED'
  | 'REDEMPTION_SIMULATED';

export interface HolderRecord {
  id: string;
  synthetic_name: string;
  synthetic_doc_ref: string;
  created_at: Date;
}

export interface StructureRecord {
  id: string;
  holder_id: string;
  structure_code: string;
  jurisdiction_code: string;
  total_credits: string;
  investment_months: number;
  created_at: Date;
}

export interface BeneficiaryRecord {
  id: string;
  synthetic_name: string;
  synthetic_doc_ref: string;
  residence_jurisdiction_code: string;
  fictitious_age: number;
  synthetic_contact_channel: string;
  created_at: Date;
}

export interface TrustedPersonRecord {
  id: string;
  synthetic_name: string;
  relationship_label: string;
  synthetic_contact_channel: string;
  created_at: Date;
}

export interface JurisdictionRuleSetRecord {
  id: string;
  jurisdiction_code: string;
  version: string;
  display_name: string;
  confirmation_quorum: number;
  contestation_window_hours: number;
  requires_mandatory_analyst: boolean;
  minor_majority_age: number;
  resgate_penalty_months_threshold: number;
  resgate_penalty_rate_bps: number;
  allows_personal_wallet_portability: boolean;
  rules_payload: Record<string, unknown>;
  is_active: boolean;
  created_at: Date;
}

export interface RegistryVersionRecord {
  id: string;
  structure_id: string;
  version_number: number;
  status: RegistryStatus;
  instructions_note: string;
  revocation_reason: string | null;
  created_by_actor_id: string;
  activated_at: Date | null;
  revoked_at: Date | null;
  frozen_at: Date | null;
  lock_version: number;
  created_at: Date;
}

export interface RegistryAllocationRecord {
  id: string;
  registry_version_id: string;
  beneficiary_id: string;
  percentage: string;
  unaware_of_investment: boolean;
  instruction_note: string;
  created_at: Date;
}

export interface RegistryTrustedPersonRecord {
  id: string;
  registry_version_id: string;
  trusted_person_id: string;
  slot_order: 1 | 2 | 3;
  created_at: Date;
}

export interface GuardianRecord {
  id: string;
  synthetic_name: string;
  synthetic_doc_ref: string;
  synthetic_contact_channel: string;
  created_at: Date;
}

export interface FrozenRegistrySnapshot {
  registryVersionId: string;
  versionNumber: number;
  structureId: string;
  structureCode: string;
  structureJurisdictionCode: string;
  totalCredits: string;
  investmentMonths: number;
  allocations: Array<{
    beneficiaryId: string;
    syntheticName: string;
    residenceJurisdictionCode: string;
    fictitiousAge: number;
    percentage: string;
    unawareOfInvestment: boolean;
    syntheticContactChannel?: string;
  }>;
  trustedPersons: Array<{
    witnessId: string;
    syntheticName: string;
    slotOrder: 1 | 2 | 3;
  }>;
}

export interface SuccessionCaseRecord {
  id: string;
  structure_id: string;
  registry_version_id: string;
  structure_rule_set_id: string;
  structure_jurisdiction_code: string;
  structure_rule_version: string;
  frozen_snapshot: FrozenRegistrySnapshot;
  state: CaseState;
  reported_by_actor_id: string;
  reported_by_role: ActorRole;
  reported_at: Date;
  contestation_deadline_at: Date | null;
  closed_at: Date | null;
  lock_version: number;
  created_at: Date;
}

export interface BeneficiaryClaimRecord {
  id: string;
  case_id: string;
  beneficiary_id: string;
  state: ClaimState;
  unaware_of_investment: boolean;
  reference_code: string;
  destination_jurisdiction_code: string;
  destination_rule_set_id: string;
  destination_rule_version: string;
  snapshot_percentage: string;
  snapshot_gross_credits: string;
  is_minor_at_open: boolean;
  identity_verified_by_actor_id: string | null;
  identity_verified_at: Date | null;
  lock_version: number;
  created_at: Date;
}

export interface EvidenceRecord {
  id: string;
  case_id: string;
  claim_id: string | null;
  evidence_kind: EvidenceKind;
  synthetic_label: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO';
  document_code: string;
  declared_hash: string;
  computed_hash: string;
  integrity_status: IntegrityStatus;
  validation_status: ValidationStatus;
  submitted_by_actor_id: string;
  validated_by_actor_id: string | null;
  metadata_redacted: Record<string, unknown>;
  created_at: Date;
  validated_at: Date | null;
}

export interface GuardianLinkRecord {
  id: string;
  case_id: string;
  claim_id: string;
  beneficiary_id: string;
  guardian_id: string;
  evidence_id: string | null;
  validation_status: 'PENDING' | 'HUMAN_VERIFIED' | 'REJECTED';
  verified_by_actor_id: string | null;
  verified_at: Date | null;
  created_at: Date;
}

export interface WitnessConfirmationRecord {
  id: string;
  case_id: string;
  trusted_person_id: string;
  decision: WitnessDecision;
  channel: string;
  submitted_by_actor_id: string;
  notes: string;
  created_at: Date;
}

export interface ContestationRecord {
  id: string;
  case_id: string;
  claim_id: string | null;
  opened_by_actor_id: string;
  opened_by_role: ActorRole;
  reason: string;
  evidence_id: string | null;
  status: ContestationStatus;
  is_post_execution: boolean;
  resolution_notes: string | null;
  resolved_by_actor_id: string | null;
  opened_at: Date;
  resolved_at: Date | null;
}

export interface ComplianceOpinionRecord {
  id: string;
  case_id: string;
  claim_id: string | null;
  outcome: OpinionOutcome;
  rationale: string;
  pending_items: string[];
  human_legal_note: string;
  structure_rule_code: string;
  structure_rule_version: string;
  destination_rule_code: string;
  destination_rule_version: string;
  issued_by_actor_id: string;
  issued_by_role: ActorRole;
  is_deterministic_auto: boolean;
  created_at: Date;
}

export interface BeneficiaryChoiceRecord {
  id: string;
  case_id: string;
  claim_id: string;
  option_type: PayoutOptionType;
  destination_type: DestinationType;
  destination_ref: string;
  chosen_by_actor_id: string;
  chosen_by_role: ActorRole;
  created_at: Date;
}

export interface PayoutExecutionRecord {
  id: string;
  case_id: string;
  beneficiary_id: string;
  claim_id: string;
  choice_id: string;
  opinion_id: string;
  execution_type: PayoutOptionType;
  idempotency_key: string;
  gross_credits: string;
  penalty_rate_bps: number;
  penalty_credits: string;
  net_credits: string;
  structure_rule_version: string;
  destination_rule_version: string;
  approved_by_actor_id: string | null;
  executed_by_actor_id: string;
  executed_at: Date;
}

export type AuditOutcome = 'SUCCESS' | 'DENIED' | 'BLOCKED' | 'ERROR';

export interface AuditEventRecord {
  id: string;
  occurred_at: Date;
  correlation_id: string;
  idempotency_key: string | null;
  actor_id: string;
  actor_role: ActorRole;
  action: string;
  entity_type: string;
  entity_id: string;
  case_id: string | null;
  claim_id: string | null;
  previous_state: string | null;
  new_state: string | null;
  rule_version: string | null;
  outcome: AuditOutcome;
  reason_code: string;
  summary_redacted: Record<string, unknown>;
}

