import type { Pool, PoolClient } from 'pg';
import type { JurisdictionRuleDefinition } from './ruleRegistry.js';

interface StoredRuleRow {
  jurisdiction_code: string;
  version: string;
  display_name: string;
  confirmation_quorum: number;
  contestation_window_hours: number;
  requires_mandatory_analyst: boolean;
  minor_majority_age: number;
  resgate_penalty_months_threshold: number;
  resgate_penalty_rate_bps: number;
  allows_personal_wallet_portability: boolean;
}

/**
 * Loads all immutable versions, including inactive ones used by existing cases.
 * Selecting the current version is a separate operation at case creation.
 * The engine receives this explicit registry; an absent rule stays unmapped.
 */
export async function loadRuleRegistry(
  db: Pool | PoolClient
): Promise<Readonly<Record<string, JurisdictionRuleDefinition>>> {
  const result = await db.query<StoredRuleRow>(
    `SELECT jurisdiction_code, version, display_name, confirmation_quorum,
            contestation_window_hours, requires_mandatory_analyst,
            minor_majority_age, resgate_penalty_months_threshold,
            resgate_penalty_rate_bps, allows_personal_wallet_portability
     FROM jurisdiction_rule_sets ORDER BY version, jurisdiction_code`
  );
  const registry: Record<string, JurisdictionRuleDefinition> = Object.create(null);
  for (const row of result.rows) {
    // Fail closed if preexisting rows use an ambiguous version across countries.
    if (registry[row.version]) throw new Error('Versão de regra ambígua. Use código de jurisdição e versão únicos.');
    registry[row.version] = Object.freeze({
      jurisdictionCode: row.jurisdiction_code,
      version: row.version,
      displayName: row.display_name,
      confirmationQuorum: row.confirmation_quorum,
      contestationWindowHours: row.contestation_window_hours,
      requiresMandatoryAnalyst: row.requires_mandatory_analyst,
      minorMajorityAge: row.minor_majority_age,
      resgatePenaltyMonthsThreshold: row.resgate_penalty_months_threshold,
      resgatePenaltyRateBps: row.resgate_penalty_rate_bps,
      allowsPersonalWalletPortability: row.allows_personal_wallet_portability,
    });
  }
  return Object.freeze(registry);
}
