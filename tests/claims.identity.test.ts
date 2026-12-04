import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import {
  reviewEventEvidence,
  submitSyntheticEventEvidence,
} from '../src/cases/eventEvidenceService.js';
import { notifyCaseBeneficiaries } from '../src/cases/notificationService.js';
import { openSuccessionCase } from '../src/cases/successionCaseService.js';
import { startClaimByReferenceCode } from '../src/claims/claimStartService.js';
import {
  reviewIdentityVerification,
  submitSimulatedIdentityProof,
} from '../src/claims/identityVerificationService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  createPreEventStructure,
  saveValidDistribution,
} from '../src/registry/beneficiaryRegistryService.js';
import {
  PermissionDeniedError,
  PreconditionFailedError,
} from '../src/stateMachine/errors.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Verificação Simulada de Identidade (Prompt 17)', { skip: !testConnStr }, () => {
  let pool: Pool;
  let claimId: string;
  let beneficiaryId: string;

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
        investmentMonths: 8,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
    await saveValidDistribution(
      pool,
      {
        structureId: str.structureId,
        instructionsNote: 'Teste identidade',
        allocations: [
          {
            syntheticName: 'Beneficiário ID [DEMO]',
            syntheticDocRef: 'SYNTHETIC-ID-BEN-1',
            residenceJurisdictionCode: 'LUMINA_A',
            fictitiousAge: 29,
            syntheticContactChannel: 'canal-demo://id/1',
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
    const evd = await submitSyntheticEventEvidence(
      pool,
      {
        caseId: opened.id,
        documentCode: 'DOC-EVT-ID-1',
        syntheticText: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO: Evento simulado',
      },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    await reviewEventEvidence(
      pool,
      {
        caseId: opened.id,
        evidenceId: evd.id,
        decision: 'VALIDATED',
        reason: 'Validado para teste de identidade',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    const notifs = await notifyCaseBeneficiaries(
      pool,
      { caseId: opened.id },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    await startClaimByReferenceCode(
      pool,
      { referenceCode: notifs[0]!.referenceCode },
      { actorId: notifs[0]!.beneficiaryId, role: 'BENEFICIARY' }
    );

    const claimRow = await pool.query<{ id: string; beneficiary_id: string }>(
      'SELECT id, beneficiary_id FROM beneficiary_claims WHERE case_id = $1',
      [opened.id]
    );
    claimId = claimRow.rows[0]!.id;
    beneficiaryId = claimRow.rows[0]!.beneficiary_id;
  });

  after(async () => {
    await pool?.end();
  });

  it('rejeita documento ausente, autoconfirmação e operador sem permissão', async () => {
    await assert.rejects(
      () =>
        submitSimulatedIdentityProof(
          pool,
          {
            claimId,
            syntheticDocCode: '',
            bondProofRef: 'VINC-1',
            simulatedFaceResult: 'SIMULATED_MATCH',
          },
          { actorId: beneficiaryId, role: 'BENEFICIARY' }
        ),
      PreconditionFailedError
    );

    await assert.rejects(
      () =>
        reviewIdentityVerification(
          pool,
          {
            claimId,
            evidenceId: 'evd-inexistente',
            decision: 'VERIFIED',
            reason: 'Tentativa sem permissão',
          },
          { actorId: beneficiaryId, role: 'BENEFICIARY' }
        ),
      PermissionDeniedError
    );
  });

  it('envia prova simulada, trata revisão manual e conclui VERIFIED por Analista', async () => {
    const proof = await submitSimulatedIdentityProof(
      pool,
      {
        claimId,
        syntheticDocCode: 'DOC-ID-SINT-01',
        bondProofRef: 'VINCULO-SINT-01',
        simulatedFaceResult: 'SIMULATED_REVIEW',
      },
      { actorId: beneficiaryId, role: 'BENEFICIARY' }
    );
    assert.equal(proof.claimState, 'IDENTITY_PENDING');

    const reqDocs = await reviewIdentityVerification(
      pool,
      {
        claimId,
        evidenceId: proof.evidenceId,
        decision: 'REQUEST_DOCUMENTS',
        reason: 'Revisão manual solicitada na simulação',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(reqDocs.decision, 'REQUEST_DOCUMENTS');

    const verified = await reviewIdentityVerification(
      pool,
      {
        claimId,
        evidenceId: proof.evidenceId,
        decision: 'VERIFIED',
        reason: 'Identidade sintética conferida pelo analista',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    assert.equal(verified.claimState, 'CHOICE_PENDING');
    assert.match(verified.ruleApprovalNote, /não aprova a regra de jurisdição/i);
  });
});

