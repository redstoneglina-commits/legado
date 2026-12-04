import { storeSyntheticDocument, validateSyntheticText } from '../documents/syntheticDocument.js';
import { createHash, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { ActorRole } from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import {
  EntityNotFoundError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../stateMachine/errors.js';
import { assertClaimAccess, lockCaseForClaim } from '../cases/accessControl.js';
import { requestTransition } from '../stateMachine/transitionService.js';

export type GuardianReviewDecision = 'HUMAN_VERIFIED' | 'DIVERGENT' | 'REJECTED';

export async function submitGuardianRepresentation(
  pool: Pool,
  input: {
    claimId: string;
    guardianId: string;
    syntheticDocCode: string;
    syntheticText: string;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<{ guardianLinkId: string; evidenceId: string; validationStatus: string }> {
  if (actor.role !== 'GUARDIAN' && actor.role !== 'ADVISOR') {
    throw new PermissionDeniedError(
      `Papel ${actor.role} não pode registrar representação de guardião.`
    );
  }
  if (!input.syntheticDocCode?.trim() || !input.syntheticText?.trim()) {
    throw new PreconditionFailedError(
      'Código e texto sintético de guarda são obrigatórios.'
    );
  }

  if(actor.role==='GUARDIAN' && actor.actorId!==input.guardianId) throw new PermissionDeniedError('O representante não pode enviar evidência em nome de outra pessoa.');
  const content=validateSyntheticText(input.syntheticText);
  validateSyntheticText(input.syntheticDocCode,120);
  const correlationId = input.correlationId ?? `corr-grd-${randomUUID()}`;
  const evidenceId = `evd-grd-${randomUUID().slice(0, 10)}`;
  const linkId = `grd-link-${randomUUID().slice(0, 10)}`;
  const hash = `demo-sha256-${createHash('sha256')
    .update(input.syntheticText.trim())
    .digest('hex')
    .slice(0, 16)}`;

  return withTransaction(pool, async (client) => {
    await lockCaseForClaim(client,input.claimId);
    if(actor.role==='GUARDIAN') await assertClaimAccess(client,input.claimId,actor);
    const claimRes = await client.query<{
      id: string;
      case_id: string;
      beneficiary_id: string;
      is_minor_at_open: boolean;
      state: string;
      lock_version: number;
    }>('SELECT * FROM beneficiary_claims WHERE id = $1 FOR UPDATE', [input.claimId]);
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new EntityNotFoundError(`Solicitação ${input.claimId} não encontrada.`);
    }
    if (!['IDENTITY_VERIFIED','GUARDIAN_REVIEW_PENDING'].includes(claim.state)) throw new PreconditionFailedError('A representação só pode ser apresentada durante a revisão da identidade e guarda. Operações autorizadas ou concluídas exigem tratamento humano.');
    if (!claim.is_minor_at_open) {
      throw new PreconditionFailedError(
        'Representação de guardião aplica-se apenas a beneficiário menor de idade.'
      );
    }
    if (input.guardianId === claim.beneficiary_id) {
      throw new PreconditionFailedError(
        'O próprio beneficiário menor não pode ser cadastrado como seu guardião.'
      );
    }

    await client.query(
      `INSERT INTO evidences (
         id, case_id, claim_id, evidence_kind, synthetic_label, document_code,
         declared_hash, computed_hash, integrity_status, validation_status,
         submitted_by_actor_id, metadata_redacted
       ) VALUES ($1,$2,$3,'GUARDIAN','DOCUMENTO FICTÍCIO — NÃO VÁLIDO',$4,$5,$5,'VERIFIED','HUMAN_REVIEW_REQUIRED',$6,$7::jsonb)`,
      [
        evidenceId,
        claim.case_id,
        claim.id,
        input.syntheticDocCode.trim(),
        hash,
        actor.actorId,
        JSON.stringify({ guardianId: input.guardianId }),
      ]
    );

    await storeSyntheticDocument(client,evidenceId,content);
    const linkResult = await client.query<{id:string}>(
      `INSERT INTO guardian_links (
         id, case_id, claim_id, beneficiary_id, guardian_id, evidence_id, validation_status
       ) VALUES ($1,$2,$3,$4,$5,$6,'PENDING')
       ON CONFLICT (claim_id) DO UPDATE SET
         guardian_id = EXCLUDED.guardian_id,
         evidence_id = EXCLUDED.evidence_id,
         validation_status = 'PENDING', verified_by_actor_id=NULL, verified_at=NULL RETURNING id`,
      [linkId, claim.case_id, claim.id, claim.beneficiary_id, input.guardianId, evidenceId]
    );

    if (claim.state === 'IDENTITY_VERIFIED') {
      await requestTransition(pool, {
        domain: 'CLAIM',
        entityId: claim.id,
        command: 'ROUTE_MINOR_TO_GUARDIAN',
        actorId: actor.actorId,
        actorRole: 'SYSTEM',
        expectedLockVersion: claim.lock_version,
        correlationId,
        txClient: client,
      });
    } else {
      await recordAuditEvent(client, {
        caseId: claim.case_id,
        claimId: claim.id,
        actorId: actor.actorId,
        actorRole: actor.role,
        action: 'GUARDIAN_REPRESENTATION_SUBMITTED',
        entityType: 'guardian_links',
        entityId: linkResult.rows[0]!.id,
        newState: 'PENDING',
        correlationId,
        outcome: 'SUCCESS',
        reasonCode: 'GUARDIAN_EVIDENCE_SUBMITTED',
        metadata: { guardianId: input.guardianId, evidenceId },
      });
    }

    return { guardianLinkId: linkResult.rows[0]!.id, evidenceId, validationStatus: 'PENDING' };
  });
}

export async function reviewGuardianRepresentation(
  pool: Pool,
  input: {
    claimId: string;
    decision: GuardianReviewDecision;
    reason: string;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<{ claimState: string; validationStatus: string; allowedDestination: string }> {
  if (actor.role !== 'ANALYST') {
    throw new PermissionDeniedError(
      `Somente Analista (ANALYST) pode validar representação de guardião. Papel atual: ${actor.role}.`
    );
  }
  if (!input.reason || input.reason.trim().length < 5) {
    throw new PreconditionFailedError(
      'Motivo obrigatório (mínimo 5 caracteres) para decisão sobre guardião.'
    );
  }

  if(!['HUMAN_VERIFIED','DIVERGENT','REJECTED'].includes(input.decision)) throw new PreconditionFailedError('Decisão de representação inválida.');
  const correlationId = input.correlationId ?? `corr-grd-rev-${randomUUID()}`;

  return withTransaction(pool, async (client) => {
    await lockCaseForClaim(client,input.claimId);
    await assertClaimAccess(client,input.claimId,actor);
    const linkRes = await client.query<{
      id: string;
      case_id: string;
      evidence_id: string | null;
      validation_status: string;
    }>('SELECT * FROM guardian_links WHERE claim_id = $1 FOR UPDATE', [
      input.claimId,
    ]);
    const link = linkRes.rows[0];
    if (!link) {
      throw new PreconditionFailedError(
        'Nenhum guardião vinculado a esta solicitação de menor.'
      );
    }

    const claimRes = await client.query<{
      id: string;
      state: string;
      lock_version: number;
    }>('SELECT id, state, lock_version FROM beneficiary_claims WHERE id = $1 FOR UPDATE', [
      input.claimId,
    ]);
    const claim = claimRes.rows[0]!;

    if (claim.state !== 'GUARDIAN_REVIEW_PENDING' || link.validation_status !== 'PENDING') throw new PreconditionFailedError('A representação não está aguardando revisão.');
    if (input.decision === 'HUMAN_VERIFIED') {
      await client.query(
        `UPDATE guardian_links
         SET validation_status = 'HUMAN_VERIFIED',
             verified_by_actor_id = $2,
             verified_at = NOW()
         WHERE id = $1`,
        [link.id, actor.actorId]
      );

      if (link.evidence_id) {
        await client.query(
          `UPDATE evidences
           SET validation_status = 'VALIDATED',
               validated_by_actor_id = $2,
               validated_at = NOW()
           WHERE id = $1`,
          [link.evidence_id, actor.actorId]
        );
      }

      const tr = await requestTransition(pool, {
        domain: 'CLAIM',
        entityId: claim.id,
        command: 'VALIDATE_GUARDIAN',
        actorId: actor.actorId,
        actorRole: actor.role,
        expectedLockVersion: claim.lock_version,
        correlationId,
        txClient: client,
        metadata: {
          guardianLinkId: link.id,
          reason: input.reason.trim(),
          restrictedDestination: 'CUSTODIAL_SUBACCOUNT_SIMULATED',
        },
      });

      return {
        claimState: tr.newState,
        validationStatus: 'HUMAN_VERIFIED',
        allowedDestination: 'CUSTODIAL_SUBACCOUNT_SIMULATED',
      };
    }

    await client.query(
      `UPDATE guardian_links
       SET validation_status = 'REJECTED',
           verified_by_actor_id = $2,
           verified_at = NOW()
       WHERE id = $1`,
      [link.id, actor.actorId]
    );

    const tr = await requestTransition(pool, {
      domain: 'CLAIM',
      entityId: claim.id,
      command: input.decision === 'DIVERGENT' ? 'BLOCK_CLAIM' : 'REJECT_CLAIM',
      actorId: actor.actorId,
      actorRole: actor.role,
      expectedLockVersion: claim.lock_version,
      correlationId,
      txClient: client,
      metadata: {
        guardianLinkId: link.id,
        reason: input.reason.trim(),
      },
    });

    return {
      claimState: tr.newState,
      validationStatus: 'REJECTED',
      allowedDestination: 'BLOCKED',
    };
  });
}

