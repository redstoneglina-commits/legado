import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import {
  AuditAccessDeniedError,
  assertCanReadAuditTrail,
} from '../src/audit/auditPolicy.js';
import {
  AuditProhibitedDataError,
  assertSafeAuditMetadata,
  omitProhibitedMetadata,
} from '../src/audit/auditSanitizer.js';
import {
  AuditValidationError,
  executeWithMandatoryAudit,
  queryAuditEvents,
  recordAuditEvent,
} from '../src/audit/auditService.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Serviço Central de Auditoria (Unitário)', () => {
  it('rejeita metadados com dados pessoais, documentos completos, biometria, dados bancários ou segredos', () => {
    const forbiddenPayloads: Array<Record<string, unknown>> = [
      { cpf: '123.456.789-00' },
      { password: 'secret' },
      { accessToken: 'abc' },
      { rawDocument: 'conteúdo completo da certidão' },
      { biometriaFacial: 'template-123' },
      { bankAccount: '0001-9' },
      { nested: { imageBase64: 'data:image/png;base64,AAAA' } },
      { note: 'contato: pessoa@exemplo.com' },
      { note: 'uri: postgresql://user:pass@host/db' },
      { note: 'doc 123.456.789-00' },
    ];

    for (const payload of forbiddenPayloads) {
      assert.throws(
        () => assertSafeAuditMetadata(payload),
        AuditProhibitedDataError
      );
    }
  });

  it('omite chaves proibidas em omitProhibitedMetadata mantendo campos seguros', () => {
    const cleaned = omitProhibitedMetadata({
      jurisdictionCode: 'LUMINA_A',
      cpf: '123.456.789-00',
      token: 'tok-123',
      safeCount: 2,
      nested: {
        documentContent: 'segredo',
        channelRef: 'canal-demo://oliv/wit-01',
      },
    });

    assert.deepEqual(cleaned, {
      jurisdictionCode: 'LUMINA_A',
      safeCount: 2,
      nested: {
        channelRef: 'canal-demo://oliv/wit-01',
      },
    });
  });

  it('aplica política de acesso por papel sem expor consulta irrestrita', () => {
    assert.doesNotThrow(() =>
      assertCanReadAuditTrail({ actorId: 'aud-1', role: 'AUDITOR' }, {})
    );
    assert.doesNotThrow(() =>
      assertCanReadAuditTrail({ actorId: 'ana-1', role: 'ANALYST' }, {})
    );

    assert.throws(
      () => assertCanReadAuditTrail({ actorId: 'adv-1', role: 'ADVISOR' }, {}),
      AuditAccessDeniedError
    );
    assert.doesNotThrow(() =>
      assertCanReadAuditTrail(
        { actorId: 'adv-1', role: 'ADVISOR' },
        { caseId: 'case-1' }
      )
    );

    assert.throws(
      () =>
        assertCanReadAuditTrail(
          { actorId: 'ben-1', role: 'BENEFICIARY', verifiedClaimIds: [] },
          { claimId: 'claim-1' }
        ),
      AuditAccessDeniedError
    );
    assert.doesNotThrow(() =>
      assertCanReadAuditTrail(
        { actorId: 'ben-1', role: 'BENEFICIARY', verifiedClaimIds: ['claim-1'] },
        { claimId: 'claim-1' }
      )
    );

    assert.throws(
      () =>
        assertCanReadAuditTrail(
          { actorId: 'wit-1', role: 'TRUSTED_PERSON' },
          { caseId: 'case-1' }
        ),
      AuditAccessDeniedError
    );
  });
});

