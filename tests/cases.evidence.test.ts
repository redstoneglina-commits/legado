import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import {
  reviewEventEvidence,
  submitSyntheticEventEvidence,
} from '../src/cases/eventEvidenceService.js';
import { openSuccessionCase } from '../src/cases/successionCaseService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  createPreEventStructure,
  saveValidDistribution,
} from '../src/registry/beneficiaryRegistryService.js';
import {
  InvalidTransitionError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../src/stateMachine/errors.js';
import { requestTransition } from '../src/stateMachine/transitionService.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Validação Simulada da Evidência do Evento (Prompt 14)', { skip: !testConnStr }, () => {
  let pool: Pool;
  let caseId: string;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
    await seedDemoData(pool);

    const str = await createPreEventStructure(
      pool,
      {
        holderId: 'hold-oliv-01',
        jurisdictionCode: 'LUMINA_A',
        totalCredits: 50000,
        investmentMonths: 6,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
    await saveValidDistribution(
      pool,
      {
        structureId: str.structureId,
        instructionsNote: 'Teste evidência',
        allocations: [
          {
            syntheticName: 'Beneficiário Evd [DEMO]',
            syntheticDocRef: 'SYNTHETIC-EVD-BEN-1',
            residenceJurisdictionCode: 'LUMINA_A',
            fictitiousAge: 30,
            syntheticContactChannel: 'canal-demo://evd/1',
            percentage: 100,
          },
        ],
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
    const opened = await openSuccessionCase(
      pool,
      { structureId: str.structureId, declaredEventDate: '2026-12-01' },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    caseId = opened.id;
  });

  after(async () => {
    await pool?.end();
  });

  it('bloqueia validação com evidência ausente, operador sem permissão ou decisão sem motivo', async () => {
    await assert.rejects(
      () =>
        reviewEventEvidence(
          pool,
          {
            caseId,
            evidenceId: 'evd-inexistente',
            decision: 'VALIDATED',
            reason: 'Tentativa sem evidência',
          },
          { actorId: 'ana-demo-01', role: 'ANALYST' }
        ),
      PreconditionFailedError
    );

    await assert.rejects(
      () =>
        reviewEventEvidence(
          pool,
          {
            caseId,
            evidenceId: 'evd-qualquer',
            decision: 'VALIDATED',
            reason: 'Tentativa sem permissão',
          },
          { actorId: 'ben-oliv-bruno', role: 'BENEFICIARY' }
        ),
      PermissionDeniedError
    );

    await assert.rejects(
      () =>
        reviewEventEvidence(
          pool,
          {
            caseId,
            evidenceId: 'evd-qualquer',
            decision: 'VALIDATED',
            reason: 'ok',
          },
          { actorId: 'ana-demo-01', role: 'ANALYST' }
        ),
      PreconditionFailedError
    );
  });

  it('impede avançar caso enquanto evento não estiver validado e trata hash divergente e REQUEST_DOCUMENTS', async () => {
    // Tentativa de notificar antes de validar o evento falha
    await assert.rejects(
      () =>
        requestTransition(pool, {
          domain: 'CASE',
          entityId: caseId,
          command: 'NOTIFY_BENEFICIARIES',
          actorId: 'adv-demo-01',
          actorRole: 'ADVISOR',
          correlationId: 'corr-evd-block',
        }),
      InvalidTransitionError
    );

    // Submete evidência com hash divergente -> marcada para revisão humana
    const divergent = await submitSyntheticEventEvidence(
      pool,
      {
        caseId,
        documentCode: 'DOC-EVT-DIV-01',
        syntheticText: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO: Atestado simulado',
        declaredHash: 'hash-diferente',
      },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    assert.equal(divergent.integrityStatus, 'DIVERGENT');
    assert.equal(divergent.validationStatus, 'HUMAN_REVIEW_REQUIRED');

    await assert.rejects(
      () =>
        reviewEventEvidence(
          pool,
          {
            caseId,
            evidenceId: divergent.id,
            decision: 'VALIDATED',
            reason: 'Tentando validar hash divergente',
          },
          { actorId: 'ana-demo-01', role: 'ANALYST' }
        ),
      PreconditionFailedError
    );

    const reqDocs = await reviewEventEvidence(
      pool,
      {
        caseId,
        evidenceId: divergent.id,
        decision: 'REQUEST_DOCUMENTS',
        reason: 'Hash divergente requer novo envio sintético',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(reqDocs.caseState, 'EVENT_EVIDENCE_PENDING');
  });

  it('valida evidência íntegra por Analista autorizado e avança para EVENT_VALIDATED', async () => {
    const cleanEvd = await submitSyntheticEventEvidence(
      pool,
      {
        caseId,
        documentCode: 'DOC-EVT-OK-01',
        syntheticText: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO: Atestado simulado completo',
      },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    assert.equal(cleanEvd.integrityStatus, 'VERIFIED');
    assert.equal(cleanEvd.syntheticLabel, 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO');

    const reviewed = await reviewEventEvidence(
      pool,
      {
        caseId,
        evidenceId: cleanEvd.id,
        decision: 'VALIDATED',
        reason: 'Checklist sintético completo e íntegro na simulação',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(reviewed.caseState, 'EVENT_VALIDATED');
    assert.equal(reviewed.validationStatus, 'VALIDATED');
  });
});

