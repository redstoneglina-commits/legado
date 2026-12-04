import { readJsonBody } from './http.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { startClaimByReferenceCode } from '../claims/claimStartService.js';
import {
  reviewGuardianRepresentation,
  submitGuardianRepresentation,
  type GuardianReviewDecision,
} from '../claims/guardianService.js';
import {
  reviewIdentityVerification,
  submitSimulatedIdentityProof,
  type IdentityReviewDecision,
  type SimulatedFaceResult,
} from '../claims/identityVerificationService.js';
import {
  previewPayoutOptions,
  registerBeneficiaryChoice,
} from '../claims/payoutChoiceService.js';
import { executeSimulatedPortability } from '../executions/portabilityService.js';
import { executeSimulatedRedemption } from '../executions/redemptionService.js';
import type { DestinationType, PayoutOptionType } from '../db/types.js';
import { getDemoSession, DemoModeDisabledError, DemoSessionNotFoundError } from '../demo/demoSessionService.js';
import { assertClaimAccess } from '../cases/accessControl.js';
import { TransitionError, PermissionDeniedError } from '../stateMachine/errors.js';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}



export async function handleClaimsRequest(
  pool: Pool,
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  const method = (req.method ?? 'GET').toUpperCase();

  if (!path.startsWith('/api/claims')) {
    return false;
  }

  try {
    const rawSession = req.headers['x-demo-session-id'];
    const sessionId = typeof rawSession === 'string' ? rawSession.trim() : '';
    if (!sessionId) throw new PermissionDeniedError('Entre na demonstração para continuar.');
    const session = await getDemoSession(pool, sessionId);
    const actor = { actorId: session.activeActor.actorId, role: session.activeActor.role };
    const claimPath = path.match(/^\/api\/claims\/([^/]+)\//);
    if (claimPath) await assertClaimAccess(pool, decodeURIComponent(claimPath[1]!), actor);

    if (method === 'POST' && path === '/api/claims/lookup') {
      const body = await readJsonBody(req);
      const result = await startClaimByReferenceCode(
        pool,
        {
          referenceCode:
            typeof body.referenceCode === 'string' ? body.referenceCode : undefined,
          requestAssistedService: Boolean(body.requestAssistedService),
          simulatedExpired: Boolean(body.simulatedExpired),
        },
        actor
      );
      sendJson(res, 200, result);
      return true;
    }

    const idProofMatch = path.match(/^\/api\/claims\/([^/]+)\/identity-proof$/);
    if (method === 'POST' && idProofMatch) {
      const claimId = decodeURIComponent(idProofMatch[1]!);
      const body = await readJsonBody(req);
      const result = await submitSimulatedIdentityProof(
        pool,
        {
          claimId,
          syntheticDocCode:
            typeof body.syntheticDocCode === 'string' ? body.syntheticDocCode : '',
          syntheticText: typeof body.syntheticText==='string'?body.syntheticText:undefined,
          bondProofRef:
            typeof body.bondProofRef === 'string' ? body.bondProofRef : '',
          simulatedFaceResult: body.simulatedFaceResult as SimulatedFaceResult,
        },
        actor
      );
      sendJson(res, 201, result);
      return true;
    }

    const idReviewMatch = path.match(/^\/api\/claims\/([^/]+)\/identity-review$/);
    if (method === 'POST' && idReviewMatch) {
      const claimId = decodeURIComponent(idReviewMatch[1]!);
      const body = await readJsonBody(req);
      const result = await reviewIdentityVerification(
        pool,
        {
          claimId,
          evidenceId:
            typeof body.evidenceId === 'string' ? body.evidenceId : '',
          decision: body.decision as IdentityReviewDecision,
          reason: typeof body.reason === 'string' ? body.reason : '',
        },
        actor
      );
      sendJson(res, 200, result);
      return true;
    }

    const grdMatch = path.match(/^\/api\/claims\/([^/]+)\/guardian$/);
    if (method === 'POST' && grdMatch) {
      const claimId = decodeURIComponent(grdMatch[1]!);
      const body = await readJsonBody(req);
      const result = await submitGuardianRepresentation(
        pool,
        {
          claimId,
          guardianId: typeof body.guardianId === 'string' ? body.guardianId : '',
          syntheticDocCode:
            typeof body.syntheticDocCode === 'string' ? body.syntheticDocCode : '',
          syntheticText:
            typeof body.syntheticText === 'string' ? body.syntheticText : '',
        },
        actor
      );
      sendJson(res, 201, result);
      return true;
    }

    const grdRevMatch = path.match(/^\/api\/claims\/([^/]+)\/guardian\/review$/);
    if (method === 'POST' && grdRevMatch) {
      const claimId = decodeURIComponent(grdRevMatch[1]!);
      const body = await readJsonBody(req);
      const result = await reviewGuardianRepresentation(
        pool,
        {
          claimId,
          decision: body.decision as GuardianReviewDecision,
          reason: typeof body.reason === 'string' ? body.reason : '',
        },
        actor
      );
      sendJson(res, 200, result);
      return true;
    }

    const optMatch = path.match(/^\/api\/claims\/([^/]+)\/options$/);
    if (method === 'GET' && optMatch) {
      const claimId = decodeURIComponent(optMatch[1]!);
      const preview = await previewPayoutOptions(pool, claimId, actor);
      sendJson(res, 200, preview);
      return true;
    }

    const chcMatch = path.match(/^\/api\/claims\/([^/]+)\/choice$/);
    if (method === 'POST' && chcMatch) {
      const claimId = decodeURIComponent(chcMatch[1]!);
      const body = await readJsonBody(req);
      const saved = await registerBeneficiaryChoice(
        pool,
        {
          claimId,
          optionType: body.optionType as PayoutOptionType,
          destinationType: body.destinationType as DestinationType,
          destinationRef:
            typeof body.destinationRef === 'string' ? body.destinationRef : '',
        },
        actor
      );
      sendJson(res, 201, saved);
      return true;
    }

    const portMatch = path.match(/^\/api\/claims\/([^/]+)\/execute-portability$/);
    if (method === 'POST' && portMatch) {
      const claimId = decodeURIComponent(portMatch[1]!);
      const body = await readJsonBody(req);
      const receipt = await executeSimulatedPortability(
        pool,
        {
          claimId,
          idempotencyKey:
            typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '',
        },
        actor
      );
      sendJson(res, 200, receipt);
      return true;
    }

    const resgMatch = path.match(/^\/api\/claims\/([^/]+)\/execute-redemption$/);
    if (method === 'POST' && resgMatch) {
      const claimId = decodeURIComponent(resgMatch[1]!);
      const body = await readJsonBody(req);
      const receipt = await executeSimulatedRedemption(
        pool,
        {
          claimId,
          idempotencyKey:
            typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '',
        },
        actor
      );
      sendJson(res, 200, receipt);
      return true;
    }

    sendJson(res, 404, { error: 'NOT_FOUND', message: 'Rota de reivindicação não encontrada.' });
    return true;
  } catch (error) {
    if (error instanceof TransitionError || error instanceof DemoSessionNotFoundError || error instanceof DemoModeDisabledError) {
      sendJson(res, error.httpStatus, {
        error: error.code,
        message: error.message,
      });
      return true;
    }
    sendJson(res, 500, {
      error: 'INTERNAL_ERROR',
      message: 'Erro interno ao processar consulta neutra.',
    });
    return true;
  }
}
