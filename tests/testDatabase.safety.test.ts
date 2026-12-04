import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { safeTestDatabaseUrl } from './testDatabase.js';

describe('Proteção dos testes destrutivos', () => {
  it('nunca utiliza DATABASE_URL como alternativa', () => {
    assert.equal(safeTestDatabaseUrl({ DATABASE_URL: 'postgres://localhost/production' }), undefined);
  });
  it('recusa banco de aplicação e o mesmo destino mesmo com credenciais diferentes', () => {
    assert.throws(() => safeTestDatabaseUrl({ TEST_DATABASE_URL: 'postgres://localhost/legado' }), /descartável/);
    assert.throws(() => safeTestDatabaseUrl({ TEST_DATABASE_URL: 'postgres://test:one@localhost/legado_test', DATABASE_URL: 'postgres://app:two@localhost:5432/legado_test' }), /mesmo banco/);
  });
  it('aceita apenas URL explícita de banco de testes separado', () => {
    const url = 'postgres://localhost/legado_test';
    assert.equal(safeTestDatabaseUrl({ TEST_DATABASE_URL: url, DATABASE_URL: 'postgres://localhost/legado' }), url);
  });
});
