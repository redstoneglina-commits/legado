import type {
  ActorRole,
  CaseState,
  ClaimState,
  RegistryStatus,
} from '../db/types.js';

export type TransitionDomain = 'REGISTRY' | 'CASE' | 'CLAIM';

export type RegistryCommand =
  | 'ACTIVATE_REGISTRY_VERSION'
  | 'SUPERSEDE_REGISTRY_VERSION'
  | 'REVOKE_REGISTRY_VERSION'
  | 'FREEZE_REGISTRY_FOR_CASE';

export type CaseCommand =
  | 'MARK_EVENT_EVIDENCE_PENDING'
  | 'VALIDATE_EVENT_EVIDENCE'
  | 'NOTIFY_BENEFICIARIES'
  | 'OPEN_CLAIMS_PHASE'
  | 'OPEN_CONFIRMATIONS'
  | 'OPEN_CONTESTATION_WINDOW'
  | 'ESCALATE_QUORUM_REJECTED'
  | 'OPEN_CONTESTATION'
  | 'CLOSE_CONTESTATION_WINDOW'
  | 'RESOLVE_CONTESTATION_TO_COMPLIANCE'
  | 'RESOLVE_CONTESTATION_TO_DOCUMENTS'
  | 'RESOLVE_CONTESTATION_TO_REJECTED'
  | 'APPROVE_CASE'
  | 'REQUEST_CASE_DOCUMENTS'
  | 'REJECT_CASE'
  | 'RESUBMIT_CASE_DOCUMENTS'
  | 'CLOSE_CASE';

export type ClaimCommand =
  | 'START_CLAIM'
  | 'SUBMIT_IDENTITY_PROOF'
  | 'VERIFY_IDENTITY'
  | 'ROUTE_MINOR_TO_GUARDIAN'
  | 'ROUTE_ADULT_TO_CHOICE'
  | 'VALIDATE_GUARDIAN'
  | 'MARK_CLAIM_READY'
  | 'COMPLETE_PORTABILITY'
  | 'COMPLETE_REDEMPTION'
  | 'BLOCK_CLAIM'
  | 'UNBLOCK_CLAIM'
  | 'REJECT_CLAIM';

export type TransitionCommand = RegistryCommand | CaseCommand | ClaimCommand;

export interface TransitionRule<S extends string = string> {
  domain: TransitionDomain;
  command: TransitionCommand;
  from: readonly S[];
  to: S;
  allowedRoles: readonly ActorRole[];
  auditAction: string;
}

export const REGISTRY_TRANSITIONS: Record<
  RegistryCommand,
  TransitionRule<RegistryStatus>
> = {
  ACTIVATE_REGISTRY_VERSION: {
    domain: 'REGISTRY',
    command: 'ACTIVATE_REGISTRY_VERSION',
    from: ['DRAFT'],
    to: 'ACTIVE',
    allowedRoles: ['HOLDER', 'ADVISOR'],
    auditAction: 'REGISTRY_VERSION_ACTIVATED',
  },
  SUPERSEDE_REGISTRY_VERSION: {
    domain: 'REGISTRY',
    command: 'SUPERSEDE_REGISTRY_VERSION',
    from: ['ACTIVE'],
    to: 'SUPERSEDED',
    allowedRoles: ['HOLDER', 'ADVISOR', 'SYSTEM'],
    auditAction: 'REGISTRY_VERSION_SUPERSEDED',
  },
  REVOKE_REGISTRY_VERSION: {
    domain: 'REGISTRY',
    command: 'REVOKE_REGISTRY_VERSION',
    from: ['ACTIVE'],
    to: 'REVOKED',
    allowedRoles: ['HOLDER'],
    auditAction: 'REGISTRY_VERSION_REVOKED',
  },
  FREEZE_REGISTRY_FOR_CASE: {
    domain: 'REGISTRY',
    command: 'FREEZE_REGISTRY_FOR_CASE',
    from: ['ACTIVE'],
    to: 'FROZEN_FOR_CASE',
    allowedRoles: ['SYSTEM', 'BENEFICIARY', 'TRUSTED_PERSON', 'ADVISOR', 'GUARDIAN'],
    auditAction: 'REGISTRY_SNAPSHOT_FROZEN',
  },
};

