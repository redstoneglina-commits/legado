import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { createDbPool, withTransaction } from './client.js';

const MIGRATIONS_DIR = resolve(process.cwd(), 'migrations');

export interface MigrationResult {
  applied: string[];
  reverted: string[];
}

export async function migrateUp(
  pool: Pool,
  migrationsDir = MIGRATIONS_DIR
): Promise<string[]> {
  const files = readdirSync(migrationsDir)
    .filter((file) => /^\d+_.+\.sql$/.test(file) && !file.endsWith('.down.sql'))
    .sort();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const appliedRes = await pool.query<{ version: string }>(
    'SELECT version FROM schema_migrations'
  );
  const appliedSet = new Set(appliedRes.rows.map((row) => row.version));
  const newlyApplied: string[] = [];

  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    if (appliedSet.has(version)) {
      continue;
    }
    const sql = readFileSync(resolve(migrationsDir, file), 'utf8');
    await withTransaction(pool, async (client) => {
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
        [version]
      );
    });
    newlyApplied.push(version);
  }

  return newlyApplied;
}

export async function migrateDown(
  pool: Pool,
  migrationsDir = MIGRATIONS_DIR,
  steps = 1
): Promise<string[]> {
  const tableCheck = await pool.query<{ exists: boolean }>(`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'schema_migrations'
    ) AS exists
  `);
  if (!tableCheck.rows[0]?.exists) {
    return [];
  }

  const appliedRes = await pool.query<{ version: string }>(
    'SELECT version FROM schema_migrations ORDER BY version DESC LIMIT $1',
    [steps]
  );

  const reverted: string[] = [];
  for (const row of appliedRes.rows) {
    const downPath = resolve(migrationsDir, `${row.version}.down.sql`);
    if (!existsSync(downPath)) {
      throw new Error(`Arquivo de reversão ausente: ${row.version}.down.sql`);
    }
    const sql = readFileSync(downPath, 'utf8');
    await withTransaction(pool, async (client) => {
      await client.query(sql);
      await client.query('DELETE FROM schema_migrations WHERE version = $1', [
        row.version,
      ]);
    });
    reverted.push(row.version);
  }

  return reverted;
}

async function runCli(): Promise<void> {
  const direction = process.argv[2] ?? 'up';
  const pool = createDbPool();
  try {
    if (direction === 'up') {
      const applied = await migrateUp(pool);
      console.log(
        applied.length > 0
          ? `Migrations aplicadas: ${applied.join(', ')}`
          : 'Nenhuma migration pendente.'
      );
    } else if (direction === 'down') {
      const reverted = await migrateDown(pool);
      console.log(
        reverted.length > 0
          ? `Migrations revertidas: ${reverted.join(', ')}`
          : 'Nenhuma migration para reverter.'
      );
    } else {
      throw new Error(`Direção inválida: ${direction}. Use "up" ou "down".`);
    }
  } finally {
    await pool.end();
  }
}

const isMain =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}

