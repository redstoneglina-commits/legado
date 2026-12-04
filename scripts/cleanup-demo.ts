import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { assertDemoModeAllowed } from '../src/demo/demoSessionService.js';
import { quoteDemoSchema } from '../src/demo/demoIsolation.js';

export interface CleanupOptions { apply: boolean; olderThanHours: number }
export interface CleanupSummary {
  eligibleSessions: number;
  eligibleSchemas: number;
  removedSessions: number;
  removedSchemas: number;
  skippedBusySessions: number;
  skippedChangedSessions: number;
  skippedUnsafeSessions: number;
}

function validateAge(hours: number): void {
  if (!Number.isSafeInteger(hours) || hours < 24 || hours > 876_000) {
    throw new Error('Informe --older-than-hours entre 24 e 876000 horas inteiras.');
  }
}

export function parseCleanupArgs(args: string[]): CleanupOptions {
  let apply = false;
  let hours = 168;
  let explicitAge = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--apply') apply = true;
    else if (arg === '--older-than-hours') {
      const value = args[++i];
      if (!value || !/^\d+$/.test(value)) throw new Error('Informe um número inteiro após --older-than-hours.');
      hours = Number(value);
      explicitAge = true;
    } else throw new Error('Argumento desconhecido. Use --apply e/ou --older-than-hours N.');
  }
  validateAge(hours);
  if (apply && !explicitAge) throw new Error('--apply exige --older-than-hours N explícito, com no mínimo 24 horas.');
  return { apply, olderThanHours: hours };
}

