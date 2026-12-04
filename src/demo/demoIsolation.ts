import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Pool, PoolClient } from 'pg';
import { withWorkflowClock } from '../db/clock.js';
import { fixturesForScenario } from './scenarioFixtures.js';
import { seedDemoDataOnClient } from './seedDemoData.js';
import { getDemoSession, DemoValidationError, type DemoSessionState } from './demoSessionService.js';
import type { DemoScenarioId } from './demoCatalog.js';

const SCHEMA_PATTERN = /^legado_demo_[a-f0-9]{32}$/;

export function quoteDemoSchema(schema: string): string {
  if (!SCHEMA_PATTERN.test(schema)) throw new Error('Invalid internal demo schema.');
  return `"${schema}"`;
}

/** A leased connection exposed to existing services. Services still own their transactions. */
export function poolForClient(client: PoolClient): Pool {
  const lease = new Proxy(client, {
    get(target, property) {
      if (property === 'release') return () => {};
      const value = Reflect.get(target, property);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return {
    query: client.query.bind(client),
    connect: async () => lease,
    end: async () => {},
  } as unknown as Pool;
}

/** Serialize a session's switch/reset and business requests to prevent mixed contexts. */
export async function withSessionLock<T>(pool: Pool, sessionId: string, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let locked = false;
  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [sessionId]);
    locked = true;
    return await fn(client);
  } finally {
    // Roll back only if a failed service left an open transaction; harmless otherwise.
    let cleanupError: Error | undefined;
    try {
      await client.query('ROLLBACK');
      await client.query('SET search_path TO public');
      if (locked) await client.query('SELECT pg_advisory_unlock(hashtext($1))', [sessionId]);
    } catch { cleanupError = new Error('Falha ao restaurar contexto da conexão.'); }
    client.release(cleanupError);
  }
}

/** Guard resource creation under a short transaction lock. Existing sessions are never removed here. */
export async function assertSessionCapacity(client:PoolClient,custom:boolean):Promise<void>{
  await client.query("SELECT pg_advisory_xact_lock(hashtext('legado:session-capacity'))");
  const config=Number(custom?process.env.MAX_WORKSPACES??100:process.env.MAX_DEMO_SESSIONS??250);
  const limit=Number.isSafeInteger(config)&&config>=1?config:(custom?100:250);
  const rows=await client.query<{n:string}>(`SELECT count(*)::text AS n FROM public.demo_sessions WHERE (workspace_name IS NOT NULL)=$1`,[custom]);
  if(Number(rows.rows[0]?.n??0)>=limit)throw new DemoValidationError('Capacidade de espaços do laboratório atingida. Solicite manutenção ao responsável pela demonstração.');
}

/** Caller holds the session advisory lock. All creation and fixture writes are atomic. */
export async function createDemoInstance(client: PoolClient, sessionId: string, scenarioId: DemoScenarioId, replace = false, startingPoint: 'registration' | 'case-study' = 'case-study'): Promise<string> {
  const existing = await client.query<{ schema_name: string }>(
    'SELECT schema_name FROM public.demo_instances WHERE session_id = $1 AND scenario_id = $2', [sessionId, scenarioId]
  );
  if (existing.rows[0] && !replace) {
    // Add new private tables only. Existing evidence and historic case state are preserved.
    const quotedExisting = quoteDemoSchema(existing.rows[0].schema_name);
    for (const [table,file] of [['synthetic_documents','010_synthetic_documents.sql'],['contact_messages','012_contact_messages.sql']] as const) {
      if (!(await client.query('SELECT to_regclass($1) AS relation', [`${existing.rows[0].schema_name}.${table}`])).rows[0]?.relation) {
        await client.query('BEGIN');
        try { await client.query(`SET LOCAL search_path TO ${quotedExisting}`); await client.query(readFileSync(resolve(process.cwd(), 'migrations', file), 'utf8')); await client.query('COMMIT'); }
        catch (error) { await client.query('ROLLBACK'); throw error; }
      }
    }
    return existing.rows[0].schema_name;
  }
  const schema = `legado_demo_${randomUUID().replaceAll('-', '')}`;
  const quoted = quoteDemoSchema(schema);
  await client.query('BEGIN');
  try {
    await client.query(`CREATE SCHEMA ${quoted}`);
    await client.query(`SET LOCAL search_path TO ${quoted}`);
    const directory = resolve(process.cwd(), 'migrations');
    const migrations = readdirSync(directory)
      .filter(file => /^\d+_.+\.sql$/.test(file) && !file.endsWith('.down.sql'))
      .filter(file => !file.startsWith('003_') && !file.startsWith('007_') && !file.startsWith('009_') && !file.startsWith('011_'))
      .sort();
    for (const file of migrations) await client.query(readFileSync(resolve(directory, file), 'utf8'));
    const entryClock = new Date(); // New or explicitly restored scenario starts at the current real time.
    const workspace = await client.query<{workspace_name:string|null;active_actor_id:string}>('SELECT workspace_name, active_actor_id FROM public.demo_sessions WHERE id=$1',[sessionId]);
    const name = workspace.rows[0]?.workspace_name;
    if (name) {
      const bundle = fixturesForScenario(scenarioId, true, entryClock);
      bundle.holders = [{ id: 'hold-lab', syntheticName: name, syntheticDocRef: 'DOC-TITULAR-FICTICIO' }];
      bundle.structures=[]; bundle.beneficiaries=[]; bundle.guardians=[]; bundle.registryVersions=[];
      bundle.trustedPersons = [1,2,3].map(i=>({id:`wit-lab-${i}`,syntheticName:`Pessoa de confiança ${i}`,relationshipLabel:'Contato fictício',syntheticContactChannel:`CANAL-LAB-${i}`}));
      await seedDemoDataOnClient(client,bundle);
    } else await seedDemoDataOnClient(client, fixturesForScenario(scenarioId, startingPoint === 'registration', entryClock));
    await client.query(
      `INSERT INTO public.demo_instances (session_id, scenario_id, schema_name, starting_point)
       VALUES ($1, $2, $3, $4) ON CONFLICT (session_id, scenario_id)
       DO UPDATE SET schema_name = EXCLUDED.schema_name, starting_point = EXCLUDED.starting_point, clock_offset_hours=0, created_at = NOW()`,
      [sessionId, scenarioId, schema, startingPoint]
    );
    if (existing.rows[0]) {
      await client.query(`DROP SCHEMA ${quoteDemoSchema(existing.rows[0].schema_name)} CASCADE`);
    }
    await client.query('COMMIT');
    return schema;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

/** No business query in a request can fall back to the shared public demo fixtures. */
export async function withDemoSessionScope<T>(
  pool: Pool, sessionId: string,
  fn: (scopedPool: Pool, session: DemoSessionState) => Promise<T>
): Promise<T> {
  return withSessionLock(pool, sessionId, async client => {
    const scopedPool = poolForClient(client);
    const session = await getDemoSession(scopedPool, sessionId);
    await client.query('UPDATE public.demo_sessions SET updated_at = NOW() WHERE id = $1', [sessionId]);
    const schema = await createDemoInstance(client, sessionId, session.scenario.id);
    await client.query(`SET search_path TO ${quoteDemoSchema(schema)}`);
    return withWorkflowClock(new Date(session.clockNow), () => fn(scopedPool, session));
  });
}
