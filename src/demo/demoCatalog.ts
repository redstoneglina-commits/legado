import type { ActorRole } from '../db/types.js';

export type DemoScenarioId = 'familia-oliveira' | 'familia-nascimento';

export interface DemoActorProfile {
  actorId: string;
  label: string;
  role: Exclude<ActorRole, 'SYSTEM'>;
  roleLabel: string;
  summary: string;
}

export interface DemoScenarioDescriptor {
  id: DemoScenarioId;
  title: string;
  jurisdictionCode: 'LUMINA_A' | 'BRUMALIA_B';
  jurisdictionLabel: string;
  headline: string;
  highlights: readonly string[];
  defaultActorId: string;
  actors: readonly DemoActorProfile[];
}

export const DEMO_SCENARIOS: readonly DemoScenarioDescriptor[] = [
  {
    id: 'familia-oliveira',
    title: 'Família 1 — Oliveira',
    jurisdictionCode: 'LUMINA_A',
    jurisdictionLabel: 'República de Lúmina (fictícia)',
    headline: '100.000 créditos sintéticos · 8 meses · Versão 2 ativa',
    highlights: [
      'Bruno (45%): adulto em Lúmina, fluxo de portabilidade simulada',
      'Júlia (35%): menor de 16 anos com guardiã Marta e revisão humana',
      'Rafael (20%): não sabia do investimento; acesso neutro e resgate (2%)',
    ],
    defaultActorId: 'hold-oliv-01',
    actors: [
      {
        actorId: 'hold-oliv-01',
        label: 'Helena Oliveira',
        role: 'HOLDER',
        roleLabel: 'Titular',
        summary: 'Titular fictícia da estrutura EST-OLIV-001',
      },
      {
        actorId: 'ben-oliv-bruno',
        label: 'Bruno Oliveira',
        role: 'BENEFICIARY',
        roleLabel: 'Beneficiário (45%)',
        summary: 'Adulto residente em Lúmina',
      },
      {
        actorId: 'ben-oliv-rafael',
        label: 'Rafael Oliveira',
        role: 'BENEFICIARY',
        roleLabel: 'Beneficiário (20%)',
        summary: 'Desconhecia o investimento (código REF-OLIV-RAF-2026)',
      },
      {
        actorId: 'grd-oliv-marta',
        label: 'Marta Oliveira',
        role: 'GUARDIAN',
        roleLabel: 'Guardiã de Júlia',
        summary: 'Representante sintética da menor Júlia (16 anos)',
      },
      {
        actorId: 'wit-oliv-01',
        label: 'Beatriz Mendes',
        role: 'TRUSTED_PERSON',
        roleLabel: 'Pessoa de Confiança 1',
        summary: 'Testemunha 2-de-3 (wit-oliv-01)',
      },
      {
        actorId: 'wit-oliv-02',
        label: 'Carlos Tavares',
        role: 'TRUSTED_PERSON',
        roleLabel: 'Pessoa de Confiança 2',
        summary: 'Testemunha 2-de-3 (wit-oliv-02)',
      },
      {
        actorId: 'adv-demo-01',
        label: 'Assessor Demo',
        role: 'ADVISOR',
        roleLabel: 'Assessor / Operador',
        summary: 'Atendimento assistido e comunicação inicial',
      },
      {
        actorId: 'ana-demo-01',
        label: 'Analista Compliance',
        role: 'ANALYST',
        roleLabel: 'Analista',
        summary: 'Revisão humana, guardião e parecer',
      },
      {
        actorId: 'exec-demo-01',
        label: 'Executor Operacional',
        role: 'EXECUTOR',
        roleLabel: 'Executor',
        summary: 'Execução simulada separada de quem aprovou',
      },
      {
        actorId: 'aud-demo-01',
        label: 'Auditor Independente',
        role: 'AUDITOR',
        roleLabel: 'Auditor (somente leitura)',
        summary: 'Consulta à trilha de auditoria e snapshots',
      },
    ],
  },
  {
    id: 'familia-nascimento',
    title: 'Família 2 — Nascimento',
    jurisdictionCode: 'BRUMALIA_B',
    jurisdictionLabel: 'Federação de Brumália (fictícia)',
    headline: '80.000 créditos sintéticos · 18 meses · Contestação aberta',
    highlights: [
      'Alteração de v1 (50%/50%) para v2 (Camila 70%, Pedro 30%)',
      'Pedro contesta a mudança, bloqueando o caso até revisão humana',
      'Regra B: compliance obrigatório, custodial local para Pedro e penalidade 4%',
    ],
    defaultActorId: 'ben-nasc-pedro',
    actors: [
      {
        actorId: 'hold-nasc-01',
        label: 'Augusto Nascimento',
        role: 'HOLDER',
        roleLabel: 'Titular',
        summary: 'Titular fictício da estrutura EST-NASC-002',
      },
      {
        actorId: 'ben-nasc-camila',
        label: 'Camila Nascimento',
        role: 'BENEFICIARY',
        roleLabel: 'Beneficiária (70% v2)',
        summary: 'Adulta residente em Lúmina',
      },
      {
        actorId: 'ben-nasc-pedro',
        label: 'Pedro Nascimento',
        role: 'BENEFICIARY',
        roleLabel: 'Beneficiário (30% v2)',
        summary: 'Adulto residente em Brumália (contestante)',
      },
      {
        actorId: 'wit-nasc-01',
        label: 'Ricardo Leme',
        role: 'TRUSTED_PERSON',
        roleLabel: 'Pessoa de Confiança 1',
        summary: 'Testemunha 2-de-3 (wit-nasc-01)',
      },
      {
        actorId: 'wit-nasc-02',
        label: 'Marina Couto',
        role: 'TRUSTED_PERSON',
        roleLabel: 'Pessoa de Confiança 2',
        summary: 'Testemunha 2-de-3 (wit-nasc-02)',
      },
      {
        actorId: 'adv-demo-01',
        label: 'Assessor Demo',
        role: 'ADVISOR',
        roleLabel: 'Assessor / Operador',
        summary: 'Abertura e suporte ao caso',
      },
      {
        actorId: 'ana-demo-01',
        label: 'Analista Compliance',
        role: 'ANALYST',
        roleLabel: 'Analista',
        summary: 'Resolução humana de contestação e parecer obrigatório',
      },
      {
        actorId: 'exec-demo-01',
        label: 'Executor Operacional',
        role: 'EXECUTOR',
        roleLabel: 'Executor',
        summary: 'Execução simulada após liberação',
      },
      {
        actorId: 'aud-demo-01',
        label: 'Auditor Independente',
        role: 'AUDITOR',
        roleLabel: 'Auditor (somente leitura)',
        summary: 'Consulta à trilha de auditoria e histórico',
      },
    ],
  },
];

export function getDemoScenario(
  scenarioId: string
): DemoScenarioDescriptor | undefined {
  return DEMO_SCENARIOS.find((s) => s.id === scenarioId);
}

export function getDemoActor(
  scenarioId: string,
  actorId: string
): DemoActorProfile | undefined {
  const scenario = getDemoScenario(scenarioId);
  return scenario?.actors.find((a) => a.actorId === actorId);
}

