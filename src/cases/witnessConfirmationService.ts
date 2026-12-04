import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { ActorRole, FrozenRegistrySnapshot, WitnessDecision } from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import {
  ConcurrencyConflictError,
  EntityNotFoundError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../stateMachine/errors.js';
import { requestTransition } from '../stateMachine/transitionService.js';

export interface WitnessProgress {
  caseId: string;
  caseState: string;
  confirmCount: number;
  rejectCount: number;
  totalWitnesses: number;
  quorumRequired: number;
  quorumReached: boolean;
  hasRejectionSignal: boolean;
  votes: Array<{
    witnessId: string;
    decision: WitnessDecision;
    createdAt: string;
  }>;
}

export async function getWitnessProgress(
  pool: Pool,
  caseId: string
): Promise<WitnessProgress> {
  const caseRes = await pool.query<{ id: string; state: string }>(
    'SELECT id, state FROM succession_cases WHERE id = $1',
    [caseId]
  );
  const sc = caseRes.rows[0];
  if (!sc) {
    throw new EntityNotFoundError(`Caso ${caseId} não encontrado.`);
  }

  const votesRes = await pool.query<{
    trusted_person_id: string;
    decision: WitnessDecision;
    created_at: Date;
  }>(
    `SELECT trusted_person_id, decision, created_at
     FROM witness_confirmations
     WHERE case_id = $1
     ORDER BY created_at ASC`,
    [caseId]
  );

  const confirmCount = votesRes.rows.filter((v) => v.decision === 'CONFIRM').length;
  const rejectCount = votesRes.rows.filter((v) => v.decision === 'REJECT').length;

  return {
    caseId: sc.id,
    caseState: sc.state,
    confirmCount,
    rejectCount,
    totalWitnesses: 3,
    quorumRequired: 2,
    quorumReached: confirmCount >= 2,
    hasRejectionSignal: rejectCount > 0,
    votes: votesRes.rows.map((v) => ({
      witnessId: v.trusted_person_id,
      decision: v.decision,
      createdAt: new Date(v.created_at).toISOString(),
    })),
  };
}

export async function submitWitnessConfirmation(
  pool: Pool,
  input: {
    caseId: string;
    witnessId: string;
    decision: WitnessDecision;
    channel?: string;
    notes?: string;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<WitnessProgress> {
  if (actor.role !== 'TRUSTED_PERSON') {
    throw new PermissionDeniedError(
      `Somente pessoa de confiança (TRUSTED_PERSON) pode registrar confirmação 2-de-3. Papel atual: ${actor.role}.`
    );
  }
  if (actor.actorId !== input.witnessId) {
    throw new PermissionDeniedError(
      'Uma pessoa de confiança não pode confirmar em nome de outro contato.'
    );
  }

  if(!['CONFIRM','REJECT'].includes(input.decision)) throw new PreconditionFailedError('Confirmação inválida.');
  const correlationId = input.correlationId ?? `corr-wit-${randomUUID()}`;
  const channel = input.channel?.trim() || `canal-demo://${input.witnessId}`;

  await withTransaction(pool, async (client) => {
    const caseRes = await client.query<{
      id: string;
      state: string;
      structure_rule_set_id: string;
      frozen_snapshot: FrozenRegistrySnapshot;
      lock_version: number;
    }>(
      `SELECT id, state, structure_rule_set_id, frozen_snapshot, lock_version
       FROM succession_cases
       WHERE id = $1
       FOR UPDATE`,
      [input.caseId]
    );
    const sc = caseRes.rows[0];
    if (!sc) {
      throw new EntityNotFoundError(`Caso ${input.caseId} não encontrado.`);
    }

    const isRegisteredWitness = sc.frozen_snapshot.trustedPersons.some(
      (w) => w.witnessId === input.witnessId
    );
    if (!isRegisteredWitness) {
      throw new PermissionDeniedError(
        `Contato ${input.witnessId} não está cadastrado entre as 3 pessoas de confiança deste caso.`
      );
    }

    const isBeneficiary = sc.frozen_snapshot.allocations.some(
      (a) => a.beneficiaryId === input.witnessId
    );
    if (isBeneficiary) {
      throw new PermissionDeniedError(
        'Beneficiário que reivindica direito não pode confirmar o próprio pedido.'
      );
    }

    const existingVoteRes = await client.query<{
      id: string;
      decision: WitnessDecision;
    }>(
      `SELECT id, decision FROM witness_confirmations
       WHERE case_id = $1 AND trusted_person_id = $2`,
      [sc.id, input.witnessId]
    );
    const existingVote = existingVoteRes.rows[0];
    if (existingVote) {
      if (existingVote.decision === input.decision) {
        // Repetição idempotente
        return;
      }
      throw new ConcurrencyConflictError(
        `Contato ${input.witnessId} já registrou decisão ${existingVote.decision} neste caso.`
      );
    }

    if(!['CLAIMS_IN_PROGRESS','CONFIRMATIONS_PENDING','CONTESTATION_OPEN','COMPLIANCE_REVIEW'].includes(sc.state)) throw new PreconditionFailedError('Aguarde a comunicação e abertura da etapa de confirmações.');

    if (sc.state === 'CLAIMS_IN_PROGRESS') {
      await requestTransition(pool, {
        domain: 'CASE',
        entityId: sc.id,
        command: 'OPEN_CONFIRMATIONS',
        actorId: input.witnessId,
        actorRole: actor.role,
        expectedLockVersion: sc.lock_version,
        correlationId,
        txClient: client,
      });
    }

    const confId = `conf-${randomUUID().slice(0, 10)}`;
    await client.query(
      `INSERT INTO witness_confirmations (
         id, case_id, trusted_person_id, decision, channel, submitted_by_actor_id, notes
       ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        confId,
        sc.id,
        input.witnessId,
        input.decision,
        channel,
        actor.actorId,
        (input.notes ?? '').trim().slice(0, 300),
      ]
    );

    await recordAuditEvent(client, {
      caseId: sc.id,
      actorId: actor.actorId,
      actorRole: actor.role,
      action:
        input.decision === 'CONFIRM'
          ? 'WITNESS_CONFIRMED'
          : 'WITNESS_REJECTED_SIGNAL',
      entityType: 'witness_confirmations',
      entityId: confId,
      newState: input.decision,
      correlationId,
      outcome: 'SUCCESS',
      reasonCode: input.decision,
      metadata: {
        witnessId: input.witnessId,
        channel,
      },
    });

    const countsRes = await client.query<{
      decision: WitnessDecision;
      cnt: string;
    }>(
      `SELECT decision, COUNT(*)::text AS cnt
       FROM witness_confirmations
       WHERE case_id = $1
       GROUP BY decision`,
      [sc.id]
    );
    const confirmCount = Number(
      countsRes.rows.find((r) => r.decision === 'CONFIRM')?.cnt ?? '0'
    );
    const rejectCount = Number(
      countsRes.rows.find((r) => r.decision === 'REJECT')?.cnt ?? '0'
    );

    const latestCase = await client.query<{ state: string; lock_version: number }>(
      'SELECT state, lock_version FROM succession_cases WHERE id = $1',
      [sc.id]
    );
    const currentCaseState = latestCase.rows[0]!.state;
    const currentLock = latestCase.rows[0]!.lock_version;

    if (confirmCount >= 2 && currentCaseState === 'CONFIRMATIONS_PENDING') {
      const ruleRes = await client.query<{contestation_window_hours:number}>('SELECT contestation_window_hours FROM jurisdiction_rule_sets WHERE id=$1',[sc.structure_rule_set_id]);
      const hours=ruleRes.rows[0]?.contestation_window_hours;
      if(!hours) throw new PreconditionFailedError('Regra de prazo não disponível para o caso.');
      await requestTransition(pool, {
        domain: 'CASE',
        entityId: sc.id,
        command: 'OPEN_CONTESTATION_WINDOW',
        actorId: input.witnessId,
        actorRole: actor.role,
        expectedLockVersion: currentLock,
        correlationId,
        txClient: client,
        metadata: { confirmCount, contestationWindowHours: hours },
      });
    } else if (rejectCount >= 2 && currentCaseState === 'CONFIRMATIONS_PENDING') {
      await requestTransition(pool, {
        domain: 'CASE',
        entityId: sc.id,
        command: 'ESCALATE_QUORUM_REJECTED',
        actorId: input.witnessId,
        actorRole: actor.role,
        expectedLockVersion: currentLock,
        correlationId,
        txClient: client,
        metadata: { rejectCount },
      });
    }
  });

  return getWitnessProgress(pool, input.caseId);
}

