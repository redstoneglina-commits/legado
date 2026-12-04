import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { ActorRole } from '../db/types.js';
import { withTransaction } from '../db/client.js';
import { requestTransition } from '../stateMachine/transitionService.js';
import { verifyExecutionGuards } from './executionGuards.js';

export interface PortabilityReceipt {
  executionId: string;
  receiptCode: string;
  isSimulation: true;
  idempotentReplay: boolean;
  claimId: string;
  executionType: 'PORTABILITY';
  grossCredits: string;
  netCredits: string;
  maskedOrigin: string;
  maskedDestination: string;
  ruleVersions: string;
  executedAt: string;
}

function maskRef(ref: string): string {
  return ref.length <= 4 ? '***' : `***-${ref.slice(-4)}`;
}

export async function executeSimulatedPortability(
  pool: Pool,
  input: {
    claimId: string;
    idempotencyKey: string;
    nowOverride?: Date;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<PortabilityReceipt> {
  const correlationId = input.correlationId ?? `corr-port-${randomUUID()}`;

  return withTransaction(pool, async (client) => {
    const ctx = await verifyExecutionGuards(
      client,
      {
        claimId: input.claimId,
        expectedOption: 'PORTABILITY',
        idempotencyKey: input.idempotencyKey,
        nowOverride: input.nowOverride,
      },
      actor
    );

    if (ctx.existingExecution) {
      const ex = ctx.existingExecution;
      return {
        executionId: ex.id,
        receiptCode: `REC-PORT-${ex.id.slice(-6).toUpperCase()}`,
        isSimulation: true,
        idempotentReplay: true,
        claimId: ex.claim_id,
        executionType: 'PORTABILITY',
        grossCredits: ex.gross_credits,
        netCredits: ex.net_credits,
        maskedOrigin: 'estrutura-simulada://***',
        maskedDestination: 'destino-portabilidade-simulado://***',
        ruleVersions: `${ex.structure_rule_version} | ${ex.destination_rule_version}`,
        executedAt: new Date(ex.executed_at).toISOString(),
      };
    }

    const executionId = `exec-${randomUUID().slice(0, 10)}`;
    const inserted = await client.query<{ executed_at: Date }>(
      `INSERT INTO payout_executions (
         id, case_id, beneficiary_id, claim_id, choice_id, opinion_id,
         execution_type, idempotency_key, gross_credits, penalty_rate_bps,
         penalty_credits, net_credits, structure_rule_version, destination_rule_version,
         approved_by_actor_id, executed_by_actor_id
       ) VALUES ($1,$2,$3,$4,$5,$6,'PORTABILITY',$7,$8,0,'0.00',$8,$9,$10,$11,$12)
       RETURNING executed_at`,
      [
        executionId,
        ctx.caseRow.id,
        ctx.claim.beneficiary_id,
        ctx.claim.id,
        ctx.choice.id,
        ctx.opinion.id,
        input.idempotencyKey.trim(),
        ctx.claim.snapshot_gross_credits,
        ctx.caseRow.structure_rule_version,
        ctx.claim.destination_rule_version,
        ctx.opinion.issued_by_actor_id,
        actor.actorId,
      ]
    );

    await requestTransition(pool, {
      domain: 'CLAIM',
      entityId: ctx.claim.id,
      command: 'COMPLETE_PORTABILITY',
      actorId: actor.actorId,
      actorRole: actor.role,
      expectedLockVersion: ctx.claim.lock_version,
      correlationId,
      idempotencyKey: input.idempotencyKey.trim(),
      ruleVersion: `${ctx.caseRow.structure_rule_version} | ${ctx.claim.destination_rule_version}`,
      txClient: client,
      metadata: {
        executionId,
        destinationType: ctx.choice.destination_type,
      },
    });

    return {
      executionId,
      receiptCode: `REC-PORT-${executionId.slice(-6).toUpperCase()}`,
      isSimulation: true,
      idempotentReplay: false,
      claimId: ctx.claim.id,
      executionType: 'PORTABILITY',
      grossCredits: ctx.claim.snapshot_gross_credits,
      netCredits: ctx.claim.snapshot_gross_credits,
      maskedOrigin: `estrutura://${maskRef(ctx.caseRow.frozen_snapshot.structureCode)}`,
      maskedDestination: `${ctx.choice.destination_type}://${maskRef(ctx.choice.destination_ref)}`,
      ruleVersions: `${ctx.caseRow.structure_rule_version} | ${ctx.claim.destination_rule_version}`,
      executedAt: new Date(inserted.rows[0]!.executed_at).toISOString(),
    };
  });
}

