import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { AuditEventRecord } from '../db/types.js';
import { withTransaction } from '../db/client.js';
import { assertCanReadAuditTrail } from './auditPolicy.js';
import { assertSafeAuditMetadata } from './auditSanitizer.js';
import type {
  AuditActorContext,
  AuditQueryFilter,
  Queryable,
  RecordAuditEventInput,
} from './auditTypes.js';

export class AuditValidationError extends Error {
  readonly code = 'AUDIT_VALIDATION_ERROR';

  constructor(message: string) {
    super(message);
    this.name = 'AuditValidationError';
  }
}

function requireNonEmpty(value: string | undefined | null, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AuditValidationError(
      `Campo obrigatório de auditoria ausente ou vazio: ${fieldName}.`
    );
  }
  return value.trim();
}

/**
 * Registra um evento na trilha de auditoria.
 * Aceita Pool ou PoolClient (para participar da mesma transação ACID da operação crítica).
 */
export async function recordAuditEvent(
  db: Queryable,
  input: RecordAuditEventInput
): Promise<AuditEventRecord> {
  const actorId = requireNonEmpty(input.actorId, 'actorId');
  const action = requireNonEmpty(input.action, 'action');
  const entityType = requireNonEmpty(input.entityType, 'entityType');
  const entityId = requireNonEmpty(input.entityId, 'entityId');
  const correlationId = requireNonEmpty(input.correlationId, 'correlationId');
  const reasonCode = requireNonEmpty(input.reasonCode, 'reasonCode');

  if (!input.actorRole) {
    throw new AuditValidationError('Campo obrigatório ausente: actorRole.');
  }
  if (!input.outcome) {
    throw new AuditValidationError('Campo obrigatório ausente: outcome.');
  }

  const eventId = input.eventId?.trim() || `aud_${randomUUID()}`;
  const occurredAtUtc = input.occurredAt
    ? new Date(input.occurredAt.toISOString())
    : new Date();
  const safeMetadata = assertSafeAuditMetadata(input.metadata);

  const result = await db.query<AuditEventRecord>(
    `INSERT INTO audit_events (
       id, occurred_at, correlation_id, idempotency_key,
       actor_id, actor_role, action, entity_type, entity_id,
       case_id, claim_id, previous_state, new_state, rule_version,
       outcome, reason_code, summary_redacted
     ) VALUES (
       $1, $2, $3, $4,
       $5, $6, $7, $8, $9,
       $10, $11, $12, $13, $14,
       $15, $16, $17::jsonb
     )
     RETURNING *`,
    [
      eventId,
      occurredAtUtc.toISOString(),
      correlationId,
      input.idempotencyKey ?? null,
      actorId,
      input.actorRole,
      action,
      entityType,
      entityId,
      input.caseId ?? null,
      input.claimId ?? null,
      input.previousState ?? null,
      input.newState ?? null,
      input.ruleVersion ?? null,
      input.outcome,
      reasonCode,
      JSON.stringify(safeMetadata),
    ]
  );

  const inserted = result.rows[0];
  if (!inserted) {
    throw new Error('Falha ao persistir evento de auditoria.');
  }
  return inserted;
}

/**
 * Executa uma operação crítica e grava seu evento de auditoria obrigatório
 * dentro da mesma transação ACID. Se a auditoria falhar, toda a operação sofre rollback.
 */
export async function executeWithMandatoryAudit<T>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<{
    result: T;
    auditEvent: RecordAuditEventInput;
  }>
): Promise<{ result: T; audit: AuditEventRecord }> {
  return withTransaction(pool, async (client) => {
    const { result, auditEvent } = await operation(client);
    const audit = await recordAuditEvent(client, auditEvent);
    return { result, audit };
  });
}

/**
 * Consulta eventos da trilha de auditoria respeitando a política de acesso por papel.
 */
export async function queryAuditEvents(
  db: Queryable,
  actor: AuditActorContext,
  filter: AuditQueryFilter = {}
): Promise<AuditEventRecord[]> {
  assertCanReadAuditTrail(actor, filter);

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filter.caseId) {
    params.push(filter.caseId);
    conditions.push(`case_id = $${params.length}`);
  }
  if (filter.claimId) {
    params.push(filter.claimId);
    conditions.push(`claim_id = $${params.length}`);
  }
  if (filter.correlationId) {
    params.push(filter.correlationId);
    conditions.push(`correlation_id = $${params.length}`);
  }
  if (filter.action) {
    params.push(filter.action);
    conditions.push(`action = $${params.length}`);
  }
  if (filter.actorId) {
    params.push(filter.actorId);
    conditions.push(`actor_id = $${params.length}`);
  }

  const limit = Math.min(Math.max(filter.limit ?? 100, 1), 500);
  params.push(limit);

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const res = await db.query<AuditEventRecord>(
    `SELECT *
     FROM audit_events
     ${whereClause}
     ORDER BY occurred_at ASC, id ASC
     LIMIT $${params.length}`,
    params
  );

  return res.rows;
}

