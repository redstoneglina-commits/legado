import { storeSyntheticDocument, validateSyntheticText } from '../documents/syntheticDocument.js';
import { createHash, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { ActorRole, IntegrityStatus, ValidationStatus } from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import {
  EntityNotFoundError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../stateMachine/errors.js';
import { assertCaseAccess } from './accessControl.js';
import { requestTransition } from '../stateMachine/transitionService.js';

export type EventEvidenceDecision = 'VALIDATED' | 'REQUEST_DOCUMENTS' | 'REJECTED';

export interface EventEvidenceSummary {
  id: string;
  caseId: string;
  documentCode: string;
  evidenceKind: 'EVENT' | 'ADDITIONAL';
  syntheticLabel: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO';
  declaredHash: string;
  computedHash: string;
  integrityStatus: IntegrityStatus;
  validationStatus: ValidationStatus;
  submittedByActorId: string;
  validatedByActorId: string | null;
  createdAt: string;
}

const ALLOWED_SUBMIT_ROLES: ReadonlySet<ActorRole> = new Set([
  'ADVISOR',
  'TRUSTED_PERSON',
  'BENEFICIARY',
  'GUARDIAN',
]);

function computeSyntheticHash(text: string): string {
  return `demo-sha256-${createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16)}`;
}

export async function listCaseEventEvidences(
  pool: Pool,
  caseId: string
): Promise<EventEvidenceSummary[]> {
  const res = await pool.query<{
    id: string;
    case_id: string;
    document_code: string;
    evidence_kind: 'EVENT' | 'ADDITIONAL';
    synthetic_label: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO';
    declared_hash: string;
    computed_hash: string;
    integrity_status: IntegrityStatus;
    validation_status: ValidationStatus;
    submitted_by_actor_id: string;
    validated_by_actor_id: string | null;
    created_at: Date;
  }>(
    `SELECT *
     FROM evidences
     WHERE case_id = $1 AND evidence_kind IN ('EVENT','ADDITIONAL')
     ORDER BY created_at DESC`,
    [caseId]
  );

  return res.rows.map((r) => ({
    id: r.id,
    caseId: r.case_id,
    documentCode: r.document_code,
    evidenceKind: r.evidence_kind,
    syntheticLabel: r.synthetic_label,
    declaredHash: r.declared_hash,
    computedHash: r.computed_hash,
    integrityStatus: r.integrity_status,
    validationStatus: r.validation_status,
    submittedByActorId: r.submitted_by_actor_id,
    validatedByActorId: r.validated_by_actor_id,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function submitSyntheticEventEvidence(
  pool: Pool,
  input: {
    caseId: string;
    documentCode: string;
    syntheticText: string;
    declaredHash?: string;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<EventEvidenceSummary> {
  if (!ALLOWED_SUBMIT_ROLES.has(actor.role)) {
    throw new PermissionDeniedError(
      `Papel ${actor.role} não pode submeter evidência do evento.`
    );
  }
  if (!input.documentCode?.trim() || !input.syntheticText?.trim()) {
    throw new PreconditionFailedError(
      'Código do documento sintético e texto simulado são obrigatórios.'
    );
  }
  if (/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/.test(input.syntheticText)) {
    throw new PreconditionFailedError(
      'Não utilize CPF ou documentos reais na evidência simulada.'
    );
  }

  const content=validateSyntheticText(input.syntheticText);
  validateSyntheticText(input.documentCode,120);
  const computedHash = computeSyntheticHash(content);
  const declaredHash = input.declaredHash?.trim() || computedHash;
  const isConsistent = declaredHash === computedHash;
  const integrityStatus: IntegrityStatus = isConsistent ? 'VERIFIED' : 'DIVERGENT';
  const validationStatus: ValidationStatus = isConsistent
    ? 'PENDING'
    : 'HUMAN_REVIEW_REQUIRED';
  const evidenceId = `evd-evt-${randomUUID().slice(0, 10)}`;
  const correlationId = input.correlationId ?? `corr-evd-${randomUUID()}`;

  await withTransaction(pool, async (client) => {
    await assertCaseAccess(client,input.caseId,actor);
    const caseRes = await client.query<{ id: string; state:string }>(
      'SELECT id, state FROM succession_cases WHERE id = $1 FOR UPDATE',
      [input.caseId]
    );
    if (caseRes.rows.length === 0) {
      throw new EntityNotFoundError(`Caso ${input.caseId} não encontrado.`);
    }

    const evidenceKind=caseRes.rows[0]!.state==='REQUEST_DOCUMENTS'?'ADDITIONAL':'EVENT';
    if(!['EVENT_REPORTED','EVENT_EVIDENCE_PENDING','REQUEST_DOCUMENTS'].includes(caseRes.rows[0]!.state)) throw new PreconditionFailedError('O caso não está aguardando documentos do evento ou complementares.');
    await client.query(
      `INSERT INTO evidences (
         id, case_id, claim_id, evidence_kind, synthetic_label, document_code,
         declared_hash, computed_hash, integrity_status, validation_status,
         submitted_by_actor_id, metadata_redacted
       ) VALUES ($1,$2,NULL,$10,'DOCUMENTO FICTÍCIO — NÃO VÁLIDO',$3,$4,$5,$6,$7,$8,$9::jsonb)`,
      [
        evidenceId,
        input.caseId,
        input.documentCode.trim(),
        declaredHash,
        computedHash,
        integrityStatus,
        validationStatus,
        actor.actorId,
        JSON.stringify({
          integrityCheckOnly: true,
          note: 'Hash indica integridade após recebimento; não prova veracidade jurídica.',
        }),
        evidenceKind,
      ]
    );

    await storeSyntheticDocument(client,evidenceId,content);
    await recordAuditEvent(client, {
      caseId: input.caseId,
      actorId: actor.actorId,
      actorRole: actor.role,
      action: evidenceKind==='ADDITIONAL'?'ADDITIONAL_EVIDENCE_SUBMITTED':'EVENT_EVIDENCE_SUBMITTED',
      entityType: 'evidences',
      entityId: evidenceId,
      newState: validationStatus,
      correlationId,
      outcome: 'SUCCESS',
      reasonCode: integrityStatus,
      metadata: {
        documentCode: input.documentCode.trim(),
        integrityStatus,
      },
    });
  });

  const list = await listCaseEventEvidences(pool, input.caseId);
  return list.find((e) => e.id === evidenceId)!;
}

export async function reviewEventEvidence(
  pool: Pool,
  input: {
    caseId: string;
    evidenceId: string;
    decision: EventEvidenceDecision;
    reason: string;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<{ caseState: string; validationStatus: ValidationStatus }> {
  if (actor.role !== 'ANALYST') {
    throw new PermissionDeniedError(
      `Somente Analista (ANALYST) pode concluir a conferência da evidência. Papel atual: ${actor.role}.`
    );
  }
  if (!input.reason || input.reason.trim().length < 5) {
    throw new PreconditionFailedError(
      'Motivo obrigatório (mínimo 5 caracteres) para registrar a decisão sobre a evidência.'
    );
  }

  const correlationId = input.correlationId ?? `corr-evd-rev-${randomUUID()}`;

  if(!['VALIDATED','REQUEST_DOCUMENTS','REJECTED'].includes(input.decision)) throw new PreconditionFailedError('Decisão de evidência inválida.');
  return withTransaction(pool, async (client) => {
    await client.query('SELECT id FROM succession_cases WHERE id=$1 FOR UPDATE',[input.caseId]);
    await assertCaseAccess(client,input.caseId,actor);
    const evdRes = await client.query<{
      id: string;
      integrity_status: IntegrityStatus;
      validation_status: ValidationStatus;
      evidence_kind:'EVENT'|'ADDITIONAL';
    }>(
      `SELECT id, integrity_status, validation_status, evidence_kind
       FROM evidences
       WHERE id = $1 AND case_id = $2 AND evidence_kind IN ('EVENT','ADDITIONAL')
       FOR UPDATE`,
      [input.evidenceId, input.caseId]
    );
    const evd = evdRes.rows[0];
    if (!evd) {
      throw new PreconditionFailedError(
        'Evidência do evento ausente ou não vinculada ao caso.'
      );
    }

    if (input.decision === 'VALIDATED') {
      if (evd.integrity_status === 'DIVERGENT' || evd.integrity_status === 'INVALID') {
        throw new PreconditionFailedError(
          'Evidência com integridade divergente não pode ser marcada como VALIDATED. Solicite novos documentos ou rejeite.'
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

      if(evd.evidence_kind==='ADDITIONAL'){
        await recordAuditEvent(client,{caseId:input.caseId,actorId:actor.actorId,actorRole:actor.role,action:'ADDITIONAL_EVIDENCE_REVIEWED',entityType:'evidences',entityId:evd.id,correlationId,outcome:'SUCCESS',reasonCode:'VALIDATED',newState:'VALIDATED',metadata:{reason:input.reason.trim()}});
        const current=await client.query<{state:string}>('SELECT state FROM succession_cases WHERE id=$1',[input.caseId]);
        return {caseState:current.rows[0]!.state,validationStatus:'VALIDATED'};
      }
      const tr = await requestTransition(pool, {
        domain: 'CASE',
        entityId: input.caseId,
        command: 'VALIDATE_EVENT_EVIDENCE',
        actorId: actor.actorId,
        actorRole: actor.role,
        correlationId,
        txClient: client,
        reasonCode: 'EVIDENCE_VALIDATED',
        metadata: {
          evidenceId: evd.id,
          decision: 'VALIDATED',
          reason: input.reason.trim(),
        },
      });

      return { caseState: tr.newState, validationStatus: 'VALIDATED' };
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
        caseId: input.caseId,
        actorId: actor.actorId,
        actorRole: actor.role,
        action: 'EVENT_EVIDENCE_REQUEST_DOCUMENTS',
        entityType: 'evidences',
        entityId: evd.id,
        previousState: evd.validation_status,
        newState: 'HUMAN_REVIEW_REQUIRED',
        correlationId,
        outcome: 'BLOCKED',
        reasonCode: 'REQUEST_DOCUMENTS',
        metadata: { reason: input.reason.trim() },
      });

      const caseRes = await client.query<{ state: string }>(
        'SELECT state FROM succession_cases WHERE id = $1',
        [input.caseId]
      );
      return {
        caseState: caseRes.rows[0]?.state ?? 'EVENT_EVIDENCE_PENDING',
        validationStatus: 'HUMAN_REVIEW_REQUIRED',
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

    if(evd.evidence_kind==='ADDITIONAL'){
      await recordAuditEvent(client,{caseId:input.caseId,actorId:actor.actorId,actorRole:actor.role,action:'ADDITIONAL_EVIDENCE_REVIEWED',entityType:'evidences',entityId:evd.id,correlationId,outcome:'BLOCKED',reasonCode:'REJECTED',newState:'REJECTED',metadata:{reason:input.reason.trim()}});
      const current=await client.query<{state:string}>('SELECT state FROM succession_cases WHERE id=$1',[input.caseId]);
      return {caseState:current.rows[0]!.state,validationStatus:'REJECTED'};
    }
    const tr = await requestTransition(pool, {
      domain: 'CASE',
      entityId: input.caseId,
      command: 'REJECT_CASE',
      actorId: actor.actorId,
      actorRole: actor.role,
      correlationId,
      txClient: client,
      reasonCode: 'EVIDENCE_REJECTED',
      metadata: {
        evidenceId: evd.id,
        decision: 'REJECTED',
        reason: input.reason.trim(),
      },
    });

    return { caseState: tr.newState, validationStatus: 'REJECTED' };
  });
}

