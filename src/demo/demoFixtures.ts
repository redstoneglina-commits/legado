import type {
  ActorRole,
  CaseState,
  ClaimState,
  DestinationType,
  EvidenceKind,
  FrozenRegistrySnapshot,
  IntegrityStatus,
  OpinionOutcome,
  PayoutOptionType,
  RegistryStatus,
  ValidationStatus,
  WitnessDecision,
} from '../db/types.js';

export interface DemoFixturesBundle {
  tag: 'DEMO_SYNTHETIC';
  jurisdictionRuleSets: Array<{
    id: string;
    jurisdictionCode: 'LUMINA_A' | 'BRUMALIA_B';
    version: string;
    displayName: string;
    contestationWindowHours: number;
    requiresMandatoryAnalyst: boolean;
    minorMajorityAge: number;
    resgatePenaltyMonthsThreshold: number;
    resgatePenaltyRateBps: number;
    allowsPersonalWalletPortability: boolean;
  }>;
  holders: Array<{
    id: string;
    syntheticName: string;
    syntheticDocRef: string;
  }>;
  structures: Array<{
    id: string;
    holderId: string;
    structureCode: string;
    jurisdictionCode: 'LUMINA_A' | 'BRUMALIA_B';
    totalCredits: string;
    investmentMonths: number;
  }>;
  beneficiaries: Array<{
    id: string;
    syntheticName: string;
    syntheticDocRef: string;
    residenceJurisdictionCode: 'LUMINA_A' | 'BRUMALIA_B';
    fictitiousAge: number;
    syntheticContactChannel: string;
  }>;
  trustedPersons: Array<{
    id: string;
    syntheticName: string;
    relationshipLabel: string;
    syntheticContactChannel: string;
  }>;
  guardians: Array<{
    id: string;
    syntheticName: string;
    syntheticDocRef: string;
    syntheticContactChannel: string;
  }>;
  registryVersions: Array<{
    id: string;
    structureId: string;
    versionNumber: number;
    finalStatus: RegistryStatus;
    instructionsNote: string;
    revocationReason: string | null;
    createdByActorId: string;
    allocations: Array<{
      id: string;
      beneficiaryId: string;
      percentage: number;
      unawareOfInvestment: boolean;
      instructionNote: string;
    }>;
    trustedPersonIds: [string, string, string];
  }>;
  cases: Array<{
    id: string;
    structureId: string;
    registryVersionId: string;
    structureRuleSetId: string;
    structureJurisdictionCode: 'LUMINA_A' | 'BRUMALIA_B';
    structureRuleVersion: string;
    frozenSnapshot: FrozenRegistrySnapshot;
    state: CaseState;
    reportedByActorId: string;
    reportedByRole: ActorRole;
    contestationDeadlineAt: string;
    reportedAt?: string;
    eventValidatedAt?: string;
  }>;
  claims: Array<{
    id: string;
    caseId: string;
    beneficiaryId: string;
    state: ClaimState;
    unawareOfInvestment: boolean;
    referenceCode: string;
    destinationJurisdictionCode: 'LUMINA_A' | 'BRUMALIA_B';
    destinationRuleSetId: string;
    destinationRuleVersion: string;
    snapshotPercentage: string;
    snapshotGrossCredits: string;
    isMinorAtOpen: boolean;
    identityVerifiedByActorId: string | null;
  }>;
  evidences: Array<{
    id: string;
    caseId: string;
    claimId: string | null;
    evidenceKind: EvidenceKind;
    syntheticLabel: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO';
    documentCode: string;
    declaredHash: string;
    computedHash: string;
    integrityStatus: IntegrityStatus;
    validationStatus: ValidationStatus;
    submittedByActorId: string;
    validatedByActorId: string | null;
    metadataRedacted: Record<string, unknown>;
  }>;
  guardianLinks: Array<{
    id: string;
    caseId: string;
    claimId: string;
    beneficiaryId: string;
    guardianId: string;
    evidenceId: string;
    validationStatus: 'PENDING' | 'HUMAN_VERIFIED' | 'REJECTED';
  }>;
  witnessConfirmations: Array<{
    id: string;
    caseId: string;
    trustedPersonId: string;
    decision: WitnessDecision;
    channel: string;
    submittedByActorId: string;
    notes: string;
  }>;
  contestations: Array<{
    id: string;
    caseId: string;
    claimId: string | null;
    openedByActorId: string;
    openedByRole: ActorRole;
    reason: string;
    evidenceId: string;
    status: 'OPEN' | 'RESOLVED_DISMISSED' | 'RESOLVED_UPHELD' | 'RESOLVED_NEEDS_EVIDENCE';
  }>;
  complianceOpinions: Array<{
    id: string;
    caseId: string;
    claimId: string | null;
    outcome: OpinionOutcome;
    rationale: string;
    pendingItems: string[];
    humanLegalNote: string;
    structureRuleCode: string;
    structureRuleVersion: string;
    destinationRuleCode: string;
    destinationRuleVersion: string;
    issuedByActorId: string;
    issuedByRole: ActorRole;
    isDeterministicAuto: boolean;
  }>;
  choices: Array<{
    id: string;
    caseId: string;
    claimId: string;
    optionType: PayoutOptionType;
    destinationType: DestinationType;
    destinationRef: string;
    chosenByActorId: string;
    chosenByRole: ActorRole;
  }>;
  executions: Array<{
    id: string;
    caseId: string;
    beneficiaryId: string;
    claimId: string;
    choiceId: string;
    opinionId: string;
    executionType: PayoutOptionType;
    idempotencyKey: string;
    grossCredits: string;
    penaltyRateBps: number;
    penaltyCredits: string;
    netCredits: string;
    structureRuleVersion: string;
    destinationRuleVersion: string;
    approvedByActorId: string | null;
    executedByActorId: string;
  }>;
}

