import { expectedContextHeaders } from './demoClient.js';
export interface SuccessionCaseSummary {
  id: string;
  structureId: string;
  structureCode: string;
  structureJurisdictionCode: string;
  structureRuleVersion: string;
  registryVersionId: string;
  state: string;
  reportedByActorId: string;
  reportedByRole: string;
  reportedAt: string;
  lockVersion: number;
}

async function requestCasesApi<T>(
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
    throw new Error(data.message ?? 'Erro ao comunicar com serviço de casos.');
  }
  return data as T;
}

export async function fetchCases(
  sessionId: string
): Promise<SuccessionCaseSummary[]> {
  const res = await requestCasesApi<{ cases: SuccessionCaseSummary[] }>(
    '/api/cases',
    sessionId,
    { method: 'GET' }
  );
  return res.cases;
}

export function openCaseApi(
  sessionId: string,
  payload: { structureId: string; declaredEventDate: string; notes?: string }
): Promise<SuccessionCaseSummary> {
  return requestCasesApi<SuccessionCaseSummary>('/api/cases', sessionId, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

