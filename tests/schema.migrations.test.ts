import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();
const expectedMigrations = readdirSync(resolve(process.cwd(), 'migrations'))
  .filter((f) => /^\d+_.+\.sql$/.test(f) && !f.endsWith('.down.sql'))
  .map((f) => f.replace(/\.sql$/, ''))
  .sort();

describe('Schema PostgreSQL e Invariantes do Domínio D-6', { skip: !testConnStr }, () => {
  let pool: Pool;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    // Garante ponto de partida limpo no banco de testes dedicado
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
  });

  after(async () => {
    await pool?.end();
  });

  it('aplica, reverte e reaplica migrations de forma idempotente', async () => {
    const secondUp = await migrateUp(pool);
    assert.deepEqual(secondUp, []);

    const reverted = await migrateDown(pool, undefined, 100);
    assert.deepEqual(reverted, [...expectedMigrations].reverse());

    const tableAfterDown = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = 'succession_cases'`
    );
    assert.equal(tableAfterDown.rows[0]?.count, '0');

    const reapplied = await migrateUp(pool);
    assert.deepEqual(reapplied, expectedMigrations);
  });

  it('impõe unicidade, snapshot imutável, segregação de funções e auditoria append-only no banco', async () => {
    // 1. Setup base sintético
    await pool.query(
      `INSERT INTO holders (id, synthetic_name, synthetic_doc_ref)
       VALUES ('hold-01', 'Helena Oliveira', 'DOC-SINT-HOLD-01')`
    );
    await pool.query(
      `INSERT INTO structures (id, holder_id, structure_code, jurisdiction_code, total_credits, investment_months)
       VALUES ('str-01', 'hold-01', 'EST-OLIV-001', 'LUMINA_A', 100000.00, 8)`
    );
    await pool.query(
      `INSERT INTO beneficiaries (id, synthetic_name, synthetic_doc_ref, residence_jurisdiction_code, fictitious_age, synthetic_contact_channel)
       VALUES
         ('ben-01', 'Bruno Oliveira', 'DOC-SINT-BEN-01', 'LUMINA_A', 29, 'canal-demo://oliv/bruno'),
         ('ben-02', 'Rafael Oliveira', 'DOC-SINT-BEN-02', 'BRUMALIA_B', 34, 'canal-demo://oliv/rafael')`
    );
    await pool.query(
      `INSERT INTO trusted_persons (id, synthetic_name, relationship_label, synthetic_contact_channel)
       VALUES
         ('wit-01', 'Beatriz Mendes', 'Amiga', 'canal-demo://oliv/wit-01'),
         ('wit-02', 'Carlos Tavares', 'Contador', 'canal-demo://oliv/wit-02'),
         ('wit-03', 'Sônia Prado', 'Vizinha', 'canal-demo://oliv/wit-03')`
    );
    await pool.query(
      `INSERT INTO jurisdiction_rule_sets (
         id, jurisdiction_code, version, display_name, contestation_window_hours,
         requires_mandatory_analyst, minor_majority_age, resgate_penalty_months_threshold,
         resgate_penalty_rate_bps, allows_personal_wallet_portability, rules_payload
       ) VALUES
         ('rule-lumina-1', 'LUMINA_A', 'LUMINA_A@1.0.0', 'República de Lúmina', 72, false, 18, 12, 200, true, '{}'::jsonb),
         ('rule-brumalia-1', 'BRUMALIA_B', 'BRUMALIA_B@1.0.0', 'Federação de Brumália', 120, true, 18, 24, 400, false, '{}'::jsonb)`
    );

    // 2. Versão em DRAFT + bloqueio de beneficiário duplicado e percentual inválido
    await pool.query(
      `INSERT INTO registry_versions (id, structure_id, version_number, status, created_by_actor_id)
       VALUES ('reg-v1', 'str-01', 1, 'DRAFT', 'hold-01')`
    );
    await pool.query(
      `INSERT INTO registry_allocations (id, registry_version_id, beneficiary_id, percentage)
       VALUES ('alloc-1', 'reg-v1', 'ben-01', 60.00)`
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO registry_allocations (id, registry_version_id, beneficiary_id, percentage)
           VALUES ('alloc-dup', 'reg-v1', 'ben-01', 40.00)`
        ),
      /duplicate key value|unique constraint/i
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO registry_allocations (id, registry_version_id, beneficiary_id, percentage)
           VALUES ('alloc-zero', 'reg-v1', 'ben-02', 0.00)`
        ),
      /check constraint/i
    );

    await pool.query(
      `INSERT INTO registry_allocations (id, registry_version_id, beneficiary_id, percentage)
       VALUES ('alloc-2', 'reg-v1', 'ben-02', 40.00)`
    );
    await pool.query(
      `INSERT INTO registry_trusted_persons (id, registry_version_id, trusted_person_id, slot_order)
       VALUES
         ('rtp-1', 'reg-v1', 'wit-01', 1),
         ('rtp-2', 'reg-v1', 'wit-02', 2),
         ('rtp-3', 'reg-v1', 'wit-03', 3)`
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO registry_trusted_persons (id, registry_version_id, trusted_person_id, slot_order)
           VALUES ('rtp-dup', 'reg-v1', 'wit-01', 3)`
        ),
      /duplicate key value|unique constraint/i
    );

    // Ativa versão e garante que parcelas não podem mais ser alteradas
    await pool.query(
      `UPDATE registry_versions SET status = 'ACTIVE', activated_at = NOW() WHERE id = 'reg-v1'`
    );
    await assert.rejects(
      () =>
        pool.query(
          `UPDATE registry_allocations SET percentage = 50.00 WHERE id = 'alloc-1'`
        ),
      /Cannot mutate registry child rows/i
    );

    // 3. Caso sucessório com snapshot imutável e unicidade de caso aberto
    await pool.query(
      `INSERT INTO succession_cases (
         id, structure_id, registry_version_id, structure_rule_set_id,
         structure_jurisdiction_code, structure_rule_version, frozen_snapshot,
         state, reported_by_actor_id, reported_by_role
       ) VALUES (
         'case-01', 'str-01', 'reg-v1', 'rule-lumina-1',
         'LUMINA_A', 'LUMINA_A@1.0.0', '{"versionNumber": 1}'::jsonb,
         'CONFIRMATIONS_PENDING', 'wit-01', 'TRUSTED_PERSON'
       )`
    );

    await assert.rejects(
      () =>
        pool.query(
          `UPDATE succession_cases SET frozen_snapshot = '{"versionNumber": 2}'::jsonb WHERE id = 'case-01'`
        ),
      /immutable/i
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO succession_cases (
             id, structure_id, registry_version_id, structure_rule_set_id,
             structure_jurisdiction_code, structure_rule_version, frozen_snapshot,
             state, reported_by_actor_id, reported_by_role
           ) VALUES (
             'case-02', 'str-01', 'reg-v1', 'rule-lumina-1',
             'LUMINA_A', 'LUMINA_A@1.0.0', '{"versionNumber": 1}'::jsonb,
             'EVENT_REPORTED', 'wit-02', 'TRUSTED_PERSON'
           )`
        ),
      /duplicate key value|unique constraint/i
    );

    // 4. Confirmação 2-de-3: bloqueia voto duplicado e voto em nome de outro
    await pool.query(
      `INSERT INTO witness_confirmations (id, case_id, trusted_person_id, decision, channel, submitted_by_actor_id)
       VALUES ('conf-1', 'case-01', 'wit-01', 'CONFIRM', 'canal-demo://oliv/wit-01', 'wit-01')`
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO witness_confirmations (id, case_id, trusted_person_id, decision, channel, submitted_by_actor_id)
           VALUES ('conf-dup', 'case-01', 'wit-01', 'CONFIRM', 'outro-canal', 'wit-01')`
        ),
      /duplicate key value|unique constraint/i
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO witness_confirmations (id, case_id, trusted_person_id, decision, channel, submitted_by_actor_id)
           VALUES ('conf-impersonate', 'case-01', 'wit-02', 'CONFIRM', 'canal', 'ben-01')`
        ),
      /check constraint/i
    );

    // 5. Solicitação individual: bloqueia autoconfirmação de identidade
    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO beneficiary_claims (
             id, case_id, beneficiary_id, state, reference_code,
             destination_jurisdiction_code, destination_rule_set_id, destination_rule_version,
             snapshot_percentage, snapshot_gross_credits, is_minor_at_open, identity_verified_by_actor_id
           ) VALUES (
             'claim-self', 'case-01', 'ben-01', 'IDENTITY_VERIFIED', 'REF-SELF-01',
             'LUMINA_A', 'rule-lumina-1', 'LUMINA_A@1.0.0',
             60.00, 60000.00, false, 'ben-01'
           )`
        ),
      /check constraint/i
    );

    await pool.query(
      `INSERT INTO beneficiary_claims (
         id, case_id, beneficiary_id, state, reference_code,
         destination_jurisdiction_code, destination_rule_set_id, destination_rule_version,
         snapshot_percentage, snapshot_gross_credits, is_minor_at_open, identity_verified_by_actor_id
       ) VALUES (
         'claim-01', 'case-01', 'ben-01', 'READY_TO_EXECUTE', 'REF-01',
         'LUMINA_A', 'rule-lumina-1', 'LUMINA_A@1.0.0',
         60.00, 60000.00, false, 'analyst-01'
       )`
    );

    // 6. Parecer, escolha e execução: bloqueia Analista executando e dupla execução
    await pool.query(
      `INSERT INTO compliance_opinions (
         id, case_id, claim_id, outcome, rationale, human_legal_note,
         structure_rule_code, structure_rule_version, destination_rule_code,
         destination_rule_version, issued_by_actor_id, issued_by_role
       ) VALUES (
         'op-01', 'case-01', 'claim-01', 'APPROVE', 'Aprovado no teste', 'Nota jurídica simulada',
         'LUMINA_A', 'LUMINA_A@1.0.0', 'LUMINA_A', 'LUMINA_A@1.0.0', 'analyst-01', 'ANALYST'
       )`
    );
    await pool.query(
      `INSERT INTO beneficiary_choices (
         id, case_id, claim_id, option_type, destination_type, destination_ref,
         chosen_by_actor_id, chosen_by_role
       ) VALUES (
         'choice-01', 'case-01', 'claim-01', 'PORTABILITY', 'PERSONAL_WALLET_SIMULATED',
         'wallet-bruno-sim', 'ben-01', 'BENEFICIARY'
       )`
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO payout_executions (
             id, case_id, beneficiary_id, claim_id, choice_id, opinion_id,
             execution_type, idempotency_key, gross_credits, penalty_rate_bps,
             penalty_credits, net_credits, structure_rule_version, destination_rule_version,
             approved_by_actor_id, executed_by_actor_id
           ) VALUES (
             'exec-bad', 'case-01', 'ben-01', 'claim-01', 'choice-01', 'op-01',
             'PORTABILITY', 'idem-bad', 60000.00, 0, 0.00, 60000.00,
             'LUMINA_A@1.0.0', 'LUMINA_A@1.0.0', 'analyst-01', 'analyst-01'
           )`
        ),
      /check constraint/i
    );

    await pool.query(
      `INSERT INTO payout_executions (
         id, case_id, beneficiary_id, claim_id, choice_id, opinion_id,
         execution_type, idempotency_key, gross_credits, penalty_rate_bps,
         penalty_credits, net_credits, structure_rule_version, destination_rule_version,
         approved_by_actor_id, executed_by_actor_id
       ) VALUES (
         'exec-01', 'case-01', 'ben-01', 'claim-01', 'choice-01', 'op-01',
         'PORTABILITY', 'idem-01', 60000.00, 0, 0.00, 60000.00,
         'LUMINA_A@1.0.0', 'LUMINA_A@1.0.0', 'analyst-01', 'executor-01'
       )`
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO payout_executions (
             id, case_id, beneficiary_id, claim_id, choice_id, opinion_id,
             execution_type, idempotency_key, gross_credits, penalty_rate_bps,
             penalty_credits, net_credits, structure_rule_version, destination_rule_version,
             approved_by_actor_id, executed_by_actor_id
           ) VALUES (
             'exec-dup', 'case-01', 'ben-01', 'claim-01', 'choice-01', 'op-01',
             'PORTABILITY', 'idem-02', 60000.00, 0, 0.00, 60000.00,
             'LUMINA_A@1.0.0', 'LUMINA_A@1.0.0', 'analyst-01', 'executor-01'
           )`
        ),
      /duplicate key value|unique constraint/i
    );

    // 7. Auditoria append-only: bloqueia UPDATE e DELETE
    await pool.query(
      `INSERT INTO audit_events (
         id, correlation_id, actor_id, actor_role, action, entity_type,
         entity_id, case_id, previous_state, new_state, rule_version
       ) VALUES (
         'aud-01', 'corr-01', 'executor-01', 'EXECUTOR', 'PORTABILITY_EXECUTED',
         'payout_executions', 'exec-01', 'case-01', 'READY_TO_EXECUTE',
         'EXECUTED_PORTABILITY', 'LUMINA_A@1.0.0'
       )`
    );

    await assert.rejects(
      () => pool.query(`UPDATE audit_events SET action = 'TAMPERED' WHERE id = 'aud-01'`),
      /append-only/i
    );
    await assert.rejects(
      () => pool.query(`DELETE FROM audit_events WHERE id = 'aud-01'`),
      /append-only/i
    );
  });
});

