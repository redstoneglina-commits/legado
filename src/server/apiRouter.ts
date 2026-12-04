import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { withDemoSessionScope } from '../demo/demoIsolation.js';
import { handleDemoRequest } from './demoRouter.js';
import { handleRegistryRequest } from './registryRouter.js';
import { handleCasesRequest } from './casesRouter.js';
import { handleClaimsRequest } from './claimsRouter.js';
import { handleAuditRequest } from './auditRouter.js';
import { sendJson } from './http.js';

/** Both local HTTP and Vercel use this exact isolation boundary. */
export async function handleApiRequest(pool: Pool, req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    if (await handleDemoRequest(pool, req, res)) return;
    const raw = req.headers['x-demo-session-id'];
    const sessionId = typeof raw === 'string' ? raw.trim() : '';
    if (!sessionId) {
      sendJson(res, 401, { error: 'SESSION_REQUIRED', message: 'Entre na demonstração para continuar.' });
      return;
    }
    await withDemoSessionScope(pool, sessionId, async scoped => {
      if (await handleRegistryRequest(scoped, req, res)) return;
      if (await handleCasesRequest(scoped, req, res)) return;
      if (await handleClaimsRequest(scoped, req, res)) return;
      if (await handleAuditRequest(scoped, req, res)) return;
      sendJson(res, 404, { error: 'NOT_FOUND', message: 'Endpoint não encontrado.' });
    });
  } catch (error) {
    if (res.writableEnded) return;
    const known = error as { httpStatus?: number; code?: string; message?: string };
    if (typeof known.httpStatus === 'number' && known.httpStatus >= 400 && known.httpStatus < 500) {
      sendJson(res, known.httpStatus, { error: known.code, message: known.message });
      return;
    }
    sendJson(res, 500, {
      error: 'INTERNAL_ERROR',
      message: 'Não foi possível concluir a solicitação. Confira a configuração e as migrations do servidor.',
    });
  }
}
