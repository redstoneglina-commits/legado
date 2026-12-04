import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import {
  reviewEventEvidence,
  submitSyntheticEventEvidence,
} from '../src/cases/eventEvidenceService.js';
import {
  notifyCaseBeneficiaries,
  resendSimulatedNotification,
} from '../src/cases/notificationService.js';
import { openSuccessionCase } from '../src/cases/successionCaseService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  createPreEventStructure,
  saveValidDistribution,
} from '../src/registry/beneficiaryRegistryService.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Notificação Simulada de Beneficiários (Prompt 15)', { skip: !testConnStr }, () => {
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
        totalCredits: 100000,
        investmentMonths: 8,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
    await saveValidDistribution(
      pool,
      {
        structureId: str.structureId,
        instructionsNote: 'Instrução secreta antes da verificação',
        allocations: [
          {
            syntheticName: 'Beneficiário Notif 1 [DEMO]',
            syntheticDocRef: 'SYNTHETIC-NOTIF-1',
            residenceJurisdictionCode: 'LUMINA_A',
            fictitiousAge: 30,
            syntheticContactChannel: 'canal-demo://notif/1',
            percentage: 60,
          },
          {
            syntheticName: 'Beneficiário Notif 2 [DEMO]',
            syntheticDocRef: 'SYNTHETIC-NOTIF-2',
            residenceJurisdictionCode: 'BRUMALIA_B',
            fictitiousAge: 34,
            syntheticContactChannel: 'canal-demo://notif/2',
            percentage: 40,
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
        documentCode: 'DOC-EVT-NOTIF-1',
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
        reason: 'Evidência validada para liberar notificações simuladas',
      },
      { actorId: 'ana-demo-01', role: 'ANALYST' }
    );
  });

  after(async () => {
    await pool?.end();
  });

  it('gera notificação neutra sem revelar saldo, percentual ou outros beneficiários, e trata falha simulada', async () => {
    const notifications = await notifyCaseBeneficiaries(
      pool,
      {
        caseId,
        channel: 'EMAIL_SIMULATED',
        unavailableChannels: ['EMAIL_SIMULATED'],
      },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );

    assert.equal(notifications.length, 2);
    for (const n of notifications) {
      assert.equal(n.status, 'FAILED_SIMULATED');
      assert.equal(n.lastErrorCode, 'CHANNEL_UNAVAILABLE');
      assert.ok(n.neutralMessage.includes(n.referenceCode));
      assert.equal(n.neutralMessage.includes('100000'), false);
      assert.equal(n.neutralMessage.includes('60'), false);
      assert.equal(n.neutralMessage.includes('40'), false);
      assert.equal(n.neutralMessage.includes('Beneficiário Notif'), false);
      assert.ok(n.assistedAdvisorPath.includes(n.referenceCode));
    }
  });

  it('permite reenvio idempotente sem duplicar evento e registra auditoria', async () => {
    const list = await pool.query<{ id: string }>(
      'SELECT id FROM simulated_notifications WHERE case_id = $1 ORDER BY id ASC LIMIT 1',
      [caseId]
    );
    const notifId = list.rows[0]!.id;

    const firstResend = await resendSimulatedNotification(
      pool,
      {
        notificationId: notifId,
        idempotencyKey: 'idem-resend-01',
      },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    assert.equal(firstResend.status, 'DELIVERED_SIMULATED');
    assert.equal(firstResend.attemptCount, 2);

    // Mesma chave de idempotência não incrementa attemptCount nem duplica auditoria
    const duplicateResend = await resendSimulatedNotification(
      pool,
      {
        notificationId: notifId,
        idempotencyKey: 'idem-resend-01',
      },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );
    assert.equal(duplicateResend.attemptCount, 2);

    const auditCount = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM audit_events
       WHERE entity_id = $1 AND action = 'SIMULATED_NOTIFICATION_RESENT'`,
      [notifId]
    );
    assert.equal(auditCount.rows[0]?.count, '1');
  });
});

