export type DemoScenarioId = 'familia-oliveira' | 'familia-nascimento';
export type ActorRole = 'HOLDER' | 'BENEFICIARY' | 'TRUSTED_PERSON' | 'ADVISOR' | 'ANALYST' | 'GUARDIAN' | 'EXECUTOR' | 'AUDITOR' | 'SYSTEM';

export interface DemoActorProfile {
  actorId: string;
  label: string;
  role: ActorRole;
  roleLabel: string;
  summary: string;
}

export interface DemoScenarioDescriptor {
  id: DemoScenarioId;
  title: string;
  jurisdictionCode: 'LUMINA_A' | 'BRUMALIA_B';
  jurisdictionLabel: string;
  headline: string;
  highlights: readonly string[];
  defaultActorId: string;
  actors: readonly DemoActorProfile[];
}

export interface DemoSessionState {
  sessionId: string;
  isCustom?: boolean;
  isSimulation: true;
  disclaimer: string;
  scenario: DemoScenarioDescriptor;
  activeActor: DemoActorProfile;
  resetCount: number;
  updatedAt: string;
  clockNow?: string;
  clockOffsetHours?: number;
  startingPoint?: 'registration' | 'case-study';
}

export interface DemoCatalogResponse {
  isSimulation: true;
  disclaimer: string;
  scenarios: readonly DemoScenarioDescriptor[];
}

const SESSION_STORAGE_KEY = 'cartorio_d6_demo_session_id';
const CONTEXT_KEY = 'cartorio_d6_demo_context';
export function expectedContextHeaders(): Record<string,string> { try { const context=window.sessionStorage.getItem(CONTEXT_KEY); return context?{'x-demo-context':context}:{}; } catch { return {}; } }


export function getStoredDemoSessionId(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredDemoSessionId(sessionId: string | null): void {
  try {
    if (sessionId) {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, sessionId);
    } else {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      window.sessionStorage.removeItem(CONTEXT_KEY);
    }
  } catch {
    // Ambiente sem sessionStorage disponível
  }
}

async function requestDemoApi<T>(
  path: string,
  options: RequestInit = {},
  sessionId?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (sessionId) {
    headers['x-demo-session-id'] = sessionId;
  }

  const res = await fetch(path, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers as Record<string, string> | undefined),
    },
  });

  const data = (await res.json().catch(() => ({}))) as {
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message ?? 'Falha ao comunicar com o serviço de demonstração.');
  }
  const state=data as Partial<DemoSessionState>;
  if(state.activeActor&&state.scenario)try{window.sessionStorage.setItem(CONTEXT_KEY,`${state.scenario.id}:${state.activeActor.actorId}:${state.resetCount}`);}catch{}
  return data as T;
}

export function fetchDemoCatalog(): Promise<DemoCatalogResponse> {
  return requestDemoApi<DemoCatalogResponse>('/api/demo/catalog', {
    method: 'GET',
  });
}

export async function enterDemo(
  scenarioId: DemoScenarioId
): Promise<DemoSessionState> {
  const session = await requestDemoApi<DemoSessionState>('/api/demo/enter', {
    method: 'POST',
    body: JSON.stringify({ scenarioId }),
  });
  setStoredDemoSessionId(session.sessionId);
  return session;
}

export function fetchDemoSession(sessionId: string): Promise<DemoSessionState> {
  return requestDemoApi<DemoSessionState>(
    '/api/demo/session',
    { method: 'GET' },
    sessionId
  );
}

export function switchActor(
  sessionId: string,
  actorId: string
): Promise<DemoSessionState> {
  return requestDemoApi<DemoSessionState>(
    '/api/demo/switch-actor',
    {
      method: 'POST',
      body: JSON.stringify({ actorId }),
    },
    sessionId
  );
}

export function switchScenario(
  sessionId: string,
  scenarioId: DemoScenarioId
): Promise<DemoSessionState> {
  return requestDemoApi<DemoSessionState>(
    '/api/demo/switch-scenario',
    {
      method: 'POST',
      body: JSON.stringify({ scenarioId }),
    },
    sessionId
  );
}

export function resetScenario(
  sessionId: string,
  scenarioId?: DemoScenarioId,
  startingPoint: 'registration' | 'case-study' = 'case-study'
): Promise<DemoSessionState> {
  return requestDemoApi<DemoSessionState>(
    '/api/demo/reset',
    {
      method: 'POST',
      body: JSON.stringify({ scenarioId, startingPoint }),
    },
    sessionId
  );
}

export function advanceDemoClock(sessionId: string, hours: number): Promise<DemoSessionState> {
  return requestDemoApi<DemoSessionState>('/api/demo/advance-clock', {
    method: 'POST', body: JSON.stringify({ hours }),
  }, sessionId);
}


export async function accessWorkspace(mode:'login'|'signup',payload:{alias:string;password:string;name?:string;scenarioId?:DemoScenarioId}):Promise<DemoSessionState>{
  const session=await requestDemoApi<DemoSessionState>(`/api/workspace/${mode}`,{method:'POST',body:JSON.stringify(payload)});
  setStoredDemoSessionId(session.sessionId);return session;
}
export async function exitWorkspace(sessionId:string):Promise<void>{
  if(sessionId.startsWith('lab_'))await requestDemoApi('/api/workspace/logout',{method:'POST'},sessionId);
  setStoredDemoSessionId(null);
}
