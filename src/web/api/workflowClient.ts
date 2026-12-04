import { expectedContextHeaders } from './demoClient.js';
export type DestinationType = 'PERSONAL_WALLET_SIMULATED' | 'CUSTODIAL_LOCAL_SIMULATED' | 'CUSTODIAL_SUBACCOUNT_SIMULATED' | 'REDEMPTION_SIMULATED';
export interface PayoutOptions { claimId: string; eligible: boolean; blockReason: string | null; grossCredits: string; penaltyRateBps: number; estimatedPenaltyCredits: string; estimatedNetRedemptionCredits: string; allowedPortabilityDestinations: DestinationType[]; redemptionAllowed: boolean; ruleVersions: string; }
export interface ClaimWorkspace {
  id: string; beneficiaryId: string; beneficiaryName: string; state: string; isMinor: boolean; identityVerified: boolean;
  referenceCode: string | null; percentage: number | null; grossCredits: string | null;
  guardian: { id: string; guardianId: string; validationStatus: string; evidenceId: string | null } | null;
  identityEvidences: Array<{ id: string; documentCode: string; validationStatus: string; simulatedFaceResult: string | null }>;
  choice: { id: string; optionType: string; destinationType: string; destinationRef: string } | null;
  execution: { id: string; executionType: string; grossCredits: string; penaltyCredits: string; netCredits: string; executedAt: string } | null;
  capabilities: { submitIdentity: boolean; reviewIdentity: boolean; submitGuardian: boolean; reviewGuardian: boolean; choose: boolean; execute: boolean };
  payoutOptions: PayoutOptions | null;
}
export interface CaseWorkspace {
  case: { id: string; structureId: string; structureCode: string; holderName: string; state: string; structureJurisdictionCode: string; structureRuleVersion: string; registryVersionId: string; reportedAt: string; contestationDeadlineAt: string | null; lockVersion: number };
  appliedRule: {displayName:string; jurisdictionCode:string; version:string; confirmationQuorum:number; contestationWindowHours:number; requiresMandatoryAnalyst:boolean; minorMajorityAge:number; resgatePenaltyMonthsThreshold:number; resgatePenaltyRateBps:number; allowsPersonalWalletPortability:boolean}|null;
  claims: ClaimWorkspace[];
  evidences: Array<{ id: string; evidenceKind?: 'EVENT' | 'ADDITIONAL'; documentCode: string; syntheticLabel: string; integrityStatus: string; validationStatus: string; submittedByActorId: string; validatedByActorId: string | null; createdAt: string }>;
  notifications: Array<{ id: string; beneficiaryId: string; referenceCode: string; channel: string; maskedRecipient: string; neutralMessage: string; status: string; attemptCount: number; sentAt: string }>;
  witnessProgress: { caseId: string; caseState: string; confirmCount: number; rejectCount: number; totalWitnesses: number; quorumRequired: number; quorumReached: boolean; hasRejectionSignal: boolean; votes: Array<{ witnessId: string; decision: string; createdAt: string }> };
  opinions: Array<{ id: string; claimId: string | null; outcome: string; rationale: string; pendingItems: string[]; humanLegalNote: string; structureRuleCode: string; structureRuleVersion: string; destinationRuleCode: string; destinationRuleVersion: string; issuedByActorId: string; issuedByRole: string; createdAt: string }>;
  contestations: Array<{ id: string; claimId: string | null; openedByActorId: string; openedByRole: string; reason: string; status: string; isPostExecution: boolean; evidenceId:string|null; resolutionNotes: string | null; openedAt: string; resolvedAt: string | null }>;
  timeline: Array<{ id: string; action: string; actorRole: string; occurredAt: string; previousState: string | null; newState: string | null }>;
  capabilities: { submitEventEvidence: boolean; reviewEventEvidence: boolean; notify: boolean; confirm: boolean; contest: boolean; resolveContestation: boolean; issueOpinion: boolean; advance: boolean };
  nextAction: { title: string; description: string; responsibleRole: string };
  simulationNow: string;
}
export async function requestApi<T>(sessionId: string, path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json', 'x-demo-session-id': sessionId, ...expectedContextHeaders(), ...options.headers } });
  const body = await response.json().catch(() => ({})) as { message?: string };
  if (!response.ok) throw new Error(body.message || 'Não foi possível concluir a solicitação. Tente novamente.');
  return body as T;
}
export function fetchWorkspace(sessionId: string, caseId: string, signal?: AbortSignal) { return requestApi<CaseWorkspace>(sessionId, `/api/cases/${encodeURIComponent(caseId)}/workspace`, { signal }); }
export function postAction<T = unknown>(sessionId: string, path: string, body: unknown = {}) { return requestApi<T>(sessionId, path, { method: 'POST', body: JSON.stringify(body) }); }
