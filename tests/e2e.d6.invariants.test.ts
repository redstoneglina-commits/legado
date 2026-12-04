import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { openContestation } from '../src/cases/contestationService.js';
import { issueComplianceOpinion } from '../src/compliance/complianceOpinionService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import { executeSimulatedPortability } from '../src/executions/portabilityService.js';
import { PreconditionFailedError } from '../src/stateMachine/errors.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Invariantes End-to-End D-6 (Prompt 27)', { skip: !testConnStr }, () => {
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

  it('parecer REQUEST_DOCUMENTS bloqueia execução', async () => {
    // Emite REQUEST_DOCUMENTS para claim-oliv-julia e tenta executar
    await issueComplianceOpinion(
      pool,
      {
        caseId: 'case-oliv-001',
        claimId: 'claim-oliv-julia',
        requestedOutcome: 'APPROVE',
        rationale: 'Pendente de guardião',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );

    await assert.rejects(
      () =>
        executeSimulatedPortability(
          pool,
          { claimId: 'claim-oliv-julia', idempotencyKey: 'idem-req-docs-block' },
          { actorId: 'exec-demo-01', role: 'EXECUTOR' }
        ),
      PreconditionFailedError
    );
  });

  it('contestação concorrente com execução nunca gera estado inválido nem dupla execução', async () => {
    await pool.query(
      `UPDATE contestations SET status = 'RESOLVED_DISMISSED' WHERE id = 'cont-nasc-001'`
    );
    await pool.query(
      `UPDATE succession_cases
       SET state = 'APPROVED', contestation_deadline_at = '2026-12-30T00:00:00Z'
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
         'op-e2e-cam', 'case-nasc-002', 'claim-nasc-camila', 'APPROVE',
         'Aprovado para teste concorrente', 'Nota jurídica',
         'BRUMALIA_B', 'BRUMALIA_B@1.0.0', 'LUMINA_A', 'LUMINA_A@1.0.0',
         'ana-demo-01', 'ANALYST'
       )`
    );
    await pool.query(
      `INSERT INTO beneficiary_choices (
         id, case_id, claim_id, option_type, destination_type, destination_ref,
         chosen_by_actor_id, chosen_by_role
       ) VALUES (
         'chc-e2e-cam', 'case-nasc-002', 'claim-nasc-camila', 'PORTABILITY',
         'PERSONAL_WALLET_SIMULATED', 'wallet-cam-e2e', 'ben-nasc-camila', 'BENEFICIARY'
       )`
    );

    // Dispara contestação e execução concorrentemente
    const [cntRes, execRes] = await Promise.allSettled([
      openContestation(
        pool,
        {
          caseId: 'case-nasc-002',
          category: 'CONCORRENTE',
          reason: 'Contestação concorrente com execução',
          nowOverride: new Date('2026-12-04T12:00:00Z'),
        },
        { actorId: 'ben-nasc-camila', role: 'BENEFICIARY' }
      ),
      executeSimulatedPortability(
        pool,
        {
          claimId: 'claim-nasc-camila',
          idempotencyKey: 'idem-e2e-concurrent',
          nowOverride: new Date('2026-12-31T00:00:00Z'),
        },
        { actorId: 'exec-demo-01', role: 'EXECUTOR' }
      ),
    ]);

    assert.equal(cntRes.status, 'fulfilled');
    const execCountRes = await pool.query<{ cnt: string }>(
      'SELECT COUNT(*)::text AS cnt FROM payout_executions WHERE claim_id = $1',
      ['claim-nasc-camila']
    );
    const count = Number(execCountRes.rows[0]?.cnt ?? '0');
    assert.ok(count === 0 || count === 1);
    if (execRes.status === 'rejected') {
      assert.equal(count, 0);
    }
  });
});

