import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const directory=resolve('migrations');
const files=readdirSync(directory).filter(name=>/^\d+_.+\.sql$/.test(name)&&!name.endsWith('.down.sql')).sort();
const baseline=files.filter(name=>Number(name.slice(0,3))<=5).map(name=>name.slice(0,-4));
const updates=files.filter(name=>Number(name.slice(0,3))>5);
const lines=[
  '-- LEGADO 0.3.0 — atualização do banco da demonstração existente.',
  '-- Execute no editor SQL do PostgreSQL configurado em DATABASE_URL.',
  '-- Pré-requisito: migrations originais 001 a 005 já aplicadas.',
  '-- Este arquivo é idempotente, transacional e não apaga os dados existentes.',
  '-- Para instalação nova, use npm run migrate:up.',
  'BEGIN;',
  'SET LOCAL search_path TO public;',
  "SELECT pg_advisory_xact_lock(hashtext('legado:public:migrations'));",
  'DO $legado_guard$ BEGIN',
  "  IF to_regclass('public.schema_migrations') IS NULL THEN",
  "    RAISE EXCEPTION 'Banco sem migrations originais. Para instalar do zero, use npm run migrate:up.';",
  '  END IF;',
  `  IF (SELECT count(*) FROM public.schema_migrations WHERE version IN (${baseline.map(version=>`'${version}'`).join(',')})) <> ${baseline.length} THEN`,
  "    RAISE EXCEPTION 'As migrations originais 001 a 005 precisam estar aplicadas antes desta atualização.';",
  '  END IF;',
  'END $legado_guard$;',
];
for(const file of updates){
  const version=file.slice(0,-4);
  const tag=file.slice(0,3);
  const sql=readFileSync(resolve(directory,file),'utf8');
  if(sql.includes(`$legado_sql_${tag}$`)) throw new Error('Delimitador SQL inesperado.');
  lines.push('',`-- ${file}`,`DO $legado_migration_${tag}$ BEGIN`,
    `  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '${version}') THEN`,
    `    EXECUTE $legado_sql_${tag}$`,sql,`$legado_sql_${tag}$;`,
    `    INSERT INTO public.schema_migrations(version) VALUES ('${version}');`,
    '  END IF;',`END $legado_migration_${tag}$;`);
}
lines.push('','COMMIT;','-- Atualização concluída. As sessões privadas serão criadas ao entrar na demonstração.','');
writeFileSync(resolve('ATUALIZAR_BANCO.sql'),lines.join('\n'));
console.log(`ATUALIZAR_BANCO.sql gerado com ${updates.length} migrations incrementais.`);
