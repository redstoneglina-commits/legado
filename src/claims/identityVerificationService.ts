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

export type SimulatedFaceResult =
  | 'SIMULATED_MATCH'
  | 'SIMULATED_NO_MATCH'
  | 'SIMULATED_REVIEW';

export type IdentityReviewDecision =
  | 'VERIFIED'
  | 'REQUEST_DOCUMENTS'
  | 'REJECTED';

const ALLOWED_SUBMIT_ROLES: ReadonlySet<ActorRole> = new Set([
  'BENEFICIARY',
  'GUARDIAN',
  'ADVISOR',
]);

export async function submitSimulatedIdentityProof(
  pool: Pool,
  input: {
    claimId: string;
    syntheticDocCode: string;
    bondProofRef: string;
    syntheticText?: string;
    simulatedFaceResult: SimulatedFaceResult;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<{ evidenceId: string; claimState: string; simulatedFaceResult: SimulatedFaceResult }> {
  if (!ALLOWED_SUBMIT_ROLES.has(actor.role)) {
    throw new PermissionDeniedError(
      `Papel ${actor.role} não pode enviar prova sintética de identidade.`
    );
  }
  if (!input.syntheticDocCode?.trim() || !input.bondProofRef?.trim()) {
    throw new PreconditionFailedError(
      'Referência de documento sintético e prova de vínculo sintética são obrigatórias.'
    );
  }
  if (/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/.test(input.syntheticDocCode)) {
    throw new PreconditionFailedError(
      'Não utilize CPF ou documento real na verificação simulada.'
    );
  }

  if (!['SIMULATED_MATCH','SIMULATED_NO_MATCH','SIMULATED_REVIEW'].includes(input.simulatedFaceResult)) throw new PreconditionFailedError('Resultado de identidade simulado inválido.');
  validateSyntheticText(input.syntheticDocCode,120); validateSyntheticText(input.bondProofRef,120);
  const content=validateSyntheticText(input.syntheticText??`DOCUMENTO FICTÍCIO — NÃO VÁLIDO\nIdentidade: ${input.syntheticDocCode}\nVínculo: ${input.bondProofRef}`);
  const correlationId = input.correlationId ?? `corr-id-${randomUUID()}`;
  const evidenceId = `evd-id-${randomUUID().slice(0, 10)}`;
  const hash = `demo-sha256-${createHash('sha256')
    .update(content)
    .digest('hex')
    .slice(0, 16)}`;

  return withTransaction(pool, async (client) => {
    await lockCaseForClaim(client,input.claimId);
    await assertClaimAccess(client,input.claimId,actor);
    const claimRes = await client.query<{
      id: string;
      case_id: string;
      lock_version: number;
    }>('SELECT id, case_id, lock_version FROM beneficiary_claims WHERE id = $1 FOR UPDATE', [
      input.claimId,
    ]);
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new EntityNotFoundError(`Solicitação ${input.claimId} não encontrada.`);
    }

    const tr = await requestTransition(pool, {
      domain: 'CLAIM',
      entityId: claim.id,
      command: 'SUBMIT_IDENTITY_PROOF',
      actorId: actor.actorId,
      actorRole: actor.role,
      expectedLockVersion: claim.lock_version,
      correlationId,
      txClient: client,
      metadata: {
        simulatedFaceResult: input.simulatedFaceResult,
      },
    });

    await client.query(
      `INSERT INTO evidences (
         id, case_id, claim_id, evidence_kind, synthetic_label, document_code,
         declared_hash, computed_hash, integrity_status, validation_status,
         submitted_by_actor_id, metadata_redacted
       ) VALUES ($1,$2,$3,'IDENTITY','DOCUMENTO FICTÍCIO — NÃO VÁLIDO',$4,$5,$5,'VERIFIED',$6,$7,$8::jsonb)`,
      [
        evidenceId,
        claim.case_id,
        claim.id,
        input.syntheticDocCode.trim(),
        hash,
        input.simulatedFaceResult === 'SIMULATED_MATCH'
          ? 'PENDING'
          : 'HUMAN_REVIEW_REQUIRED',
        actor.actorId,
        JSON.stringify({
          simulatedFaceResult: input.simulatedFaceResult,
          bondProofRef: input.bondProofRef.trim(),
          biometricCaptured: false,
          note: 'Simulação sem biometria real; não equivale a KYC real.',
        }),
      ]
    );

    await storeSyntheticDocument(client,evidenceId,content);
    return {
      evidenceId,
      claimState: tr.newState,
      simulatedFaceResult: input.simulatedFaceResult,
    };
  });
}

export async function reviewIdentityVerification(
  pool: Pool,
  input: {
    claimId: string;
    evidenceId: string;
    decision: IdentityReviewDecision;
    reason: string;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<{
  claimState: string;
  decision: IdentityReviewDecision;
  ruleApprovalNote: string;
}> {
  if (actor.role !== 'ANALYST') {
    throw new PermissionDeniedError(
      `Somente Analista (ANALYST) pode concluir a verificação de identidade. Papel atual: ${actor.role}.`
    );
  }
  if (!input.reason || input.reason.trim().length < 5) {
    throw new PreconditionFailedError(
      'Motivo obrigatório (mínimo 5 caracteres) para registrar o resultado da verificação.'
    );
  }

  if (!['VERIFIED','REQUEST_DOCUMENTS','REJECTED'].includes(input.decision)) throw new PreconditionFailedError('Decisão de identidade inválida.');
  const correlationId = input.correlationId ?? `corr-id-rev-${randomUUID()}`;

  return withTransaction(pool, async (client) => {
    await lockCaseForClaim(client,input.claimId);
    await assertClaimAccess(client,input.claimId,actor);
    const claimRes = await client.query<{
      id: string;
      case_id: string;
      beneficiary_id: string;
      is_minor_at_open: boolean;
      lock_version: number;
    }>('SELECT id, case_id, beneficiary_id, is_minor_at_open, lock_version FROM beneficiary_claims WHERE id = $1 FOR UPDATE', [
      input.claimId,
    ]);
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new EntityNotFoundError(`Solicitação ${input.claimId} não encontrada.`);
    }

    if (actor.actorId === claim.beneficiary_id) {
      throw new PermissionDeniedError(
        'Beneficiário não pode confirmar a própria identidade.'
      );
    }

    const evdRes = await client.query<{
      id: string;
      metadata_redacted: { simulatedFaceResult?: SimulatedFaceResult };
    }>(
      `SELECT id, metadata_redacted
       FROM evidences
       WHERE id = $1 AND claim_id = $2 AND evidence_kind = 'IDENTITY'
       FOR UPDATE`,
      [input.evidenceId, claim.id]
    );
    const evd = evdRes.rows[0];
    if (!evd) {
      throw new PreconditionFailedError(
        'Evidência sintética de identidade ausente para esta solicitação.'
      );
    }

    if (input.decision === 'VERIFIED') {
      if (evd.metadata_redacted?.simulatedFaceResult === 'SIMULATED_NO_MATCH') {
        throw new PreconditionFailedError(
          'Pessoa não correspondente (SIMULATED_NO_MATCH) não pode ser marcada como VERIFIED.'
        );
      }

      await client.query(
        `UPDATE evidences
         SET validation_status = 'VALIDATED',
             validated_by_actor_id = $2,
             validated_at = NOW()
         WHERE id = $1`,
        [evd.id, actor.actorId]
      );

      await client.query(
        `UPDATE beneficiary_claims
         SET identity_verified_by_actor_id = $2,
             identity_verified_at = NOW()
         WHERE id = $1`,
        [claim.id, actor.actorId]
      );

      const tr = await requestTransition(pool, {
        domain: 'CLAIM',
        entityId: claim.id,
        command: 'VERIFY_IDENTITY',
        actorId: actor.actorId,
        actorRole: actor.role,
        expectedLockVersion: claim.lock_version,
        correlationId,
        txClient: client,
        reasonCode: 'IDENTITY_VERIFIED',
        metadata: {
          evidenceId: evd.id,
          reason: input.reason.trim(),
        },
      });

      const routed = await requestTransition(pool, {
        domain:'CLAIM', entityId:claim.id,
        command:claim.is_minor_at_open ? 'ROUTE_MINOR_TO_GUARDIAN' : 'ROUTE_ADULT_TO_CHOICE',
        actorId:actor.actorId,actorRole:actor.role,expectedLockVersion:tr.lockVersion,
        correlationId,txClient:client,metadata:{reason:'Identidade conferida; próximo requisito do beneficiário.'}
      });
      return {
        claimState: routed.newState,
        decision: 'VERIFIED',
        ruleApprovalNote:
          'Identidade simulada verificada. Isso não aprova a regra de jurisdição nem autoriza execução.',
      };
    }

    if (input.decision === 'REQUEST_DOCUMENTS') {
      await client.query(
        `UPDATE evidences
         SET validation_status = 'HUMAN_REVIEW_REQUIRED',
             validated_by_actor_id = $2,
             validated_at = NOW()
         WHERE id = $1`,
        [evd.id, actor.actorId]
      );

      await recordAuditEvent(client, {
        caseId: claim.case_id,
        claimId: claim.id,
        actorId: actor.actorId,
        actorRole: actor.role,
        action: 'IDENTITY_REQUEST_DOCUMENTS',
        entityType: 'beneficiary_claims',
        entityId: claim.id,
        correlationId,
        outcome: 'BLOCKED',
        reasonCode: 'REQUEST_DOCUMENTS',
        metadata: { evidenceId: evd.id, reason: input.reason.trim() },
      });

      return {
        claimState: 'IDENTITY_PENDING',
        decision: 'REQUEST_DOCUMENTS',
        ruleApprovalNote: 'Documentos adicionais solicitados para revisão humana.',
      };
    }

    await client.query(
      `UPDATE evidences
       SET validation_status = 'REJECTED',
           validated_by_actor_id = $2,
           validated_at = NOW()
       WHERE id = $1`,
      [evd.id, actor.actorId]
    );

    const tr = await requestTransition(pool, {
      domain: 'CLAIM',
      entityId: claim.id,
      command: 'REJECT_CLAIM',
      actorId: actor.actorId,
      actorRole: actor.role,
      expectedLockVersion: claim.lock_version,
      correlationId,
      txClient: client,
      reasonCode: 'IDENTITY_REJECTED',
      metadata: {
        evidenceId: evd.id,
        reason: input.reason.trim(),
      },
    });

    return {
      claimState: tr.newState,
      decision: 'REJECTED',
      ruleApprovalNote: 'Verificação de identidade rejeitada.',
    };
  });
}

