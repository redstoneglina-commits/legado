import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import {
  reviewGuardianRepresentation,
  submitGuardianRepresentation,
} from '../src/claims/guardianService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  InvalidTransitionError,
  PreconditionFailedError,
} from '../src/stateMachine/errors.js';
import { requestTransition } from '../src/stateMachine/transitionService.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Beneficiário Menor e Guardião (Prompt 22)', { skip: !testConnStr }, () => {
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

  it('bloqueia execução antes da revisão do guardião e exige analista para liberar subconta custodial', async () => {
    // Júlia (16 anos) está em GUARDIAN_REVIEW_PENDING -> tentativa de execução direta falha
    await assert.rejects(
      () =>
        requestTransition(pool, {
          domain: 'CLAIM',
          entityId: 'claim-oliv-julia',
          command: 'COMPLETE_PORTABILITY',
          actorId: 'exec-demo-01',
          actorRole: 'EXECUTOR',
          correlationId: 'corr-grd-block',
        }),
      InvalidTransitionError
    );

    // Adulto (Bruno) não aceita vinculação de guardião
    await assert.rejects(
      () =>
        submitGuardianRepresentation(
          pool,
          {
            claimId: 'claim-oliv-bruno',
            guardianId: 'grd-oliv-marta',
            syntheticDocCode: 'DOC-GRD-ADULT',
            syntheticText: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO',
          },
          { actorId: 'adv-demo-01', role: 'ADVISOR' }
        ),
      PreconditionFailedError
    );

    // Analista valida guardiã Marta para Júlia -> CHOICE_PENDING restrito a CUSTODIAL_SUBACCOUNT_SIMULATED
    const verified = await reviewGuardianRepresentation(
      pool,
      {
        claimId: 'claim-oliv-julia',
        decision: 'HUMAN_VERIFIED',
        reason: 'Termo sintético de guarda conferido pelo analista',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(verified.claimState, 'CHOICE_PENDING');
    assert.equal(verified.allowedDestination, 'CUSTODIAL_SUBACCOUNT_SIMULATED');
  });
});

