import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { safeTestDatabaseUrl, cleanTestDemoSchemas } from './testDatabase.js';

loadEnvFile();
const connection=safeTestDatabaseUrl();
describe('Atualização pelo arquivo SQL para o banco anterior', {skip:!connection},()=>{
  let pool:Pool;
  let baselineDirectory:string;
  before(async()=>{
    pool=createDbPool(connection);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool,undefined,100);
    baselineDirectory=await mkdtemp(join(tmpdir(),'legado-baseline-'));
    for(const file of await readdir('migrations')){
      if(/^00[1-5]_.+\.sql$/.test(file)) await copyFile(resolve('migrations',file),join(baselineDirectory,file));
    }
    await migrateUp(pool,baselineDirectory);
    await pool.query("INSERT INTO holders(id,synthetic_name,synthetic_doc_ref) VALUES('preserved-holder','Titular preservado','FICTICIO-PRESERVADO')");
  });
  after(async()=>{await pool?.end();if(baselineDirectory)await rm(baselineDirectory,{recursive:true,force:true});});
  it('aplica migrations novas duas vezes sem perder dados ou repetir versões',async()=>{
    const sql=await readFile('ATUALIZAR_BANCO.sql','utf8');
    await pool.query(sql);
    await pool.query(sql);
    const migrations=await pool.query('SELECT version FROM schema_migrations');
    const files=(await readdir('migrations')).filter(f=>/^\d+_.+\.sql$/.test(f)&&!f.endsWith('.down.sql'));
    assert.equal(migrations.rows.length,files.length);
    assert.equal((await pool.query("SELECT id FROM holders WHERE id='preserved-holder'")).rows.length,1);
    assert.equal((await pool.query("SELECT to_regclass('public.demo_instances') AS name")).rows[0]?.name,'demo_instances');
    assert.equal((await migrateUp(pool)).length,0);
  });
});
