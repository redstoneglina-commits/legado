import type { QueryResult, QueryResultRow } from 'pg';
import type { ActorRole, AuditOutcome } from '../db/types.js';

export type Queryable = {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[]
  ): Promise<QueryResult<T>>;
};

export interface RecordAuditEventInput {
  eventId?: string;
  caseId?: string | null;
  claimId?: string | null;
  actorId: string;
  actorRole: ActorRole;
  action: string;
  occurredAt?: Date;
  entityType: string;
  entityId: string;
  previousState?: string | null;
  newState?: string | null;
  ruleVersion?: string | null;
  correlationId: string;
  idempotencyKey?: string | null;
  outcome: AuditOutcome;
  reasonCode: string;
  metadata?: Record<string, unknown>;
}

export interface AuditActorContext {
  actorId: string;
  role: ActorRole;
  verifiedClaimIds?: string[];
  ownedCaseIds?: string[];
}

export interface AuditQueryFilter {
  caseId?: string;
  claimId?: string;
  correlationId?: string;
  action?: string;
  actorId?: string;
  limit?: number;
}

