import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import {
  issueComplianceOpinion,
  listCaseOpinions,
} from '../src/compliance/complianceOpinionService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import { PermissionDeniedError } from '../src/stateMachine/errors.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Parecer de Compliance Explicável (Prompt 20)', { skip: !testConnStr }, () => {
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

  it('emite APPROVE válido, REQUEST_DOCUMENTS para menor sem guardião e REJECT explícito', async () => {
    const approved = await issueComplianceOpinion(
      pool,
      {
        caseId: 'case-oliv-001',
        claimId: 'claim-oliv-bruno',
        requestedOutcome: 'APPROVE',
        rationale: 'Requisitos satisfeitos para Bruno Oliveira',
        intendedOption: 'PORTABILITY',
        intendedDestinationType: 'PERSONAL_WALLET_SIMULATED',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(approved.outcome, 'APPROVE');
    assert.equal(approved.structureRuleVersion, 'LUMINA_A@1.0.0');

    // Menor sem guardião validado nunca recebe APPROVE -> REQUEST_DOCUMENTS
    const minorOpinion = await issueComplianceOpinion(
      pool,
      {
        caseId: 'case-oliv-001',
        claimId: 'claim-oliv-julia',
        requestedOutcome: 'APPROVE',
        rationale: 'Tentativa de aprovar menor sem guardião validado',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(minorOpinion.outcome, 'REQUEST_DOCUMENTS');
    assert.ok(minorOpinion.pendingItems.some((p) => /guardião/i.test(p)));

    const rejected = await issueComplianceOpinion(
      pool,
      {
        caseId: 'case-oliv-001',
        claimId: 'claim-oliv-julia',
        requestedOutcome: 'REJECT',
        rationale: 'Rejeição simulada por divergência documental',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(rejected.outcome, 'REJECT');

    // Pareceres anteriores não são apagados
    const allOpinions = await listCaseOpinions(pool, 'case-oliv-001');
    assert.ok(allOpinions.length >= 4);
  });

  it('bloqueia regra B sem analista, bloqueia aprovação com contestação aberta e impede beneficiário de alterar parecer', async () => {
    // Regra B (BRUMALIA_B) sem analista -> PermissionDeniedError
    await assert.rejects(
      () =>
        issueComplianceOpinion(
          pool,
          {
            caseId: 'case-nasc-002',
            claimId: 'claim-nasc-pedro',
            requestedOutcome: 'APPROVE',
            rationale: 'Tentativa automática em Brumália',
          },
          { actorId: 'system', role: 'SYSTEM' }
        ),
      PermissionDeniedError
    );

    // Contestação aberta em case-nasc-002 impede APPROVE mesmo por ANALYST
    const contestedOp = await issueComplianceOpinion(
      pool,
      {
        caseId: 'case-nasc-002',
        claimId: 'claim-nasc-pedro',
        requestedOutcome: 'APPROVE',
        rationale: 'Avaliação com contestação aberta',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(contestedOp.outcome, 'REQUEST_DOCUMENTS');
    assert.ok(contestedOp.pendingItems.some((p) => /contestação/i.test(p)));

    // Beneficiário não pode emitir parecer
    await assert.rejects(
      () =>
        issueComplianceOpinion(
          pool,
          {
            caseId: 'case-oliv-001',
            claimId: 'claim-oliv-bruno',
            requestedOutcome: 'APPROVE',
            rationale: 'Beneficiário tentando emitir parecer',
          },
          { actorId: 'ben-oliv-bruno', role: 'BENEFICIARY' }
        ),
      PermissionDeniedError
    );
  });
});

