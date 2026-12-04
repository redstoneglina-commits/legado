import type { DestinationType, PayoutOptionType } from '../db/types.js';
import {
  DEFAULT_JURISDICTION_RULES,
  type JurisdictionRuleDefinition,
} from './ruleRegistry.js';

export interface JurisdictionEvaluationInput {
  structureJurisdictionCode: string;
  structureRuleVersion: string;
  beneficiaryJurisdictionCode: string;
  destinationRuleVersion: string;
  fictitiousAge: number;
  investmentMonths: number;
  registryVersionNumber: number;
  intendedOption?: PayoutOptionType;
  intendedDestinationType?: DestinationType;
}

export interface JurisdictionEvaluationResult {
  reproducible: true;
  ruleMapped: boolean;
  structureRuleCode: string;
  structureRuleVersion: string;
  destinationRuleCode: string;
  destinationRuleVersion: string;
  registryVersionNumber: number;
  confirmationQuorum: number;
  contestationWindowHours: number;
  requiresHumanReview: boolean;
  requiresGuardian: boolean;
  isMinor: boolean;
  allowedPortabilityDestinations: DestinationType[];
  redemptionAllowed: boolean;
  penaltyRateBps: number;
  intendedOptionAllowed: boolean;
  decisionHint: 'ELIGIBLE' | 'HUMAN_REVIEW' | 'REQUEST_DOCUMENTS';
  parametersApplied: {
    investmentMonths: number;
    penaltyThresholdMonths: number;
    minorMajorityAge: number;
    allowsPersonalWalletAtDestination: boolean;
  };
  reasons: string[];
}

/**
 * Motor determinístico de jurisdições fictícias (sem I/O, sem LLM, sem chamadas externas).
 * Avalia exclusivamente com base nas versões de regras congeladas fornecidas.
 */
