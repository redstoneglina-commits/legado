import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { createDbPool } from '../src/db/client.js';
import { handleApiRequest } from '../src/server/apiRouter.js';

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
  await handleApiRequest(getPool(), req, res);
}
