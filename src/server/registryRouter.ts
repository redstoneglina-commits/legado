import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import {
  DemoModeDisabledError,
  DemoSessionNotFoundError,
  getDemoSession,
} from '../demo/demoSessionService.js';
import {
  createPreEventStructure,
  getRegistryDetails,
  listStructures,
  saveValidDistribution,
} from '../registry/beneficiaryRegistryService.js';
import {
  getRegistryHistory,
  revokeActiveRegistryVersion,
} from '../registry/registryHistoryService.js';
import {
  RegistryLockedError,
  RegistryNotFoundError,
  RegistryPermissionError,
  RegistryValidationError,
  type BeneficiaryAllocationInput,
  type JurisdictionCode,
} from '../registry/registryValidator.js';
import { TransitionError } from '../stateMachine/errors.js';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody(
  req: IncomingMessage
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    if (chunks.reduce((sum, b) => sum + b.length, 0) > 65_536) {
      throw new RegistryValidationError('Corpo da requisição excede o limite.');
    }
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) {
    return {};
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new RegistryValidationError('JSON inválido.');
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof RegistryValidationError) {
      throw error;
    }
    throw new RegistryValidationError('JSON malformado.');
  }
}

async function resolveSessionActor(pool: Pool, req: IncomingMessage) {
  const raw = req.headers['x-demo-session-id'];
  const sessionId = typeof raw === 'string' ? raw.trim() : '';
  if (!sessionId) {
    throw new RegistryPermissionError(
      'Sessão de demonstração obrigatória (x-demo-session-id).'
    );
  }
  const session = await getDemoSession(pool, sessionId);
  return {
    actorId: session.activeActor.actorId,
    role: session.activeActor.role,
    session,
  };
}

function handleError(res: ServerResponse, error: unknown): void {
  if (
    error instanceof RegistryValidationError ||
    error instanceof RegistryPermissionError ||
    error instanceof RegistryLockedError ||
    error instanceof RegistryNotFoundError ||
    error instanceof DemoModeDisabledError ||
    error instanceof DemoSessionNotFoundError ||
    error instanceof TransitionError
  ) {
    sendJson(res, error.httpStatus, {
      error: error.code,
      message: error.message,
      details: 'details' in error ? error.details : undefined,
    });
    return;
  }

  sendJson(res, 500, {
    error: 'INTERNAL_ERROR',
    message: 'Erro interno ao processar registro de beneficiários.',
  });
}

export async function handleRegistryRequest(
  pool: Pool,
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  const method = (req.method ?? 'GET').toUpperCase();

  if (!path.startsWith('/api/registry')) {
    return false;
  }

  try {
    const actor = await resolveSessionActor(pool, req);

    if (method === 'GET' && path === '/api/registry/structures') {
      const structures = await listStructures(pool, {
        actorId: actor.actorId,
        role: actor.role,
      });
      sendJson(res, 200, { structures });
      return true;
    }

    if (method === 'POST' && path === '/api/registry/structures') {
      const body = await readJsonBody(req);
      const holderId =
        typeof body.holderId === 'string'
          ? body.holderId
          : actor.session.scenario.actors.find(a=>a.role==='HOLDER')?.actorId ?? ''; 
      const jurisdictionCode = (
        typeof body.jurisdictionCode === 'string'
          ? body.jurisdictionCode
          : actor.session.scenario.jurisdictionCode
      ) as JurisdictionCode;
      const totalCredits =
        typeof body.totalCredits === 'number' ? body.totalCredits : 50000;
      const investmentMonths =
        typeof body.investmentMonths === 'number' ? body.investmentMonths : 6;

      const created = await createPreEventStructure(
        pool,
        { holderId, jurisdictionCode, totalCredits, investmentMonths },
        { actorId: actor.actorId, role: actor.role }
      );
      sendJson(res, 201, created);
      return true;
    }

    const detailMatch = path.match(/^\/api\/registry\/structures\/([^/]+)$/);
    if (method === 'GET' && detailMatch) {
      const structureId = decodeURIComponent(detailMatch[1]!);
      const details = await getRegistryDetails(pool, structureId, {
        actorId: actor.actorId,
        role: actor.role,
      });
      sendJson(res, 200, details);
      return true;
    }

    const distMatch = path.match(
      /^\/api\/registry\/structures\/([^/]+)\/distribution$/
    );
    if (method === 'PUT' && distMatch) {
      const structureId = decodeURIComponent(distMatch[1]!);
      const body = await readJsonBody(req);
      const instructionsNote =
        typeof body.instructionsNote === 'string' ? body.instructionsNote : '';
      const allocations = Array.isArray(body.allocations)
        ? (body.allocations as BeneficiaryAllocationInput[])
        : [];
      if(body.trustedPersonIds!==undefined&&(!Array.isArray(body.trustedPersonIds)||body.trustedPersonIds.length!==3||!body.trustedPersonIds.every(id=>typeof id==='string')))throw new RegistryValidationError('Selecione três pessoas de confiança distintas.');
      const trustedPersonIds =
        Array.isArray(body.trustedPersonIds) &&
        body.trustedPersonIds.length === 3 &&
        body.trustedPersonIds.every((id) => typeof id === 'string')
          ? (body.trustedPersonIds as [string, string, string])
          : undefined;

      const expectedVersionNumber =
        typeof body.expectedVersionNumber === 'number'
          ? body.expectedVersionNumber
          : undefined;

      const updated = await saveValidDistribution(
        pool,
        {
          structureId,
          instructionsNote,
          allocations,
          trustedPersonIds,
          expectedVersionNumber,
        },
        { actorId: actor.actorId, role: actor.role }
      );
      sendJson(res, 200, updated);
      return true;
    }

    const historyMatch = path.match(
      /^\/api\/registry\/structures\/([^/]+)\/history$/
    );
    if (method === 'GET' && historyMatch) {
      const structureId = decodeURIComponent(historyMatch[1]!);
      const history = await getRegistryHistory(pool, structureId, {
        actorId: actor.actorId,
        role: actor.role,
      });
      sendJson(res, 200, history);
      return true;
    }

    const revokeMatch = path.match(
      /^\/api\/registry\/structures\/([^/]+)\/revoke$/
    );
    if (method === 'POST' && revokeMatch) {
      const structureId = decodeURIComponent(revokeMatch[1]!);
      const body = await readJsonBody(req);
      const reason = typeof body.reason === 'string' ? body.reason : '';
      const expectedVersionNumber =
        typeof body.expectedVersionNumber === 'number'
          ? body.expectedVersionNumber
          : undefined;

      const history = await revokeActiveRegistryVersion(
        pool,
        { structureId, reason, expectedVersionNumber },
        { actorId: actor.actorId, role: actor.role }
      );
      sendJson(res, 200, history);
      return true;
    }

    const deleteVerMatch = path.match(
      /^\/api\/registry\/structures\/([^/]+)\/versions\/([^/]+)$/
    );
    if (method === 'DELETE' && deleteVerMatch) {
      sendJson(res, 403, {
        error: 'HISTORICAL_VERSION_DELETE_FORBIDDEN',
        message:
          'Versões históricas do registro não podem ser apagadas. Utilize nova versão ou revogação.',
      });
      return true;
    }

    sendJson(res, 404, {
      error: 'NOT_FOUND',
      message: 'Rota de registro não encontrada.',
    });
    return true;
  } catch (error) {
    handleError(res, error);
    return true;
  }
}

