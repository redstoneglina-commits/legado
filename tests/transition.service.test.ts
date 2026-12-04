import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import type { ActorRole } from '../src/db/types.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { AuditProhibitedDataError } from '../src/audit/auditSanitizer.js';
import {
  ConcurrencyConflictError,
  InvalidTransitionError,
  PermissionDeniedError,
} from '../src/stateMachine/errors.js';
import { requestTransition } from '../src/stateMachine/transitionService.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Serviço Central de Transições da Máquina de Estados', { skip: !testConnStr }, () => {
  let pool: Pool;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);

    // Seed mínimo apenas para exercitar transições nas 3 dimensões
    await pool.query(
      `INSERT INTO holders (id, synthetic_name, synthetic_doc_ref)
       VALUES ('hold-sm-1', 'Titular Teste', 'DOC-SM-HOLD-1')`
    );
    await pool.query(
      `INSERT INTO structures (id, holder_id, structure_code, jurisdiction_code, total_credits, investment_months)
       VALUES ('str-sm-1', 'hold-sm-1', 'EST-SM-001', 'LUMINA_A', 100000.00, 8)`
    );
    await pool.query(
      `INSERT INTO beneficiaries (id, synthetic_name, synthetic_doc_ref, residence_jurisdiction_code, fictitious_age, synthetic_contact_channel)
       VALUES ('ben-sm-1', 'Beneficiário Teste', 'DOC-SM-BEN-1', 'LUMINA_A', 25, 'canal-demo://sm/ben-1')`
    );
    await pool.query(
      `INSERT INTO jurisdiction_rule_sets (
         id, jurisdiction_code, version, display_name, contestation_window_hours,
         requires_mandatory_analyst, minor_majority_age, resgate_penalty_months_threshold,
         resgate_penalty_rate_bps, allows_personal_wallet_portability, rules_payload
       ) VALUES (
         'rule-sm-1', 'LUMINA_A', 'LUMINA_A@1.0.0', 'República de Lúmina', 72,
         false, 18, 12, 200, true, '{}'::jsonb
       )`
    );
    await pool.query(
      `INSERT INTO registry_versions (id, structure_id, version_number, status, created_by_actor_id)
       VALUES ('reg-sm-v1', 'str-sm-1', 1, 'DRAFT', 'hold-sm-1')`
    );
    await pool.query(
      `INSERT INTO succession_cases (
         id, structure_id, registry_version_id, structure_rule_set_id,
         structure_jurisdiction_code, structure_rule_version, frozen_snapshot,
         state, reported_by_actor_id, reported_by_role
       ) VALUES (
         'case-sm-1', 'str-sm-1', 'reg-sm-v1', 'rule-sm-1',
         'LUMINA_A', 'LUMINA_A@1.0.0', '{"versionNumber": 1}'::jsonb,
         'EVENT_REPORTED', 'adv-sm-1', 'ADVISOR'
       )`
    );
    await pool.query(
      `INSERT INTO beneficiary_claims (
         id, case_id, beneficiary_id, state, reference_code,
         destination_jurisdiction_code, destination_rule_set_id, destination_rule_version,
         snapshot_percentage, snapshot_gross_credits, is_minor_at_open
       ) VALUES (
         'claim-sm-1', 'case-sm-1', 'ben-sm-1', 'NOTIFIED', 'REF-SM-01',
         'LUMINA_A', 'rule-sm-1', 'LUMINA_A@1.0.0',
         100.00, 100000.00, false
       )`
    );
  });

  after(async () => {
    await pool?.end();
  });

  it('1. executa transição permitida e registra auditoria na mesma transação', async () => {
    const res = await requestTransition(pool, {
      domain: 'REGISTRY',
      entityId: 'reg-sm-v1',
      command: 'ACTIVATE_REGISTRY_VERSION',
      actorId: 'hold-sm-1',
      actorRole: 'HOLDER',
      expectedLockVersion: 1,
      correlationId: 'corr-sm-01',
      metadata: { reason: 'ativação inicial' },
    });

    assert.equal(res.previousState, 'DRAFT');
    assert.equal(res.newState, 'ACTIVE');
    assert.equal(res.lockVersion, 2);

    const auditRes = await pool.query<{
      action: string;
      previous_state: string;
      new_state: string;
    }>('SELECT action, previous_state, new_state FROM audit_events WHERE id = $1', [
      res.auditEventId,
    ]);
    assert.equal(auditRes.rows[0]?.action, 'REGISTRY_VERSION_ACTIVATED');
    assert.equal(auditRes.rows[0]?.previous_state, 'DRAFT');
    assert.equal(auditRes.rows[0]?.new_state, 'ACTIVE');
  });

  it('2. rejeita transição proibida preservando o estado atual', async () => {
    await assert.rejects(
      () =>
        requestTransition(pool, {
          domain: 'CLAIM',
          entityId: 'claim-sm-1',
          command: 'COMPLETE_PORTABILITY',
          actorId: 'exec-sm-1',
          actorRole: 'EXECUTOR',
          correlationId: 'corr-sm-02',
        }),
      InvalidTransitionError
    );

    const claimRow = await pool.query<{ state: string; lock_version: number }>(
      'SELECT state, lock_version FROM beneficiary_claims WHERE id = $1',
      ['claim-sm-1']
    );
    assert.equal(claimRow.rows[0]?.state, 'NOTIFIED');
    assert.equal(claimRow.rows[0]?.lock_version, 1);
  });

  it('3. rejeita ator sem permissão e bloqueia bypass de administrador demo', async () => {
    await assert.rejects(
      () =>
        requestTransition(pool, {
          domain: 'CASE',
          entityId: 'case-sm-1',
          command: 'VALIDATE_EVENT_EVIDENCE',
          actorId: 'aud-sm-1',
          actorRole: 'AUDITOR',
          correlationId: 'corr-sm-03a',
        }),
      PermissionDeniedError
    );

    await assert.rejects(
      () =>
        requestTransition(pool, {
          domain: 'CASE',
          entityId: 'case-sm-1',
          command: 'VALIDATE_EVENT_EVIDENCE',
          actorId: 'demo-admin',
          actorRole: 'DEMO_ADMIN' as unknown as ActorRole,
          correlationId: 'corr-sm-03b',
        }),
      PermissionDeniedError
    );
  });

  it('4. rejeita estado obsoleto via expectedLockVersion', async () => {
    // reg-sm-v1 já está em lock_version = 2 após o teste 1
    await assert.rejects(
      () =>
        requestTransition(pool, {
          domain: 'REGISTRY',
          entityId: 'reg-sm-v1',
          command: 'REVOKE_REGISTRY_VERSION',
          actorId: 'hold-sm-1',
          actorRole: 'HOLDER',
          expectedLockVersion: 1,
          correlationId: 'corr-sm-04',
        }),
      ConcurrencyConflictError
    );
  });

  it('5. serializa duas transições concorrentes permitindo exatamente uma', async () => {
    const attemptA = requestTransition(pool, {
      domain: 'CASE',
      entityId: 'case-sm-1',
      command: 'VALIDATE_EVENT_EVIDENCE',
      actorId: 'ana-sm-1',
      actorRole: 'ANALYST',
      expectedLockVersion: 1,
      correlationId: 'corr-sm-05a',
    });

    const attemptB = requestTransition(pool, {
      domain: 'CASE',
      entityId: 'case-sm-1',
      command: 'MARK_EVENT_EVIDENCE_PENDING',
      actorId: 'ana-sm-2',
      actorRole: 'ANALYST',
      expectedLockVersion: 1,
      correlationId: 'corr-sm-05b',
    });

    const results = await Promise.allSettled([attemptA, attemptB]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.ok(
      rejected[0]?.reason instanceof ConcurrencyConflictError ||
        rejected[0]?.reason instanceof InvalidTransitionError
    );

    const caseRow = await pool.query<{ lock_version: number }>(
      'SELECT lock_version FROM succession_cases WHERE id = $1',
      ['case-sm-1']
    );
    assert.equal(caseRow.rows[0]?.lock_version, 2);
  });

  it('6. faz rollback completo da transição quando a auditoria falha', async () => {
    await assert.rejects(
      () =>
        requestTransition(pool, {
          domain: 'CLAIM',
          entityId: 'claim-sm-1',
          command: 'START_CLAIM',
          actorId: 'ben-sm-1',
          actorRole: 'BENEFICIARY',
          expectedLockVersion: 1,
          correlationId: 'corr-sm-06',
          metadata: {
            // Dado proibido força falha no serviço central de auditoria
            cpf: '123.456.789-00',
          },
        }),
      AuditProhibitedDataError
    );

    const claimRow = await pool.query<{ state: string; lock_version: number }>(
      'SELECT state, lock_version FROM beneficiary_claims WHERE id = $1',
      ['claim-sm-1']
    );
    assert.equal(claimRow.rows[0]?.state, 'NOTIFIED');
    assert.equal(claimRow.rows[0]?.lock_version, 1);
  });
});

