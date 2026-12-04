import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { ActorRole } from '../db/types.js';
import { withTransaction } from '../db/client.js';
import { PreconditionFailedError } from '../stateMachine/errors.js';
import { requestTransition } from '../stateMachine/transitionService.js';
import { verifyExecutionGuards } from './executionGuards.js';

export interface RedemptionReceipt {
  executionId: string;
  receiptCode: string;
  isSimulation: true;
  idempotentReplay: boolean;
  claimId: string;
  executionType: 'REDEMPTION';
  grossCredits: string;
  penaltyRateBps: number;
  penaltyRatePercent: string;
  penaltyCredits: string;
  netCredits: string;
  ruleVersions: string;
  ruleExplanation: string;
  executedAt: string;
}

/**
 * Converte valor decimal em string para centavos (BigInt), evitando ponto flutuante binário.
 */
export function parseDecimalToCents(raw: string): bigint {
  if (typeof raw !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(raw.trim())) {
    throw new PreconditionFailedError(
      `Valor monetário fictício inválido para resgate: "${raw}".`
    );
  }
  const [intPart, decPart = ''] = raw.trim().split('.');
  const cents = BigInt(intPart!) * 100n + BigInt(decPart.padEnd(2, '0'));
  if (cents <= 0n) {
    throw new PreconditionFailedError(
      'Valor bruto da parcela deve ser maior que zero para resgate.'
    );
  }
  return cents;
}

export function formatCentsToDecimal(cents: bigint): string {
  const whole = cents / 100n;
  const frac = (cents % 100n).toString().padStart(2, '0');
  return `${whole.toString()}.${frac}`;
}

export function calculateRedemptionAmounts(
  grossShareStr: string,
  penaltyRateBps: number
): {
  grossCredits: string;
  penaltyCredits: string;
  netCredits: string;
} {
  if (!Number.isInteger(penaltyRateBps) || penaltyRateBps < 0 || penaltyRateBps > 10000) {
    throw new PreconditionFailedError('Taxa de penalidade inválida.');
  }
  const grossCents = parseDecimalToCents(grossShareStr);
  const penaltyCents = (grossCents * BigInt(penaltyRateBps) + 5000n) / 10000n;
  const netCents = grossCents - penaltyCents;

  return {
    grossCredits: formatCentsToDecimal(grossCents),
    penaltyCredits: formatCentsToDecimal(penaltyCents),
    netCredits: formatCentsToDecimal(netCents),
  };
}

export async function executeSimulatedRedemption(
  pool: Pool,
  input: {
    claimId: string;
    idempotencyKey: string;
    nowOverride?: Date;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<RedemptionReceipt> {
  const correlationId = input.correlationId ?? `corr-resg-${randomUUID()}`;

  return withTransaction(pool, async (client) => {
    const ctx = await verifyExecutionGuards(
      client,
      {
        claimId: input.claimId,
        expectedOption: 'REDEMPTION',
        idempotencyKey: input.idempotencyKey,
        nowOverride: input.nowOverride,
      },
      actor
    );

    if (ctx.existingExecution) {
      const ex = ctx.existingExecution;
      return {
        executionId: ex.id,
        receiptCode: `REC-RESG-${ex.id.slice(-6).toUpperCase()}`,
        isSimulation: true,
        idempotentReplay: true,
        claimId: ex.claim_id,
        executionType: 'REDEMPTION',
        grossCredits: ex.gross_credits,
        penaltyRateBps: ex.penalty_rate_bps,
        penaltyRatePercent: `${(ex.penalty_rate_bps / 100).toFixed(2)}%`,
        penaltyCredits: ex.penalty_credits,
        netCredits: ex.net_credits,
        ruleVersions: `${ex.structure_rule_version} | ${ex.destination_rule_version}`,
        ruleExplanation: 'Execução idempotente recuperada do registro único da parcela.',
        executedAt: new Date(ex.executed_at).toISOString(),
      };
    }

    const amounts = calculateRedemptionAmounts(
      ctx.claim.snapshot_gross_credits,
      ctx.penaltyRateBps
    );

    const executionId = `exec-${randomUUID().slice(0, 10)}`;
    const inserted = await client.query<{ executed_at: Date }>(
      `INSERT INTO payout_executions (
         id, case_id, beneficiary_id, claim_id, choice_id, opinion_id,
         execution_type, idempotency_key, gross_credits, penalty_rate_bps,
         penalty_credits, net_credits, structure_rule_version, destination_rule_version,
         approved_by_actor_id, executed_by_actor_id
       ) VALUES ($1,$2,$3,$4,$5,$6,'REDEMPTION',$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING executed_at`,
      [
        executionId,
        ctx.caseRow.id,
        ctx.claim.beneficiary_id,
        ctx.claim.id,
        ctx.choice.id,
        ctx.opinion.id,
        input.idempotencyKey.trim(),
        amounts.grossCredits,
        ctx.penaltyRateBps,
        amounts.penaltyCredits,
        amounts.netCredits,
        ctx.caseRow.structure_rule_version,
        ctx.claim.destination_rule_version,
        ctx.opinion.issued_by_actor_id,
        actor.actorId,
      ]
    );

    const ruleExplanation = `Estrutura ${ctx.caseRow.structure_jurisdiction_code} (${ctx.caseRow.structure_rule_version}), ${ctx.caseRow.frozen_snapshot.investmentMonths} meses de investimento: penalidade fictícia de ${(ctx.penaltyRateBps / 100).toFixed(2)}%.`;

    await requestTransition(pool, {
      domain: 'CLAIM',
      entityId: ctx.claim.id,
      command: 'COMPLETE_REDEMPTION',
      actorId: actor.actorId,
      actorRole: actor.role,
      expectedLockVersion: ctx.claim.lock_version,
      correlationId,
      idempotencyKey: input.idempotencyKey.trim(),
      ruleVersion: `${ctx.caseRow.structure_rule_version} | ${ctx.claim.destination_rule_version}`,
      txClient: client,
      metadata: {
        executionId,
        grossCredits: amounts.grossCredits,
        penaltyRateBps: ctx.penaltyRateBps,
        penaltyCredits: amounts.penaltyCredits,
        netCredits: amounts.netCredits,
      },
    });

    return {
      executionId,
      receiptCode: `REC-RESG-${executionId.slice(-6).toUpperCase()}`,
      isSimulation: true,
      idempotentReplay: false,
      claimId: ctx.claim.id,
      executionType: 'REDEMPTION',
      grossCredits: amounts.grossCredits,
      penaltyRateBps: ctx.penaltyRateBps,
      penaltyRatePercent: `${(ctx.penaltyRateBps / 100).toFixed(2)}%`,
      penaltyCredits: amounts.penaltyCredits,
      netCredits: amounts.netCredits,
      ruleVersions: `${ctx.caseRow.structure_rule_version} | ${ctx.claim.destination_rule_version}`,
      ruleExplanation,
      executedAt: new Date(inserted.rows[0]!.executed_at).toISOString(),
    };
  });
}

