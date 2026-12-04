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
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  createPreEventStructure,
  saveValidDistribution,
} from '../src/registry/beneficiaryRegistryService.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Jornada de Reivindicação para Beneficiário Desconhecido (Prompt 16)', { skip: !testConnStr }, () => {
  let pool: Pool;
  let caseId: string;
  let validRefCode: string;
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
        totalCredits: 90000,
        investmentMonths: 8,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
    await saveValidDistribution(
      pool,
      {
        structureId: str.structureId,
        instructionsNote: 'Teste reivindicação',
        allocations: [
          {
            syntheticName: 'Desconhecido [DEMO]',
            syntheticDocRef: 'SYNTHETIC-UNK-1',
            residenceJurisdictionCode: 'BRUMALIA_B',
            fictitiousAge: 34,
            syntheticContactChannel: 'canal-demo://unk/1',
            percentage: 100,
            unawareOfInvestment: true,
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

    const evd = await submitSyntheticEventEvidence(
      pool,
      {
        caseId,
        documentCode: 'DOC-EVT-UNK-1',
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
        reason: 'Evidência validada',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );

    const notifs = await notifyCaseBeneficiaries(
      pool,
      { caseId },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    validRefCode = notifs[0]!.referenceCode;
    beneficiaryId = notifs[0]!.beneficiaryId;
  });

  after(async () => {
    await pool?.end();
  });

  it('inicia solicitação com código válido sem vazar saldo, titular ou percentual e suporta tentativas repetidas', async () => {
    const neutral = await startClaimByReferenceCode(pool, { referenceCode: validRefCode }, { actorId: 'unrelated-beneficiary', role: 'BENEFICIARY' });
    assert.equal(neutral.status, 'RECEIVED_NEUTRAL');
    const before = await pool.query('SELECT id FROM beneficiary_claims WHERE case_id = $1', [caseId]);
    assert.equal(before.rows.length, 0, 'Código de referência não autoriza um terceiro');
    const res1 = await startClaimByReferenceCode(
      pool,
      { referenceCode: validRefCode },
      { actorId: beneficiaryId, role: 'BENEFICIARY' }
    );
    assert.equal(res1.status, 'RECEIVED_NEUTRAL');
    assert.ok(res1.protocolCode.startsWith('PROT-'));
    const serialized = JSON.stringify(res1);
    assert.equal(serialized.includes('90000'), false);
    assert.equal(serialized.includes('Helena'), false);
    assert.equal(serialized.includes('100'), false);

    // Tentativa repetida é idempotente e não duplica claim
    const res2 = await startClaimByReferenceCode(
      pool,
      { referenceCode: validRefCode },
      { actorId: beneficiaryId, role: 'BENEFICIARY' }
    );
    assert.equal(res2.status, 'RECEIVED_NEUTRAL');

    const claims = await pool.query<{ state: string }>(
      'SELECT state FROM beneficiary_claims WHERE case_id = $1',
      [caseId]
    );
    assert.equal(claims.rows.length, 1);
    assert.equal(claims.rows[0]?.state, 'CLAIM_STARTED');
  });

  it('retorna resposta neutra para código inválido, expirado e solicitação sem código (assistido)', async () => {
    const invalid = await startClaimByReferenceCode(
      pool,
      { referenceCode: 'REF-INEXISTENTE' },
      { actorId: 'public-visitor', role: 'BENEFICIARY' }
    );
    assert.equal(invalid.status, 'RECEIVED_NEUTRAL');

    const expired = await startClaimByReferenceCode(
      pool,
      { referenceCode: validRefCode, simulatedExpired: true },
      { actorId: 'public-visitor', role: 'BENEFICIARY' }
    );
    assert.equal(expired.status, 'RECEIVED_NEUTRAL');

    const assisted = await startClaimByReferenceCode(
      pool,
      { requestAssistedService: true },
      { actorId: 'public-visitor', role: 'BENEFICIARY' }
    );
    assert.equal(assisted.status, 'ASSISTED_REQUEST_OPENED');
    assert.ok(assisted.protocolCode.startsWith('PROT-'));
  });
});

