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
import {
  createPreEventStructure,
  saveValidDistribution,
} from '../src/registry/beneficiaryRegistryService.js';
import {
  RegistryLockedError,
  RegistryPermissionError,
  RegistryValidationError,
  validateDistributionInput,
} from '../src/registry/registryValidator.js';
import { handleApiRequest } from '../src/server/apiRouter.js';
import { withDemoSessionScope } from '../src/demo/demoIsolation.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

function sampleBeneficiary(
  suffix: string,
  percentage: number,
  docSuffix = suffix
) {
  return {
    syntheticName: `Pessoa Sintética ${suffix} [DEMO]`,
    syntheticDocRef: `SYNTHETIC-DOC-REG-${docSuffix}`,
    residenceJurisdictionCode: 'LUMINA_A' as const,
    fictitiousAge: 30,
    syntheticContactChannel: `canal-demo://reg/${suffix}`,
    percentage,
    unawareOfInvestment: false,
    instructionNote: 'Instrução sintética',
  };
}

describe('Cadastro e Edição de Beneficiários (Prompt 11)', { skip: !testConnStr }, () => {
  let pool: Pool;
  let server: Server;
  let baseUrl: string;
  let preEventStructureId: string;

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
        totalCredits: 50000,
        investmentMonths: 6,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
    preEventStructureId = created.structureId;

    server = createServer((req, res) => { void handleApiRequest(pool, req, res); });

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

  it('rejeita soma 99%, soma 101%, duplicidade, percentual negativo e lista vazia no domínio', () => {
    assert.throws(
      () =>
        validateDistributionInput({
          structureId: preEventStructureId,
          instructionsNote: '',
          allocations: [
            sampleBeneficiary('A', 60),
            sampleBeneficiary('B', 39),
          ],
        }),
      (err: unknown) =>
        err instanceof RegistryValidationError && /faltam 1\.00%/i.test(err.message)
    );

    assert.throws(
      () =>
        validateDistributionInput({
          structureId: preEventStructureId,
          instructionsNote: '',
          allocations: [
            sampleBeneficiary('A', 60),
            sampleBeneficiary('B', 41),
          ],
        }),
      (err: unknown) =>
        err instanceof RegistryValidationError && /excedeu 1\.00%/i.test(err.message)
    );

    assert.throws(
      () =>
        validateDistributionInput({
          structureId: preEventStructureId,
          instructionsNote: '',
          allocations: [
            sampleBeneficiary('A', 50, 'DUP'),
            sampleBeneficiary('B', 50, 'DUP'),
          ],
        }),
      RegistryValidationError
    );

    assert.throws(
      () =>
        validateDistributionInput({
          structureId: preEventStructureId,
          instructionsNote: '',
          allocations: [
            sampleBeneficiary('A', -10),
            sampleBeneficiary('B', 110),
          ],
        }),
      RegistryValidationError
    );

    assert.throws(
      () =>
        validateDistributionInput({
          structureId: preEventStructureId,
          instructionsNote: '',
          allocations: [],
        }),
      RegistryValidationError
    );
  });

  it('persiste distribuição com soma exata de 100% e impede gravação de distribuição inválida', async () => {
    const valid = await saveValidDistribution(
      pool,
      {
        structureId: preEventStructureId,
        instructionsNote: 'Distribuição válida v1',
        allocations: [
          sampleBeneficiary('A1', 33.33),
          sampleBeneficiary('B1', 33.33),
          sampleBeneficiary('C1', 33.34),
        ],
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );

    assert.equal(valid.activeVersion?.versionNumber, 1);
    assert.equal(valid.activeVersion?.status, 'ACTIVE');
    assert.equal(valid.allocations.length, 3);

    // Tentativa com soma 99% não pode criar versão 2
    await assert.rejects(
      () =>
        saveValidDistribution(
          pool,
          {
            structureId: preEventStructureId,
            instructionsNote: 'Inválida 99%',
            allocations: [
              sampleBeneficiary('A1', 50),
              sampleBeneficiary('B1', 49),
            ],
          },
          { actorId: 'hold-oliv-01', role: 'HOLDER' }
        ),
      RegistryValidationError
    );

    const verCount = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM registry_versions WHERE structure_id = $1',
      [preEventStructureId]
    );
    assert.equal(verCount.rows[0]?.count, '1');
  });

  it('bloqueia edição em estrutura com caso aberto e por ator sem permissão', async () => {
    await assert.rejects(
      () =>
        saveValidDistribution(
          pool,
          {
            structureId: 'str-oliv-001',
            instructionsNote: 'Tentativa em caso congelado',
            allocations: [sampleBeneficiary('X1', 100)],
          },
          { actorId: 'hold-oliv-01', role: 'HOLDER' }
        ),
      RegistryLockedError
    );

    await assert.rejects(
      () =>
        saveValidDistribution(
          pool,
          {
            structureId: preEventStructureId,
            instructionsNote: 'Tentativa de auditor',
            allocations: [sampleBeneficiary('X2', 100)],
          },
          { actorId: 'aud-demo-01', role: 'AUDITOR' }
        ),
      RegistryPermissionError
    );
  });

  it('bloqueia tentativa de contornar validação pela API HTTP e oculta saldo para beneficiário', async () => {
    const session = await enterDemoSession(pool, {
      scenarioId: 'familia-oliveira',
    });

    const isolated = await withDemoSessionScope(pool, session.sessionId, scoped => createPreEventStructure(scoped, { holderId: 'hold-oliv-01', jurisdictionCode: 'LUMINA_A', totalCredits: 50000, investmentMonths: 6 }, { actorId: 'hold-oliv-01', role: 'HOLDER' }));

    // Tenta enviar 99% direto na API HTTP como Titular
    const badRes = await fetch(
      `${baseUrl}/api/registry/structures/${isolated.structureId}/distribution`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-demo-session-id': session.sessionId,
        },
        body: JSON.stringify({
          instructionsNote: 'Bypass HTTP',
          allocations: [
            sampleBeneficiary('HTTP1', 50),
            sampleBeneficiary('HTTP2', 49),
          ],
        }),
      }
    );
    assert.equal(badRes.status, 422);

    // Troca para Beneficiário e verifica que API bloqueia edição (403) e omite saldo (null)
    await switchDemoActor(pool, session.sessionId, 'ben-oliv-bruno');

    const forbiddenRes = await fetch(
      `${baseUrl}/api/registry/structures/${isolated.structureId}/distribution`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-demo-session-id': session.sessionId,
        },
        body: JSON.stringify({
          instructionsNote: 'Tentativa beneficiário',
          allocations: [sampleBeneficiary('HTTP3', 100)],
        }),
      }
    );
    assert.equal(forbiddenRes.status, 403);

    const other = await fetch(`${baseUrl}/api/registry/structures/${isolated.structureId}`, { headers: { 'x-demo-session-id': session.sessionId } });
    assert.ok([403, 404].includes(other.status), 'Um beneficiário não pode ler uma estrutura sem vínculo');

    const readRes = await fetch(
      `${baseUrl}/api/registry/structures/str-oliv-001`,
      {
        method: 'GET',
        headers: {
          'x-demo-session-id': session.sessionId,
        },
      }
    );
    assert.equal(readRes.status, 200);
    const readBody = (await readRes.json()) as {
      privacyRedacted: boolean;
      structure: { totalCredits: string | null };
      allocations: unknown[];
    };
    assert.equal(readBody.privacyRedacted, true);
    assert.equal(readBody.structure.totalCredits, null);
    assert.equal(readBody.allocations.length, 0);
  });
});

