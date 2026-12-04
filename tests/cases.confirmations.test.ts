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
import {
  getWitnessProgress,
  submitWitnessConfirmation,
} from '../src/cases/witnessConfirmationService.js';
import { startClaimByReferenceCode } from '../src/claims/claimStartService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  createPreEventStructure,
  saveValidDistribution,
} from '../src/registry/beneficiaryRegistryService.js';
import { PermissionDeniedError } from '../src/stateMachine/errors.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Confirmações Independentes 2-de-3 (Prompt 18)', { skip: !testConnStr }, () => {
  let pool: Pool;
  let caseId: string;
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
        instructionsNote: 'Teste 2-de-3',
        allocations: [
          {
            syntheticName: 'Beneficiário 2de3 [DEMO]',
            syntheticDocRef: 'SYNTHETIC-2DE3-BEN-1',
            residenceJurisdictionCode: 'LUMINA_A',
            fictitiousAge: 30,
            syntheticContactChannel: 'canal-demo://2de3/1',
            percentage: 100,
          },
        ],
        trustedPersonIds: ['wit-oliv-01', 'wit-oliv-02', 'wit-oliv-03'],
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
    const opened = await openSuccessionCase(
      pool,
      { structureId: str.structureId, declaredEventDate: '2026-12-01' },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    caseId = opened.id;
    const evd = await submitSyntheticEventEvidence(
      pool,
      {
        caseId,
        documentCode: 'DOC-EVT-2DE3-1',
        syntheticText: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO: Evento simulado',
      },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    await reviewEventEvidence(
      pool,
      {
        caseId,
        evidenceId: evd.id,
        decision: 'VALIDATED',
        reason: 'Validado para teste 2-de-3',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
    const notifs = await notifyCaseBeneficiaries(
      pool,
      { caseId },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    beneficiaryId = notifs[0]!.beneficiaryId;
    await startClaimByReferenceCode(
      pool,
      { referenceCode: notifs[0]!.referenceCode },
      { actorId: beneficiaryId, role: 'BENEFICIARY' }
    );
  });

  after(async () => {
    await pool?.end();
  });

  it('inicia 0/3 e bloqueia beneficiário e contato não cadastrado', async () => {
    const p0 = await getWitnessProgress(pool, caseId);
    assert.equal(p0.confirmCount, 0);
    assert.equal(p0.quorumReached, false);

    await assert.rejects(
      () =>
        submitWitnessConfirmation(
          pool,
          { caseId, witnessId: beneficiaryId, decision: 'CONFIRM' },
          { actorId: beneficiaryId, role: 'BENEFICIARY' }
        ),
      PermissionDeniedError
    );

    await assert.rejects(
      () =>
        submitWitnessConfirmation(
          pool,
          { caseId, witnessId: 'wit-nao-cadastrado', decision: 'CONFIRM' },
          { actorId: 'wit-nao-cadastrado', role: 'TRUSTED_PERSON' }
        ),
      PermissionDeniedError
    );
  });

  it('serializa chamadas simultâneas da mesma pessoa (1/3) e atinge 2/3 e 3/3 de pessoas distintas', async () => {
    // Duas chamadas simultâneas de wit-oliv-01 por canais distintos -> conta apenas 1
    await Promise.all([
      submitWitnessConfirmation(
        pool,
        {
          caseId,
          witnessId: 'wit-oliv-01',
          decision: 'CONFIRM',
          channel: 'EMAIL_SIMULATED',
        },
        { actorId: 'wit-oliv-01', role: 'TRUSTED_PERSON' }
      ),
      submitWitnessConfirmation(
        pool,
        {
          caseId,
          witnessId: 'wit-oliv-01',
          decision: 'CONFIRM',
          channel: 'SMS_SIMULATED',
        },
        { actorId: 'wit-oliv-01', role: 'TRUSTED_PERSON' }
      ),
    ]);

    const p1 = await getWitnessProgress(pool, caseId);
    assert.equal(p1.confirmCount, 1);
    assert.equal(p1.quorumReached, false);

    // 2ª confirmação distinta -> atinge quórum 2/3 e abre janela de contestação
    const p2 = await submitWitnessConfirmation(
      pool,
      { caseId, witnessId: 'wit-oliv-02', decision: 'CONFIRM' },
      { actorId: 'wit-oliv-02', role: 'TRUSTED_PERSON' }
    );
    assert.equal(p2.confirmCount, 2);
    assert.equal(p2.quorumReached, true);
    assert.equal(p2.caseState, 'CONTESTATION_OPEN');

    // 3ª confirmação negativa -> registra sinalização sem ultrapassar 3 pessoas distintas
    const p3 = await submitWitnessConfirmation(
      pool,
      { caseId, witnessId: 'wit-oliv-03', decision: 'REJECT', notes: 'Dúvida' },
      { actorId: 'wit-oliv-03', role: 'TRUSTED_PERSON' }
    );
    assert.equal(p3.confirmCount, 2);
    assert.equal(p3.rejectCount, 1);
    assert.equal(p3.hasRejectionSignal, true);
    assert.equal(p3.votes.length, 3);
  });
});
