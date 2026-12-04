import type { PoolClient } from 'pg';
import type {
  ActorRole,
  DestinationType,
  FrozenRegistrySnapshot,
  PayoutExecutionRecord,
  PayoutOptionType,
} from '../db/types.js';
import { lockCaseForClaim } from '../cases/accessControl.js';
import { workflowNow } from '../db/clock.js';
import { loadRuleRegistry } from '../jurisdictions/storedRuleRegistry.js';
import { evaluateJurisdictionRules } from '../jurisdictions/jurisdictionEngine.js';
import {
  ConcurrencyConflictError,
  EntityNotFoundError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../stateMachine/errors.js';

export interface VerifiedExecutionContext {
  existingExecution?: PayoutExecutionRecord;
  claim: {
    id: string;
    case_id: string;
    beneficiary_id: string;
    state: string;
    destination_jurisdiction_code: string;
    destination_rule_version: string;
    snapshot_gross_credits: string;
    is_minor_at_open: boolean;
    lock_version: number;
  };
  caseRow: {
    id: string;
    state: string;
    structure_jurisdiction_code: string;
    structure_rule_version: string;
    contestation_deadline_at: Date | null;
    frozen_snapshot: FrozenRegistrySnapshot;
  };
  choice: {
    id: string;
    option_type: PayoutOptionType;
    destination_type: DestinationType;
    destination_ref: string;
  };
  opinion: {
    id: string;
    outcome: string;
    issued_by_actor_id: string;
  };
  penaltyRateBps: number;
}

export async function verifyExecutionGuards(
  client: PoolClient,
  input: {
    claimId: string;
    expectedOption: PayoutOptionType;
    idempotencyKey: string;
    nowOverride?: Date;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<VerifiedExecutionContext> {
  if (actor.role !== 'EXECUTOR') {
    throw new PermissionDeniedError(
      `Somente Executor (EXECUTOR) pode executar saída simulada. Papel atual: ${actor.role}.`
    );
  }
  if (!input.idempotencyKey?.trim()) {
    throw new PreconditionFailedError('idempotencyKey é obrigatória para execução.');
  }

  // 1. Idempotência por chave
  const byKeyRes = await client.query<PayoutExecutionRecord>(
    'SELECT * FROM payout_executions WHERE idempotency_key = $1',
    [input.idempotencyKey.trim()]
  );
  if (byKeyRes.rows[0]) {
    const existing = byKeyRes.rows[0];
    if (existing.claim_id !== input.claimId || existing.execution_type !== input.expectedOption) {
      throw new ConcurrencyConflictError('idempotencyKey já utilizada em outra parcela.');
    }
    return {
      existingExecution: existing,
      claim: {} as VerifiedExecutionContext['claim'],
      caseRow: {} as VerifiedExecutionContext['caseRow'],
      choice: {} as VerifiedExecutionContext['choice'],
      opinion: {} as VerifiedExecutionContext['opinion'],
      penaltyRateBps: existing.penalty_rate_bps,
    };
  }

  await lockCaseForClaim(client,input.claimId);
  // 2. Lock da solicitação e verificação de execução única por parcela
  const claimRes = await client.query<{
    id: string;
    case_id: string;
    beneficiary_id: string;
    state: string;
    destination_jurisdiction_code: string;
    destination_rule_version: string;
    snapshot_gross_credits: string;
    is_minor_at_open: boolean;
    identity_verified_at: Date | null;
    lock_version: number;
  }>('SELECT * FROM beneficiary_claims WHERE id = $1 FOR UPDATE', [input.claimId]);
  const claim = claimRes.rows[0];
  if (!claim) {
    throw new EntityNotFoundError(`Solicitação ${input.claimId} não encontrada.`);
  }

  const byClaimRes = await client.query<PayoutExecutionRecord>(
    'SELECT * FROM payout_executions WHERE claim_id = $1',
    [claim.id]
  );
  if (byClaimRes.rows[0]) {
    const existing=byClaimRes.rows[0];
    if(existing.idempotency_key===input.idempotencyKey.trim() && existing.execution_type===input.expectedOption) return {
      existingExecution:existing,claim:{} as VerifiedExecutionContext['claim'],caseRow:{} as VerifiedExecutionContext['caseRow'],
      choice:{} as VerifiedExecutionContext['choice'],opinion:{} as VerifiedExecutionContext['opinion'],penaltyRateBps:existing.penalty_rate_bps
    };
    throw new ConcurrencyConflictError(
      'Parcela já executada anteriormente. Execução duplicada bloqueada.'
    );
  }

  // 3. Lock do caso sucessório
  const caseRes = await client.query<{
    id: string;
    state: string;
    structure_jurisdiction_code: string;
    structure_rule_version: string;
    contestation_deadline_at: Date | null;
    frozen_snapshot: FrozenRegistrySnapshot;
  }>(
    `SELECT id, state, structure_jurisdiction_code, structure_rule_version,
            contestation_deadline_at, frozen_snapshot
     FROM succession_cases
     WHERE id = $1
     FOR UPDATE`,
    [claim.case_id]
  );
  const caseRow = caseRes.rows[0]!;

  if (caseRow.state !== 'APPROVED') {
    throw new PreconditionFailedError(
      `Caso ${caseRow.id} está em ${caseRow.state}; exige estado APPROVED para execução.`
    );
  }

  if (!claim.identity_verified_at) {
    throw new PreconditionFailedError('Identidade do beneficiário não foi verificada.');
  }

  // 4. Confirmações 2-de-3
  const confRes = await client.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM witness_confirmations
     WHERE case_id = $1 AND decision = 'CONFIRM'`,
    [caseRow.id]
  );
  if (Number(confRes.rows[0]?.cnt ?? '0') < 2) {
    throw new PreconditionFailedError('Quórum 2-de-3 de pessoas de confiança incompleto.');
  }

  // 5. Prazo de contestação encerrado e zero contestações abertas
  const now = input.nowOverride ?? workflowNow();
  if (
    !caseRow.contestation_deadline_at ||
    now.getTime() < new Date(caseRow.contestation_deadline_at).getTime()
  ) {
    throw new PreconditionFailedError('Prazo de contestação ainda não foi encerrado.');
  }

  const cntRes = await client.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM contestations
     WHERE case_id = $1 AND status = 'OPEN'`,
    [caseRow.id]
  );
  if (Number(cntRes.rows[0]?.cnt ?? '0') > 0) {
    throw new ConcurrencyConflictError(
      'Execução bloqueada: existe contestação aberta no caso.'
    );
  }

  // 6. Parecer APPROVE + segregação Analista != Executor
  const opRes = await client.query<{
    id: string;
    outcome: string;
    issued_by_actor_id: string;
    issued_by_role: ActorRole;
  }>(
    `SELECT id, outcome, issued_by_actor_id, issued_by_role
     FROM compliance_opinions
     WHERE case_id = $1 AND (claim_id = $2 OR claim_id IS NULL)
     ORDER BY created_at DESC
     LIMIT 1`,
    [caseRow.id, claim.id]
  );
  const opinion = opRes.rows[0];
  if (!opinion || opinion.outcome !== 'APPROVE') {
    throw new PreconditionFailedError(
      'Execução bloqueada: parecer vigente não é APPROVE.'
    );
  }
  if (opinion.issued_by_actor_id === actor.actorId) {
    throw new PermissionDeniedError(
      'Segregação de funções: o Analista que aprovou o parecer não pode executar a operação.'
    );
  }

  // 7. Escolha registrada compatível
  const chcRes = await client.query<{
    id: string;
    option_type: PayoutOptionType;
    destination_type: DestinationType;
    destination_ref: string;
  }>('SELECT * FROM beneficiary_choices WHERE claim_id = $1', [claim.id]);
  const choice = chcRes.rows[0];
  if (!choice || choice.option_type !== input.expectedOption) {
    throw new PreconditionFailedError(
      `Escolha registrada incompatível com ${input.expectedOption}.`
    );
  }

  // 8. Menor exige guardião verificado
  if (claim.is_minor_at_open) {
    const grdRes = await client.query<{ validation_status: string }>(
      'SELECT validation_status FROM guardian_links WHERE claim_id = $1',
      [claim.id]
    );
    if (grdRes.rows[0]?.validation_status !== 'HUMAN_VERIFIED') {
      throw new PreconditionFailedError(
        'Menor de idade sem guardião validado por revisão humana.'
      );
    }
  }

  // 9. Motor determinístico de jurisdições
  const alloc = caseRow.frozen_snapshot.allocations.find(
    (a) => a.beneficiaryId === claim.beneficiary_id
  );
  const age = alloc?.fictitiousAge ?? (claim.is_minor_at_open ? 16 : 30);

  const engine = evaluateJurisdictionRules({
    structureJurisdictionCode: caseRow.structure_jurisdiction_code,
    structureRuleVersion: caseRow.structure_rule_version,
    beneficiaryJurisdictionCode: claim.destination_jurisdiction_code,
    destinationRuleVersion: claim.destination_rule_version,
    fictitiousAge: age,
    investmentMonths: caseRow.frozen_snapshot.investmentMonths,
    registryVersionNumber: caseRow.frozen_snapshot.versionNumber,
    intendedOption: choice.option_type,
    intendedDestinationType: choice.destination_type,
  }, await loadRuleRegistry(client));

  if(engine.requiresHumanReview && opinion.issued_by_role!=='ANALYST') throw new PreconditionFailedError('A regra exige parecer humano de analista antes da execução.');
  if (!engine.ruleMapped || !engine.intendedOptionAllowed) {
    throw new PreconditionFailedError(
      `Destino ou modalidade proibida pela regra de jurisdição: ${engine.reasons[engine.reasons.length - 1]}`
    );
  }

  return {
    claim,
    caseRow,
    choice,
    opinion,
    penaltyRateBps: engine.penaltyRateBps,
  };
}