/** Opt-in maintenance. Never discovers schemas by prefix or touches unlinked schemas. */
export async function cleanupDemoSessions(pool: Pool, options: CleanupOptions): Promise<CleanupSummary> {
  assertDemoModeAllowed();
  validateAge(options.olderThanHours);
  const cutoff = new Date(Date.now() - options.olderThanHours * 3_600_000);
  const candidates = await pool.query<{ id: string; instance_count: string }>(
    `SELECT s.id, COUNT(i.schema_name)::text AS instance_count
     FROM public.demo_sessions s
     LEFT JOIN public.demo_instances i ON i.session_id = s.id
     WHERE s.is_simulation = TRUE AND s.workspace_name IS NULL AND s.updated_at < $1
     GROUP BY s.id ORDER BY s.id`, [cutoff]
  );
  const result: CleanupSummary = {
    eligibleSessions: candidates.rows.length,
    eligibleSchemas: candidates.rows.reduce((sum, row) => sum + Number(row.instance_count), 0),
    removedSessions: 0, removedSchemas: 0, skippedBusySessions: 0, skippedChangedSessions: 0, skippedUnsafeSessions: 0,
  };
  if (!options.apply) return result;

  for (const candidate of candidates.rows) {
    const client = await pool.connect();
    let locked = false;
    let transaction = false;
    try {
      const lock = await client.query<{ acquired: boolean }>(
        'SELECT pg_try_advisory_lock(hashtext($1)) AS acquired', [candidate.id]
      );
      locked = lock.rows[0]?.acquired === true;
      if (!locked) { result.skippedBusySessions++; continue; }
      await client.query('BEGIN');
      transaction = true;
      // A request may have refreshed the session since the dry-run query.
      const current = await client.query<{ id: string }>(
        `SELECT id FROM public.demo_sessions
         WHERE id = $1 AND is_simulation = TRUE AND workspace_name IS NULL AND updated_at < $2 FOR UPDATE`,
        [candidate.id, cutoff]
      );
      if (!current.rows[0]) {
        await client.query('ROLLBACK');
        transaction = false;
        result.skippedChangedSessions++;
        continue;
      }
      const instances = await client.query<{ schema_name: string }>(
        'SELECT schema_name FROM public.demo_instances WHERE session_id = $1 FOR UPDATE',
        [candidate.id]
      );
      // Validate the complete set before dropping any object. public and all other
      // names are rejected even if a control table were manually corrupted.
      const schemas = instances.rows.map(row => quoteDemoSchema(row.schema_name));
      // CASCADE must not remove a view/constraint in public or another schema.
      // Follow dependent objects; pg_toast contains only PostgreSQL's internal
      // storage for the selected tables and is the sole namespace exception.
      let outsideDependency = false;
      for (const row of instances.rows) {
        const dependencies = await client.query<{ found: boolean }>(
          `WITH RECURSIVE dependents(classid, objid, objsubid) AS (
             SELECT 'pg_namespace'::regclass::oid, oid, 0 FROM pg_namespace WHERE nspname = $1
             UNION
             SELECT d.classid, d.objid, d.objsubid FROM pg_depend d
             JOIN dependents p ON d.refclassid = p.classid AND d.refobjid = p.objid
               AND (p.objsubid = 0 OR d.refobjsubid = p.objsubid)
           )
           SELECT EXISTS (
             SELECT 1 FROM dependents d
             CROSS JOIN LATERAL pg_identify_object(d.classid, d.objid, d.objsubid) AS obj
             CROSS JOIN LATERAL (
               SELECT COALESCE(obj.schema, CASE
                 WHEN d.classid = 'pg_rewrite'::regclass THEN
                   (SELECT n.nspname FROM pg_rewrite r JOIN pg_class c ON c.oid=r.ev_class JOIN pg_namespace n ON n.oid=c.relnamespace WHERE r.oid=d.objid)
                 WHEN d.classid = 'pg_constraint'::regclass THEN
                   (SELECT n.nspname FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE c.oid=d.objid)
                 WHEN d.classid = 'pg_trigger'::regclass THEN
                   (SELECT n.nspname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE t.oid=d.objid)
                 WHEN d.classid = 'pg_attrdef'::regclass THEN
                   (SELECT n.nspname FROM pg_attrdef a JOIN pg_class c ON c.oid=a.adrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE a.oid=d.objid)
                 WHEN d.classid = 'pg_policy'::regclass THEN
                   (SELECT n.nspname FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE p.oid=d.objid)
               END) AS namespace
             ) owner
             WHERE owner.namespace IS NOT NULL AND owner.namespace <> $1 AND owner.namespace <> 'pg_toast'
           ) AS found`, [row.schema_name]
        );
        if (dependencies.rows[0]?.found) { outsideDependency = true; break; }
      }
      if (outsideDependency) {
        await client.query('ROLLBACK');
        transaction = false;
        result.skippedUnsafeSessions++;
        continue;
      }
      for (const schema of schemas) await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await client.query('DELETE FROM public.demo_sessions WHERE id = $1', [candidate.id]);
      await client.query('COMMIT');
      transaction = false;
      result.removedSessions++;
      result.removedSchemas += schemas.length;
    } catch (error) {
      if (transaction) await client.query('ROLLBACK');
      throw error;
    } finally {
      if (locked) await client.query('SELECT pg_advisory_unlock(hashtext($1))', [candidate.id]);
      client.release();
    }
  }
  return result;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log('Uso: npm run demo:cleanup -- [--older-than-hours N] [--apply]');
    console.log('Padrão: consulta de sessões inativas há 168 horas; não remove nada. --apply exige um prazo explícito de no mínimo 24 horas.');
    return;
  }
  const options = parseCleanupArgs(args);
  loadEnvFile();
  assertDemoModeAllowed();
  const pool = createDbPool();
  try {
    const result = await cleanupDemoSessions(pool, options);
    console.log(`Sessões inativas há mais de ${options.olderThanHours} horas: ${result.eligibleSessions}. Instâncias vinculadas: ${result.eligibleSchemas}.`);
    if (!options.apply) console.log('Consulta concluída. Nenhuma alteração realizada.');
    else console.log(`Removidas: ${result.removedSessions} sessões e ${result.removedSchemas} instâncias. Preservadas por atividade em curso: ${result.skippedBusySessions}. Preservadas após revalidação: ${result.skippedChangedSessions}. Preservadas por dependências externas: ${result.skippedUnsafeSessions}.`);
  } finally { await pool.end(); }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) main().catch(error => {
  // No URLs, session IDs, schema names or driver details are printed.
  console.error(error instanceof Error && /--|Modo demonstração/.test(error.message)
    ? error.message : 'Limpeza interrompida. Confira modo demo, conexão e migrations. Nenhum schema fora das instâncias vinculadas é aceito.');
  process.exitCode = 1;
});
