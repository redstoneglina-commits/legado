import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { cleanupDemoSessions, parseCleanupArgs } from '../scripts/cleanup-demo.js';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { enterDemoSession } from '../src/demo/demoSessionService.js';
import { quoteDemoSchema, withDemoSessionScope } from '../src/demo/demoIsolation.js';
import { cleanTestDemoSchemas, safeTestDatabaseUrl } from './testDatabase.js';

loadEnvFile();
const url = safeTestDatabaseUrl();

describe('Confirmação explícita da limpeza de demonstração', () => {
  it('consulta por padrão e só aplica com idade explícita de ao menos 24h', () => {
    assert.deepEqual(parseCleanupArgs([]), { apply: false, olderThanHours: 168 });
    assert.deepEqual(parseCleanupArgs(['--older-than-hours', '48', '--apply']), { apply: true, olderThanHours: 48 });
    assert.throws(() => parseCleanupArgs(['--apply']), /explícito/);
    assert.throws(() => parseCleanupArgs(['--apply', '--older-than-hours', '23']), /24/);
    assert.throws(() => parseCleanupArgs(['--older-than-hours', '-1']), /inteiro/);
    assert.throws(() => quoteDemoSchema('public'), /Invalid/);
    assert.throws(() => quoteDemoSchema('legado_demo_not-authorized'), /Invalid/);
  });
  it('bloqueia modo real antes de consultar o banco', async () => {
    const prior = process.env.APP_MODE;
    process.env.APP_MODE = 'real_production';
    try { await assert.rejects(() => cleanupDemoSessions({} as Pool, { apply: true, olderThanHours: 24 }), /desabilitado/); }
    finally { if (prior === undefined) delete process.env.APP_MODE; else process.env.APP_MODE = prior; }
  });
});

describe('Limpeza opt-in de schemas de demonstração', { skip: !url }, () => {
  let pool: Pool;
  before(async () => {
    assert.ok(url);
    pool = createDbPool(url);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
    await pool.query("INSERT INTO public.holders (id, synthetic_name, synthetic_doc_ref) VALUES ('public-preserved','Preservado [DEMO]','DOC-PUBLIC-PRESERVED')");
  });
  after(async () => { await pool?.end(); });

  it('dry-run não altera nada; apply ignora sessões recentes, ocupadas e schemas não vinculados', async () => {
    const stale = await enterDemoSession(pool);
    const recent = await enterDemoSession(pool);
    const busy = await enterDemoSession(pool);
    const staleSchema = (await pool.query<{ schema_name: string }>('SELECT schema_name FROM public.demo_instances WHERE session_id=$1', [stale.sessionId])).rows[0]!.schema_name;
    const unlinked = 'legado_demo_ffffffffffffffffffffffffffffffff';
    await pool.query(`CREATE SCHEMA ${quoteDemoSchema(unlinked)}`);
    await pool.query("UPDATE public.demo_sessions SET updated_at = NOW() - INTERVAL '72 hours' WHERE id = ANY($1::text[])", [[stale.sessionId, busy.sessionId]]);
    const preview = await cleanupDemoSessions(pool, { apply: false, olderThanHours: 48 });
    assert.equal(preview.eligibleSessions, 2);
    assert.equal(preview.removedSessions, 0);
    assert.equal((await pool.query('SELECT 1 FROM pg_namespace WHERE nspname=$1', [staleSchema])).rows.length, 1);
    const lease = await pool.connect();
    try {
      await lease.query('SELECT pg_advisory_lock(hashtext($1))', [busy.sessionId]);
      const applied = await cleanupDemoSessions(pool, { apply: true, olderThanHours: 48 });
      assert.equal(applied.removedSessions, 1);
      assert.equal(applied.removedSchemas, 1);
      assert.equal(applied.skippedBusySessions, 1);
    } finally { await lease.query('SELECT pg_advisory_unlock(hashtext($1))', [busy.sessionId]); lease.release(); }
    assert.equal((await pool.query('SELECT 1 FROM public.demo_sessions WHERE id=$1', [recent.sessionId])).rows.length, 1);
    assert.equal((await pool.query('SELECT 1 FROM public.demo_sessions WHERE id=$1', [busy.sessionId])).rows.length, 1);
    assert.equal((await pool.query('SELECT 1 FROM pg_namespace WHERE nspname=$1', [staleSchema])).rows.length, 0);
    assert.equal((await pool.query('SELECT 1 FROM pg_namespace WHERE nspname=$1', [unlinked])).rows.length, 1);
    assert.equal((await pool.query("SELECT 1 FROM public.holders WHERE id='public-preserved'")).rows.length, 1);
    // A normal business request refreshes inactivity before the next cleanup.
    await withDemoSessionScope(pool, busy.sessionId, async () => {});
    assert.equal((await cleanupDemoSessions(pool, { apply: true, olderThanHours: 48 })).removedSessions, 0);
  });

  it('preserva o schema quando CASCADE alcançaria um objeto fora da demonstração', async () => {
    const protectedSession = await enterDemoSession(pool);
    const schema = (await pool.query<{ schema_name: string }>('SELECT schema_name FROM public.demo_instances WHERE session_id=$1', [protectedSession.sessionId])).rows[0]!.schema_name;
    await pool.query(`CREATE VIEW public.demo_cleanup_external_dependency AS SELECT id FROM ${quoteDemoSchema(schema)}.holders`);
    await pool.query("UPDATE public.demo_sessions SET updated_at = NOW() - INTERVAL '72 hours' WHERE id=$1", [protectedSession.sessionId]);
    try {
      const result = await cleanupDemoSessions(pool, { apply: true, olderThanHours: 48 });
      assert.equal(result.skippedUnsafeSessions, 1);
      assert.equal(result.removedSessions, 0);
      assert.equal((await pool.query('SELECT * FROM public.demo_cleanup_external_dependency')).rows.length, 1);
      assert.equal((await pool.query('SELECT 1 FROM pg_namespace WHERE nspname=$1', [schema])).rows.length, 1);
    } finally { await pool.query('DROP VIEW IF EXISTS public.demo_cleanup_external_dependency'); }
  });
});
