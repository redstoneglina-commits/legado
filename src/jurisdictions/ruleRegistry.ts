export interface JurisdictionRuleDefinition {
  jurisdictionCode: string;
  version: string;
  displayName: string;
  confirmationQuorum: number;
  contestationWindowHours: number;
  requiresMandatoryAnalyst: boolean;
  minorMajorityAge: number;
  resgatePenaltyMonthsThreshold: number;
  resgatePenaltyRateBps: number;
  allowsPersonalWalletPortability: boolean;
}

export const DEFAULT_JURISDICTION_RULES: Readonly<
  Record<string, JurisdictionRuleDefinition>
> = {
  'LUMINA_A@1.0.0': {
    jurisdictionCode: 'LUMINA_A',
    version: 'LUMINA_A@1.0.0',
    displayName: 'República de Lúmina (Fictícia)',
    confirmationQuorum: 2,
    contestationWindowHours: 72,
    requiresMandatoryAnalyst: false,
    minorMajorityAge: 18,
    resgatePenaltyMonthsThreshold: 12,
    resgatePenaltyRateBps: 200,
    allowsPersonalWalletPortability: true,
  },
  'BRUMALIA_B@1.0.0': {
    jurisdictionCode: 'BRUMALIA_B',
    version: 'BRUMALIA_B@1.0.0',
    displayName: 'Federação de Brumália (Fictícia)',
    confirmationQuorum: 2,
    contestationWindowHours: 120,
    requiresMandatoryAnalyst: true,
    minorMajorityAge: 18,
    resgatePenaltyMonthsThreshold: 24,
    resgatePenaltyRateBps: 400,
    allowsPersonalWalletPortability: false,
  },
};

