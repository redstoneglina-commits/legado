import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type {
  ActorRole,
  DestinationType,
  FrozenRegistrySnapshot,
  OpinionOutcome,
  PayoutOptionType,
} from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import { loadRuleRegistry } from '../jurisdictions/storedRuleRegistry.js';
import { workflowNow } from '../db/clock.js';
import { evaluateJurisdictionRules } from '../jurisdictions/jurisdictionEngine.js';
import {
  EntityNotFoundError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../stateMachine/errors.js';

export interface ExplainableComplianceOpinion {
  id: string;
  caseId: string;
  claimId: string;
  beneficiaryId: string;
  structureJurisdictionCode: string;
  structureRuleVersion: string;
  destinationJurisdictionCode: string;
  destinationRuleVersion: string;
  outcome: OpinionOutcome;
  rationale: string;
  factsConsidered: string[];
  satisfiedRequirements: string[];
  pendingItems: string[];
  requiresHumanReview: boolean;
  humanLegalNote: string;
  issuedByActorId: string;
  issuedByRole: ActorRole;
  createdAt: string;
}

export async function listCaseOpinions(
  pool: Pool,
  caseId: string
): Promise<Array<{
  id: string;
  caseId: string;
  claimId: string | null;
  outcome: OpinionOutcome;
  rationale: string;
  pendingItems: string[];
  humanLegalNote: string;
  structureRuleCode: string;
  structureRuleVersion: string;
  destinationRuleCode: string;
  destinationRuleVersion: string;
  issuedByActorId: string;
  issuedByRole: ActorRole;
  createdAt: string;
}>> {
  const res = await pool.query<{
    id: string;
    case_id: string;
    claim_id: string | null;
    outcome: OpinionOutcome;
    rationale: string;
    pending_items: string[];
    human_legal_note: string;
    structure_rule_code: string;
    structure_rule_version: string;
    destination_rule_code: string;
    destination_rule_version: string;
    issued_by_actor_id: string;
    issued_by_role: ActorRole;
    created_at: Date;
  }>(
    `SELECT * FROM compliance_opinions
     WHERE case_id = $1
     ORDER BY created_at DESC`,
    [caseId]
  );

  return res.rows.map((r) => ({
    id: r.id,
    caseId: r.case_id,
    claimId: r.claim_id,
    outcome: r.outcome,
    rationale: r.rationale,
    pendingItems: r.pending_items ?? [],
    humanLegalNote: r.human_legal_note,
    structureRuleCode: r.structure_rule_code,
    structureRuleVersion: r.structure_rule_version,
    destinationRuleCode: r.destination_rule_code,
    destinationRuleVersion: r.destination_rule_version,
    issuedByActorId: r.issued_by_actor_id,
    issuedByRole: r.issued_by_role,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function issueComplianceOpinion(
  pool: Pool,
  input: {
    caseId: string;
    claimId: string;
    requestedOutcome?: OpinionOutcome;
    rationale: string;
    intendedOption?: PayoutOptionType;
    intendedDestinationType?: DestinationType;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<ExplainableComplianceOpinion> {
  if (actor.role !== 'ANALYST' && actor.role !== 'SYSTEM') {
    throw new PermissionDeniedError(
      `Papel ${actor.role} não pode emitir parecer de compliance.`
    );
  }
  if (!input.rationale || input.rationale.trim().length < 5) {
    throw new PreconditionFailedError(
      'Justificativa clara (mínimo 5 caracteres) é obrigatória para emitir parecer.'
    );
  }

  if(input.requestedOutcome && !['APPROVE','REJECT','REQUEST_DOCUMENTS'].includes(input.requestedOutcome)) throw new PreconditionFailedError('Resultado de parecer inválido.');
  const correlationId = input.correlationId ?? `corr-op-${randomUUID()}`;

  return withTransaction(pool, async (client) => {
    const caseRes = await client.query<{
      id: string;
      state: string;
      contestation_deadline_at: Date|null;
      structure_jurisdiction_code: string;
      structure_rule_version: string;
      frozen_snapshot: FrozenRegistrySnapshot;
    }>('SELECT * FROM succession_cases WHERE id = $1 FOR UPDATE', [input.caseId]);
    const sc = caseRes.rows[0];
    if (!sc) {
      throw new EntityNotFoundError(`Caso ${input.caseId} não encontrado.`);
    }

    const claimRes = await client.query<{
      id: string;
      beneficiary_id: string;
      destination_jurisdiction_code: string;
      destination_rule_version: string;
      is_minor_at_open: boolean;
      identity_verified_at: Date | null;
    }>('SELECT * FROM beneficiary_claims WHERE id = $1 AND case_id = $2 FOR UPDATE', [
      input.claimId,
      sc.id,
    ]);
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new EntityNotFoundError(
        `Solicitação ${input.claimId} não encontrada no caso ${sc.id}.`
      );
    }

    const alloc = sc.frozen_snapshot.allocations.find(
      (a) => a.beneficiaryId === claim.beneficiary_id
    );
    const fictitiousAge = alloc?.fictitiousAge ?? (claim.is_minor_at_open ? 16 : 30);

    const engine = evaluateJurisdictionRules({
      structureJurisdictionCode: sc.structure_jurisdiction_code,
      structureRuleVersion: sc.structure_rule_version,
      beneficiaryJurisdictionCode: claim.destination_jurisdiction_code,
      destinationRuleVersion: claim.destination_rule_version,
      fictitiousAge,
      investmentMonths: sc.frozen_snapshot.investmentMonths,
      registryVersionNumber: sc.frozen_snapshot.versionNumber,
      intendedOption: input.intendedOption,
      intendedDestinationType: input.intendedDestinationType,
    }, await loadRuleRegistry(client));

    if (engine.requiresHumanReview && actor.role !== 'ANALYST') {
      throw new PermissionDeniedError(
        'Esta jurisdição ou perfil exige revisão humana obrigatória por Analista (ANALYST).'
      );
    }

    const confRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM witness_confirmations
       WHERE case_id = $1 AND decision = 'CONFIRM'`,
      [sc.id]
    );
    const confirmCount = Number(confRes.rows[0]?.cnt ?? '0');

    const openContestationRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM contestations
       WHERE case_id = $1 AND status = 'OPEN'`,
      [sc.id]
    );
    const hasOpenContestation =
      sc.state === 'CONTESTED' || Number(openContestationRes.rows[0]?.cnt ?? '0') > 0;

    let guardianVerified = true;
    if (engine.isMinor) {
      const grdRes = await client.query<{ validation_status: string }>(
        'SELECT validation_status FROM guardian_links WHERE claim_id = $1',
        [claim.id]
      );
      guardianVerified = grdRes.rows[0]?.validation_status === 'HUMAN_VERIFIED';
    }

    const factsConsidered: string[] = [
      `Caso ${sc.id} (${sc.state}), registro v${sc.frozen_snapshot.versionNumber}`,
      `Estrutura: ${sc.structure_jurisdiction_code} (${sc.structure_rule_version})`,
      `Beneficiário ${claim.beneficiary_id}: destino ${claim.destination_jurisdiction_code} (${claim.destination_rule_version})`,
      `Confirmações 2-de-3: ${confirmCount}/3`,
      ...engine.reasons,
    ];

    const satisfiedRequirements: string[] = [];
    const pendingItems: string[] = [];

    if (claim.identity_verified_at) {
      satisfiedRequirements.push('Identidade sintética do beneficiário verificada.');
    } else {
      pendingItems.push('Identidade do beneficiário ainda não verificada.');
    }

    if (confirmCount >= 2) {
      satisfiedRequirements.push('Quórum 2-de-3 de pessoas de confiança atingido.');
    } else {
      pendingItems.push(`Faltam confirmações 2-de-3 (atual: ${confirmCount}/2).`);
    }

    if (hasOpenContestation) {
      pendingItems.push('Existe contestação aberta bloqueando aprovação.');
    } else {
      satisfiedRequirements.push('Nenhuma contestação aberta no caso.');
    }

    if (engine.isMinor) {
      if (guardianVerified) {
        satisfiedRequirements.push('Guardião do menor validado por revisão humana.');
      } else {
        pendingItems.push('Menor de idade exige guardião validado por revisão humana.');
      }
    }

    if (!engine.ruleMapped) {
      pendingItems.push('Regra de jurisdição ausente ou desconhecida (fail-closed).');
    }

    if (!engine.intendedOptionAllowed) {
      pendingItems.push('Modalidade ou destino de saída pretendido é proibido pela regra.');
    }

    if(!sc.contestation_deadline_at || workflowNow().getTime()<new Date(sc.contestation_deadline_at).getTime()) pendingItems.push('Prazo de contestação ainda não encerrado.');
    const eventCheck=await client.query("SELECT id FROM evidences WHERE case_id=$1 AND evidence_kind='EVENT' AND validation_status='VALIDATED' AND integrity_status='VERIFIED' LIMIT 1",[sc.id]);
    if(!eventCheck.rows[0]) pendingItems.push('Evidência do evento ainda não validada.');
    if(input.requestedOutcome==='REQUEST_DOCUMENTS') pendingItems.push(`Solicitação do analista: ${input.rationale.trim()}`);

    let finalOutcome: OpinionOutcome = input.requestedOutcome ?? 'APPROVE';
    if (input.requestedOutcome === 'REJECT') {
      finalOutcome = 'REJECT';
    } else if (input.requestedOutcome === 'REQUEST_DOCUMENTS') {
      finalOutcome = 'REQUEST_DOCUMENTS';
    } else if (pendingItems.length > 0 || !engine.ruleMapped) {
      finalOutcome = 'REQUEST_DOCUMENTS';
    } else {
      finalOutcome = 'APPROVE';
    }

    const humanLegalNote =
      'Regras didáticas de jurisdições fictícias. A validade jurídica, documentos oficiais e eventuais disputas exigem avaliação humana segundo a legislação aplicável; o protótipo não determina direitos sucessórios reais.';

    const opinionId = `op-${randomUUID().slice(0, 10)}`;
    const inserted = await client.query<{ created_at: Date }>(
      `INSERT INTO compliance_opinions (
         id, case_id, claim_id, outcome, rationale, pending_items, human_legal_note,
         structure_rule_code, structure_rule_version, destination_rule_code,
         destination_rule_version, issued_by_actor_id, issued_by_role, is_deterministic_auto
       ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING created_at`,
      [
        opinionId,
        sc.id,
        claim.id,
        finalOutcome,
        input.rationale.trim(),
        JSON.stringify(pendingItems),
        humanLegalNote,
        engine.structureRuleCode,
        engine.structureRuleVersion,
        engine.destinationRuleCode,
        engine.destinationRuleVersion,
        actor.actorId,
        actor.role,
        actor.role === 'SYSTEM',
      ]
    );

    await recordAuditEvent(client, {
      caseId: sc.id,
      claimId: claim.id,
      actorId: actor.actorId,
      actorRole: actor.role,
      action: 'COMPLIANCE_OPINION_ISSUED',
      entityType: 'compliance_opinions',
      entityId: opinionId,
      newState: finalOutcome,
      ruleVersion: `${engine.structureRuleVersion} | ${engine.destinationRuleVersion}`,
      correlationId,
      outcome: finalOutcome === 'REJECT' ? 'BLOCKED' : 'SUCCESS',
      reasonCode: finalOutcome,
      metadata: {
        pendingCount: pendingItems.length,
        requiresHumanReview: engine.requiresHumanReview,
      },
    });

    return {
      id: opinionId,
      caseId: sc.id,
      claimId: claim.id,
      beneficiaryId: claim.beneficiary_id,
      structureJurisdictionCode: engine.structureRuleCode,
      structureRuleVersion: engine.structureRuleVersion,
      destinationJurisdictionCode: engine.destinationRuleCode,
      destinationRuleVersion: engine.destinationRuleVersion,
      outcome: finalOutcome,
      rationale: input.rationale.trim(),
      factsConsidered,
      satisfiedRequirements,
      pendingItems,
      requiresHumanReview: engine.requiresHumanReview,
      humanLegalNote,
      issuedByActorId: actor.actorId,
      issuedByRole: actor.role,
      createdAt: new Date(inserted.rows[0]!.created_at).toISOString(),
    };
  });
}

