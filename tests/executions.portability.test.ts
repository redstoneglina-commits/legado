import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import { executeSimulatedPortability } from '../src/executions/portabilityService.js';
import {
  ConcurrencyConflictError,
  PermissionDeniedError,
} from '../src/stateMachine/errors.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Execução Simulada de Portabilidade (Prompt 24)', { skip: !testConnStr }, () => {
  let pool: Pool;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
    await seedDemoData(pool);

    // Prepara claim-nasc-camila em READY_TO_EXECUTE com parecer APPROVE de ana-demo-01
    await pool.query(
      `UPDATE contestations SET status = 'RESOLVED_DISMISSED' WHERE id = 'cont-nasc-001'`
    );
    await pool.query(
      `UPDATE succession_cases
       SET state = 'APPROVED', contestation_deadline_at = '2026-11-01T00:00:00Z'
       WHERE id = 'case-nasc-002'`
    );
    await pool.query(
      `UPDATE beneficiary_claims SET state = 'READY_TO_EXECUTE' WHERE id = 'claim-nasc-camila'`
    );
    await pool.query(
      `INSERT INTO compliance_opinions (
         id, case_id, claim_id, outcome, rationale, human_legal_note,
         structure_rule_code, structure_rule_version, destination_rule_code,
         destination_rule_version, issued_by_actor_id, issued_by_role
       ) VALUES (
         'op-nasc-camila', 'case-nasc-002', 'claim-nasc-camila', 'APPROVE',
         'Aprovado para portabilidade', 'Nota jurídica',
         'BRUMALIA_B', 'BRUMALIA_B@1.0.0', 'LUMINA_A', 'LUMINA_A@1.0.0',
         'ana-demo-01', 'ANALYST'
       )`
    );
    await pool.query(
      `INSERT INTO beneficiary_choices (
         id, case_id, claim_id, option_type, destination_type, destination_ref,
         chosen_by_actor_id, chosen_by_role
       ) VALUES (
         'chc-nasc-camila', 'case-nasc-002', 'claim-nasc-camila', 'PORTABILITY',
         'PERSONAL_WALLET_SIMULATED', 'wallet-camila-1234', 'ben-nasc-camila', 'BENEFICIARY'
       )`
    );
  });

  after(async () => {
    await pool?.end();
  });

  it('bloqueia Analista tentando executar e garante execução única + retry idempotente sob concorrência', async () => {
    await assert.rejects(
      () =>
        executeSimulatedPortability(
          pool,
          { claimId: 'claim-nasc-camila', idempotencyKey: 'idem-port-ana' },
          { actorId: 'ana-demo-01', role: 'ANALYST' }
        ),
      PermissionDeniedError
    );

    // Duas chamadas simultâneas com chaves distintas -> apenas 1 executa
    const [r1, r2] = await Promise.allSettled([
      executeSimulatedPortability(
        pool,
        { claimId: 'claim-nasc-camila', idempotencyKey: 'idem-port-cam-1' },
        { actorId: 'exec-demo-01', role: 'EXECUTOR' }
      ),
      executeSimulatedPortability(
        pool,
        { claimId: 'claim-nasc-camila', idempotencyKey: 'idem-port-cam-2' },
        { actorId: 'exec-demo-01', role: 'EXECUTOR' }
      ),
    ]);

    const ok = [r1, r2].filter((r) => r.status === 'fulfilled');
    const fail = [r1, r2].filter((r) => r.status === 'rejected');
    assert.equal(ok.length, 1);
    assert.equal(fail.length, 1);
    assert.ok(fail[0]?.reason instanceof ConcurrencyConflictError);

    const usedKey =
      r1.status === 'fulfilled' ? 'idem-port-cam-1' : 'idem-port-cam-2';

    // Retry idempotente com a mesma chave retorna o mesmo recibo
    const replay = await executeSimulatedPortability(
      pool,
      { claimId: 'claim-nasc-camila', idempotencyKey: usedKey },
      { actorId: 'exec-demo-01', role: 'EXECUTOR' }
    );
    assert.equal(replay.idempotentReplay, true);
    assert.equal(replay.isSimulation, true);
    assert.equal(replay.netCredits, '56000.00');
  });
});

