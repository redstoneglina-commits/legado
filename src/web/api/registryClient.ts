import { expectedContextHeaders } from './demoClient.js';
export type JurisdictionCode = string;

export interface StructureListItem {
  id: string;
  structureCode: string;
  holderId: string;
  holderName: string;
  jurisdictionCode: string;
  totalCredits: string | null;
  investmentMonths: number;
  hasOpenCase: boolean;
  openCaseState: string | null;
  activeVersionNumber: number | null;
  activeVersionStatus: string | null;
}

export interface RegistryAllocationDetail {
  id?: string;
  beneficiaryId?: string;
  syntheticName: string;
  syntheticDocRef: string;
  residenceJurisdictionCode: JurisdictionCode;
  fictitiousAge: number;
  syntheticContactChannel: string;
  percentage: number;
  unawareOfInvestment: boolean;
  instructionNote: string;
}

export interface RegistryDetailsResponse {
  structure: StructureListItem;
  canEdit: boolean;
  lockReason: string | null;
  privacyRedacted: boolean;
  activeVersion: {
    id: string;
    versionNumber: number;
    status: string;
    instructionsNote: string;
    lockVersion: number;
  } | null;
  allocations: RegistryAllocationDetail[];
  trustedPersons: Array<{
    id: string;
    syntheticName: string;
    relationshipLabel: string;
  }>;
}

async function requestRegistryApi<T>(
  path: string,
  sessionId: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-demo-session-id': sessionId, ...expectedContextHeaders(),
      ...(options.headers as Record<string, string> | undefined),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) {
    throw new Error(data.message ?? 'Erro ao comunicar com o registro de beneficiários.');
  }
  return data as T;
}

export async function fetchStructures(
  sessionId: string
): Promise<StructureListItem[]> {
  const res = await requestRegistryApi<{ structures: StructureListItem[] }>(
    '/api/registry/structures',
    sessionId,
    { method: 'GET' }
  );
  return res.structures;
}

export function fetchRegistryDetails(
  sessionId: string,
  structureId: string
): Promise<RegistryDetailsResponse> {
  return requestRegistryApi<RegistryDetailsResponse>(
    `/api/registry/structures/${encodeURIComponent(structureId)}`,
    sessionId,
    { method: 'GET' }
  );
}

export function createPreEventStructureApi(
  sessionId: string,
  payload: {
    holderId?: string;
    jurisdictionCode?: JurisdictionCode;
    totalCredits?: number;
    investmentMonths?: number;
  }
): Promise<{ structureId: string; structureCode: string }> {
  return requestRegistryApi<{ structureId: string; structureCode: string }>(
    '/api/registry/structures',
    sessionId,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function saveDistributionApi(
  sessionId: string,
  structureId: string,
  payload: {
    instructionsNote: string;
    allocations: RegistryAllocationDetail[];
    expectedVersionNumber?: number;
    trustedPersonIds?: [string,string,string];
  }
): Promise<RegistryDetailsResponse> {
  return requestRegistryApi<RegistryDetailsResponse>(
    `/api/registry/structures/${encodeURIComponent(structureId)}/distribution`,
    sessionId,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
}

export interface RegistryVersionHistoryItem {
  id: string;
  versionNumber: number;
  status: 'DRAFT' | 'ACTIVE' | 'SUPERSEDED' | 'REVOKED' | 'FROZEN_FOR_CASE';
  instructionsNote: string;
  revocationReason: string | null;
  createdByActorId: string;
  createdAt: string;
  activatedAt: string | null;
  revokedAt: string | null;
  frozenAt: string | null;
  lockVersion: number;
  usedByCases: Array<{
    caseId: string;
    state: string;
    reportedAt: string;
  }>;
  allocations: Array<{
    beneficiaryId: string;
    syntheticName: string;
    syntheticDocRef: string;
    residenceJurisdictionCode: JurisdictionCode;
    fictitiousAge: number;
    percentage: number;
    unawareOfInvestment: boolean;
  }>;
  trustedPersons: Array<{
    id: string;
    syntheticName: string;
  }>;
}

export interface RegistryHistoryResponse {
  structureId: string;
  structureCode: string;
  privacyRedacted: boolean;
  versions: RegistryVersionHistoryItem[];
}

export function fetchRegistryHistory(
  sessionId: string,
  structureId: string
): Promise<RegistryHistoryResponse> {
  return requestRegistryApi<RegistryHistoryResponse>(
    `/api/registry/structures/${encodeURIComponent(structureId)}/history`,
    sessionId,
    { method: 'GET' }
  );
}

export function revokeActiveVersionApi(
  sessionId: string,
  structureId: string,
  payload: { reason: string; expectedVersionNumber?: number }
): Promise<RegistryHistoryResponse> {
  return requestRegistryApi<RegistryHistoryResponse>(
    `/api/registry/structures/${encodeURIComponent(structureId)}/revoke`,
    sessionId,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