export const CASE_TRANSITIONS: Record<CaseCommand, TransitionRule<CaseState>> = {
  MARK_EVENT_EVIDENCE_PENDING: {
    domain: 'CASE',
    command: 'MARK_EVENT_EVIDENCE_PENDING',
    from: ['EVENT_REPORTED'],
    to: 'EVENT_EVIDENCE_PENDING',
    allowedRoles: ['SYSTEM', 'ANALYST'],
    auditAction: 'EVENT_EVIDENCE_PENDING',
  },
  VALIDATE_EVENT_EVIDENCE: {
    domain: 'CASE',
    command: 'VALIDATE_EVENT_EVIDENCE',
    from: ['EVENT_REPORTED', 'EVENT_EVIDENCE_PENDING'],
    to: 'EVENT_VALIDATED',
    allowedRoles: ['SYSTEM', 'ANALYST'],
    auditAction: 'EVENT_EVIDENCE_VALIDATED',
  },
  NOTIFY_BENEFICIARIES: {
    domain: 'CASE',
    command: 'NOTIFY_BENEFICIARIES',
    from: ['EVENT_VALIDATED'],
    to: 'BENEFICIARIES_NOTIFIED',
    allowedRoles: ['SYSTEM', 'ADVISOR'],
    auditAction: 'BENEFICIARIES_NOTIFIED',
  },
  OPEN_CLAIMS_PHASE: {
    domain: 'CASE',
    command: 'OPEN_CLAIMS_PHASE',
    from: ['BENEFICIARIES_NOTIFIED'],
    to: 'CLAIMS_IN_PROGRESS',
    allowedRoles: ['SYSTEM', 'BENEFICIARY', 'GUARDIAN', 'ADVISOR'],
    auditAction: 'CASE_CLAIMS_STARTED',
  },
  OPEN_CONFIRMATIONS: {
    domain: 'CASE',
    command: 'OPEN_CONFIRMATIONS',
    from: ['CLAIMS_IN_PROGRESS'],
    to: 'CONFIRMATIONS_PENDING',
    allowedRoles: ['SYSTEM', 'ADVISOR', 'TRUSTED_PERSON'],
    auditAction: 'CONFIRMATIONS_OPENED',
  },
  OPEN_CONTESTATION_WINDOW: {
    domain: 'CASE',
    command: 'OPEN_CONTESTATION_WINDOW',
    from: ['CONFIRMATIONS_PENDING'],
    to: 'CONTESTATION_OPEN',
    allowedRoles: ['SYSTEM', 'TRUSTED_PERSON'],
    auditAction: 'QUORUM_2_OF_3_REACHED',
  },
  ESCALATE_QUORUM_REJECTED: {
    domain: 'CASE',
    command: 'ESCALATE_QUORUM_REJECTED',
    from: ['CONFIRMATIONS_PENDING'],
    to: 'COMPLIANCE_REVIEW',
    allowedRoles: ['SYSTEM', 'TRUSTED_PERSON'],
    auditAction: 'QUORUM_REJECTED_ESCALATED',
  },
  OPEN_CONTESTATION: {
    domain: 'CASE',
    command: 'OPEN_CONTESTATION',
    from: [
      'CLAIMS_IN_PROGRESS',
      'CONFIRMATIONS_PENDING',
      'CONTESTATION_OPEN',
      'COMPLIANCE_REVIEW',
      'APPROVED',
    ],
    to: 'CONTESTED',
    allowedRoles: ['BENEFICIARY', 'TRUSTED_PERSON', 'GUARDIAN', 'ADVISOR'],
    auditAction: 'CASE_BLOCKED_BY_CONTESTATION',
  },
  CLOSE_CONTESTATION_WINDOW: {
    domain: 'CASE',
    command: 'CLOSE_CONTESTATION_WINDOW',
    from: ['CONTESTATION_OPEN'],
    to: 'COMPLIANCE_REVIEW',
    allowedRoles: ['SYSTEM', 'ANALYST', 'ADVISOR'],
    auditAction: 'CONTESTATION_WINDOW_ELAPSED',
  },
  RESOLVE_CONTESTATION_TO_COMPLIANCE: {
    domain: 'CASE',
    command: 'RESOLVE_CONTESTATION_TO_COMPLIANCE',
    from: ['CONTESTED'],
    to: 'COMPLIANCE_REVIEW',
    allowedRoles: ['ANALYST'],
    auditAction: 'CONTESTATION_RESOLVED_BY_HUMAN',
  },
  RESOLVE_CONTESTATION_TO_DOCUMENTS: {
    domain: 'CASE',
    command: 'RESOLVE_CONTESTATION_TO_DOCUMENTS',
    from: ['CONTESTED'],
    to: 'REQUEST_DOCUMENTS',
    allowedRoles: ['ANALYST'],
    auditAction: 'CONTESTATION_RESOLVED_NEEDS_DOCUMENTS',
  },
  RESOLVE_CONTESTATION_TO_REJECTED: {
    domain: 'CASE',
    command: 'RESOLVE_CONTESTATION_TO_REJECTED',
    from: ['CONTESTED'],
    to: 'REJECTED',
    allowedRoles: ['ANALYST'],
    auditAction: 'CONTESTATION_UPHELD_REJECTED',
  },
  APPROVE_CASE: {
    domain: 'CASE',
    command: 'APPROVE_CASE',
    from: ['COMPLIANCE_REVIEW'],
    to: 'APPROVED',
    allowedRoles: ['ANALYST', 'SYSTEM'],
    auditAction: 'COMPLIANCE_OPINION_APPROVED',
  },
  REQUEST_CASE_DOCUMENTS: {
    domain: 'CASE',
    command: 'REQUEST_CASE_DOCUMENTS',
    from: ['COMPLIANCE_REVIEW'],
    to: 'REQUEST_DOCUMENTS',
    allowedRoles: ['ANALYST', 'SYSTEM'],
    auditAction: 'COMPLIANCE_OPINION_REQUEST_DOCUMENTS',
  },
  REJECT_CASE: {
    domain: 'CASE',
    command: 'REJECT_CASE',
    from: ['EVENT_EVIDENCE_PENDING', 'COMPLIANCE_REVIEW', 'REQUEST_DOCUMENTS'],
    to: 'REJECTED',
    allowedRoles: ['ANALYST'],
    auditAction: 'CASE_REJECTED',
  },
  RESUBMIT_CASE_DOCUMENTS: {
    domain: 'CASE',
    command: 'RESUBMIT_CASE_DOCUMENTS',
    from: ['REQUEST_DOCUMENTS'],
    to: 'COMPLIANCE_REVIEW',
    allowedRoles: ['ANALYST'],
    auditAction: 'CASE_DOCUMENTS_RESUBMITTED',
  },
  CLOSE_CASE: {
    domain: 'CASE',
    command: 'CLOSE_CASE',
    from: ['APPROVED', 'REJECTED'],
    to: 'CLOSED',
    allowedRoles: ['SYSTEM', 'ANALYST', 'EXECUTOR'],
    auditAction: 'CASE_CLOSED',
  },
};

