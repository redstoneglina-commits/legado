import { assertCaseAccess, assertClaimAccess, isOperationalActor } from '../cases/accessControl.js';
import { getCaseWorkspace, advanceCaseWorkflow } from '../cases/caseWorkflowService.js';
import { readJsonBody } from './http.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import {
  DemoModeDisabledError,
  DemoSessionNotFoundError,
  getDemoSession,
} from '../demo/demoSessionService.js';
import {
  DuplicateSuccessionCaseError,
  listSuccessionCases,
  openSuccessionCase,
} from '../cases/successionCaseService.js';
import {
  listCaseEventEvidences,
  reviewEventEvidence,
  submitSyntheticEventEvidence,
  type EventEvidenceDecision,
} from '../cases/eventEvidenceService.js';
import {
  listCaseNotifications,
  notifyCaseBeneficiaries,
  resendSimulatedNotification,
  type SimulatedChannel,
} from '../cases/notificationService.js';
import {
  getWitnessProgress,
  submitWitnessConfirmation,
} from '../cases/witnessConfirmationService.js';
import {
  issueComplianceOpinion,
  listCaseOpinions,
} from '../compliance/complianceOpinionService.js';
import {
  listCaseContestations,
  openContestation,
  resolveContestation,
  type ContestationResolutionDecision,
} from '../cases/contestationService.js';
import type {
  DestinationType,
  OpinionOutcome,
  PayoutOptionType,
  WitnessDecision,
} from '../db/types.js';
import { EntityNotFoundError, PermissionDeniedError, TransitionError } from '../stateMachine/errors.js';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}



async function resolveActor(pool: Pool, req: IncomingMessage) {
  const raw = req.headers['x-demo-session-id'];
  const sessionId = typeof raw === 'string' ? raw.trim() : '';
  if (!sessionId) {
    throw new PermissionDeniedError(
      'Sessão de demonstração obrigatória (x-demo-session-id).'
    );
  }
  const session = await getDemoSession(pool, sessionId);
  return {
    actorId: session.activeActor.actorId,
    role: session.activeActor.role,
  };
}

