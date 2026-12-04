import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool, type PoolClient } from 'pg';

export function loadEnvFile(envPath = resolve(process.cwd(), '.env')): void {
  if (!existsSync(envPath)) {
    return;
  }
  const raw = readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined || process.env[key] === '') {
      process.env[key] = value;
    }
  }
}

export function createDbPool(connectionString?: string): Pool {
  loadEnvFile();
  const resolvedUrl = connectionString ?? process.env.DATABASE_URL;
  if (!resolvedUrl) {
    throw new Error('DATABASE_URL não configurada no ambiente ou arquivo .env.');
  }
  // This application uses session advisory locks and search_path. Transaction poolers are incompatible.
  if (new URL(resolvedUrl).hostname.includes('-pooler')) throw new Error('Use a conexão direta do Neon (sem -pooler) em DATABASE_URL para preservar o isolamento de sessões.');
  return new Pool({
    connectionString: resolvedUrl,
    max: 10,
  });
}

export async function withTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

