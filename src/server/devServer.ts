import { createServer } from 'node:http';
import { createDbPool } from '../db/client.js';
import { handleDemoRequest } from './demoRouter.js';
import { handleRegistryRequest } from './registryRouter.js';
import { handleCasesRequest } from './casesRouter.js';
import { handleClaimsRequest } from './claimsRouter.js';
import { handleAuditRequest } from './auditRouter.js';

const port = Number(process.env.API_PORT ?? 3001);
const pool = createDbPool();

const server = createServer(async (req, res) => {
  if (await handleDemoRequest(pool, req, res)) {
    return;
  }
  if (await handleRegistryRequest(pool, req, res)) {
    return;
  }
  if (await handleCasesRequest(pool, req, res)) {
    return;
  }
  if (await handleClaimsRequest(pool, req, res)) {
    return;
  }
  if (await handleAuditRequest(pool, req, res)) {
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(
    JSON.stringify({
      error: 'NOT_FOUND',
      message: 'Endpoint não encontrado.',
    })
  );
});

server.listen(port, '127.0.0.1', () => {
  console.log(`API local de demonstração ouvindo em http://127.0.0.1:${port}`);
});

process.on('SIGINT', async () => {
  server.close();
  await pool.end();
  process.exit(0);
});
