import { DEMO_FIXTURES, type DemoFixturesBundle } from './demoFixtures.js';
import type { DemoScenarioId } from './demoCatalog.js';

/** A private session receives exactly one fictional family, with both rule sets. */
export function fixturesForScenario(scenarioId: DemoScenarioId, registrationOnly = false, entryClock = new Date()): DemoFixturesBundle {
  const bundle = structuredClone(DEMO_FIXTURES);
  const marker = scenarioId === 'familia-oliveira' ? '-oliv-' : '-nasc-';
  bundle.holders = bundle.holders.filter(x => x.id.includes(marker));
  bundle.structures = bundle.structures.filter(x => x.id.includes(marker));
  bundle.beneficiaries = bundle.beneficiaries.filter(x => x.id.includes(marker));
  bundle.trustedPersons = bundle.trustedPersons.filter(x => x.id.includes(marker));
  bundle.guardians = bundle.guardians.filter(x => x.id.includes(marker));
  bundle.registryVersions = bundle.registryVersions.filter(x => x.id.includes(marker));
  bundle.cases = bundle.cases.filter(x => x.id.includes(marker));
  const caseIds = new Set(bundle.cases.map(x => x.id));
  bundle.claims = bundle.claims.filter(x => caseIds.has(x.caseId));
  bundle.evidences = bundle.evidences.filter(x => caseIds.has(x.caseId));
  bundle.guardianLinks = bundle.guardianLinks.filter(x => caseIds.has(x.caseId));
  bundle.witnessConfirmations = bundle.witnessConfirmations.filter(x => caseIds.has(x.caseId));
  bundle.contestations = bundle.contestations.filter(x => caseIds.has(x.caseId));
  bundle.complianceOpinions = bundle.complianceOpinions.filter(x => caseIds.has(x.caseId));
  bundle.choices = bundle.choices.filter(x => caseIds.has(x.caseId));
  bundle.executions = bundle.executions.filter(x => caseIds.has(x.caseId));
  // Private case studies remain useful on any date. The original fixtures keep
  // their fixed dates for deterministic domain tests and the historical seed.
  for (const successionCase of bundle.cases) {
    const windowHours = bundle.jurisdictionRuleSets.find(rule => rule.id === successionCase.structureRuleSetId)!.contestationWindowHours;
    const deadline = new Date(entryClock.getTime() + (scenarioId === 'familia-nascimento' ? windowHours : -1) * 3_600_000);
    const windowStart = deadline.getTime() - windowHours * 3_600_000;
    successionCase.contestationDeadlineAt = deadline.toISOString();
    successionCase.reportedAt = new Date(windowStart - 2 * 3_600_000).toISOString();
    successionCase.eventValidatedAt = new Date(windowStart - 3_600_000).toISOString();
  }
  if (registrationOnly) {
    bundle.cases = [];
    bundle.claims = [];
    bundle.evidences = [];
    bundle.guardianLinks = [];
    bundle.witnessConfirmations = [];
    bundle.contestations = [];
    bundle.complianceOpinions = [];
    bundle.choices = [];
    bundle.executions = [];
    for (const version of bundle.registryVersions) {
      if (version.finalStatus !== 'FROZEN_FOR_CASE') continue;
      version.finalStatus = 'ACTIVE';
      version.instructionsNote = scenarioId === 'familia-nascimento'
        ? 'DEMO: Registro ativo — versão 2. Camila 70% e Pedro 30%, após revisão da distribuição anterior de 50% para cada pessoa.'
        : 'DEMO: Registro ativo — versão 2. Bruno 45%, Júlia 35% e Rafael 20%. O titular pode revisar estas instruções.';
      for (const allocation of version.allocations) {
        if (allocation.beneficiaryId === 'ben-nasc-pedro') {
          allocation.instructionNote = 'Adulto residente em Brumália. O destino de recebimento deverá observar a regra fictícia local.';
        }
        if (allocation.beneficiaryId === 'ben-oliv-rafael') {
          allocation.instructionNote = 'Não foi informado do investimento. A comunicação inicial deverá ser neutra.';
        }
      }
    }
  }
  return bundle;
}