export const DEMO_FIXTURES: DemoFixturesBundle = {
  tag: 'DEMO_SYNTHETIC',
  jurisdictionRuleSets: [
    {
      id: 'rule-lumina-v1',
      jurisdictionCode: 'LUMINA_A',
      version: 'LUMINA_A@1.0.0',
      displayName: 'República de Lúmina (Fictícia — DEMO)',
      contestationWindowHours: 72,
      requiresMandatoryAnalyst: false,
      minorMajorityAge: 18,
      resgatePenaltyMonthsThreshold: 12,
      resgatePenaltyRateBps: 200,
      allowsPersonalWalletPortability: true,
    },
    {
      id: 'rule-brumalia-v1',
      jurisdictionCode: 'BRUMALIA_B',
      version: 'BRUMALIA_B@1.0.0',
      displayName: 'Federação de Brumália (Fictícia — DEMO)',
      contestationWindowHours: 120,
      requiresMandatoryAnalyst: true,
      minorMajorityAge: 18,
      resgatePenaltyMonthsThreshold: 24,
      resgatePenaltyRateBps: 400,
      allowsPersonalWalletPortability: false,
    },
  ],
  holders: [
    {
      id: 'hold-oliv-01',
      syntheticName: 'Helena Oliveira [DEMO]',
      syntheticDocRef: 'SYNTHETIC-DOC-HOLD-OLIV-01',
    },
    {
      id: 'hold-nasc-01',
      syntheticName: 'Augusto Nascimento [DEMO]',
      syntheticDocRef: 'SYNTHETIC-DOC-HOLD-NASC-01',
    },
  ],
  structures: [
    {
      id: 'str-oliv-001',
      holderId: 'hold-oliv-01',
      structureCode: 'EST-OLIV-001',
      jurisdictionCode: 'LUMINA_A',
      totalCredits: '100000.00',
      investmentMonths: 8,
    },
    {
      id: 'str-nasc-002',
      holderId: 'hold-nasc-01',
      structureCode: 'EST-NASC-002',
      jurisdictionCode: 'BRUMALIA_B',
      totalCredits: '80000.00',
      investmentMonths: 18,
    },
  ],
  beneficiaries: [
    {
      id: 'ben-oliv-bruno',
      syntheticName: 'Bruno Oliveira [DEMO]',
      syntheticDocRef: 'SYNTHETIC-DOC-BEN-OLIV-BRUNO',
      residenceJurisdictionCode: 'LUMINA_A',
      fictitiousAge: 29,
      syntheticContactChannel: 'canal-demo://oliv/bruno',
    },
    {
      id: 'ben-oliv-julia',
      syntheticName: 'Júlia Oliveira [DEMO]',
      syntheticDocRef: 'SYNTHETIC-DOC-BEN-OLIV-JULIA',
      residenceJurisdictionCode: 'LUMINA_A',
      fictitiousAge: 16,
      syntheticContactChannel: 'canal-demo://oliv/julia',
    },
    {
      id: 'ben-oliv-rafael',
      syntheticName: 'Rafael Oliveira [DEMO]',
      syntheticDocRef: 'SYNTHETIC-DOC-BEN-OLIV-RAFAEL',
      residenceJurisdictionCode: 'BRUMALIA_B',
      fictitiousAge: 34,
      syntheticContactChannel: 'canal-demo://oliv/rafael',
    },
    {
      id: 'ben-nasc-camila',
      syntheticName: 'Camila Nascimento [DEMO]',
      syntheticDocRef: 'SYNTHETIC-DOC-BEN-NASC-CAMILA',
      residenceJurisdictionCode: 'LUMINA_A',
      fictitiousAge: 38,
      syntheticContactChannel: 'canal-demo://nasc/camila',
    },
    {
      id: 'ben-nasc-pedro',
      syntheticName: 'Pedro Nascimento [DEMO]',
      syntheticDocRef: 'SYNTHETIC-DOC-BEN-NASC-PEDRO',
      residenceJurisdictionCode: 'BRUMALIA_B',
      fictitiousAge: 35,
      syntheticContactChannel: 'canal-demo://nasc/pedro',
    },
  ],
  trustedPersons: [
    {
      id: 'wit-oliv-01',
      syntheticName: 'Beatriz Mendes [DEMO]',
      relationshipLabel: 'Amiga da família (sintética)',
      syntheticContactChannel: 'canal-demo://oliv/wit-01',
    },
    {
      id: 'wit-oliv-02',
      syntheticName: 'Carlos Tavares [DEMO]',
      relationshipLabel: 'Contador fictício',
      syntheticContactChannel: 'canal-demo://oliv/wit-02',
    },
    {
      id: 'wit-oliv-03',
      syntheticName: 'Sônia Prado [DEMO]',
      relationshipLabel: 'Vizinha cadastrada (sintética)',
      syntheticContactChannel: 'canal-demo://oliv/wit-03',
    },
    {
      id: 'wit-nasc-01',
      syntheticName: 'Ricardo Leme [DEMO]',
      relationshipLabel: 'Ex-sócio fictício',
      syntheticContactChannel: 'canal-demo://nasc/wit-01',
    },
    {
      id: 'wit-nasc-02',
      syntheticName: 'Marina Couto [DEMO]',
      relationshipLabel: 'Conselheira familiar (sintética)',
      syntheticContactChannel: 'canal-demo://nasc/wit-02',
    },
    {
      id: 'wit-nasc-03',
      syntheticName: 'Eduardo Vasques [DEMO]',
      relationshipLabel: 'Administrador de confiança (sintético)',
      syntheticContactChannel: 'canal-demo://nasc/wit-03',
    },
  ],
  guardians: [
    {
      id: 'grd-oliv-marta',
      syntheticName: 'Marta Oliveira [DEMO]',
      syntheticDocRef: 'SYNTHETIC-DOC-GRD-OLIV-MARTA',
      syntheticContactChannel: 'canal-demo://oliv/marta',
    },
  ],
  registryVersions: [
    {
      id: 'reg-oliv-v1',
      structureId: 'str-oliv-001',
      versionNumber: 1,
      finalStatus: 'SUPERSEDED',
      instructionsNote: 'DEMO: Versão inicial (Bruno 50%, Júlia 50%)',
      revocationReason: 'Substituída pela versão 2',
      createdByActorId: 'hold-oliv-01',
      allocations: [
        {
          id: 'alloc-oliv-v1-bruno',
          beneficiaryId: 'ben-oliv-bruno',
          percentage: 50,
          unawareOfInvestment: false,
          instructionNote: 'DEMO v1',
        },
        {
          id: 'alloc-oliv-v1-julia',
          beneficiaryId: 'ben-oliv-julia',
          percentage: 50,
          unawareOfInvestment: false,
          instructionNote: 'DEMO v1 (menor)',
        },
      ],
      trustedPersonIds: ['wit-oliv-01', 'wit-oliv-02', 'wit-oliv-03'],
    },
    {
      id: 'reg-oliv-v2',
      structureId: 'str-oliv-001',
      versionNumber: 2,
      finalStatus: 'FROZEN_FOR_CASE',
      instructionsNote: 'DEMO: Versão 2 ativa congelada no caso Oliveira',
      revocationReason: null,
      createdByActorId: 'hold-oliv-01',
      allocations: [
        {
          id: 'alloc-oliv-v2-bruno',
          beneficiaryId: 'ben-oliv-bruno',
          percentage: 45,
          unawareOfInvestment: false,
          instructionNote: 'Portabilidade em Lúmina',
        },
        {
          id: 'alloc-oliv-v2-julia',
          beneficiaryId: 'ben-oliv-julia',
          percentage: 35,
          unawareOfInvestment: false,
          instructionNote: 'Menor com guardiã Marta Oliveira',
        },
        {
          id: 'alloc-oliv-v2-rafael',
          beneficiaryId: 'ben-oliv-rafael',
          percentage: 20,
          unawareOfInvestment: true,
          instructionNote: 'Desconhecia o investimento — comunicação neutra',
        },
      ],
      trustedPersonIds: ['wit-oliv-01', 'wit-oliv-02', 'wit-oliv-03'],
    },
    {
      id: 'reg-nasc-v1',
      structureId: 'str-nasc-002',
      versionNumber: 1,
      finalStatus: 'SUPERSEDED',
      instructionsNote: 'DEMO: Versão inicial (Camila 50%, Pedro 50%)',
      revocationReason: 'Substituída pela versão 2',
      createdByActorId: 'hold-nasc-01',
      allocations: [
        {
          id: 'alloc-nasc-v1-camila',
          beneficiaryId: 'ben-nasc-camila',
          percentage: 50,
          unawareOfInvestment: false,
          instructionNote: 'DEMO v1',
        },
        {
          id: 'alloc-nasc-v1-pedro',
          beneficiaryId: 'ben-nasc-pedro',
          percentage: 50,
          unawareOfInvestment: false,
          instructionNote: 'DEMO v1',
        },
      ],
      trustedPersonIds: ['wit-nasc-01', 'wit-nasc-02', 'wit-nasc-03'],
    },
    {
      id: 'reg-nasc-v2',
      structureId: 'str-nasc-002',
      versionNumber: 2,
      finalStatus: 'FROZEN_FOR_CASE',
      instructionsNote: 'DEMO: Versão 2 congelada e contestada por Pedro',
      revocationReason: null,
      createdByActorId: 'hold-nasc-01',
      allocations: [
        {
          id: 'alloc-nasc-v2-camila',
          beneficiaryId: 'ben-nasc-camila',
          percentage: 70,
          unawareOfInvestment: false,
          instructionNote: 'Adulta em Lúmina',
        },
        {
          id: 'alloc-nasc-v2-pedro',
          beneficiaryId: 'ben-nasc-pedro',
          percentage: 30,
          unawareOfInvestment: false,
          instructionNote: 'Adulto em Brumália — contesta v1 -> v2',
        },
      ],
      trustedPersonIds: ['wit-nasc-01', 'wit-nasc-02', 'wit-nasc-03'],
    },
  ],
  cases: [
    {
      id: 'case-oliv-001',
      structureId: 'str-oliv-001',
      registryVersionId: 'reg-oliv-v2',
      structureRuleSetId: 'rule-lumina-v1',
      structureJurisdictionCode: 'LUMINA_A',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      frozenSnapshot: {
        registryVersionId: 'reg-oliv-v2',
        versionNumber: 2,
        structureId: 'str-oliv-001',
        structureCode: 'EST-OLIV-001',
        structureJurisdictionCode: 'LUMINA_A',
        totalCredits: '100000.00',
        investmentMonths: 8,
        allocations: [
          {
            beneficiaryId: 'ben-oliv-bruno',
            syntheticName: 'Bruno Oliveira [DEMO]',
            residenceJurisdictionCode: 'LUMINA_A',
            fictitiousAge: 29,
            percentage: '45.00',
            unawareOfInvestment: false,
          },
          {
            beneficiaryId: 'ben-oliv-julia',
            syntheticName: 'Júlia Oliveira [DEMO]',
            residenceJurisdictionCode: 'LUMINA_A',
            fictitiousAge: 16,
            percentage: '35.00',
            unawareOfInvestment: false,
          },
          {
            beneficiaryId: 'ben-oliv-rafael',
            syntheticName: 'Rafael Oliveira [DEMO]',
            residenceJurisdictionCode: 'BRUMALIA_B',
            fictitiousAge: 34,
            percentage: '20.00',
            unawareOfInvestment: true,
          },
        ],
        trustedPersons: [
          { witnessId: 'wit-oliv-01', syntheticName: 'Beatriz Mendes [DEMO]', slotOrder: 1 },
          { witnessId: 'wit-oliv-02', syntheticName: 'Carlos Tavares [DEMO]', slotOrder: 2 },
          { witnessId: 'wit-oliv-03', syntheticName: 'Sônia Prado [DEMO]', slotOrder: 3 },
        ],
      },
      state: 'APPROVED',
      reportedByActorId: 'wit-oliv-01',
      reportedByRole: 'TRUSTED_PERSON',
      contestationDeadlineAt: '2026-11-25T12:00:00.000Z',
    },
    {
      id: 'case-nasc-002',
      structureId: 'str-nasc-002',
      registryVersionId: 'reg-nasc-v2',
      structureRuleSetId: 'rule-brumalia-v1',
      structureJurisdictionCode: 'BRUMALIA_B',
      structureRuleVersion: 'BRUMALIA_B@1.0.0',
      frozenSnapshot: {
        registryVersionId: 'reg-nasc-v2',
        versionNumber: 2,
        structureId: 'str-nasc-002',
        structureCode: 'EST-NASC-002',
        structureJurisdictionCode: 'BRUMALIA_B',
        totalCredits: '80000.00',
        investmentMonths: 18,
        allocations: [
          {
            beneficiaryId: 'ben-nasc-camila',
            syntheticName: 'Camila Nascimento [DEMO]',
            residenceJurisdictionCode: 'LUMINA_A',
            fictitiousAge: 38,
            percentage: '70.00',
            unawareOfInvestment: false,
          },
          {
            beneficiaryId: 'ben-nasc-pedro',
            syntheticName: 'Pedro Nascimento [DEMO]',
            residenceJurisdictionCode: 'BRUMALIA_B',
            fictitiousAge: 35,
            percentage: '30.00',
            unawareOfInvestment: false,
          },
        ],
        trustedPersons: [
          { witnessId: 'wit-nasc-01', syntheticName: 'Ricardo Leme [DEMO]', slotOrder: 1 },
          { witnessId: 'wit-nasc-02', syntheticName: 'Marina Couto [DEMO]', slotOrder: 2 },
          { witnessId: 'wit-nasc-03', syntheticName: 'Eduardo Vasques [DEMO]', slotOrder: 3 },
        ],
      },
      state: 'CONTESTED',
      reportedByActorId: 'adv-demo-01',
      reportedByRole: 'ADVISOR',
      contestationDeadlineAt: '2026-12-08T12:00:00.000Z',
    },
  ],
  claims: [
    {
      id: 'claim-oliv-bruno',
      caseId: 'case-oliv-001',
      beneficiaryId: 'ben-oliv-bruno',
      state: 'EXECUTED_PORTABILITY',
      unawareOfInvestment: false,
      referenceCode: 'REF-OLIV-BRU-2026',
      destinationJurisdictionCode: 'LUMINA_A',
      destinationRuleSetId: 'rule-lumina-v1',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      snapshotPercentage: '45.00',
      snapshotGrossCredits: '45000.00',
      isMinorAtOpen: false,
      identityVerifiedByActorId: 'ana-demo-01',
    },
    {
      id: 'claim-oliv-julia',
      caseId: 'case-oliv-001',
      beneficiaryId: 'ben-oliv-julia',
      state: 'GUARDIAN_REVIEW_PENDING',
      unawareOfInvestment: false,
      referenceCode: 'REF-OLIV-JUL-2026',
      destinationJurisdictionCode: 'LUMINA_A',
      destinationRuleSetId: 'rule-lumina-v1',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      snapshotPercentage: '35.00',
      snapshotGrossCredits: '35000.00',
      isMinorAtOpen: true,
      identityVerifiedByActorId: 'ana-demo-01',
    },
    {
      id: 'claim-oliv-rafael',
      caseId: 'case-oliv-001',
      beneficiaryId: 'ben-oliv-rafael',
      state: 'EXECUTED_REDEMPTION',
      unawareOfInvestment: true,
      referenceCode: 'REF-OLIV-RAF-2026',
      destinationJurisdictionCode: 'BRUMALIA_B',
      destinationRuleSetId: 'rule-brumalia-v1',
      destinationRuleVersion: 'BRUMALIA_B@1.0.0',
      snapshotPercentage: '20.00',
      snapshotGrossCredits: '20000.00',
      isMinorAtOpen: false,
      identityVerifiedByActorId: 'ana-demo-01',
    },
    {
      id: 'claim-nasc-camila',
      caseId: 'case-nasc-002',
      beneficiaryId: 'ben-nasc-camila',
      state: 'BLOCKED',
      unawareOfInvestment: false,
      referenceCode: 'REF-NASC-CAM-2026',
      destinationJurisdictionCode: 'LUMINA_A',
      destinationRuleSetId: 'rule-lumina-v1',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      snapshotPercentage: '70.00',
      snapshotGrossCredits: '56000.00',
      isMinorAtOpen: false,
      identityVerifiedByActorId: 'ana-demo-01',
    },
    {
      id: 'claim-nasc-pedro',
      caseId: 'case-nasc-002',
      beneficiaryId: 'ben-nasc-pedro',
      state: 'BLOCKED',
      unawareOfInvestment: false,
      referenceCode: 'REF-NASC-PED-2026',
      destinationJurisdictionCode: 'BRUMALIA_B',
      destinationRuleSetId: 'rule-brumalia-v1',
      destinationRuleVersion: 'BRUMALIA_B@1.0.0',
      snapshotPercentage: '30.00',
      snapshotGrossCredits: '24000.00',
      isMinorAtOpen: false,
      identityVerifiedByActorId: 'ana-demo-01',
    },
  ],
  evidences: [
    {
      id: 'evd-oliv-evt-001',
      caseId: 'case-oliv-001',
      claimId: null,
      evidenceKind: 'EVENT',
      syntheticLabel: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO',
      documentCode: 'DOC-EVT-OLIV-2026-001',
      declaredHash: 'demo-hash-evt-oliv-001',
      computedHash: 'demo-hash-evt-oliv-001',
      integrityStatus: 'VERIFIED',
      validationStatus: 'VALIDATED',
      submittedByActorId: 'wit-oliv-01',
      validatedByActorId: 'ana-demo-01',
      metadataRedacted: { fixture: 'DEMO_SYNTHETIC', kind: 'event' },
    },
    {
      id: 'evd-oliv-raf-001',
      caseId: 'case-oliv-001',
      claimId: 'claim-oliv-rafael',
      evidenceKind: 'IDENTITY',
      syntheticLabel: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO',
      documentCode: 'DOC-ID-OLIV-RAF-001',
      declaredHash: 'demo-hash-id-raf-001',
      computedHash: 'demo-hash-id-raf-001',
      integrityStatus: 'VERIFIED',
      validationStatus: 'VALIDATED',
      submittedByActorId: 'ben-oliv-rafael',
      validatedByActorId: 'ana-demo-01',
      metadataRedacted: { fixture: 'DEMO_SYNTHETIC', referenceCode: 'REF-OLIV-RAF-2026' },
    },
    {
      id: 'evd-oliv-jul-grd-001',
      caseId: 'case-oliv-001',
      claimId: 'claim-oliv-julia',
      evidenceKind: 'GUARDIAN',
      syntheticLabel: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO',
      documentCode: 'DOC-GRD-OLIV-JUL-001',
      declaredHash: 'demo-hash-grd-jul-001',
      computedHash: 'demo-hash-grd-jul-001',
      integrityStatus: 'VERIFIED',
      validationStatus: 'HUMAN_REVIEW_REQUIRED',
      submittedByActorId: 'grd-oliv-marta',
      validatedByActorId: null,
      metadataRedacted: { fixture: 'DEMO_SYNTHETIC', requiresGuardianHumanReview: true },
    },
    {
      id: 'evd-nasc-evt-001',
      caseId: 'case-nasc-002',
      claimId: null,
      evidenceKind: 'EVENT',
      syntheticLabel: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO',
      documentCode: 'DOC-EVT-NASC-2026-001',
      declaredHash: 'demo-hash-evt-nasc-001',
      computedHash: 'demo-hash-evt-nasc-001',
      integrityStatus: 'VERIFIED',
      validationStatus: 'VALIDATED',
      submittedByActorId: 'adv-demo-01',
      validatedByActorId: 'ana-demo-01',
      metadataRedacted: { fixture: 'DEMO_SYNTHETIC', kind: 'event' },
    },
    {
      id: 'evd-nasc-cnt-001',
      caseId: 'case-nasc-002',
      claimId: 'claim-nasc-pedro',
      evidenceKind: 'CONTESTATION',
      syntheticLabel: 'DOCUMENTO FICTÍCIO — NÃO VÁLIDO',
      documentCode: 'DOC-CNT-NASC-PED-001',
      declaredHash: 'demo-hash-cnt-ped-001',
      computedHash: 'demo-hash-cnt-ped-001',
      integrityStatus: 'VERIFIED',
      validationStatus: 'HUMAN_REVIEW_REQUIRED',
      submittedByActorId: 'ben-nasc-pedro',
      validatedByActorId: null,
      metadataRedacted: { fixture: 'DEMO_SYNTHETIC', disputedTransition: 'v1->v2' },
    },
  ],
  guardianLinks: [
    {
      id: 'grd-link-oliv-julia',
      caseId: 'case-oliv-001',
      claimId: 'claim-oliv-julia',
      beneficiaryId: 'ben-oliv-julia',
      guardianId: 'grd-oliv-marta',
      evidenceId: 'evd-oliv-jul-grd-001',
      validationStatus: 'PENDING',
    },
  ],
  witnessConfirmations: [
    {
      id: 'conf-oliv-01',
      caseId: 'case-oliv-001',
      trustedPersonId: 'wit-oliv-01',
      decision: 'CONFIRM',
      channel: 'canal-demo://oliv/wit-01',
      submittedByActorId: 'wit-oliv-01',
      notes: 'DEMO: Confirmação 1/2',
    },
    {
      id: 'conf-oliv-02',
      caseId: 'case-oliv-001',
      trustedPersonId: 'wit-oliv-02',
      decision: 'CONFIRM',
      channel: 'canal-demo://oliv/wit-02',
      submittedByActorId: 'wit-oliv-02',
      notes: 'DEMO: Confirmação 2/2',
    },
    {
      id: 'conf-nasc-01',
      caseId: 'case-nasc-002',
      trustedPersonId: 'wit-nasc-01',
      decision: 'CONFIRM',
      channel: 'canal-demo://nasc/wit-01',
      submittedByActorId: 'wit-nasc-01',
      notes: 'DEMO: Confirmação 1/2 antes da contestação',
    },
    {
      id: 'conf-nasc-02',
      caseId: 'case-nasc-002',
      trustedPersonId: 'wit-nasc-02',
      decision: 'CONFIRM',
      channel: 'canal-demo://nasc/wit-02',
      submittedByActorId: 'wit-nasc-02',
      notes: 'DEMO: Confirmação 2/2 antes da contestação',
    },
  ],
  contestations: [
    {
      id: 'cont-nasc-001',
      caseId: 'case-nasc-002',
      claimId: 'claim-nasc-pedro',
      openedByActorId: 'ben-nasc-pedro',
      openedByRole: 'BENEFICIARY',
      reason: 'Contesta alteração da versão 1 (50%/50%) para a versão 2 (70%/30%) dentro da janela fictícia de 5 dias.',
      evidenceId: 'evd-nasc-cnt-001',
      status: 'OPEN',
    },
  ],
  complianceOpinions: [
    {
      id: 'op-oliv-bruno',
      caseId: 'case-oliv-001',
      claimId: 'claim-oliv-bruno',
      outcome: 'APPROVE',
      rationale: 'DEMO: Adulto residente em LUMINA_A, documentos sintéticos consistentes, 2-de-3 confirmados e prazo encerrado.',
      pendingItems: [],
      humanLegalNote: 'No mundo real dependeria de conferência cartorial oficial de óbito e validação jurídica aplicável.',
      structureRuleCode: 'LUMINA_A',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      destinationRuleCode: 'LUMINA_A',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      issuedByActorId: 'ana-demo-01',
      issuedByRole: 'ANALYST',
      isDeterministicAuto: false,
    },
    {
      id: 'op-oliv-rafael',
      caseId: 'case-oliv-001',
      claimId: 'claim-oliv-rafael',
      outcome: 'APPROVE',
      rationale: 'DEMO: Beneficiário inicialmente desconhecia o investimento; concluiu verificação por REF-OLIV-RAF-2026 e escolheu resgate com penalidade fictícia de 2% (< 12 meses em LUMINA_A).',
      pendingItems: [],
      humanLegalNote: 'No mundo real dependeria de confirmação jurídica e tributária formal antes da liquidação.',
      structureRuleCode: 'LUMINA_A',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      destinationRuleCode: 'BRUMALIA_B',
      destinationRuleVersion: 'BRUMALIA_B@1.0.0',
      issuedByActorId: 'ana-demo-01',
      issuedByRole: 'ANALYST',
      isDeterministicAuto: false,
    },
    {
      id: 'op-oliv-julia',
      caseId: 'case-oliv-001',
      claimId: 'claim-oliv-julia',
      outcome: 'REQUEST_DOCUMENTS',
      rationale: 'DEMO: Beneficiária menor (16 anos) não pode receber diretamente; aguarda revisão humana da guardiã Marta Oliveira e destinação para subconta custodial simulada.',
      pendingItems: ['Validação humana do termo sintético de guarda (DOC-GRD-OLIV-JUL-001)'],
      humanLegalNote: 'No mundo real exige homologação judicial de guarda/tutela.',
      structureRuleCode: 'LUMINA_A',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      destinationRuleCode: 'LUMINA_A',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      issuedByActorId: 'ana-demo-01',
      issuedByRole: 'ANALYST',
      isDeterministicAuto: false,
    },
  ],
  choices: [
    {
      id: 'choice-oliv-bruno',
      caseId: 'case-oliv-001',
      claimId: 'claim-oliv-bruno',
      optionType: 'PORTABILITY',
      destinationType: 'PERSONAL_WALLET_SIMULATED',
      destinationRef: 'wallet-demo-oliv-bruno',
      chosenByActorId: 'ben-oliv-bruno',
      chosenByRole: 'BENEFICIARY',
    },
    {
      id: 'choice-oliv-rafael',
      caseId: 'case-oliv-001',
      claimId: 'claim-oliv-rafael',
      optionType: 'REDEMPTION',
      destinationType: 'REDEMPTION_SIMULATED',
      destinationRef: 'resgate-demo-oliv-rafael',
      chosenByActorId: 'ben-oliv-rafael',
      chosenByRole: 'BENEFICIARY',
    },
  ],
  executions: [
    {
      id: 'exec-oliv-bruno',
      caseId: 'case-oliv-001',
      beneficiaryId: 'ben-oliv-bruno',
      claimId: 'claim-oliv-bruno',
      choiceId: 'choice-oliv-bruno',
      opinionId: 'op-oliv-bruno',
      executionType: 'PORTABILITY',
      idempotencyKey: 'demo-idem-oliv-bruno-port',
      grossCredits: '45000.00',
      penaltyRateBps: 0,
      penaltyCredits: '0.00',
      netCredits: '45000.00',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      destinationRuleVersion: 'LUMINA_A@1.0.0',
      approvedByActorId: 'ana-demo-01',
      executedByActorId: 'exec-demo-01',
    },
    {
      id: 'exec-oliv-rafael',
      caseId: 'case-oliv-001',
      beneficiaryId: 'ben-oliv-rafael',
      claimId: 'claim-oliv-rafael',
      choiceId: 'choice-oliv-rafael',
      opinionId: 'op-oliv-rafael',
      executionType: 'REDEMPTION',
      idempotencyKey: 'demo-idem-oliv-rafael-red',
      grossCredits: '20000.00',
      penaltyRateBps: 200,
      penaltyCredits: '400.00',
      netCredits: '19600.00',
      structureRuleVersion: 'LUMINA_A@1.0.0',
      destinationRuleVersion: 'BRUMALIA_B@1.0.0',
      approvedByActorId: 'ana-demo-01',
      executedByActorId: 'exec-demo-01',
    },
  ],
};

