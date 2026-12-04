import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { ActorRole, ContestationStatus } from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import {
  ConcurrencyConflictError,
  EntityNotFoundError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../stateMachine/errors.js';
import { requestTransition } from '../stateMachine/transitionService.js';

export type ContestationResolutionDecision =
  | 'DISMISS_AND_PROCEED'
  | 'UPHOLD_AND_REJECT'
  | 'REQUEST_MORE_EVIDENCE';

export interface ContestationSummary {
  id: string;
  caseId: string;
  claimId: string | null;
  openedByActorId: string;
  openedByRole: ActorRole;
  reason: string;
  status: ContestationStatus;
  isPostExecution: boolean;
  resolutionNotes: string | null;
  resolvedByActorId: string | null;
  openedAt: string;
  resolvedAt: string | null;
}

const ALLOWED_OPEN_ROLES: ReadonlySet<ActorRole> = new Set([
  'BENEFICIARY',
  'TRUSTED_PERSON',
  'GUARDIAN',
  'ADVISOR',
]);

export async function listCaseContestations(
  pool: Pool,
  caseId: string
): Promise<ContestationSummary[]> {
  const res = await pool.query<{
    id: string;
    case_id: string;
    claim_id: string | null;
    opened_by_actor_id: string;
    opened_by_role: ActorRole;
    reason: string;
    status: ContestationStatus;
    is_post_execution: boolean;
    resolution_notes: string | null;
    resolved_by_actor_id: string | null;
    opened_at: Date;
    resolved_at: Date | null;
  }>(
    `SELECT * FROM contestations WHERE case_id = $1 ORDER BY opened_at DESC`,
    [caseId]
  );

  return res.rows.map((r) => ({
    id: r.id,
    caseId: r.case_id,
    claimId: r.claim_id,
    openedByActorId: r.opened_by_actor_id,
    openedByRole: r.opened_by_role,
    reason: r.reason,
    status: r.status,
    isPostExecution: r.is_post_execution,
    resolutionNotes: r.resolution_notes,
    resolvedByActorId: r.resolved_by_actor_id,
    openedAt: new Date(r.opened_at).toISOString(),
    resolvedAt: r.resolved_at ? new Date(r.resolved_at).toISOString() : null,
  }));
}

export async function openContestation(
  pool: Pool,
  input: {
    caseId: string;
    claimId?: string | null;
    category: string;
    reason: string;
    evidenceRef?: string;
    nowOverride?: Date;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<ContestationSummary> {
  if (!ALLOWED_OPEN_ROLES.has(actor.role)) {
    throw new PermissionDeniedError(
      `Papel ${actor.role} não pode abrir contestação.`
    );
  }
  if (!input.category?.trim() || !input.reason || input.reason.trim().length < 5) {
    throw new PreconditionFailedError(
      'Categoria e justificativa sintética (mínimo 5 caracteres) são obrigatórias.'
    );
  }

  const correlationId = input.correlationId ?? `corr-cnt-${randomUUID()}`;
  const now = input.nowOverride ?? new Date();

  return withTransaction(pool, async (client) => {
    const caseRes = await client.query<{
      id: string;
      state: string;
      contestation_deadline_at: Date | null;
      lock_version: number;
    }>(
      `SELECT id, state, contestation_deadline_at, lock_version
       FROM succession_cases
       WHERE id = $1
       FOR UPDATE`,
      [input.caseId]
    );
    const sc = caseRes.rows[0];
    if (!sc) {
      throw new EntityNotFoundError(`Caso ${input.caseId} não encontrado.`);
    }

    const dupRes = await client.query<{ id: string }>(
      `SELECT id FROM contestations
       WHERE case_id = $1 AND opened_by_actor_id = $2 AND status = 'OPEN'`,
      [sc.id, actor.actorId]
    );
    if (dupRes.rows[0]) {
      throw new ConcurrencyConflictError(
        `Já existe contestação aberta por ${actor.actorId} neste caso.`
      );
    }

    const execRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM payout_executions
       WHERE case_id = $1`,
      [sc.id]
    );
    const isPostExecution = Number(execRes.rows[0]?.cnt ?? '0') > 0;

    if (
      !isPostExecution &&
      sc.contestation_deadline_at &&
      now.getTime() > new Date(sc.contestation_deadline_at).getTime()
    ) {
      throw new PreconditionFailedError(
        'Prazo fictício de contestação encerrado para este caso.'
      );
    }

    const contestationId = `cnt-${randomUUID().slice(0, 10)}`;
    const fullReason = `[${input.category.trim()}] ${input.reason.trim()}${
      input.evidenceRef ? ` (Ref: ${input.evidenceRef.trim()})` : ''
    }`;

    await client.query(
      `INSERT INTO contestations (
         id, case_id, claim_id, opened_by_actor_id, opened_by_role,
         reason, status, is_post_execution
       ) VALUES ($1,$2,$3,$4,$5,$6,'OPEN',$7)`,
      [
        contestationId,
        sc.id,
        input.claimId ?? null,
        actor.actorId,
        actor.role,
        fullReason,
        isPostExecution,
      ]
    );

    if (!isPostExecution && sc.state !== 'CONTESTED') {
      await requestTransition(pool, {
        domain: 'CASE',
        entityId: sc.id,
        command: 'OPEN_CONTESTATION',
        actorId: actor.actorId,
        actorRole: actor.role,
        expectedLockVersion: sc.lock_version,
        correlationId,
        txClient: client,
        metadata: { contestationId, category: input.category.trim() },
      });
    } else {
      await recordAuditEvent(client, {
        caseId: sc.id,
        claimId: input.claimId ?? null,
        actorId: actor.actorId,
        actorRole: actor.role,
        action: isPostExecution
          ? 'POST_EXECUTION_CONTESTATION_RECORDED'
          : 'CONTESTATION_RECORDED',
        entityType: 'contestations',
        entityId: contestationId,
        newState: 'OPEN',
        correlationId,
        outcome: 'BLOCKED',
        reasonCode: isPostExecution ? 'POST_EXECUTION_HUMAN_REVIEW' : 'CONTESTATION_OPEN',
        metadata: { category: input.category.trim(), isPostExecution },
      });
    }

    // Bloqueia parcelas ainda não executadas
    const claimsToBlock = await client.query<{ id: string; lock_version: number }>(
      `SELECT id, lock_version FROM beneficiary_claims
       WHERE case_id = $1
         AND state IN ('IDENTITY_PENDING','IDENTITY_VERIFIED','GUARDIAN_REVIEW_PENDING','CHOICE_PENDING','READY_TO_EXECUTE')
       FOR UPDATE`,
      [sc.id]
    );
    for (const cl of claimsToBlock.rows) {
      await requestTransition(pool, {
        domain: 'CLAIM',
        entityId: cl.id,
        command: 'BLOCK_CLAIM',
        actorId: actor.actorId,
        actorRole: actor.role,
        expectedLockVersion: cl.lock_version,
        correlationId,
        txClient: client,
        metadata: { contestationId },
      });
    }

    const rowRes = await client.query<{ opened_at: Date }>(
      'SELECT opened_at FROM contestations WHERE id = $1',
      [contestationId]
    );

    return {
      id: contestationId,
      caseId: sc.id,
      claimId: input.claimId ?? null,
      openedByActorId: actor.actorId,
      openedByRole: actor.role,
      reason: fullReason,
      status: 'OPEN',
      isPostExecution,
      resolutionNotes: null,
      resolvedByActorId: null,
      openedAt: new Date(rowRes.rows[0]!.opened_at).toISOString(),
      resolvedAt: null,
    };
  });
}

export async function resolveContestation(
  pool: Pool,
  input: {
    contestationId: string;
    decision: ContestationResolutionDecision;
    resolutionNotes: string;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<ContestationSummary> {
  if (actor.role !== 'ANALYST') {
    throw new PermissionDeniedError(
      `Somente Analista (ANALYST) pode resolver contestação. Papel atual: ${actor.role}.`
    );
  }
  if (!input.resolutionNotes || input.resolutionNotes.trim().length < 5) {
    throw new PreconditionFailedError(
      'Justificativa da resolução humana é obrigatória (mínimo 5 caracteres).'
    );
  }

  const correlationId = input.correlationId ?? `corr-cnt-res-${randomUUID()}`;

  return withTransaction(pool, async (client) => {
    const cntRes = await client.query<{
      id: string;
      case_id: string;
      claim_id: string | null;
      opened_by_actor_id: string;
      opened_by_role: ActorRole;
      reason: string;
      status: ContestationStatus;
      is_post_execution: boolean;
      opened_at: Date;
    }>('SELECT * FROM contestations WHERE id = $1 FOR UPDATE', [
      input.contestationId,
    ]);
    const cnt = cntRes.rows[0];
    if (!cnt) {
      throw new EntityNotFoundError(`Contestação ${input.contestationId} não encontrada.`);
    }
    if (cnt.status !== 'OPEN') {
      throw new ConcurrencyConflictError('Contestação já foi resolvida.');
    }

    const nextCntStatus: ContestationStatus =
      input.decision === 'DISMISS_AND_PROCEED'
        ? 'RESOLVED_DISMISSED'
        : input.decision === 'UPHOLD_AND_REJECT'
          ? 'RESOLVED_UPHELD'
          : 'RESOLVED_NEEDS_EVIDENCE';

    const updatedRes = await client.query<{ resolved_at: Date }>(
      `UPDATE contestations
       SET status = $2,
           resolution_notes = $3,
           resolved_by_actor_id = $4,
           resolved_at = NOW()
       WHERE id = $1
       RETURNING resolved_at`,
      [cnt.id, nextCntStatus, input.resolutionNotes.trim(), actor.actorId]
    );

    const caseRes = await client.query<{ state: string; lock_version: number }>(
      'SELECT state, lock_version FROM succession_cases WHERE id = $1 FOR UPDATE',
      [cnt.case_id]
    );
    const sc = caseRes.rows[0]!;

    if (sc.state === 'CONTESTED') {
      const cmd =
        input.decision === 'DISMISS_AND_PROCEED'
          ? 'RESOLVE_CONTESTATION_TO_COMPLIANCE'
          : input.decision === 'UPHOLD_AND_REJECT'
            ? 'RESOLVE_CONTESTATION_TO_REJECTED'
            : 'RESOLVE_CONTESTATION_TO_DOCUMENTS';

      await requestTransition(pool, {
        domain: 'CASE',
        entityId: cnt.case_id,
        command: cmd,
        actorId: actor.actorId,
        actorRole: actor.role,
        expectedLockVersion: sc.lock_version,
        correlationId,
        txClient: client,
        metadata: { contestationId: cnt.id, decision: input.decision },
      });
    }

    const blockedClaims = await client.query<{ id: string; lock_version: number }>(
      `SELECT id, lock_version FROM beneficiary_claims
       WHERE case_id = $1 AND state = 'BLOCKED'
       FOR UPDATE`,
      [cnt.case_id]
    );
    for (const cl of blockedClaims.rows) {
      await requestTransition(pool, {
        domain: 'CLAIM',
        entityId: cl.id,
        command:
          input.decision === 'UPHOLD_AND_REJECT' ? 'REJECT_CLAIM' : 'UNBLOCK_CLAIM',
        actorId: actor.actorId,
        actorRole: actor.role,
        expectedLockVersion: cl.lock_version,
        correlationId,
        txClient: client,
        metadata: { contestationId: cnt.id, decision: input.decision },
      });
    }

    return {
      id: cnt.id,
      caseId: cnt.case_id,
      claimId: cnt.claim_id,
      openedByActorId: cnt.opened_by_actor_id,
      openedByRole: cnt.opened_by_role,
      reason: cnt.reason,
      status: nextCntStatus,
      isPostExecution: cnt.is_post_execution,
      resolutionNotes: input.resolutionNotes.trim(),
      resolvedByActorId: actor.actorId,
      openedAt: new Date(cnt.opened_at).toISOString(),
      resolvedAt: new Date(updatedRes.rows[0]!.resolved_at).toISOString(),
    };
  });
}

