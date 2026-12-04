import { createServer } from 'node:http';
import { createDbPool } from '../db/client.js';
import { handleApiRequest } from './apiRouter.js';

const port = Number(process.env.API_PORT ?? 3001);
const pool = createDbPool();

const server = createServer((req, res) => {
  void handleApiRequest(pool, req, res);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`API local de demonstração ouvindo em http://127.0.0.1:${port}`);
});

process.on('SIGINT', async () => {
  server.close();
  await pool.end();
  process.exit(0);
});
