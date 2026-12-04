import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { DEMO_SCENARIOS } from '../demo/demoCatalog.js';
import {
  assertDemoModeAllowed,
  advanceDemoClock,
  DemoModeDisabledError,
  DemoSessionNotFoundError,
  DemoValidationError,
  enterDemoSession,
  restoreDemoSession,
  resetDemoSession,
  switchDemoActor,
  switchDemoScenario,
} from '../demo/demoSessionService.js';

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

async function readJsonBody(
  req: IncomingMessage
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    if (chunks.reduce((sum, b) => sum + b.length, 0) > 16_384) {
      throw new DemoValidationError('Corpo da requisição excede o limite.');
    }
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) {
    return {};
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new DemoValidationError('JSON inválido.');
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof DemoValidationError) {
      throw error;
    }
    throw new DemoValidationError('JSON malformado.');
  }
}

function getSessionHeader(req: IncomingMessage): string {
  const raw = req.headers['x-demo-session-id'];
  return typeof raw === 'string' ? raw : '';
}

function handleDemoError(res: ServerResponse, error: unknown): void {
  if (
    error instanceof DemoModeDisabledError ||
    error instanceof DemoValidationError ||
    error instanceof DemoSessionNotFoundError
  ) {
    sendJson(res, error.httpStatus, {
      error: error.code,
      message: error.message,
    });
    return;
  }

  sendJson(res, 500, {
    error: 'INTERNAL_ERROR',
    message: 'Erro interno no serviço de demonstração.',
  });
}

export async function handleDemoRequest(
  pool: Pool,
  req: IncomingMessage,
  res: ServerResponse,
  accessCredential?: string
): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  const method = (req.method ?? 'GET').toUpperCase();

  if (!path.startsWith('/api/demo')) {
    return false;
  }

  try {
    assertDemoModeAllowed();

    if (method === 'GET' && path === '/api/demo/catalog') {
      sendJson(res, 200, {
        isSimulation: true,
        disclaimer:
          'Ambiente de demonstração com dados 100% sintéticos. Nenhum dado real é solicitado ou armazenado.',
        scenarios: DEMO_SCENARIOS,
      });
      return true;
    }

    if (method === 'POST' && path === '/api/demo/enter') {
      const body = await readJsonBody(req);
      const scenarioId =
        typeof body.scenarioId === 'string' ? body.scenarioId : undefined;
      // Somente scenarioId é aceito; nenhum dado pessoal do avaliador é armazenado
      const session = await enterDemoSession(pool, { scenarioId });
      sendJson(res, 200, session.isCustom && accessCredential ? {...session,sessionId:accessCredential} : session);
      return true;
    }

    if (method === 'GET' && path === '/api/demo/session') {
      const sessionId = getSessionHeader(req);
      const session = await restoreDemoSession(pool, sessionId);
      sendJson(res, 200, session.isCustom && accessCredential ? {...session,sessionId:accessCredential} : session);
      return true;
    }

    if (method === 'POST' && path === '/api/demo/switch-actor') {
      const sessionId = getSessionHeader(req);
      const body = await readJsonBody(req);
      const actorId = typeof body.actorId === 'string' ? body.actorId : '';
      const session = await switchDemoActor(pool, sessionId, actorId);
      sendJson(res, 200, session.isCustom && accessCredential ? {...session,sessionId:accessCredential} : session);
      return true;
    }

    if (method === 'POST' && path === '/api/demo/switch-scenario') {
      const sessionId = getSessionHeader(req);
      const body = await readJsonBody(req);
      const scenarioId =
        typeof body.scenarioId === 'string' ? body.scenarioId : '';
      const session = await switchDemoScenario(pool, sessionId, scenarioId);
      sendJson(res, 200, session.isCustom && accessCredential ? {...session,sessionId:accessCredential} : session);
      return true;
    }

    if (method === 'POST' && path === '/api/demo/reset') {
      const sessionId = getSessionHeader(req);
      const body = await readJsonBody(req);
      const scenarioId =
        typeof body.scenarioId === 'string' ? body.scenarioId : undefined;
      const point = body.startingPoint ?? 'case-study';
      if (point !== 'registration' && point !== 'case-study') throw new DemoValidationError('Ponto inicial inválido.');
      const session = await resetDemoSession(pool, sessionId, scenarioId, point);
      sendJson(res, 200, session.isCustom && accessCredential ? {...session,sessionId:accessCredential} : session);
      return true;
    }

    if (method === 'POST' && path === '/api/demo/advance-clock') {
      const body = await readJsonBody(req);
      const session = await advanceDemoClock(pool, getSessionHeader(req), Number(body.hours));
      sendJson(res, 200, session.isCustom && accessCredential ? {...session,sessionId:accessCredential} : session);
      return true;
    }

    sendJson(res, 404, {
      error: 'NOT_FOUND',
      message: 'Rota de demonstração não encontrada.',
    });
    return true;
  } catch (error) {
    handleDemoError(res, error);
    return true;
  }
}