export async function handleCasesRequest(
  pool: Pool,
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  const method = (req.method ?? 'GET').toUpperCase();

  if (!path.startsWith('/api/cases')) {
    return false;
  }

  try {
    const actor = await resolveActor(pool, req);
    const casePath = path.match(/^\/api\/cases\/([^/]+)(?:\/|$)/);
    if (casePath) await assertCaseAccess(pool, decodeURIComponent(casePath[1]!), actor);

    const workspaceMatch = path.match(/^\/api\/cases\/([^/]+)\/workspace$/);
    if (method === 'GET' && workspaceMatch) {
      sendJson(res, 200, await getCaseWorkspace(pool, decodeURIComponent(workspaceMatch[1]!), actor));
      return true;
    }
    const advanceMatch = path.match(/^\/api\/cases\/([^/]+)\/advance$/);
    if (method === 'POST' && advanceMatch) {
      const caseId = decodeURIComponent(advanceMatch[1]!);
      sendJson(res, 200, await advanceCaseWorkflow(pool, caseId, actor));
      return true;
    }
    if (method === 'GET' && /\/(?:evidences|notifications|opinions|contestations)$/.test(path)
        && !isOperationalActor(actor) && actor.role !== 'HOLDER') {
      throw new PermissionDeniedError('Consulte as informações disponíveis para seu perfil no resumo do caso.');
    }
    if (method === 'GET' && path.endsWith('/confirmations')
        && !isOperationalActor(actor) && actor.role !== 'HOLDER' && actor.role !== 'TRUSTED_PERSON') {
      throw new PermissionDeniedError('Consulte o progresso das confirmações no resumo do caso.');
    }

    if (method === 'GET' && path === '/api/cases') {
      const cases = await listSuccessionCases(pool, actor);
      sendJson(res, 200, { cases });
      return true;
    }

    if (method === 'POST' && path === '/api/cases') {
      const body = await readJsonBody(req);
      const structureId =
        typeof body.structureId === 'string' ? body.structureId : '';
      const declaredEventDate =
        typeof body.declaredEventDate === 'string' ? body.declaredEventDate : '';
      const notes = typeof body.notes === 'string' ? body.notes : undefined;

      const created = await openSuccessionCase(
        pool,
        { structureId, declaredEventDate, notes },
        actor
      );
      sendJson(res, 201, created);
      return true;
    }

    const evdListMatch = path.match(/^\/api\/cases\/([^/]+)\/evidences$/);
    if (evdListMatch) {
      const caseId = decodeURIComponent(evdListMatch[1]!);
      if (method === 'GET') {
        const evidences = await listCaseEventEvidences(pool, caseId);
        sendJson(res, 200, { evidences });
        return true;
      }
      if (method === 'POST') {
        const body = await readJsonBody(req);
        const created = await submitSyntheticEventEvidence(
          pool,
          {
            caseId,
            documentCode:
              typeof body.documentCode === 'string' ? body.documentCode : '',
            syntheticText:
              typeof body.syntheticText === 'string' ? body.syntheticText : '',
            declaredHash:
              typeof body.declaredHash === 'string'
                ? body.declaredHash
                : undefined,
          },
          actor
        );
        sendJson(res, 201, created);
        return true;
      }
    }

    const evdReviewMatch = path.match(
      /^\/api\/cases\/([^/]+)\/evidences\/([^/]+)\/review$/
    );
    if (method === 'POST' && evdReviewMatch) {
      const caseId = decodeURIComponent(evdReviewMatch[1]!);
      const evidenceId = decodeURIComponent(evdReviewMatch[2]!);
      const body = await readJsonBody(req);
      const result = await reviewEventEvidence(
        pool,
        {
          caseId,
          evidenceId,
          decision: body.decision as EventEvidenceDecision,
          reason: typeof body.reason === 'string' ? body.reason : '',
        },
        actor
      );
      sendJson(res, 200, result);
      return true;
    }

    const notifListMatch = path.match(/^\/api\/cases\/([^/]+)\/notifications$/);
    if (notifListMatch) {
      const caseId = decodeURIComponent(notifListMatch[1]!);
      if (method === 'GET') {
        const notifications = await listCaseNotifications(pool, caseId);
        sendJson(res, 200, { notifications });
        return true;
      }
      if (method === 'POST') {
        const body = await readJsonBody(req);
        const notifications = await notifyCaseBeneficiaries(
          pool,
          {
            caseId,
            channel: body.channel as SimulatedChannel | undefined,
          },
          actor
        );
        sendJson(res, 201, { notifications });
        return true;
      }
    }

    const notifResendMatch = path.match(
      /^\/api\/cases\/([^/]+)\/notifications\/([^/]+)\/resend$/
    );
    if (method === 'POST' && notifResendMatch) {
      const caseId = decodeURIComponent(notifResendMatch[1]!);
      const notificationId = decodeURIComponent(notifResendMatch[2]!);
      const linked = await pool.query(
        'SELECT 1 FROM simulated_notifications WHERE id = $1 AND case_id = $2',
        [notificationId, caseId]
      );
      if (!linked.rows[0]) throw new EntityNotFoundError('Comunicação não encontrada neste caso.');
      const body = await readJsonBody(req);
      const updated = await resendSimulatedNotification(
        pool,
        {
          notificationId,
          idempotencyKey:
            typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '',
          simulateFailure: Boolean(body.simulateFailure),
          channelUnavailable: Boolean(body.channelUnavailable),
        },
        actor
      );
      sendJson(res, 200, updated);
      return true;
    }

    const confMatch = path.match(/^\/api\/cases\/([^/]+)\/confirmations$/);
    if (confMatch) {
      const caseId = decodeURIComponent(confMatch[1]!);
      if (method === 'GET') {
        const progress = await getWitnessProgress(pool, caseId);
        sendJson(res, 200, progress);
        return true;
      }
      if (method === 'POST') {
        const body = await readJsonBody(req);
        const progress = await submitWitnessConfirmation(
          pool,
          {
            caseId,
            witnessId:
              typeof body.witnessId === 'string' ? body.witnessId : actor.actorId,
            decision: body.decision as WitnessDecision,
            channel: typeof body.channel === 'string' ? body.channel : undefined,
            notes: typeof body.notes === 'string' ? body.notes : undefined,
          },
          actor
        );
        sendJson(res, 200, progress);
        return true;
      }
    }

    const opMatch = path.match(/^\/api\/cases\/([^/]+)\/opinions$/);
    if (opMatch) {
      const caseId = decodeURIComponent(opMatch[1]!);
      if (method === 'GET') {
        const opinions = await listCaseOpinions(pool, caseId);
        sendJson(res, 200, { opinions });
        return true;
      }
      if (method === 'POST') {
        const body = await readJsonBody(req);
        if (typeof body.claimId === 'string') await assertClaimAccess(pool, body.claimId, actor);
        const opinion = await issueComplianceOpinion(
          pool,
          {
            caseId,
            claimId: typeof body.claimId === 'string' ? body.claimId : '',
            requestedOutcome: body.requestedOutcome as OpinionOutcome | undefined,
            rationale: typeof body.rationale === 'string' ? body.rationale : '',
            intendedOption: body.intendedOption as PayoutOptionType | undefined,
            intendedDestinationType:
              body.intendedDestinationType as DestinationType | undefined,
          },
          actor
        );
        sendJson(res, 201, opinion);
        return true;
      }
    }

    const cntMatch = path.match(/^\/api\/cases\/([^/]+)\/contestations$/);
    if (cntMatch) {
      const caseId = decodeURIComponent(cntMatch[1]!);
      if (method === 'GET') {
        const contestations = await listCaseContestations(pool, caseId);
        sendJson(res, 200, { contestations });
        return true;
      }
      if (method === 'POST') {
        const body = await readJsonBody(req);
        if (typeof body.claimId === 'string') await assertClaimAccess(pool, body.claimId, actor);
        const created = await openContestation(
          pool,
          {
            caseId,
            claimId: typeof body.claimId === 'string' ? body.claimId : undefined,
            category: typeof body.category === 'string' ? body.category : '',
            reason: typeof body.reason === 'string' ? body.reason : '',
            syntheticText: typeof body.syntheticText==='string'?body.syntheticText:undefined,
            evidenceRef:
              typeof body.evidenceRef === 'string' ? body.evidenceRef : undefined,
          },
          actor
        );
        sendJson(res, 201, created);
        return true;
      }
    }

    const cntResMatch = path.match(
      /^\/api\/cases\/([^/]+)\/contestations\/([^/]+)\/resolve$/
    );
    if (method === 'POST' && cntResMatch) {
      const caseId = decodeURIComponent(cntResMatch[1]!);
      const contestationId = decodeURIComponent(cntResMatch[2]!);
      const linked = await pool.query(
        'SELECT 1 FROM contestations WHERE id = $1 AND case_id = $2',
        [contestationId, caseId]
      );
      if (!linked.rows[0]) throw new EntityNotFoundError('Contestação não encontrada neste caso.');
      const body = await readJsonBody(req);
      const resolved = await resolveContestation(
        pool,
        {
          contestationId,
          decision: body.decision as ContestationResolutionDecision,
          resolutionNotes:
            typeof body.resolutionNotes === 'string' ? body.resolutionNotes : '',
        },
        actor
      );
      sendJson(res, 200, resolved);
      return true;
    }

    sendJson(res, 404, { error: 'NOT_FOUND', message: 'Rota de casos não encontrada.' });
    return true;
  } catch (error) {
    if (
      error instanceof TransitionError ||
      error instanceof DuplicateSuccessionCaseError ||
      error instanceof DemoModeDisabledError ||
      error instanceof DemoSessionNotFoundError
    ) {
      sendJson(res, error.httpStatus, {
        error: error.code,
        message: error.message,
      });
      return true;
    }
    sendJson(res, 500, {
      error: 'INTERNAL_ERROR',
      message: 'Erro interno ao processar caso sucessório.',
    });
    return true;
  }
}