export const CLAIM_TRANSITIONS: Record<ClaimCommand, TransitionRule<ClaimState>> = {
  START_CLAIM: {
    domain: 'CLAIM',
    command: 'START_CLAIM',
    from: ['NOTIFIED'],
    to: 'CLAIM_STARTED',
    allowedRoles: ['BENEFICIARY', 'GUARDIAN', 'ADVISOR'],
    auditAction: 'CLAIM_STARTED',
  },
  SUBMIT_IDENTITY_PROOF: {
    domain: 'CLAIM',
    command: 'SUBMIT_IDENTITY_PROOF',
    from: ['CLAIM_STARTED', 'IDENTITY_PENDING'],
    to: 'IDENTITY_PENDING',
    allowedRoles: ['BENEFICIARY', 'GUARDIAN', 'ADVISOR'],
    auditAction: 'IDENTITY_PROOF_SUBMITTED',
  },
  VERIFY_IDENTITY: {
    domain: 'CLAIM',
    command: 'VERIFY_IDENTITY',
    from: ['IDENTITY_PENDING'],
    to: 'IDENTITY_VERIFIED',
    allowedRoles: ['ANALYST', 'SYSTEM'],
    auditAction: 'IDENTITY_VERIFIED',
  },
  ROUTE_MINOR_TO_GUARDIAN: {
    domain: 'CLAIM',
    command: 'ROUTE_MINOR_TO_GUARDIAN',
    from: ['IDENTITY_VERIFIED'],
    to: 'GUARDIAN_REVIEW_PENDING',
    allowedRoles: ['SYSTEM', 'ANALYST'],
    auditAction: 'GUARDIAN_REQUIRED_FOR_MINOR',
  },
  ROUTE_ADULT_TO_CHOICE: {
    domain: 'CLAIM',
    command: 'ROUTE_ADULT_TO_CHOICE',
    from: ['IDENTITY_VERIFIED'],
    to: 'CHOICE_PENDING',
    allowedRoles: ['SYSTEM', 'ANALYST'],
    auditAction: 'CLAIM_ELIGIBLE_FOR_CHOICE',
  },
  VALIDATE_GUARDIAN: {
    domain: 'CLAIM',
    command: 'VALIDATE_GUARDIAN',
    from: ['GUARDIAN_REVIEW_PENDING'],
    to: 'CHOICE_PENDING',
    allowedRoles: ['ANALYST'],
    auditAction: 'GUARDIAN_VALIDATED_BY_HUMAN',
  },
  MARK_CLAIM_READY: {
    domain: 'CLAIM',
    command: 'MARK_CLAIM_READY',
    from: ['CHOICE_PENDING'],
    to: 'READY_TO_EXECUTE',
    allowedRoles: ['BENEFICIARY', 'GUARDIAN', 'SYSTEM', 'ANALYST'],
    auditAction: 'CLAIM_MARKED_READY_TO_EXECUTE',
  },
  COMPLETE_PORTABILITY: {
    domain: 'CLAIM',
    command: 'COMPLETE_PORTABILITY',
    from: ['READY_TO_EXECUTE'],
    to: 'EXECUTED_PORTABILITY',
    allowedRoles: ['EXECUTOR'],
    auditAction: 'PORTABILITY_EXECUTED',
  },
  COMPLETE_REDEMPTION: {
    domain: 'CLAIM',
    command: 'COMPLETE_REDEMPTION',
    from: ['READY_TO_EXECUTE'],
    to: 'EXECUTED_REDEMPTION',
    allowedRoles: ['EXECUTOR'],
    auditAction: 'REDEMPTION_EXECUTED',
  },
  BLOCK_CLAIM: {
    domain: 'CLAIM',
    command: 'BLOCK_CLAIM',
    from: [
      'IDENTITY_PENDING',
      'IDENTITY_VERIFIED',
      'GUARDIAN_REVIEW_PENDING',
      'CHOICE_PENDING',
      'READY_TO_EXECUTE',
    ],
    to: 'BLOCKED',
    allowedRoles: [
      'SYSTEM',
      'ANALYST',
      'BENEFICIARY',
      'TRUSTED_PERSON',
      'GUARDIAN',
      'ADVISOR',
    ],
    auditAction: 'CLAIM_BLOCKED',
  },
  UNBLOCK_CLAIM: {
    domain: 'CLAIM',
    command: 'UNBLOCK_CLAIM',
    from: ['BLOCKED'],
    to: 'CHOICE_PENDING',
    allowedRoles: ['ANALYST'],
    auditAction: 'CLAIM_UNBLOCKED',
  },
  REJECT_CLAIM: {
    domain: 'CLAIM',
    command: 'REJECT_CLAIM',
    from: [
      'NOTIFIED',
      'CLAIM_STARTED',
      'IDENTITY_PENDING',
      'IDENTITY_VERIFIED',
      'GUARDIAN_REVIEW_PENDING',
      'CHOICE_PENDING',
      'BLOCKED',
    ],
    to: 'REJECTED',
    allowedRoles: ['ANALYST', 'SYSTEM'],
    auditAction: 'CLAIM_REJECTED',
  },
};

export function getTransitionRule(
  domain: TransitionDomain,
  command: TransitionCommand
): TransitionRule {
  const table: Record<TransitionDomain, Record<string, TransitionRule>> = {
    REGISTRY: REGISTRY_TRANSITIONS,
    CASE: CASE_TRANSITIONS,
    CLAIM: CLAIM_TRANSITIONS,
  };
  const rule = table[domain][command];
  if (!rule) {
    throw new Error(`Comando de transição desconhecido (${domain}: ${command}).`);
  }
  return rule;
}

