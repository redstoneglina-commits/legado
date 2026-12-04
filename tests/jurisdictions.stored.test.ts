import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import { evaluateJurisdictionRules } from '../src/jurisdictions/jurisdictionEngine.js';
import { loadRuleRegistry } from '../src/jurisdictions/storedRuleRegistry.js';
import { cleanTestDemoSchemas, safeTestDatabaseUrl } from './testDatabase.js';

loadEnvFile();
const connection = safeTestDatabaseUrl();

describe('Regras versionadas como fonte única', { skip: !connection }, () => {
  let pool: Pool;
  before(async () => {
    pool = createDbPool(connection);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
    await seedDemoData(pool);
  });
  after(async () => { await pool?.end(); });

  it('preserva parâmetros antigos e permite desativar uma versão para novos casos', async () => {
    await assert.rejects(
      pool.query("UPDATE jurisdiction_rule_sets SET resgate_penalty_rate_bps = 900 WHERE version = 'LUMINA_A@1.0.0'"),
      /imutáveis/
    );
    await assert.rejects(
      pool.query("DELETE FROM jurisdiction_rule_sets WHERE version = 'LUMINA_A@1.0.0'"),
      /imutáveis/
    );
    await pool.query("UPDATE jurisdiction_rule_sets SET is_active = FALSE WHERE version = 'LUMINA_A@1.0.0'");
    const rules = await loadRuleRegistry(pool);
    assert.equal(rules['LUMINA_A@1.0.0']?.resgatePenaltyRateBps, 200);
  });

  it('avalia nova jurisdição declarativa sem alterar código nem mudar casos antigos', async () => {
    await pool.query(`INSERT INTO jurisdiction_rule_sets (
      id, jurisdiction_code, version, display_name, contestation_window_hours,
      requires_mandatory_analyst, minor_majority_age, resgate_penalty_months_threshold,
      resgate_penalty_rate_bps, allows_personal_wallet_portability, rules_payload
    ) VALUES ('rule-aurora-1','AURORA_C','AURORA_C@1.0.0','Aurora fictícia',48,
      TRUE,18,6,150,FALSE,'{}'::jsonb)`);
    const rules = await loadRuleRegistry(pool);
    const result = evaluateJurisdictionRules({
      structureJurisdictionCode:'AURORA_C', structureRuleVersion:'AURORA_C@1.0.0',
      beneficiaryJurisdictionCode:'LUMINA_A', destinationRuleVersion:'LUMINA_A@1.0.0',
      fictitiousAge:30, investmentMonths:3, registryVersionNumber:1,
    }, rules);
    assert.equal(result.ruleMapped, true);
    assert.equal(result.contestationWindowHours,48);
    assert.equal(result.requiresHumanReview,true);
    assert.equal(result.penaltyRateBps,150);
    assert.equal(rules['LUMINA_A@1.0.0']?.resgatePenaltyRateBps,200);
    const missing = evaluateJurisdictionRules({
      structureJurisdictionCode:'AURORA_C', structureRuleVersion:'AURORA_C@2.0.0',
      beneficiaryJurisdictionCode:'LUMINA_A', destinationRuleVersion:'LUMINA_A@1.0.0',
      fictitiousAge:30, investmentMonths:3, registryVersionNumber:1,
    }, rules);
    assert.equal(missing.ruleMapped,false);
    assert.equal(missing.intendedOptionAllowed,false);
  });
});