export class DemoFixtureIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DemoFixtureIntegrityError';
  }
}

const REAL_PII_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'cpf-format', regex: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/ },
  { label: 'email-format', regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  { label: 'phone-format', regex: /\+\d{2}\s?\(?\d{2}\)?\s?\d{4,5}-\d{4}/ },
  { label: 'postgres-uri', regex: /postgres(?:ql)?:\/\/[^\s]+:[^\s]+@/i },
];

function scanForNonSyntheticStrings(value: unknown, path: string): void {
  if (typeof value === 'string') {
    for (const pat of REAL_PII_PATTERNS) {
      if (pat.regex.test(value)) {
        throw new DemoFixtureIntegrityError(
          `Dado potencialmente não sintético (${pat.label}) em ${path}.`
        );
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) =>
      scanForNonSyntheticStrings(item, `${path}[${idx}]`)
    );
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      scanForNonSyntheticStrings(v, `${path}.${k}`);
    }
  }
}

function assertUniqueIds(items: Array<{ id: string }>, groupName: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (!item.id || seen.has(item.id)) {
      throw new DemoFixtureIntegrityError(
        `ID duplicado ou vazio em ${groupName}: ${item.id}`
      );
    }
    seen.add(item.id);
  }
}

export function validateDemoFixtures(bundle: DemoFixturesBundle): void {
  if (bundle.tag !== 'DEMO_SYNTHETIC') {
    throw new DemoFixtureIntegrityError('Fixtures devem ser marcadas como DEMO_SYNTHETIC.');
  }

  scanForNonSyntheticStrings(bundle, 'DEMO_FIXTURES');

  assertUniqueIds(bundle.jurisdictionRuleSets, 'jurisdictionRuleSets');
  assertUniqueIds(bundle.holders, 'holders');
  assertUniqueIds(bundle.structures, 'structures');
  assertUniqueIds(bundle.beneficiaries, 'beneficiaries');
  assertUniqueIds(bundle.trustedPersons, 'trustedPersons');
  assertUniqueIds(bundle.guardians, 'guardians');
  assertUniqueIds(bundle.registryVersions, 'registryVersions');
  assertUniqueIds(bundle.cases, 'cases');
  assertUniqueIds(bundle.claims, 'claims');
  assertUniqueIds(bundle.evidences, 'evidences');
  assertUniqueIds(bundle.guardianLinks, 'guardianLinks');
  assertUniqueIds(bundle.witnessConfirmations, 'witnessConfirmations');
  assertUniqueIds(bundle.contestations, 'contestations');
  assertUniqueIds(bundle.complianceOpinions, 'complianceOpinions');
  assertUniqueIds(bundle.choices, 'choices');
  assertUniqueIds(bundle.executions, 'executions');

  const beneficiaryIds = new Set(bundle.beneficiaries.map((b) => b.id));
  const holderIds = new Set(bundle.holders.map((h) => h.id));
  const trustedIds = new Set(bundle.trustedPersons.map((t) => t.id));

  for (const reg of bundle.registryVersions) {
    const sum = reg.allocations.reduce((acc, a) => acc + a.percentage, 0);
    if (Math.abs(sum - 100) > 0.0001) {
      throw new DemoFixtureIntegrityError(
        `Versão ${reg.id} não soma 100% (soma atual: ${sum}%).`
      );
    }

    const seenBens = new Set<string>();
    for (const alloc of reg.allocations) {
      if (seenBens.has(alloc.beneficiaryId)) {
        throw new DemoFixtureIntegrityError(
          `Beneficiário duplicado na versão ${reg.id}: ${alloc.beneficiaryId}`
        );
      }
      seenBens.add(alloc.beneficiaryId);
    }

    const uniqueWitnesses = new Set(reg.trustedPersonIds);
    if (uniqueWitnesses.size !== 3) {
      throw new DemoFixtureIntegrityError(
        `Versão ${reg.id} deve ter exatamente 3 testemunhas distintas.`
      );
    }
    for (const wId of uniqueWitnesses) {
      if (!trustedIds.has(wId)) {
        throw new DemoFixtureIntegrityError(
          `Testemunha ${wId} não encontrada nas fixtures.`
        );
      }
      if (beneficiaryIds.has(wId) || holderIds.has(wId)) {
        throw new DemoFixtureIntegrityError(
          `Sobreposição proibida entre testemunha ${wId} e titular/beneficiário.`
        );
      }
    }
  }
}

