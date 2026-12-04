import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { createDbPool } from '../src/db/client.js';
import { handleAuditRequest } from '../src/server/auditRouter.js';
import { handleCasesRequest } from '../src/server/casesRouter.js';
import { handleClaimsRequest } from '../src/server/claimsRouter.js';
import { handleDemoRequest } from '../src/server/demoRouter.js';
import { handleRegistryRequest } from '../src/server/registryRouter.js';

let cachedPool: Pool | null = null;

function getPool(): Pool {
  if (!cachedPool) {
    cachedPool = createDbPool();
  }
  return cachedPool;
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const pool = getPool();

  if (await handleDemoRequest(pool, req, res)) return;
  if (await handleRegistryRequest(pool, req, res)) return;
  if (await handleCasesRequest(pool, req, res)) return;
  if (await handleClaimsRequest(pool, req, res)) return;
  if (await handleAuditRequest(pool, req, res)) return;

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(
    JSON.stringify({
      error: 'NOT_FOUND',
      message: 'Endpoint não encontrado.',
    })
  );
}

