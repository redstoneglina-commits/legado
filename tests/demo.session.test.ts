import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import {
  DemoModeDisabledError,
  DemoValidationError,
  enterDemoSession,
  getDemoSession,
  resetDemoSession,
  switchDemoActor,
  switchDemoScenario,
} from '../src/demo/demoSessionService.js';
import { handleDemoRequest } from '../src/server/demoRouter.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Modo de Demonstração Isolado e Sem Login Obrigatório', { skip: !testConnStr }, () => {
  let pool: Pool;
  let server: Server;
  let baseUrl: string;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);

    server = createServer(async (req, res) => {
      const handled = await handleDemoRequest(pool, req, res);
      if (!handled) {
        res.writeHead(404);
        res.end();
      }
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

  it('permite entrar sem login, isola duas sessões simultâneas e suporta reinício controlado', async () => {
    const sessionA = await enterDemoSession(pool, {
      scenarioId: 'familia-oliveira',
    });
    const sessionB = await enterDemoSession(pool, {
      scenarioId: 'familia-nascimento',
    });

    assert.notEqual(sessionA.sessionId, sessionB.sessionId);
    assert.equal(sessionA.isSimulation, true);
    assert.equal(sessionA.scenario.id, 'familia-oliveira');
    assert.equal(sessionA.activeActor.actorId, 'hold-oliv-01');
    assert.equal(sessionB.scenario.id, 'familia-nascimento');
    assert.equal(sessionB.activeActor.actorId, 'ben-nasc-pedro');

    // Altera ator e reinicia sessão A; sessão B deve permanecer intocada
    const switchedA = await switchDemoActor(
      pool,
      sessionA.sessionId,
      'ben-oliv-rafael'
    );
    assert.equal(switchedA.activeActor.actorId, 'ben-oliv-rafael');

    const resetA = await resetDemoSession(pool, sessionA.sessionId);
    assert.equal(resetA.activeActor.actorId, 'hold-oliv-01');
    assert.equal(resetA.resetCount, 1);

    const checkB = await getDemoSession(pool, sessionB.sessionId);
    assert.equal(checkB.scenario.id, 'familia-nascimento');
    assert.equal(checkB.activeActor.actorId, 'ben-nasc-pedro');
    assert.equal(checkB.resetCount, 0);

    // Troca cenário dentro da sessão A sem afetar sessão B
    const switchedScenarioA = await switchDemoScenario(
      pool,
      sessionA.sessionId,
      'familia-nascimento'
    );
    assert.equal(switchedScenarioA.scenario.id, 'familia-nascimento');
  });

  it('rejeita ator fora do cenário e bloqueia modo demo quando APP_MODE=real_production', async () => {
    const session = await enterDemoSession(pool, {
      scenarioId: 'familia-oliveira',
    });

    await assert.rejects(
      () => switchDemoActor(pool, session.sessionId, 'ben-nasc-pedro'),
      DemoValidationError
    );

    const prevAppMode = process.env.APP_MODE;
    process.env.APP_MODE = 'real_production';
    try {
      await assert.rejects(
        () => enterDemoSession(pool, { scenarioId: 'familia-oliveira' }),
        DemoModeDisabledError
      );
    } finally {
      if (prevAppMode === undefined) {
        delete process.env.APP_MODE;
      } else {
        process.env.APP_MODE = prevAppMode;
      }
    }
  });

  it('atende fluxo HTTP completo sem exigir conta e ignora campos extras do avaliador', async () => {
    const catalogRes = await fetch(`${baseUrl}/api/demo/catalog`);
    assert.equal(catalogRes.status, 200);
    const catalog = (await catalogRes.json()) as {
      isSimulation: boolean;
      scenarios: Array<{ id: string }>;
    };
    assert.equal(catalog.isSimulation, true);
    assert.equal(catalog.scenarios.length, 2);

    const enterRes = await fetch(`${baseUrl}/api/demo/enter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scenarioId: 'familia-oliveira',
        evaluatorName: 'Dado que nunca deve ser persistido',
        cpf: '000.000.000-00',
      }),
    });
    assert.equal(enterRes.status, 200);
    const entered = (await enterRes.json()) as {
      sessionId: string;
      isSimulation: boolean;
      activeActor: { actorId: string };
    };
    assert.equal(entered.isSimulation, true);
    assert.equal(entered.activeActor.actorId, 'hold-oliv-01');

    const switchRes = await fetch(`${baseUrl}/api/demo/switch-actor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-demo-session-id': entered.sessionId,
      },
      body: JSON.stringify({ actorId: 'ana-demo-01' }),
    });
    assert.equal(switchRes.status, 200);
    const switched = (await switchRes.json()) as {
      activeActor: { actorId: string; role: string };
    };
    assert.equal(switched.activeActor.role, 'ANALYST');

    const resetRes = await fetch(`${baseUrl}/api/demo/reset`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-demo-session-id': entered.sessionId,
      },
      body: JSON.stringify({}),
    });
    assert.equal(resetRes.status, 200);
    const reset = (await resetRes.json()) as {
      resetCount: number;
      activeActor: { actorId: string };
    };
    assert.equal(reset.resetCount, 1);
    assert.equal(reset.activeActor.actorId, 'hold-oliv-01');
  });
});

