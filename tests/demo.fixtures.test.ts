import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import {
  DEMO_FIXTURES,
  DemoFixtureIntegrityError,
  validateDemoFixtures,
} from '../src/demo/demoFixtures.js';
import { DemoModeDisabledError } from '../src/demo/demoSessionService.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Fixtures Sintéticas de Demonstração (Famílias Oliveira e Nascimento)', { skip: !testConnStr }, () => {
  let pool: Pool;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
  });

  after(async () => {
    await pool?.end();
  });

  it('valida integridade, soma = 100%, unicidade de IDs e ausência de dados reais', () => {
    assert.doesNotThrow(() => validateDemoFixtures(DEMO_FIXTURES));

    // Rejeita soma diferente de 100%
    const badSum = structuredClone(DEMO_FIXTURES);
    badSum.registryVersions[0]!.allocations[0]!.percentage = 60;
    assert.throws(() => validateDemoFixtures(badSum), DemoFixtureIntegrityError);

    // Rejeita dado não sintético (CPF / email real)
    const badPii = structuredClone(DEMO_FIXTURES);
    badPii.beneficiaries[0]!.syntheticContactChannel = 'bruno@empresa.com.br';
    assert.throws(() => validateDemoFixtures(badPii), DemoFixtureIntegrityError);
  });

  it('bloqueia carga de dados fictícios quando APP_MODE=real_production', async () => {
    const prev = process.env.APP_MODE;
    process.env.APP_MODE = 'real_production';
    try {
      await assert.rejects(() => seedDemoData(pool), DemoModeDisabledError);
    } finally {
      if (prev === undefined) {
        delete process.env.APP_MODE;
      } else {
        process.env.APP_MODE = prev;
      }
    }
  });

  it('carrega as duas famílias de forma idempotente com todos os estados exigidos', async () => {
    const first = await seedDemoData(pool);
    const second = await seedDemoData(pool);

    assert.equal(first.seededTag, 'DEMO_SYNTHETIC');
    assert.equal(second.casesCount, 2);
    assert.equal(second.claimsCount, 5);

    // Confirma presença dos 6 estados de demonstração exigidos
    const claimsRes = await pool.query<{
      id: string;
      state: string;
      is_minor_at_open: boolean;
    }>('SELECT id, state, is_minor_at_open FROM beneficiary_claims');
    const byId = new Map(claimsRes.rows.map((r) => [r.id, r]));

    assert.equal(byId.get('claim-oliv-bruno')?.state, 'EXECUTED_PORTABILITY');
    assert.equal(byId.get('claim-oliv-rafael')?.state, 'EXECUTED_REDEMPTION');
    assert.equal(byId.get('claim-oliv-julia')?.state, 'GUARDIAN_REVIEW_PENDING');
    assert.equal(byId.get('claim-oliv-julia')?.is_minor_at_open, true);
    assert.equal(byId.get('claim-nasc-pedro')?.state, 'BLOCKED');

    const casesRes = await pool.query<{ id: string; state: string }>(
      'SELECT id, state FROM succession_cases'
    );
    const caseMap = new Map(casesRes.rows.map((r) => [r.id, r.state]));
    assert.equal(caseMap.get('case-oliv-001'), 'APPROVED');
    assert.equal(caseMap.get('case-nasc-002'), 'CONTESTED');

    // Confirma cálculo exato do resgate de Rafael (20.000 - 2% = 19.600)
    const execRes = await pool.query<{
      id: string;
      gross_credits: string;
      penalty_credits: string;
      net_credits: string;
    }>('SELECT id, gross_credits, penalty_credits, net_credits FROM payout_executions');
    const rafExec = execRes.rows.find((r) => r.id === 'exec-oliv-rafael');
    assert.equal(rafExec?.gross_credits, '20000.00');
    assert.equal(rafExec?.penalty_credits, '400.00');
    assert.equal(rafExec?.net_credits, '19600.00');
  });
});

