import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type {
  ActorRole,
  DestinationType,
  FrozenRegistrySnapshot,
  PayoutOptionType,
} from '../db/types.js';
import { withTransaction } from '../db/client.js';
import { loadRuleRegistry } from '../jurisdictions/storedRuleRegistry.js';
import { evaluateJurisdictionRules } from '../jurisdictions/jurisdictionEngine.js';
import {
  ConcurrencyConflictError,
  EntityNotFoundError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../stateMachine/errors.js';
import { assertClaimAccess, lockCaseForClaim } from '../cases/accessControl.js';
import { requestTransition } from '../stateMachine/transitionService.js';

export interface PayoutOptionsPreview {
  claimId: string;
  eligible: boolean;
  blockReason: string | null;
  grossCredits: string;
  penaltyRateBps: number;
  estimatedPenaltyCredits: string;
  estimatedNetRedemptionCredits: string;
  allowedPortabilityDestinations: DestinationType[];
  redemptionAllowed: boolean;
  ruleVersions: string;
}

export interface RegisteredChoiceSummary {
  choiceId: string;
  protocolCode: string;
  claimId: string;
  claimState: string;
  optionType: PayoutOptionType;
  destinationType: DestinationType;
  destinationRef: string;
  estimatedNetCredits: string;
  note: string;
}

function computePenaltyAmounts(
  grossCreditsStr: string,
  penaltyRateBps: number
): { penaltyCredits: string; netCredits: string } {
  const [units,fraction=''] = grossCreditsStr.split('.');
  const grossCents=BigInt(units!)*100n+BigInt(fraction.padEnd(2,'0').slice(0,2));
  const penaltyCents=(grossCents*BigInt(penaltyRateBps)+5000n)/10000n;
  const format=(cents:bigint)=>`${cents/100n}.${String(cents%100n).padStart(2,'0')}`;
  return {penaltyCredits:format(penaltyCents),netCredits:format(grossCents-penaltyCents)};
}

export async function previewPayoutOptions(
  pool: Pool,
  claimId: string,
  actor?: {actorId:string;role:ActorRole}
): Promise<PayoutOptionsPreview> {
  if (!actor) throw new PermissionDeniedError('Sessão e perfil vinculados são obrigatórios para consultar opções.');
  await assertClaimAccess(pool,claimId,actor,{requireIdentity:true,requireVerifiedGuardian:true});
  const res = await pool.query<{
    id: string;
    case_id: string;
    beneficiary_id: string;
    state: string;
    destination_jurisdiction_code: string;
    destination_rule_version: string;
    snapshot_gross_credits: string;
    is_minor_at_open: boolean;
    case_state: string;
    structure_jurisdiction_code: string;
    structure_rule_version: string;
    frozen_snapshot: FrozenRegistrySnapshot;
  }>(
    `SELECT
       bc.*,
       sc.state AS case_state,
       sc.structure_jurisdiction_code,
       sc.structure_rule_version,
       sc.frozen_snapshot
     FROM beneficiary_claims bc
     JOIN succession_cases sc ON sc.id = bc.case_id
     WHERE bc.id = $1`,
    [claimId]
  );
  const row = res.rows[0];
  if (!row) {
    throw new EntityNotFoundError(`Solicitação ${claimId} não encontrada.`);
  }

  const alloc = row.frozen_snapshot.allocations.find(
    (a) => a.beneficiaryId === row.beneficiary_id
  );
  const age = alloc?.fictitiousAge ?? (row.is_minor_at_open ? 16 : 30);

  const engine = evaluateJurisdictionRules({
    structureJurisdictionCode: row.structure_jurisdiction_code,
    structureRuleVersion: row.structure_rule_version,
    beneficiaryJurisdictionCode: row.destination_jurisdiction_code,
    destinationRuleVersion: row.destination_rule_version,
    fictitiousAge: age,
    investmentMonths: row.frozen_snapshot.investmentMonths,
    registryVersionNumber: row.frozen_snapshot.versionNumber,
  }, await loadRuleRegistry(pool));

  const amounts = computePenaltyAmounts(
    row.snapshot_gross_credits,
    engine.penaltyRateBps
  );

  let blockReason: string | null = null;
  if (row.case_state === 'CONTESTED') {
    blockReason = 'Caso bloqueado por contestação aberta.';
  } else if (row.state !== 'CHOICE_PENDING') {
    blockReason = `Solicitação no estado ${row.state} não está habilitada para escolha.`;
  }

  return {
    claimId: row.id,
    eligible: blockReason === null,
    blockReason,
    grossCredits: row.snapshot_gross_credits,
    penaltyRateBps: engine.penaltyRateBps,
    estimatedPenaltyCredits: amounts.penaltyCredits,
    estimatedNetRedemptionCredits: amounts.netCredits,
    allowedPortabilityDestinations: engine.allowedPortabilityDestinations,
    redemptionAllowed: engine.redemptionAllowed,
    ruleVersions: `${engine.structureRuleVersion} | ${engine.destinationRuleVersion}`,
  };
}

export async function registerBeneficiaryChoice(
  pool: Pool,
  input: {
    claimId: string;
    optionType: PayoutOptionType;
    destinationType: DestinationType;
    destinationRef: string;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<RegisteredChoiceSummary> {
  if (actor.role !== 'BENEFICIARY' && actor.role !== 'GUARDIAN') {
    throw new PermissionDeniedError(
      `Papel ${actor.role} não pode registrar escolha de saída do beneficiário.`
    );
  }
  if (!input.destinationRef?.trim()) {
    throw new PreconditionFailedError(
      'Referência de destino simulado é obrigatória.'
    );
  }

  if (!['PORTABILITY','REDEMPTION'].includes(input.optionType)) throw new PreconditionFailedError('Modalidade de recebimento inválida.');
  const correlationId = input.correlationId ?? `corr-chc-${randomUUID()}`;

  return withTransaction(pool, async (client) => {
    await lockCaseForClaim(client,input.claimId);
    await assertClaimAccess(client,input.claimId,actor,{requireIdentity:true,requireVerifiedGuardian:true});
    const claimRes = await client.query<{
      id: string;
      case_id: string;
      beneficiary_id: string;
      state: string;
      destination_jurisdiction_code: string;
      destination_rule_version: string;
      snapshot_gross_credits: string;
      is_minor_at_open: boolean;
      lock_version: number;
    }>('SELECT * FROM beneficiary_claims WHERE id = $1 FOR UPDATE', [
      input.claimId,
    ]);
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new EntityNotFoundError(`Solicitação ${input.claimId} não encontrada.`);
    }

    if (claim.state !== 'CHOICE_PENDING') {
      throw new ConcurrencyConflictError(
        `Escolha bloqueada no estado atual (${claim.state}). Só é permitida em CHOICE_PENDING.`
      );
    }

    const existingChoice = await client.query<{ id: string }>(
      'SELECT id FROM beneficiary_choices WHERE claim_id = $1',
      [claim.id]
    );
    if (existingChoice.rows[0]) {
      throw new ConcurrencyConflictError(
        'Já existe uma escolha registrada para esta solicitação.'
      );
    }

    const caseRes = await client.query<{
      state: string;
      structure_jurisdiction_code: string;
      structure_rule_version: string;
      frozen_snapshot: FrozenRegistrySnapshot;
    }>(
      'SELECT state, structure_jurisdiction_code, structure_rule_version, frozen_snapshot FROM succession_cases WHERE id = $1',
      [claim.case_id]
    );
    const sc = caseRes.rows[0]!;

    const openCnt = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM contestations WHERE case_id = $1 AND status = 'OPEN'`,
      [claim.case_id]
    );
    if (sc.state === 'CONTESTED' || Number(openCnt.rows[0]?.cnt ?? '0') > 0) {
      throw new PreconditionFailedError(
        'Escolha final bloqueada enquanto houver contestação aberta no caso.'
      );
    }

    if (claim.is_minor_at_open) {
      const grdRes = await client.query<{ validation_status: string }>(
        'SELECT validation_status FROM guardian_links WHERE claim_id = $1',
        [claim.id]
      );
      if (grdRes.rows[0]?.validation_status !== 'HUMAN_VERIFIED') {
        throw new PreconditionFailedError(
          'Menor de idade exige guardião validado por revisão humana antes da escolha.'
        );
      }
      if (actor.role !== 'GUARDIAN') {
        throw new PermissionDeniedError(
          'Beneficiário menor não pode escolher diretamente; requer atuação do guardião.'
        );
      }
    }

    const alloc = sc.frozen_snapshot.allocations.find(
      (a) => a.beneficiaryId === claim.beneficiary_id
    );
    const age = alloc?.fictitiousAge ?? (claim.is_minor_at_open ? 16 : 30);

    const engine = evaluateJurisdictionRules({
      structureJurisdictionCode: sc.structure_jurisdiction_code,
      structureRuleVersion: sc.structure_rule_version,
      beneficiaryJurisdictionCode: claim.destination_jurisdiction_code,
      destinationRuleVersion: claim.destination_rule_version,
      fictitiousAge: age,
      investmentMonths: sc.frozen_snapshot.investmentMonths,
      registryVersionNumber: sc.frozen_snapshot.versionNumber,
      intendedOption: input.optionType,
      intendedDestinationType: input.destinationType,
    }, await loadRuleRegistry(client));

    if (!engine.intendedOptionAllowed) {
      throw new PreconditionFailedError(
        `Opção/destino proibido pela regra de jurisdição: ${engine.reasons[engine.reasons.length - 1]}`
      );
    }

    const choiceId = `chc-${randomUUID().slice(0, 10)}`;
    await client.query(
      `INSERT INTO beneficiary_choices (
         id, case_id, claim_id, option_type, destination_type,
         destination_ref, chosen_by_actor_id, chosen_by_role
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        choiceId,
        claim.case_id,
        claim.id,
        input.optionType,
        input.destinationType,
        input.destinationRef.trim(),
        actor.actorId,
        actor.role,
      ]
    );

    const tr = await requestTransition(pool, {
      domain: 'CLAIM',
      entityId: claim.id,
      command: 'MARK_CLAIM_READY',
      actorId: actor.actorId,
      actorRole: actor.role,
      expectedLockVersion: claim.lock_version,
      correlationId,
      txClient: client,
      metadata: {
        choiceId,
        optionType: input.optionType,
        destinationType: input.destinationType,
      },
    });

    const amounts =
      input.optionType === 'REDEMPTION'
        ? computePenaltyAmounts(claim.snapshot_gross_credits, engine.penaltyRateBps)
        : { penaltyCredits: '0.00', netCredits: claim.snapshot_gross_credits };

    return {
      choiceId,
      protocolCode: `CHC-${choiceId.slice(4, 12).toUpperCase()}`,
      claimId: claim.id,
      claimState: tr.newState,
      optionType: input.optionType,
      destinationType: input.destinationType,
      destinationRef: input.destinationRef.trim(),
      estimatedNetCredits: amounts.netCredits,
      note: 'Escolha registrada. A execução ainda depende de todas as guardas e do perfil Executor.',
    };
  });
}