export function evaluateJurisdictionRules(
  input: JurisdictionEvaluationInput,
  registry: Readonly<Record<string, JurisdictionRuleDefinition>> = DEFAULT_JURISDICTION_RULES
): JurisdictionEvaluationResult {
  const structureRule = registry[input.structureRuleVersion];
  const destinationRule = registry[input.destinationRuleVersion];

  if (
    !structureRule ||
    !destinationRule ||
    structureRule.jurisdictionCode !== input.structureJurisdictionCode ||
    destinationRule.jurisdictionCode !== input.beneficiaryJurisdictionCode
  ) {
    return {
      reproducible: true,
      ruleMapped: false,
      structureRuleCode: input.structureJurisdictionCode,
      structureRuleVersion: input.structureRuleVersion,
      destinationRuleCode: input.beneficiaryJurisdictionCode,
      destinationRuleVersion: input.destinationRuleVersion,
      registryVersionNumber: input.registryVersionNumber,
      confirmationQuorum: 2,
      contestationWindowHours: 0,
      requiresHumanReview: true,
      requiresGuardian: false,
      isMinor: input.fictitiousAge < 18,
      allowedPortabilityDestinations: [],
      redemptionAllowed: false,
      penaltyRateBps: 0,
      intendedOptionAllowed: false,
      decisionHint: 'REQUEST_DOCUMENTS',
      parametersApplied: {
        investmentMonths: input.investmentMonths,
        penaltyThresholdMonths: 0,
        minorMajorityAge: 18,
        allowsPersonalWalletAtDestination: false,
      },
      reasons: [
        `Regra ausente ou jurisdição não mapeada (${input.structureRuleVersion} -> ${input.destinationRuleVersion}). Comportamento conservador: encaminhar para revisão humana.`,
      ],
    };
  }

  const reasons: string[] = [];
  const isMinor = input.fictitiousAge < structureRule.minorMajorityAge;
  const requiresGuardian = isMinor;
  const requiresHumanReview = structureRule.requiresMandatoryAnalyst || isMinor;

  const penaltyRateBps =
    input.investmentMonths < structureRule.resgatePenaltyMonthsThreshold
      ? structureRule.resgatePenaltyRateBps
      : 0;

  reasons.push(
    `Estrutura ${structureRule.jurisdictionCode} (${structureRule.version}): quórum ${structureRule.confirmationQuorum}/3, prazo de contestação ${structureRule.contestationWindowHours}h.`
  );

  if (penaltyRateBps > 0) {
    reasons.push(
      `Investimento com ${input.investmentMonths} meses (< ${structureRule.resgatePenaltyMonthsThreshold} meses): penalidade fictícia de ${(penaltyRateBps / 100).toFixed(2)}% aplicável apenas em resgate.`
    );
  } else {
    reasons.push(
      `Investimento com ${input.investmentMonths} meses (≥ ${structureRule.resgatePenaltyMonthsThreshold} meses): penalidade de resgate 0%.`
    );
  }

  let allowedPortabilityDestinations: DestinationType[];
  let redemptionAllowed = true;

  if (isMinor) {
    allowedPortabilityDestinations = ['CUSTODIAL_SUBACCOUNT_SIMULATED'];
    redemptionAllowed = false;
    reasons.push(
      `Beneficiário menor (${input.fictitiousAge} anos < ${structureRule.minorMajorityAge}): recebimento direto bloqueado; exige guardião verificado, revisão humana e subconta custodial simulada.`
    );
  } else if (destinationRule.allowsPersonalWalletPortability) {
    allowedPortabilityDestinations = [
      'PERSONAL_WALLET_SIMULATED',
      'CUSTODIAL_LOCAL_SIMULATED',
    ];
    reasons.push(
      `Destino ${destinationRule.jurisdictionCode} (${destinationRule.version}): portabilidade permitida em carteira pessoal simulada ou conta custodial local.`
    );
  } else {
    allowedPortabilityDestinations = ['CUSTODIAL_LOCAL_SIMULATED'];
    reasons.push(
      `Destino ${destinationRule.jurisdictionCode} (${destinationRule.version}): carteira pessoal proibida; portabilidade permitida somente em conta custodial local simulada previamente aprovada.`
    );
  }

  let intendedOptionAllowed = true;
  if (input.intendedOption === 'PORTABILITY') {
    if (
      input.intendedDestinationType &&
      !allowedPortabilityDestinations.includes(input.intendedDestinationType)
    ) {
      intendedOptionAllowed = false;
      reasons.push(
        `Destino pretendido (${input.intendedDestinationType}) não é permitido pela regra de destino ${destinationRule.version}.`
      );
    }
  } else if (input.intendedOption === 'REDEMPTION' && !redemptionAllowed) {
    intendedOptionAllowed = false;
    reasons.push('Resgate direto não permitido para beneficiário menor de idade.');
  }

  const decisionHint = requiresHumanReview ? 'HUMAN_REVIEW' : 'ELIGIBLE';

  return {
    reproducible: true,
    ruleMapped: true,
    structureRuleCode: structureRule.jurisdictionCode,
    structureRuleVersion: structureRule.version,
    destinationRuleCode: destinationRule.jurisdictionCode,
    destinationRuleVersion: destinationRule.version,
    registryVersionNumber: input.registryVersionNumber,
    confirmationQuorum: structureRule.confirmationQuorum,
    contestationWindowHours: structureRule.contestationWindowHours,
    requiresHumanReview,
    requiresGuardian,
    isMinor,
    allowedPortabilityDestinations,
    redemptionAllowed,
    penaltyRateBps,
    intendedOptionAllowed,
    decisionHint,
    parametersApplied: {
      investmentMonths: input.investmentMonths,
      penaltyThresholdMonths: structureRule.resgatePenaltyMonthsThreshold,
      minorMajorityAge: structureRule.minorMajorityAge,
      allowsPersonalWalletAtDestination:
        destinationRule.allowsPersonalWalletPortability,
    },
    reasons,
  };
}

