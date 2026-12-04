import type { Pool, PoolClient } from 'pg';
import type { ActorRole, AuditOutcome } from '../db/types.js';
import { lockCaseForClaim } from '../cases/accessControl.js';
import { withTransaction } from '../db/client.js';
import { recordAuditEvent } from '../audit/auditService.js';
import {
  ConcurrencyConflictError,
  EntityNotFoundError,
  InvalidTransitionError,
  PermissionDeniedError,
  PreconditionFailedError,
} from './errors.js';
import {
  getTransitionRule,
  type TransitionCommand,
  type TransitionDomain,
  type TransitionRule,
} from './transitionTable.js';

export interface TransitionGuardContext {
  client: PoolClient;
  entityRow: Record<string, unknown>;
  currentState: string;
  nextState: string;
}

export interface RequestTransitionInput {
  domain: TransitionDomain;
  entityId: string;
  command: TransitionCommand;
  actorId: string;
  actorRole: ActorRole;
  expectedLockVersion?: number;
  correlationId: string;
  idempotencyKey?: string | null;
  ruleVersion?: string | null;
  reasonCode?: string;
  metadata?: Record<string, unknown>;
  /**
   * Pré-condições adicionais fornecidas pelo módulo consumidor e avaliadas
   * sob trava transacional antes de efetivar a mudança de estado.
   */
  precondition?: (ctx: TransitionGuardContext) => Promise<void> | void;
  /**
   * Efeito persistente acoplado à transição dentro da mesma transação ACID
   * (ex.: gravação de registro filho após validação de guarda).
   */
  afterStateChange?: (ctx: TransitionGuardContext) => Promise<void> | void;
  /**
   * Permite compor uma transição dentro de uma transação já aberta pelo módulo consumidor.
   */
  txClient?: PoolClient;
}

export interface TransitionResult {
  domain: TransitionDomain;
  entityId: string;
  previousState: string;
  newState: string;
  lockVersion: number;
  auditEventId: string;
}

interface EntityStorageConfig {
  tableName: 'registry_versions' | 'succession_cases' | 'beneficiary_claims';
  stateColumn: 'status' | 'state';
  caseIdColumn: string | null;
  claimIdColumn: string | null;
}

const ENTITY_STORAGE_MAP: Record<TransitionDomain, EntityStorageConfig> = {
  REGISTRY: {
    tableName: 'registry_versions',
    stateColumn: 'status',
    caseIdColumn: null,
    claimIdColumn: null,
  },
  CASE: {
    tableName: 'succession_cases',
    stateColumn: 'state',
    caseIdColumn: 'id',
    claimIdColumn: null,
  },
  CLAIM: {
    tableName: 'beneficiary_claims',
    stateColumn: 'state',
    caseIdColumn: 'case_id',
    claimIdColumn: 'id',
  },
};

function assertValidActorContext(
  actorId: string,
  actorRole: ActorRole,
  rule: TransitionRule
): void {
  if (!actorId || actorId.trim().length === 0) {
    throw new PermissionDeniedError('Identificação do ator é obrigatória.');
  }

  // Bloqueio explícito contra qualquer tentativa de bypass de perfil administrativo não previsto
  const normalizedRole = String(actorRole).toUpperCase();
  if (normalizedRole === 'DEMO_ADMIN' || normalizedRole === 'ADMIN') {
    throw new PermissionDeniedError(
      'Bypass por administrador de demonstração não é permitido.',
      { actorRole }
    );
  }

  if (!rule.allowedRoles.includes(actorRole)) {
    throw new PermissionDeniedError(
      `Papel ${actorRole} não tem permissão para executar ${rule.command}.`,
      { actorRole, command: rule.command, allowedRoles: rule.allowedRoles }
    );
  }
}

