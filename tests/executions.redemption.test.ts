import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  calculateRedemptionAmounts,
  executeSimulatedRedemption,
} from '../src/executions/redemptionService.js';
import {
  ConcurrencyConflictError,
  PreconditionFailedError,
} from '../src/stateMachine/errors.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Cálculo e Execução Simulada de Resgate (Prompt 25)', { skip: !testConnStr }, () => {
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

  it('calcula penalidades com precisão decimal em centavos e rejeita valor zero/inválido', () => {
    // Lúmina < 12m (2%)
    assert.deepEqual(calculateRedemptionAmounts('20000.00', 200), {
      grossCredits: '20000.00',
      penaltyCredits: '400.00',
      netCredits: '19600.00',
    });
    // Lúmina >= 12m (0%)
    assert.deepEqual(calculateRedemptionAmounts('20000.00', 0), {
      grossCredits: '20000.00',
      penaltyCredits: '0.00',
      netCredits: '20000.00',
    });
    // Brumália < 24m (4%)
    assert.deepEqual(calculateRedemptionAmounts('24000.00', 400), {
      grossCredits: '24000.00',
      penaltyCredits: '960.00',
      netCredits: '23040.00',
    });
    // Arredondamento half-up exato: 33.33 * 2% = 0.6666 -> 0.67
    assert.deepEqual(calculateRedemptionAmounts('33.33', 200), {
      grossCredits: '33.33',
      penaltyCredits: '0.67',
      netCredits: '32.66',
    });

    assert.throws(() => calculateRedemptionAmounts('0.00', 200), PreconditionFailedError);
    assert.throws(() => calculateRedemptionAmounts('-10.00', 200), PreconditionFailedError);
    assert.throws(() => calculateRedemptionAmounts('abc', 200), PreconditionFailedError);
  });

  it('bloqueia resgate com contestação aberta e executa resgate idempotente após liberação', async () => {
    // Enquanto contestação cont-nasc-001 está OPEN, execução falha
    await pool.query(
      `UPDATE beneficiary_claims SET state = 'READY_TO_EXECUTE' WHERE id = 'claim-nasc-pedro'`
    );
    await assert.rejects(
      () =>
        executeSimulatedRedemption(
          pool,
          { claimId: 'claim-nasc-pedro', idempotencyKey: 'idem-resg-blocked' },
          { actorId: 'exec-demo-01', role: 'EXECUTOR' }
        ),
      PreconditionFailedError
    );

    // Libera caso Nascimento + parecer APPROVE + escolha REDEMPTION para Pedro
    await pool.query(
      `UPDATE contestations SET status = 'RESOLVED_DISMISSED' WHERE id = 'cont-nasc-001'`
    );
    await pool.query(
      `UPDATE succession_cases
       SET state = 'APPROVED', contestation_deadline_at = '2026-11-01T00:00:00Z'
       WHERE id = 'case-nasc-002'`
    );
    await pool.query(
      `INSERT INTO compliance_opinions (
         id, case_id, claim_id, outcome, rationale, human_legal_note,
         structure_rule_code, structure_rule_version, destination_rule_code,
         destination_rule_version, issued_by_actor_id, issued_by_role
       ) VALUES (
         'op-nasc-pedro', 'case-nasc-002', 'claim-nasc-pedro', 'APPROVE',
         'Aprovado para resgate', 'Nota jurídica',
         'BRUMALIA_B', 'BRUMALIA_B@1.0.0', 'BRUMALIA_B', 'BRUMALIA_B@1.0.0',
         'ana-demo-01', 'ANALYST'
       )`
    );
    await pool.query(
      `INSERT INTO beneficiary_choices (
         id, case_id, claim_id, option_type, destination_type, destination_ref,
         chosen_by_actor_id, chosen_by_role
       ) VALUES (
         'chc-nasc-pedro', 'case-nasc-002', 'claim-nasc-pedro', 'REDEMPTION',
         'REDEMPTION_SIMULATED', 'resgate-pedro-sim', 'ben-nasc-pedro', 'BENEFICIARY'
       )`
    );

    const receipt = await executeSimulatedRedemption(
      pool,
      { claimId: 'claim-nasc-pedro', idempotencyKey: 'idem-resg-pedro-1' },
      { actorId: 'exec-demo-01', role: 'EXECUTOR' }
    );
    assert.equal(receipt.idempotentReplay, false);
    assert.equal(receipt.grossCredits, '24000.00');
    assert.equal(receipt.penaltyRateBps, 400);
    assert.equal(receipt.penaltyCredits, '960.00');
    assert.equal(receipt.netCredits, '23040.00');

    // Retry idempotente retorna o mesmo recibo
    const replay = await executeSimulatedRedemption(
      pool,
      { claimId: 'claim-nasc-pedro', idempotencyKey: 'idem-resg-pedro-1' },
      { actorId: 'exec-demo-01', role: 'EXECUTOR' }
    );
    assert.equal(replay.idempotentReplay, true);
    assert.equal(replay.netCredits, '23040.00');

    // Nova chave na mesma parcela já executada falha
    await assert.rejects(
      () =>
        executeSimulatedRedemption(
          pool,
          { claimId: 'claim-nasc-pedro', idempotencyKey: 'idem-resg-pedro-2' },
          { actorId: 'exec-demo-01', role: 'EXECUTOR' }
        ),
      ConcurrencyConflictError
    );
  });
});

