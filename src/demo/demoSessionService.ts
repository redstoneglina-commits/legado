import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import {
  DEMO_SCENARIOS,
  getDemoActor,
  getDemoScenario,
  type DemoActorProfile,
  type DemoScenarioDescriptor,
  type DemoScenarioId,
} from './demoCatalog.js';

export class DemoModeDisabledError extends Error {
  readonly code = 'DEMO_MODE_DISABLED';
  readonly httpStatus = 403;

  constructor(message: string) {
    super(message);
    this.name = 'DemoModeDisabledError';
  }
}

export class DemoValidationError extends Error {
  readonly code = 'DEMO_VALIDATION_ERROR';
  readonly httpStatus = 400;

  constructor(message: string) {
    super(message);
    this.name = 'DemoValidationError';
  }
}

export class DemoSessionNotFoundError extends Error {
  readonly code = 'DEMO_SESSION_NOT_FOUND';
  readonly httpStatus = 404;

  constructor(message: string) {
    super(message);
    this.name = 'DemoSessionNotFoundError';
  }
}

interface DemoSessionRow {
  id: string;
  scenario_id: DemoScenarioId;
  active_actor_id: string;
  active_actor_role: DemoActorProfile['role'];
  reset_count: number;
  is_simulation: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface DemoSessionState {
  sessionId: string;
  isSimulation: true;
  disclaimer: string;
  scenario: DemoScenarioDescriptor;
  activeActor: DemoActorProfile;
  resetCount: number;
  updatedAt: string;
}

const SIMULATION_DISCLAIMER =
  'SIMULAÇÃO FICTÍCIA — Dados sintéticos e isolados. Não movimenta valores nem envia mensagens reais.';

/**
 * Impede qualquer ativação do modo demo caso a aplicação esteja explicitamente
 * configurada como ambiente real de produção (`APP_MODE=real_production` ou `DEMO_MODE=false`).
 */
export function assertDemoModeAllowed(): void {
  if (
    process.env.APP_MODE === 'real_production' ||
    process.env.DEMO_MODE === 'false'
  ) {
    throw new DemoModeDisabledError(
      'Modo demonstração desabilitado fora do ambiente de demonstração.'
    );
  }
}

function hydrateSession(row: DemoSessionRow): DemoSessionState {
  const scenario = getDemoScenario(row.scenario_id);
  if (!scenario) {
    throw new DemoValidationError(`Cenário desconhecido: ${row.scenario_id}`);
  }
  const activeActor =
    getDemoActor(row.scenario_id, row.active_actor_id) ??
    getDemoActor(row.scenario_id, scenario.defaultActorId);

  if (!activeActor) {
    throw new DemoValidationError('Perfil de ator demo indisponível.');
  }

  return {
    sessionId: row.id,
    isSimulation: true,
    disclaimer: SIMULATION_DISCLAIMER,
    scenario,
    activeActor,
    resetCount: row.reset_count,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function enterDemoSession(
  pool: Pool,
  input: { scenarioId?: string; sessionId?: string } = {}
): Promise<DemoSessionState> {
  assertDemoModeAllowed();

  const chosenScenarioId = (input.scenarioId ??
    DEMO_SCENARIOS[0]!.id) as DemoScenarioId;
  const scenario = getDemoScenario(chosenScenarioId);
  if (!scenario) {
    throw new DemoValidationError(
      `Cenário fictício inválido: ${String(input.scenarioId)}`
    );
  }

  const defaultActor = getDemoActor(scenario.id, scenario.defaultActorId)!;
  const sessionId = input.sessionId?.trim() || `demo_${randomUUID()}`;

  const res = await pool.query<DemoSessionRow>(
    `INSERT INTO demo_sessions (
       id, scenario_id, active_actor_id, active_actor_role, reset_count, is_simulation
     ) VALUES ($1, $2, $3, $4, 0, TRUE)
     ON CONFLICT (id) DO UPDATE SET
       scenario_id = EXCLUDED.scenario_id,
       active_actor_id = EXCLUDED.active_actor_id,
       active_actor_role = EXCLUDED.active_actor_role,
       updated_at = NOW()
     RETURNING *`,
    [sessionId, scenario.id, defaultActor.actorId, defaultActor.role]
  );

  return hydrateSession(res.rows[0]!);
}

export async function getDemoSession(
  pool: Pool,
  sessionId: string
): Promise<DemoSessionState> {
  assertDemoModeAllowed();
  if (!sessionId || sessionId.trim().length === 0) {
    throw new DemoSessionNotFoundError('Identificador de sessão demo ausente.');
  }
  const res = await pool.query<DemoSessionRow>(
    'SELECT * FROM demo_sessions WHERE id = $1',
    [sessionId.trim()]
  );
  const row = res.rows[0];
  if (!row) {
    throw new DemoSessionNotFoundError('Sessão de demonstração não encontrada.');
  }
  return hydrateSession(row);
}

export async function switchDemoActor(
  pool: Pool,
  sessionId: string,
  actorId: string
): Promise<DemoSessionState> {
  assertDemoModeAllowed();
  const current = await getDemoSession(pool, sessionId);
  const targetActor = getDemoActor(current.scenario.id, actorId);
  if (!targetActor) {
    throw new DemoValidationError(
      `Ator ${actorId} não pertence ao cenário ${current.scenario.id}.`
    );
  }

  const res = await pool.query<DemoSessionRow>(
    `UPDATE demo_sessions
     SET active_actor_id = $2,
         active_actor_role = $3,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [current.sessionId, targetActor.actorId, targetActor.role]
  );
  return hydrateSession(res.rows[0]!);
}

export async function switchDemoScenario(
  pool: Pool,
  sessionId: string,
  scenarioId: string
): Promise<DemoSessionState> {
  assertDemoModeAllowed();
  const current = await getDemoSession(pool, sessionId);
  const targetScenario = getDemoScenario(scenarioId);
  if (!targetScenario) {
    throw new DemoValidationError(`Cenário inválido: ${scenarioId}`);
  }
  const defaultActor = getDemoActor(
    targetScenario.id,
    targetScenario.defaultActorId
  )!;

  const res = await pool.query<DemoSessionRow>(
    `UPDATE demo_sessions
     SET scenario_id = $2,
         active_actor_id = $3,
         active_actor_role = $4,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      current.sessionId,
      targetScenario.id,
      defaultActor.actorId,
      defaultActor.role,
    ]
  );
  return hydrateSession(res.rows[0]!);
}

export async function resetDemoSession(
  pool: Pool,
  sessionId: string,
  scenarioId?: string
): Promise<DemoSessionState> {
  assertDemoModeAllowed();
  const current = await getDemoSession(pool, sessionId);
  const targetScenario = scenarioId
    ? getDemoScenario(scenarioId)
    : current.scenario;

  if (!targetScenario) {
    throw new DemoValidationError(`Cenário inválido para reinício: ${scenarioId}`);
  }

  const defaultActor = getDemoActor(
    targetScenario.id,
    targetScenario.defaultActorId
  )!;

  const res = await pool.query<DemoSessionRow>(
    `UPDATE demo_sessions
     SET scenario_id = $2,
         active_actor_id = $3,
         active_actor_role = $4,
         reset_count = reset_count + 1,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      current.sessionId,
      targetScenario.id,
      defaultActor.actorId,
      defaultActor.role,
    ]
  );
  return hydrateSession(res.rows[0]!);
}

