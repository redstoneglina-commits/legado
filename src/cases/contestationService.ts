import { storeSyntheticDocument,validateSyntheticText } from '../documents/syntheticDocument.js';
import { createHash,randomUUID } from 'node:crypto';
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
import { assertCaseAccess, assertClaimAccess } from './accessControl.js';
import { workflowNow } from '../db/clock.js';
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
  evidenceId: string|null;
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
    evidence_id: string|null;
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
    evidenceId:r.evidence_id,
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
    syntheticText?: string;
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

  const content=input.syntheticText===undefined||input.syntheticText===''?null:validateSyntheticText(input.syntheticText);
  validateSyntheticText(input.category,100);validateSyntheticText(input.reason,1000);
  const correlationId = input.correlationId ?? `corr-cnt-${randomUUID()}`;
  const now = input.nowOverride ?? workflowNow();

  return withTransaction(pool, async (client) => {
    await assertCaseAccess(client,input.caseId,actor);
    if(input.claimId) {
      await assertClaimAccess(client,input.claimId,actor);
      const linked=await client.query('SELECT 1 FROM beneficiary_claims WHERE id=$1 AND case_id=$2',[input.claimId,input.caseId]);
      if(!linked.rows[0]) throw new PreconditionFailedError('A solicitação não pertence ao caso informado.');
    }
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

    let evidenceId:string|null=null;
    if(content){
      evidenceId=`evd-cont-${randomUUID().slice(0,12)}`;const hash=`demo-sha256-${createHash('sha256').update(content).digest('hex').slice(0,16)}`;
      await client.query(`INSERT INTO evidences(id,case_id,claim_id,evidence_kind,synthetic_label,document_code,declared_hash,computed_hash,integrity_status,validation_status,submitted_by_actor_id,metadata_redacted) VALUES($1,$2,$3,'CONTESTATION','DOCUMENTO FICTÍCIO — NÃO VÁLIDO',$4,$5,$5,'VERIFIED','HUMAN_REVIEW_REQUIRED',$6,'{}'::jsonb)`,[evidenceId,sc.id,input.claimId??null,`DOC-CONTESTACAO-${contestationId}`,hash,actor.actorId]);
      await storeSyntheticDocument(client,evidenceId,content);
    }
    await client.query(
      `INSERT INTO contestations (
         id, case_id, claim_id, opened_by_actor_id, opened_by_role,
         reason, status, is_post_execution,evidence_id
       ) VALUES ($1,$2,$3,$4,$5,$6,'OPEN',$7,$8)`,
      [
        contestationId,
        sc.id,
        input.claimId ?? null,
        actor.actorId,
        actor.role,
        fullReason,
        isPostExecution,evidenceId,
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
       ORDER BY id FOR UPDATE`,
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
      isPostExecution,evidenceId,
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

  if(!['DISMISS_AND_PROCEED','UPHOLD_AND_REJECT','REQUEST_MORE_EVIDENCE'].includes(input.decision)) throw new PreconditionFailedError('Decisão de contestação inválida.');
  return withTransaction(pool, async (client) => {
    const parent=await client.query<{case_id:string}>('SELECT case_id FROM contestations WHERE id=$1',[input.contestationId]);
    if(!parent.rows[0]) throw new EntityNotFoundError('Contestação não encontrada.');
    await client.query('SELECT id FROM succession_cases WHERE id=$1 FOR UPDATE',[parent.rows[0].case_id]);
    await assertCaseAccess(client,parent.rows[0].case_id,actor);
    const cntRes = await client.query<{
      id: string;
      case_id: string;
      claim_id: string | null;
      opened_by_actor_id: string;
      opened_by_role: ActorRole;
      reason: string;
      status: ContestationStatus;
      is_post_execution: boolean;
      evidence_id: string | null;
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
          : 'OPEN';

    if(input.decision==='DISMISS_AND_PROCEED'){
      const request=await client.query<{requested_at:Date|null}>("SELECT MAX(occurred_at) AS requested_at FROM audit_events WHERE entity_id=$1 AND action='CONTESTATION_ADDITIONAL_DOCUMENTS_REQUESTED'",[cnt.id]);
      const requestedAt=request.rows[0]?.requested_at;
      if(requestedAt){
        const additional=await client.query("SELECT id FROM evidences WHERE case_id=$1 AND evidence_kind='ADDITIONAL' AND validation_status='VALIDATED' AND integrity_status='VERIFIED' AND created_at>$2 LIMIT 1",[cnt.case_id,requestedAt]);
        if(!additional.rows[0]) throw new PreconditionFailedError('Apresente e valide o documento complementar solicitado antes de liberar a contestação.');
      }
    }
    const updatedRes = await client.query<{ resolved_at: Date|null }>(
      `UPDATE contestations
       SET status = $2,
           resolution_notes = $3,
           resolved_by_actor_id = $4,
           resolved_at = CASE WHEN $2='OPEN' THEN NULL ELSE NOW() END
       WHERE id = $1
       RETURNING resolved_at`,
      [cnt.id, nextCntStatus, input.resolutionNotes.trim(), actor.actorId]
    );

    const caseRes = await client.query<{ state: string; lock_version: number }>(
      'SELECT state, lock_version FROM succession_cases WHERE id = $1 FOR UPDATE',
      [cnt.case_id]
    );
    const sc = caseRes.rows[0]!;

    const remaining = await client.query<{count:string}>("SELECT COUNT(*)::text AS count FROM contestations WHERE case_id=$1 AND status='OPEN'",[cnt.case_id]);
    const canResume=Number(remaining.rows[0]?.count??'0')===0;
    if(input.decision==='REQUEST_MORE_EVIDENCE'){
      await recordAuditEvent(client,{caseId:cnt.case_id,actorId:actor.actorId,actorRole:actor.role,action:'CONTESTATION_ADDITIONAL_DOCUMENTS_REQUESTED',entityType:'contestations',entityId:cnt.id,correlationId,outcome:'BLOCKED',reasonCode:'REQUEST_DOCUMENTS',metadata:{reason:input.resolutionNotes.trim()}});
    }
    if (sc.state === 'CONTESTED' && (canResume || input.decision==='UPHOLD_AND_REJECT'||input.decision==='REQUEST_MORE_EVIDENCE')) {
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

    if(sc.state==='REQUEST_DOCUMENTS'&&(canResume||input.decision==='UPHOLD_AND_REJECT')){
      await requestTransition(pool,{domain:'CASE',entityId:cnt.case_id,command:input.decision==='UPHOLD_AND_REJECT'?'REJECT_CASE':'RESUBMIT_CASE_DOCUMENTS',actorId:actor.actorId,actorRole:actor.role,correlationId,txClient:client,metadata:{contestationId:cnt.id,decision:input.decision}});
    }

    const blockedClaims = await client.query<{ id: string; lock_version: number }>(
      `SELECT id, lock_version FROM beneficiary_claims
       WHERE case_id = $1 AND state = 'BLOCKED'
       ORDER BY id FOR UPDATE`,
      [cnt.case_id]
    );
    for (const cl of blockedClaims.rows) {
      if(input.decision!=='UPHOLD_AND_REJECT' && (!canResume || input.decision==='REQUEST_MORE_EVIDENCE')) continue;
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
      evidenceId: cnt.evidence_id,
      resolutionNotes: input.resolutionNotes.trim(),
      resolvedByActorId: actor.actorId,
      openedAt: new Date(cnt.opened_at).toISOString(),
      resolvedAt: updatedRes.rows[0]!.resolved_at?new Date(updatedRes.rows[0]!.resolved_at).toISOString():null,
    };
  });
}

