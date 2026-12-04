import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { recordAuditEvent } from '../audit/auditService.js';
import { createDemoInstance, poolForClient, quoteDemoSchema, withSessionLock } from './demoIsolation.js';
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
  clock_offset_hours: number;
  starting_point: 'registration' | 'case-study';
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
  clockNow: string;
  clockOffsetHours: number;
  startingPoint: 'registration' | 'case-study';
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
    clockNow: new Date(Date.now() + (row.clock_offset_hours ?? 0) * 3_600_000).toISOString(),
    clockOffsetHours: row.clock_offset_hours ?? 0,
    startingPoint: row.starting_point ?? 'case-study',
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
  if (input.sessionId) {
    throw new DemoValidationError('A criação não aceita identificador de sessão fornecido pelo cliente.');
  }
  const sessionId = `demo_${randomUUID()}`;
  return withSessionLock(pool, sessionId, async client => {
    const res = await client.query<DemoSessionRow>(
      `INSERT INTO public.demo_sessions (
         id, scenario_id, active_actor_id, active_actor_role, reset_count, is_simulation
       ) VALUES ($1, $2, $3, $4, 0, TRUE) RETURNING *`,
      [sessionId, scenario.id, defaultActor.actorId, defaultActor.role]
    );
    try {
      await createDemoInstance(client, sessionId, scenario.id);
      return hydrateSession(res.rows[0]!);
    } catch (error) {
      await client.query('DELETE FROM public.demo_sessions WHERE id = $1', [sessionId]);
      throw error;
    }
  });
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
    'SELECT * FROM public.demo_sessions WHERE id = $1',
    [sessionId.trim()]
  );
  const row = res.rows[0];
  if (!row) {
    throw new DemoSessionNotFoundError('Sessão de demonstração não encontrada.');
  }
  return hydrateSession(row);
}

export async function switchDemoActor(
  pool: Pool, sessionId: string, actorId: string
): Promise<DemoSessionState> {
  assertDemoModeAllowed();
  return withSessionLock(pool, sessionId, async client => {
    const current = await getDemoSession(poolForClient(client), sessionId);
    const target = getDemoActor(current.scenario.id, actorId);
    if (!target) throw new DemoValidationError('Perfil indisponível neste cenário.');
    const result = await client.query<DemoSessionRow>(
      `UPDATE public.demo_sessions SET active_actor_id = $2, active_actor_role = $3,
         updated_at = NOW() WHERE id = $1 RETURNING *`,
      [sessionId, target.actorId, target.role]
    );
    return hydrateSession(result.rows[0]!);
  });
}

/** Restoring a session is activity too; serialize it with cleanup and scenario changes. */
export async function restoreDemoSession(pool: Pool, sessionId: string): Promise<DemoSessionState> {
  assertDemoModeAllowed();
  return withSessionLock(pool, sessionId, async client => {
    const current = await getDemoSession(poolForClient(client), sessionId);
    const result = await client.query<DemoSessionRow>(
      'UPDATE public.demo_sessions SET updated_at = NOW() WHERE id = $1 RETURNING *',
      [current.sessionId]
    );
    return hydrateSession(result.rows[0]!);
  });
}

export async function switchDemoScenario(
  pool: Pool, sessionId: string, scenarioId: string
): Promise<DemoSessionState> {
  assertDemoModeAllowed();
  const target = getDemoScenario(scenarioId);
  if (!target) throw new DemoValidationError('Cenário fictício inválido.');
  return withSessionLock(pool, sessionId, async client => {
    await getDemoSession(poolForClient(client), sessionId);
    await createDemoInstance(client, sessionId, target.id);
    const instance = await client.query<{ starting_point: string }>('SELECT starting_point FROM public.demo_instances WHERE session_id=$1 AND scenario_id=$2', [sessionId, target.id]);
    const actor = instance.rows[0]?.starting_point === 'registration'
      ? target.actors.find(profile => profile.role === 'HOLDER')!
      : getDemoActor(target.id, target.defaultActorId)!;
    const result = await client.query<DemoSessionRow>(
      `UPDATE public.demo_sessions SET scenario_id = $2, active_actor_id = $3,
         active_actor_role = $4, starting_point = (SELECT starting_point FROM public.demo_instances WHERE session_id = $1 AND scenario_id = $2), updated_at = NOW() WHERE id = $1 RETURNING *`,
      [sessionId, target.id, actor.actorId, actor.role]
    );
    return hydrateSession(result.rows[0]!);
  });
}

export async function resetDemoSession(
  pool: Pool, sessionId: string, scenarioId?: string, startingPoint: 'registration' | 'case-study' = 'case-study'
): Promise<DemoSessionState> {
  assertDemoModeAllowed();
  return withSessionLock(pool, sessionId, async client => {
    const current = await getDemoSession(poolForClient(client), sessionId);
    const target = scenarioId ? getDemoScenario(scenarioId) : current.scenario;
    if (!target) throw new DemoValidationError('Cenário fictício inválido para reinício.');
    if (!['registration', 'case-study'].includes(startingPoint)) throw new DemoValidationError('Ponto inicial inválido.');
    await createDemoInstance(client, sessionId, target.id, true, startingPoint);
    const actor = startingPoint === 'registration'
      ? target.actors.find(profile => profile.role === 'HOLDER')!
      : getDemoActor(target.id, target.defaultActorId)!;
    const result = await client.query<DemoSessionRow>(
      `UPDATE public.demo_sessions SET scenario_id = $2, active_actor_id = $3,
         active_actor_role = $4, reset_count = reset_count + 1,
         clock_offset_hours = 0, starting_point = $5, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [sessionId, target.id, actor.actorId, actor.role, startingPoint]
    );
    return hydrateSession(result.rows[0]!);
  });
}

/** The demo clock advances time; it never skips workflow checks or transfers assets. */
export async function advanceDemoClock(pool: Pool, sessionId: string, hours: number): Promise<DemoSessionState> {
  assertDemoModeAllowed();
  if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
    throw new DemoValidationError('Informe um avanço entre 1 e 720 horas inteiras.');
  }
  return withSessionLock(pool, sessionId, async client => {
    const current = await getDemoSession(poolForClient(client), sessionId);
    if (current.activeActor.role !== 'ANALYST') {
      throw new DemoModeDisabledError('Somente o analista pode avançar o relógio de teste.');
    }
    if (current.clockOffsetHours + hours > 8760) {
      throw new DemoValidationError('Limite do relógio alcançado. Reinicie o cenário para continuar.');
    }
    const schema = await createDemoInstance(client, sessionId, current.scenario.id);
    await client.query(`SET search_path TO ${quoteDemoSchema(schema)}`);
    await client.query('BEGIN');
    try {
      const result = await client.query<DemoSessionRow>(
        `UPDATE public.demo_sessions SET clock_offset_hours = clock_offset_hours + $2,
           updated_at = NOW() WHERE id = $1 RETURNING *`, [sessionId, hours]
      );
      await recordAuditEvent(client, {
        actorId: current.activeActor.actorId, actorRole: current.activeActor.role,
        action: 'DEMO_CLOCK_ADVANCED', entityType: 'demo_sessions', entityId: sessionId,
        correlationId: randomUUID(), outcome: 'SUCCESS', reasonCode: 'SYNTHETIC_TIME_ADVANCE',
        metadata: { hours, previousOffsetHours: current.clockOffsetHours, newOffsetHours: current.clockOffsetHours + hours },
      });
      await client.query('COMMIT');
      return hydrateSession(result.rows[0]!);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });
}
