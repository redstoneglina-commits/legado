import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { enterDemoSession, switchDemoActor } from '../src/demo/demoSessionService.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import { handleAuditRequest } from '../src/server/auditRouter.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Painel de Consulta da Trilha de Auditoria (Prompt 26)', { skip: !testConnStr }, () => {
  let pool: Pool;
  let server: Server;
  let baseUrl: string;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
    await seedDemoData(pool);

    server = createServer(async (req, res) => {
      if (await handleAuditRequest(pool, req, res)) return;
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server ? server.close(() => resolve()) : resolve());
    await pool?.end();
  });

  it('nega acesso sem permissão e permite consulta filtrada e paginada para AUDITOR sem dados sensíveis', async () => {
    const session = await enterDemoSession(pool, {
      scenarioId: 'familia-oliveira',
    });

    // Beneficiário não acessa painel completo de auditoria
    await switchDemoActor(pool, session.sessionId, 'ben-oliv-bruno');
    const deniedRes = await fetch(`${baseUrl}/api/audit/events`, {
      headers: { 'x-demo-session-id': session.sessionId },
    });
    assert.equal(deniedRes.status, 403);

    // Auditor acessa com filtro e paginação
    await switchDemoActor(pool, session.sessionId, 'aud-demo-01');
    const okRes = await fetch(
      `${baseUrl}/api/audit/events?caseId=case-oliv-001&page=1&pageSize=1`,
      { headers: { 'x-demo-session-id': session.sessionId } }
    );
    assert.equal(okRes.status, 200);
    const body = (await okRes.json()) as {
      page: number;
      pageSize: number;
      total: number;
      events: Array<Record<string, unknown>>;
    };
    assert.equal(body.page, 1);
    assert.equal(body.pageSize, 1);
    assert.ok(body.total >= 1);
    assert.equal(body.events.length, 1);

    const serialized = JSON.stringify(body.events);
    assert.equal(serialized.includes('password'), false);
    assert.equal(serialized.includes('cpf'), false);
    assert.equal(serialized.includes('rawDocument'), false);
  });
});

