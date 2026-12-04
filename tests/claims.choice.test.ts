import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import {
  previewPayoutOptions,
  registerBeneficiaryChoice,
} from '../src/claims/payoutChoiceService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  ConcurrencyConflictError,
  PreconditionFailedError,
} from '../src/stateMachine/errors.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Escolha entre Portabilidade e Resgate (Prompt 23)', { skip: !testConnStr }, () => {
  let pool: Pool;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
    await seedDemoData(pool);
  });

  after(async () => {
    await pool?.end();
  });

  it('bloqueia opção em contestação e menor sem guardião', async () => {
    const pedroPreview = await previewPayoutOptions(pool, 'claim-nasc-pedro', {actorId:'ben-nasc-pedro',role:'BENEFICIARY'});
    assert.equal(pedroPreview.eligible, false);
    assert.deepEqual(pedroPreview.allowedPortabilityDestinations, [
      'CUSTODIAL_LOCAL_SIMULATED',
    ]);

    const juliaPreview = await previewPayoutOptions(pool, 'claim-oliv-julia', {actorId:'ana-demo-01',role:'ANALYST'});
    assert.equal(juliaPreview.eligible, false);
    assert.deepEqual(juliaPreview.allowedPortabilityDestinations, [
      'CUSTODIAL_SUBACCOUNT_SIMULATED',
    ]);
  });

  it('registra escolha válida uma única vez, bloqueia destino proibido e bloqueia dupla submissão', async () => {
    // Coloca claim-nasc-pedro temporariamente em CHOICE_PENDING após resolver contestação para testar bloqueio de carteira pessoal em Brumália
    await pool.query(
      `UPDATE contestations SET status = 'RESOLVED_DISMISSED' WHERE id = 'cont-nasc-001'`
    );
    await pool.query(
      `UPDATE succession_cases SET state = 'APPROVED' WHERE id = 'case-nasc-002'`
    );
    await pool.query(
      `UPDATE beneficiary_claims SET state = 'CHOICE_PENDING' WHERE id = 'claim-nasc-pedro'`
    );

    // Carteira pessoal em Brumália é proibida
    await assert.rejects(
      () =>
        registerBeneficiaryChoice(
          pool,
          {
            claimId: 'claim-nasc-pedro',
            optionType: 'PORTABILITY',
            destinationType: 'PERSONAL_WALLET_SIMULATED',
            destinationRef: 'wallet-proibida',
          },
          { actorId: 'ben-nasc-pedro', role: 'BENEFICIARY' }
        ),
      PreconditionFailedError
    );

    // Escolha válida em Brumália: conta custodial local simulada
    const saved = await registerBeneficiaryChoice(
      pool,
      {
        claimId: 'claim-nasc-pedro',
        optionType: 'PORTABILITY',
        destinationType: 'CUSTODIAL_LOCAL_SIMULATED',
        destinationRef: 'custodial-brumalia-pedro',
      },
      { actorId: 'ben-nasc-pedro', role: 'BENEFICIARY' }
    );
    assert.equal(saved.claimState, 'READY_TO_EXECUTE');
    assert.equal(saved.estimatedNetCredits, '24000.00');

    // Dupla submissão / alteração após READY_TO_EXECUTE falha
    await assert.rejects(
      () =>
        registerBeneficiaryChoice(
          pool,
          {
            claimId: 'claim-nasc-pedro',
            optionType: 'REDEMPTION',
            destinationType: 'REDEMPTION_SIMULATED',
            destinationRef: 'resgate-2',
          },
          { actorId: 'ben-nasc-pedro', role: 'BENEFICIARY' }
        ),
      ConcurrencyConflictError
    );
  });
});

