import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateJurisdictionRules } from '../src/jurisdictions/jurisdictionEngine.js';
import {
  DEFAULT_JURISDICTION_RULES,
  type JurisdictionRuleDefinition,
} from '../src/jurisdictions/ruleRegistry.js';

describe('Motor Determinístico de Jurisdições A/B (Prompt 19)', () => {
  it('avalia matriz A->A, A->B, B->A e B->B corretamente', () => {
    const aa = evaluateJurisdictionRules({
      structureJurisdictionCode: 'LUMINA_A',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      beneficiaryJurisdictionCode: 'LUMINA_A',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      fictitiousAge: 29,
      investmentMonths: 8,
      registryVersionNumber: 2,
      intendedOption: 'PORTABILITY',
      intendedDestinationType: 'PERSONAL_WALLET_SIMULATED',
    });
    assert.equal(aa.requiresHumanReview, false);
    assert.equal(aa.penaltyRateBps, 200);
    assert.equal(aa.intendedOptionAllowed, true);

    const ab = evaluateJurisdictionRules({
      structureJurisdictionCode: 'LUMINA_A',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      beneficiaryJurisdictionCode: 'BRUMALIA_B',
      destinationRuleVersion: 'BRUMALIA_B@1.0.0',
      fictitiousAge: 34,
      investmentMonths: 8,
      registryVersionNumber: 2,
      intendedOption: 'PORTABILITY',
      intendedDestinationType: 'PERSONAL_WALLET_SIMULATED',
    });
    assert.equal(ab.intendedOptionAllowed, false);
    assert.deepEqual(ab.allowedPortabilityDestinations, ['CUSTODIAL_LOCAL_SIMULATED']);

    const ba = evaluateJurisdictionRules({
      structureJurisdictionCode: 'BRUMALIA_B',
      structureRuleVersion: 'BRUMALIA_B@1.0.0',
      beneficiaryJurisdictionCode: 'LUMINA_A',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      fictitiousAge: 38,
      investmentMonths: 18,
      registryVersionNumber: 2,
      intendedOption: 'PORTABILITY',
      intendedDestinationType: 'PERSONAL_WALLET_SIMULATED',
    });
    assert.equal(ba.requiresHumanReview, true);
    assert.equal(ba.penaltyRateBps, 400);
    assert.equal(ba.intendedOptionAllowed, true);

    const bb = evaluateJurisdictionRules({
      structureJurisdictionCode: 'BRUMALIA_B',
      structureRuleVersion: 'BRUMALIA_B@1.0.0',
      beneficiaryJurisdictionCode: 'BRUMALIA_B',
      destinationRuleVersion: 'BRUMALIA_B@1.0.0',
      fictitiousAge: 35,
      investmentMonths: 18,
      registryVersionNumber: 2,
      intendedOption: 'PORTABILITY',
      intendedDestinationType: 'PERSONAL_WALLET_SIMULATED',
    });
    assert.equal(bb.requiresHumanReview, true);
    assert.equal(bb.intendedOptionAllowed, false);
  });

  it('trata menor de idade, limiares de 12/24 meses, regra ausente e versionamento determinístico', () => {
    const minor = evaluateJurisdictionRules({
      structureJurisdictionCode: 'LUMINA_A',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      beneficiaryJurisdictionCode: 'LUMINA_A',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      fictitiousAge: 16,
      investmentMonths: 8,
      registryVersionNumber: 2,
      intendedOption: 'REDEMPTION',
    });
    assert.equal(minor.isMinor, true);
    assert.equal(minor.requiresGuardian, true);
    assert.equal(minor.requiresHumanReview, true);
    assert.equal(minor.redemptionAllowed, false);
    assert.equal(minor.intendedOptionAllowed, false);
    assert.deepEqual(minor.allowedPortabilityDestinations, ['CUSTODIAL_SUBACCOUNT_SIMULATED']);

    const lumina12m = evaluateJurisdictionRules({
      structureJurisdictionCode: 'LUMINA_A',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      beneficiaryJurisdictionCode: 'LUMINA_A',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      fictitiousAge: 30,
      investmentMonths: 12,
      registryVersionNumber: 1,
    });
    assert.equal(lumina12m.penaltyRateBps, 0);

    const brumalia24m = evaluateJurisdictionRules({
      structureJurisdictionCode: 'BRUMALIA_B',
      structureRuleVersion: 'BRUMALIA_B@1.0.0',
      beneficiaryJurisdictionCode: 'BRUMALIA_B',
      destinationRuleVersion: 'BRUMALIA_B@1.0.0',
      fictitiousAge: 30,
      investmentMonths: 24,
      registryVersionNumber: 1,
    });
    assert.equal(brumalia24m.penaltyRateBps, 0);

    const unknown = evaluateJurisdictionRules({
      structureJurisdictionCode: 'DESCONHECIDA_X',
      structureRuleVersion: 'DESCONHECIDA_X@1.0.0',
      beneficiaryJurisdictionCode: 'LUMINA_A',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      fictitiousAge: 30,
      investmentMonths: 10,
      registryVersionNumber: 1,
    });
    assert.equal(unknown.ruleMapped, false);
    assert.equal(unknown.decisionHint, 'REQUEST_DOCUMENTS');
    assert.equal(unknown.intendedOptionAllowed, false);

    // Versão antiga vs nova + determinismo
    const extendedRegistry: Record<string, JurisdictionRuleDefinition> = {
      ...DEFAULT_JURISDICTION_RULES,
      'LUMINA_A@2.0.0': {
        ...DEFAULT_JURISDICTION_RULES['LUMINA_A@1.0.0']!,
        version: 'LUMINA_A@2.0.0',
        resgatePenaltyRateBps: 500,
      },
    };
    const v1Run1 = evaluateJurisdictionRules(
      {
        structureJurisdictionCode: 'LUMINA_A',
        structureRuleVersion: 'LUMINA_A@1.0.0',
        beneficiaryJurisdictionCode: 'LUMINA_A',
        destinationRuleVersion: 'LUMINA_A@1.0.0',
        fictitiousAge: 30,
        investmentMonths: 8,
        registryVersionNumber: 1,
      },
      extendedRegistry
    );
    const v1Run2 = evaluateJurisdictionRules(
      {
        structureJurisdictionCode: 'LUMINA_A',
        structureRuleVersion: 'LUMINA_A@1.0.0',
        beneficiaryJurisdictionCode: 'LUMINA_A',
        destinationRuleVersion: 'LUMINA_A@1.0.0',
        fictitiousAge: 30,
        investmentMonths: 8,
        registryVersionNumber: 1,
      },
      extendedRegistry
    );
    assert.deepEqual(v1Run1, v1Run2);
    assert.equal(v1Run1.penaltyRateBps, 200);
  });
});

