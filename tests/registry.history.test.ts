import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { enterDemoSession } from '../src/demo/demoSessionService.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  createPreEventStructure,
  saveValidDistribution,
} from '../src/registry/beneficiaryRegistryService.js';
import {
  getRegistryHistory,
  revokeActiveRegistryVersion,
} from '../src/registry/registryHistoryService.js';
import { RegistryLockedError } from '../src/registry/registryValidator.js';
import { ConcurrencyConflictError } from '../src/stateMachine/errors.js';
import { handleDemoRequest } from '../src/server/demoRouter.js';
import { handleRegistryRequest } from '../src/server/registryRouter.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

function mkAlloc(tag: string, percentage: number) {
  return {
    syntheticName: `Pessoa Hist ${tag} [DEMO]`,
    syntheticDocRef: `SYNTHETIC-HIST-${tag}`,
    residenceJurisdictionCode: 'LUMINA_A' as const,
    fictitiousAge: 32,
    syntheticContactChannel: `canal-demo://hist/${tag}`,
    percentage,
    unawareOfInvestment: false,
    instructionNote: `Versão ${tag}`,
  };
}

describe('Histórico de Versões e Revogação do Registro (Prompt 12)', { skip: !testConnStr }, () => {
  let pool: Pool;
  let server: Server;
  let baseUrl: string;
  let structureId: string;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
    await seedDemoData(pool);

    const created = await createPreEventStructure(
      pool,
      {
        holderId: 'hold-oliv-01',
        jurisdictionCode: 'LUMINA_A',
        totalCredits: 60000,
        investmentMonths: 4,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
    structureId = created.structureId;

    server = createServer(async (req, res) => {
      if (await handleDemoRequest(pool, req, res)) return;
      if (await handleRegistryRequest(pool, req, res)) return;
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

  it('gera nova versão preservando a anterior e consulta histórico completo', async () => {
    await saveValidDistribution(
      pool,
      {
        structureId,
        instructionsNote: 'Versão 1 inicial',
        allocations: [mkAlloc('A', 60), mkAlloc('B', 40)],
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );

    await saveValidDistribution(
      pool,
      {
        structureId,
        instructionsNote: 'Versão 2 atualizada',
        allocations: [mkAlloc('A', 50), mkAlloc('B', 30), mkAlloc('C', 20)],
        expectedVersionNumber: 1,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );

    const history = await getRegistryHistory(pool, structureId, {
      actorId: 'aud-demo-01',
      role: 'AUDITOR',
    });

    assert.equal(history.versions.length, 2);
    assert.equal(history.versions[0]?.versionNumber, 2);
    assert.equal(history.versions[0]?.status, 'ACTIVE');
    assert.equal(history.versions[0]?.allocations.length, 3);
    assert.equal(history.versions[1]?.versionNumber, 1);
    assert.equal(history.versions[1]?.status, 'SUPERSEDED');
    assert.equal(history.versions[1]?.allocations.length, 2);
  });

  it('revoga versão ativa registrando ator, instante e motivo sintético sem apagar histórico', async () => {
    const history = await revokeActiveRegistryVersion(
      pool,
      {
        structureId,
        reason: 'Titular revogou instrução antes de evento sucessório',
        expectedVersionNumber: 2,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );

    const v2 = history.versions.find((v) => v.versionNumber === 2);
    assert.equal(v2?.status, 'REVOKED');
    assert.equal(
      v2?.revocationReason,
      'Titular revogou instrução antes de evento sucessório'
    );
    assert.ok(v2?.revokedAt);

    // Permite criar nova versão 3 após revogação para eventos futuros
    await saveValidDistribution(
      pool,
      {
        structureId,
        instructionsNote: 'Versão 3 pós-revogação',
        allocations: [mkAlloc('A', 70), mkAlloc('C', 30)],
        expectedVersionNumber: 0,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
  });

  it('bloqueia tentativa de apagar versão tanto no banco quanto pela API HTTP', async () => {
    const history = await getRegistryHistory(pool, structureId, {
      actorId: 'aud-demo-01',
      role: 'AUDITOR',
    });
    const versionId = history.versions[0]!.id;

    await assert.rejects(
      () => pool.query('DELETE FROM registry_versions WHERE id = $1', [versionId]),
      /cannot be deleted/i
    );

    const session = await enterDemoSession(pool, {
      scenarioId: 'familia-oliveira',
    });
    const delRes = await fetch(
      `${baseUrl}/api/registry/structures/${structureId}/versions/${versionId}`,
      {
        method: 'DELETE',
        headers: { 'x-demo-session-id': session.sessionId },
      }
    );
    assert.equal(delRes.status, 403);
  });

  it('bloqueia alteração e revogação após abertura de caso e registra tentativa na auditoria', async () => {
    await assert.rejects(
      () =>
        saveValidDistribution(
          pool,
          {
            structureId: 'str-oliv-001',
            instructionsNote: 'Tentativa após abertura de caso',
            allocations: [mkAlloc('Z', 100)],
          },
          { actorId: 'hold-oliv-01', role: 'HOLDER' }
        ),
      RegistryLockedError
    );

    await assert.rejects(
      () =>
        revokeActiveRegistryVersion(
          pool,
          {
            structureId: 'str-oliv-001',
            reason: 'Tentativa de revogar caso congelado',
          },
          { actorId: 'hold-oliv-01', role: 'HOLDER' }
        ),
      RegistryLockedError
    );

    const auditBlocked = await pool.query<{ action: string; outcome: string }>(
      `SELECT action, outcome FROM audit_events
       WHERE case_id = 'case-oliv-001'
         AND action IN ('REGISTRY_CHANGE_BLOCKED_BY_CASE', 'REGISTRY_REVOCATION_BLOCKED_BY_CASE')
       ORDER BY occurred_at ASC`
    );
    assert.equal(auditBlocked.rows.length, 2);
    assert.ok(auditBlocked.rows.every((r) => r.outcome === 'BLOCKED'));
  });

  it('serializa concorrência de duas alterações sobre a mesma versão ativa permitindo exatamente uma', async () => {
    // Versão ativa atual de structureId é a versão 3
    const attempt1 = saveValidDistribution(
      pool,
      {
        structureId,
        instructionsNote: 'Concorrente 1',
        allocations: [mkAlloc('A', 80), mkAlloc('C', 20)],
        expectedVersionNumber: 3,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );

    const attempt2 = saveValidDistribution(
      pool,
      {
        structureId,
        instructionsNote: 'Concorrente 2',
        allocations: [mkAlloc('A', 20), mkAlloc('C', 80)],
        expectedVersionNumber: 3,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );

    const results = await Promise.allSettled([attempt1, attempt2]);
    const okCount = results.filter((r) => r.status === 'fulfilled').length;
    const errResults = results.filter((r) => r.status === 'rejected');

    assert.equal(okCount, 1);
    assert.equal(errResults.length, 1);
    assert.ok(errResults[0]?.reason instanceof ConcurrencyConflictError);
  });
});

