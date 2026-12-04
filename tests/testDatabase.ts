import type { Pool } from 'pg';

function databaseTarget(value: string): string {
  const url = new URL(value);
  return `${url.hostname.toLowerCase()}:${url.port || '5432'}${decodeURIComponent(url.pathname)}`;
}

/** Destructive tests have no DATABASE_URL fallback and require an explicit disposable DB. */
export function safeTestDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const value = env.TEST_DATABASE_URL?.trim();
  if (!value) return undefined;
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('TEST_DATABASE_URL inválida.'); }
  const database = decodeURIComponent(url.pathname.slice(1));
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !/(?:^test_|_test$)/i.test(database)) {
    throw new Error('Testes destrutivos exigem TEST_DATABASE_URL com banco descartável nomeado test_* ou *_test.');
  }
  if (env.DATABASE_URL && databaseTarget(env.DATABASE_URL) === databaseTarget(value)) {
    throw new Error('TEST_DATABASE_URL não pode apontar para o mesmo banco de DATABASE_URL.');
  }
  return value;
}

/** Remove only isolated demo schemas, and only on the explicitly selected test connection. */
export async function cleanTestDemoSchemas(pool: Pool): Promise<void> {
  const expected = safeTestDatabaseUrl();
  const actual = (pool as Pool & { options: { connectionString?: string } }).options.connectionString;
  if (!expected || !actual || databaseTarget(actual) !== databaseTarget(expected)) {
    throw new Error('Limpeza recusada: pool não corresponde ao banco descartável de testes.');
  }
  const result = await pool.query<{ nspname: string }>(
    `SELECT nspname FROM pg_namespace WHERE nspname ~ '^legado_demo_[a-f0-9]{32}$'`
  );
  for (const row of result.rows) await pool.query(`DROP SCHEMA "${row.nspname}" CASCADE`);
}