async function executeTransitionInClient(
  client: PoolClient,
  input: RequestTransitionInput
): Promise<TransitionResult> {
  const rule = getTransitionRule(input.domain, input.command);
  const config = ENTITY_STORAGE_MAP[input.domain];

  assertValidActorContext(input.actorId, input.actorRole, rule);

  if(input.domain==='CLAIM') await lockCaseForClaim(client,input.entityId);
  const lockRes = await client.query<Record<string, unknown>>(
    `SELECT * FROM ${config.tableName} WHERE id = $1 FOR UPDATE`,
    [input.entityId]
  );

  const row = lockRes.rows[0];
  if (!row) {
    throw new EntityNotFoundError(
      `Entidade ${input.domain} (${input.entityId}) não encontrada.`,
      { domain: input.domain, entityId: input.entityId }
    );
  }

  const currentState = String(row[config.stateColumn]);
  const currentLockVersion = Number(row.lock_version);

  if (
    input.expectedLockVersion !== undefined &&
    input.expectedLockVersion !== currentLockVersion
  ) {
    throw new ConcurrencyConflictError(
      `Versão obsoleta para ${input.domain} (${input.entityId}): esperada ${input.expectedLockVersion}, atual ${currentLockVersion}.`,
      {
        domain: input.domain,
        entityId: input.entityId,
        expectedLockVersion: input.expectedLockVersion,
        currentLockVersion,
      }
    );
  }

  if (!rule.from.includes(currentState)) {
    throw new InvalidTransitionError(
      `Transição proibida para ${input.domain}: comando ${input.command} não é permitido a partir do estado ${currentState}.`,
      {
        domain: input.domain,
        entityId: input.entityId,
        command: input.command,
        currentState,
        allowedFrom: rule.from,
      }
    );
  }

  let targetState = rule.to;
  if(input.domain==='CLAIM' && input.command==='UNBLOCK_CLAIM') {
    const prior = typeof row.blocked_from_state==='string' ? row.blocked_from_state : null;
    if(prior && ['IDENTITY_PENDING','IDENTITY_VERIFIED','GUARDIAN_REVIEW_PENDING','CHOICE_PENDING','READY_TO_EXECUTE'].includes(prior)) targetState=prior;
    else if(!row.identity_verified_at) targetState='IDENTITY_PENDING';
    else if(row.is_minor_at_open) {
      const guardian = await client.query<{validation_status:string}>('SELECT validation_status FROM guardian_links WHERE claim_id=$1',[input.entityId]);
      targetState=guardian.rows[0]?.validation_status==='HUMAN_VERIFIED'?'CHOICE_PENDING':'GUARDIAN_REVIEW_PENDING';
    } else {
      const choice=await client.query('SELECT id FROM beneficiary_choices WHERE claim_id=$1',[input.entityId]);
      targetState=choice.rows[0]?'READY_TO_EXECUTE':'CHOICE_PENDING';
    }
  }

  const guardContext: TransitionGuardContext = {
    client,
    entityRow: row,
    currentState,
    nextState: targetState,
  };

  if (input.precondition) {
    try {
      await input.precondition(guardContext);
    } catch (error) {
      if (
        error instanceof InvalidTransitionError ||
        error instanceof PermissionDeniedError ||
        error instanceof PreconditionFailedError ||
        error instanceof ConcurrencyConflictError ||
        error instanceof EntityNotFoundError
      ) {
        throw error;
      }
      throw new PreconditionFailedError(
        error instanceof Error ? error.message : 'Pré-condição não satisfeita.'
      );
    }
  }

  if(input.domain==='CLAIM' && input.command==='BLOCK_CLAIM') {
    await client.query('UPDATE beneficiary_claims SET blocked_from_state=$2 WHERE id=$1',[input.entityId,currentState]);
  }
  if(input.domain==='CLAIM' && input.command==='UNBLOCK_CLAIM') {
    await client.query('UPDATE beneficiary_claims SET blocked_from_state=NULL WHERE id=$1',[input.entityId]);
  }

  const updateRes = await client.query<{ lock_version: number }>(
    `UPDATE ${config.tableName}
     SET ${config.stateColumn} = $1,
         lock_version = lock_version + 1
     WHERE id = $2 AND lock_version = $3
     RETURNING lock_version`,
    [targetState, input.entityId, currentLockVersion]
  );

  const updated = updateRes.rows[0];
  if (!updated) {
    throw new ConcurrencyConflictError(
      `Conflito de concorrência ao atualizar ${input.domain} (${input.entityId}).`
    );
  }

  if (input.afterStateChange) {
    await input.afterStateChange(guardContext);
  }

  const resolvedCaseId = config.caseIdColumn
    ? String(row[config.caseIdColumn])
    : null;
  const resolvedClaimId = config.claimIdColumn
    ? String(row[config.claimIdColumn])
    : null;

  const outcome: AuditOutcome = 'SUCCESS';
  const audit = await recordAuditEvent(client, {
    caseId: resolvedCaseId,
    claimId: resolvedClaimId,
    actorId: input.actorId,
    actorRole: input.actorRole,
    action: rule.auditAction,
    entityType: config.tableName,
    entityId: input.entityId,
    previousState: currentState,
    newState: targetState,
    ruleVersion: input.ruleVersion ?? null,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey ?? null,
    outcome,
    reasonCode: input.reasonCode ?? rule.command,
    metadata: {
      command: input.command,
      lockVersionFrom: currentLockVersion,
      lockVersionTo: updated.lock_version,
      ...(input.metadata ?? {}),
    },
  });

  return {
    domain: input.domain,
    entityId: input.entityId,
    previousState: currentState,
    newState: targetState,
    lockVersion: updated.lock_version,
    auditEventId: audit.id,
  };
}

/**
 * Única porta de entrada autorizada para solicitar transições de estado
 * em Registro, Caso Sucessório ou Solicitação Individual.
 *
 * Executa validação de permissão, trava otimista/pessimista, pré-condições,
 * persistência do novo estado e evento obrigatório de auditoria na mesma transação ACID.
 */
export async function requestTransition(
  pool: Pool,
  input: RequestTransitionInput
): Promise<TransitionResult> {
  if (input.txClient) {
    return executeTransitionInClient(input.txClient, input);
  }
  return withTransaction(pool, (client) =>
    executeTransitionInClient(client, input)
  );
}

