import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { AuditProhibitedDataError } from '../src/audit/auditSanitizer.js';
import {
  DuplicateSuccessionCaseError,
  openSuccessionCase,
} from '../src/cases/successionCaseService.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import {
  createPreEventStructure,
  saveValidDistribution,
} from '../src/registry/beneficiaryRegistryService.js';
import {
  EntityNotFoundError,
  PermissionDeniedError,
} from '../src/stateMachine/errors.js';

loadEnvFile();

const testConnStr = safeTestDatabaseUrl();

describe('Registro do Evento Sucessório (Prompt 13)', { skip: !testConnStr }, () => {
  let pool: Pool;
  let openableStructureId: string;

  before(async () => {
    assert.ok(testConnStr, 'TEST_DATABASE_URL deve apontar para um banco descartável separado');
    pool = createDbPool(testConnStr);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
    await seedDemoData(pool);

    const created = await createPreEventStructure(
      pool,
      {
        holderId: 'hold-oliv-01',
        jurisdictionCode: 'LUMINA_A',
        totalCredits: 75000,
        investmentMonths: 10,
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
    openableStructureId = created.structureId;

    await saveValidDistribution(
      pool,
      {
        structureId: openableStructureId,
        instructionsNote: 'Distribuição pré-evento para abertura',
        allocations: [
          {
            syntheticName: 'Herdeiro Caso 1 [DEMO]',
            syntheticDocRef: 'SYNTHETIC-CASE-BEN-1',
            residenceJurisdictionCode: 'LUMINA_A',
            fictitiousAge: 28,
            syntheticContactChannel: 'canal-demo://case/1',
            percentage: 100,
          },
        ],
      },
      { actorId: 'hold-oliv-01', role: 'HOLDER' }
    );
  });

  after(async () => {
    await pool?.end();
  });

  it('aborta abertura e faz rollback completo quando auditoria falha', async () => {
    await assert.rejects(
      () =>
        openSuccessionCase(
          pool,
          {
            structureId: openableStructureId,
            declaredEventDate: '2026-12-01',
            auditMetadata: { cpf: '123.456.789-00' },
          },
          { actorId: 'adv-demo-01', role: 'ADVISOR' }
        ),
      AuditProhibitedDataError
    );

    const caseCount = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM succession_cases WHERE structure_id = $1',
      [openableStructureId]
    );
    assert.equal(caseCount.rows[0]?.count, '0');

    const regStatus = await pool.query<{ status: string }>(
      'SELECT status FROM registry_versions WHERE structure_id = $1',
      [openableStructureId]
    );
    assert.equal(regStatus.rows[0]?.status, 'ACTIVE');
  });

  it('rejeita ator não autorizado, beneficiário sem vínculo e titular inexistente', async () => {
    await assert.rejects(
      () =>
        openSuccessionCase(
          pool,
          { structureId: openableStructureId, declaredEventDate: '2026-12-01' },
          { actorId: 'aud-demo-01', role: 'AUDITOR' }
        ),
      PermissionDeniedError
    );

    await assert.rejects(
      () =>
        openSuccessionCase(
          pool,
          { structureId: openableStructureId, declaredEventDate: '2026-12-01' },
          { actorId: 'ben-nao-vinculado', role: 'BENEFICIARY' }
        ),
      PermissionDeniedError
    );

    await assert.rejects(
      () =>
        openSuccessionCase(
          pool,
          { structureId: 'str-inexistente', declaredEventDate: '2026-12-01' },
          { actorId: 'adv-demo-01', role: 'ADVISOR' }
        ),
      EntityNotFoundError
    );
  });

  it('abre caso com snapshot congelado, regra fixada e impede duplicidade', async () => {
    const opened = await openSuccessionCase(
      pool,
      {
        structureId: openableStructureId,
        declaredEventDate: '2026-12-01',
      },
      { actorId: 'adv-demo-01', role: 'ADVISOR' }
    );

    assert.equal(opened.state, 'EVENT_EVIDENCE_PENDING');
    assert.equal(opened.structureRuleVersion, 'LUMINA_A@1.0.0');

    // Snapshot congelado não pode ser editado no banco
    await assert.rejects(
      () =>
        pool.query(
          `UPDATE succession_cases SET frozen_snapshot = '{}'::jsonb WHERE id = $1`,
          [opened.id]
        ),
      /immutable/i
    );

    // Tentativa duplicada para a mesma estrutura falha
    await assert.rejects(
      () =>
        openSuccessionCase(
          pool,
          {
            structureId: openableStructureId,
            declaredEventDate: '2026-12-01',
          },
          { actorId: 'adv-demo-01', role: 'ADVISOR' }
        ),
      DuplicateSuccessionCaseError
    );
  });
});