describe('Serviço Central de Auditoria (Persistência PostgreSQL)', { skip: !testConnStr }, () => {
  let pool: Pool;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
  });

  after(async () => {
    await pool?.end();
  });

  it('persiste evento completo, protege contra alteração e bloqueia leitura não autorizada', async () => {
    const event = await recordAuditEvent(pool, {
      eventId: 'aud-test-001',
      caseId: null,
      actorId: 'hold-01',
      actorRole: 'HOLDER',
      action: 'REGISTRY_VERSION_ACTIVATED',
      occurredAt: new Date('2026-12-04T15:50:00.000Z'),
      entityType: 'registry_versions',
      entityId: 'reg-v1',
      previousState: 'DRAFT',
      newState: 'ACTIVE',
      ruleVersion: 'LUMINA_A@1.0.0',
      correlationId: 'corr-audit-001',
      idempotencyKey: 'idem-audit-001',
      outcome: 'SUCCESS',
      reasonCode: 'VERSION_ACTIVATED',
      metadata: {
        versionNumber: 1,
        beneficiaryCount: 3,
      },
    });

    assert.equal(event.id, 'aud-test-001');
    assert.equal(event.actor_id, 'hold-01');
    assert.equal(event.actor_role, 'HOLDER');
    assert.equal(event.action, 'REGISTRY_VERSION_ACTIVATED');
    assert.equal(event.previous_state, 'DRAFT');
    assert.equal(event.new_state, 'ACTIVE');
    assert.equal(event.rule_version, 'LUMINA_A@1.0.0');
    assert.equal(event.correlation_id, 'corr-audit-001');
    assert.equal(event.idempotency_key, 'idem-audit-001');
    assert.equal(event.outcome, 'SUCCESS');
    assert.equal(event.reason_code, 'VERSION_ACTIVATED');

    // Rejeita campos mínimos ausentes
    await assert.rejects(
      () =>
        recordAuditEvent(pool, {
          actorId: '',
          actorRole: 'HOLDER',
          action: 'TEST',
          entityType: 'x',
          entityId: 'y',
          correlationId: 'c',
          outcome: 'SUCCESS',
          reasonCode: 'OK',
        }),
      AuditValidationError
    );

    // Auditor lê normalmente
    const rows = await queryAuditEvents(
      pool,
      { actorId: 'auditor-01', role: 'AUDITOR' },
      { correlationId: 'corr-audit-001' }
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.id, 'aud-test-001');

    // Usuário sem permissão não lê
    await assert.rejects(
      () =>
        queryAuditEvents(
          pool,
          { actorId: 'wit-01', role: 'TRUSTED_PERSON' },
          { correlationId: 'corr-audit-001' }
        ),
      AuditAccessDeniedError
    );

    // Evento não pode ser alterado ou excluído no banco
    await assert.rejects(
      () =>
        pool.query(
          `UPDATE audit_events SET reason_code = 'HACKED' WHERE id = 'aud-test-001'`
        ),
      /append-only/i
    );
    await assert.rejects(
      () => pool.query(`DELETE FROM audit_events WHERE id = 'aud-test-001'`),
      /append-only/i
    );
  });

  it('aborta operação crítica em transação se o registro obrigatório de auditoria falhar', async () => {
    await assert.rejects(
      () =>
        executeWithMandatoryAudit(pool, async (client) => {
          await client.query(
            `INSERT INTO holders (id, synthetic_name, synthetic_doc_ref)
             VALUES ('hold-rollback-test', 'Titular Rollback', 'DOC-RB-01')`
          );
          return {
            result: 'hold-rollback-test',
            auditEvent: {
              actorId: 'hold-rollback-test',
              actorRole: 'HOLDER',
              action: 'HOLDER_CREATED',
              entityType: 'holders',
              entityId: 'hold-rollback-test',
              correlationId: 'corr-rb-01',
              outcome: 'SUCCESS',
              reasonCode: 'CREATED',
              // Dado proibido deve falhar auditoria e causar rollback do INSERT acima
              metadata: { rawDocument: 'proibido' },
            },
          };
        }),
      AuditProhibitedDataError
    );

    const checkHolder = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM holders WHERE id = 'hold-rollback-test'`
    );
    assert.equal(checkHolder.rows[0]?.count, '0');
  });
});

