import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import {
  openContestation,
  resolveContestation,
} from '../src/cases/contestationService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  ConcurrencyConflictError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../src/stateMachine/errors.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Registro e Tratamento de Contestação (Prompt 21)', { skip: !testConnStr }, () => {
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

  it('rejeita contestação fora do prazo, duplicada e por ator não autorizado', async () => {
    // Ator não autorizado (AUDITOR)
    await assert.rejects(
      () =>
        openContestation(
          pool,
          {
            caseId: 'case-nasc-002',
            category: 'VERSAO_REGISTRO',
            reason: 'Tentativa auditor',
          },
          { actorId: 'aud-demo-01', role: 'AUDITOR' }
        ),
      PermissionDeniedError
    );

    // Duplicada pelo mesmo ator (Pedro já tem contestação OPEN em case-nasc-002)
    await assert.rejects(
      () =>
        openContestation(
          pool,
          {
            caseId: 'case-nasc-002',
            category: 'VERSAO_REGISTRO',
            reason: 'Segunda contestação do Pedro',
          },
          { actorId: 'ben-nasc-pedro', role: 'BENEFICIARY' }
        ),
      ConcurrencyConflictError
    );

    // Beneficiário tentando resolver própria contestação
    await assert.rejects(
      () =>
        resolveContestation(
          pool,
          {
            contestationId: 'cont-nasc-001',
            decision: 'DISMISS_AND_PROCEED',
            resolutionNotes: 'Auto-resolução proibida',
          },
          { actorId: 'ben-nasc-pedro', role: 'BENEFICIARY' }
        ),
      PermissionDeniedError
    );
  });

  it('registra contestação pós-execução sem rollback automático e resolve contestação aberta por Analista', async () => {
    // case-oliv-001 já possui execuções confirmadas (Bruno e Rafael) -> isPostExecution = true, sem rollback
    const postExec = await openContestation(
      pool,
      {
        caseId: 'case-oliv-001',
        category: 'POS_EXECUCAO',
        reason: 'Questionamento após execução confirmada',
      },
      { actorId: 'wit-oliv-03', role: 'TRUSTED_PERSON' }
    );
    assert.equal(postExec.isPostExecution, true);

    const execCount = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM payout_executions WHERE case_id = $1',
      ['case-oliv-001']
    );
    assert.equal(execCount.rows[0]?.count, '2');

    // Resolução humana de cont-nasc-001 pelo Analista
    const resolved = await resolveContestation(
      pool,
      {
        contestationId: 'cont-nasc-001',
        decision: 'DISMISS_AND_PROCEED',
        resolutionNotes: 'Versão 2 validada após análise humana',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(resolved.status, 'RESOLVED_DISMISSED');
    assert.equal(resolved.resolvedByActorId, 'ana-demo-01');

    const caseRow = await pool.query<{ state: string }>(
      'SELECT state FROM succession_cases WHERE id = $1',
      ['case-nasc-002']
    );
    assert.equal(caseRow.rows[0]?.state, 'COMPLIANCE_REVIEW');

    // Contestação fora do prazo em caso sem execução prévia
    await pool.query(
      `UPDATE succession_cases SET contestation_deadline_at = '2026-01-01T00:00:00Z' WHERE id = 'case-nasc-002'`
    );
    await assert.rejects(
      () =>
        openContestation(
          pool,
          {
            caseId: 'case-nasc-002',
            category: 'PRAZO',
            reason: 'Contestação tardia fora do prazo',
            nowOverride: new Date('2026-12-04T12:00:00Z'),
          },
          { actorId: 'ben-nasc-camila', role: 'BENEFICIARY' }
        ),
      PreconditionFailedError
    );
  });
});

