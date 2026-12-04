import { useEffect, useState } from 'react';
import {
  enterDemo,
  fetchDemoCatalog,
  fetchDemoSession,
  getStoredDemoSessionId,
  resetScenario,
  setStoredDemoSessionId,
  switchActor,
  switchScenario,
  type DemoScenarioDescriptor,
  type DemoScenarioId,
  type DemoSessionState,
} from './api/demoClient.js';
import { AppShell, type NavItem } from './components/AppShell.js';
import { AuditTrailPanel } from './components/AuditTrailPanel.js';
import { BeneficiaryRegistryPanel } from './components/BeneficiaryRegistryPanel.js';
import { BeneficiaryClaimPanel } from './components/BeneficiaryClaimPanel.js';
import { SuccessionCasesPanel } from './components/SuccessionCasesPanel.js';
import { DemoAccessGate } from './components/DemoAccessGate.js';
import { DemoSessionBar } from './components/DemoSessionBar.js';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from './components/FeedbackStates.js';
import { LinaHelperSlot } from './components/LinaHelperSlot.js';
import { SectionCard } from './components/SectionCard.js';
import { StatusBadge } from './components/StatusBadge.js';

const BASE_NAV_ITEMS: readonly NavItem[] = [
  { id: 'overview', label: 'Visão Geral' },
  { id: 'registry', label: 'Registro e Histórico' },
  { id: 'cases', label: 'Casos e Confirmações' },
  { id: 'claim', label: 'Área do Beneficiário' },
  { id: 'compliance', label: 'Compliance e Parecer' },
  { id: 'payout', label: 'Execução Simulada' },
  { id: 'audit', label: 'Auditoria' },
];

export function App() {
  const [activeNav, setActiveNav] = useState<string>('overview');
  const [scenarios, setScenarios] = useState<readonly DemoScenarioDescriptor[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] =
    useState<DemoScenarioId>('familia-oliveira');
  const [session, setSession] = useState<DemoSessionState | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function bootstrap() {
    setLoading(true);
    setErrorMessage(null);
    try {
      const catalog = await fetchDemoCatalog();
      setScenarios(catalog.scenarios);
      if (catalog.scenarios[0]) {
        setSelectedScenarioId(catalog.scenarios[0].id);
      }

      const existingSessionId = getStoredDemoSessionId();
      if (existingSessionId) {
        try {
          const restored = await fetchDemoSession(existingSessionId);
          setSession(restored);
        } catch {
          setStoredDemoSessionId(null);
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar o modo demonstração.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void bootstrap();
  }, []);

  async function handleEnterDemo() {
    setBusy(true);
    setErrorMessage(null);
    try {
      const created = await enterDemo(selectedScenarioId);
      setSession(created);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível iniciar a sessão de demonstração.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSwitchScenario(nextScenarioId: DemoScenarioId) {
    if (!session) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const updated = await switchScenario(session.sessionId, nextScenarioId);
      setSession(updated);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Falha ao trocar cenário.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSwitchActor(actorId: string) {
    if (!session) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const updated = await switchActor(session.sessionId, actorId);
      setSession(updated);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Falha ao trocar perfil.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (!session) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const reset = await resetScenario(session.sessionId, session.scenario.id);
      setSession(reset);
      setActiveNav('overview');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Falha ao reiniciar cenário.'
      );
    } finally {
      setBusy(false);
    }
  }

  function handleExitDemo() {
    setStoredDemoSessionId(null);
    setSession(null);
    setActiveNav('overview');
  }

  const activeItem =
    BASE_NAV_ITEMS.find((item) => item.id === activeNav) ?? BASE_NAV_ITEMS[0]!;

  return (
    <AppShell
      navItems={BASE_NAV_ITEMS}
      activeNavId={activeNav}
      onSelectNav={setActiveNav}
      topSlot={
        session ? (
          <DemoSessionBar
            session={session}
            scenarios={scenarios}
            busy={busy}
            onSwitchScenario={handleSwitchScenario}
            onSwitchActor={handleSwitchActor}
            onReset={handleReset}
            onExit={handleExitDemo}
          />
        ) : null
      }
    >
      {loading ? (
        <LoadingState label="Preparando cenários de demonstração sintéticos..." />
      ) : !session ? (
        scenarios.length > 0 ? (
          <DemoAccessGate
            scenarios={scenarios}
            selectedScenarioId={selectedScenarioId}
            onSelectScenario={setSelectedScenarioId}
            onEnterDemo={handleEnterDemo}
            entering={busy}
            errorMessage={errorMessage}
          />
        ) : (
          <ErrorState
            message={
              errorMessage ??
              'Catálogo de demonstração indisponível no momento.'
            }
            onRetry={() => void bootstrap()}
          />
        )
      ) : (
        <>
          {errorMessage ? (
            <ErrorState
              message={errorMessage}
              onRetry={() => setErrorMessage(null)}
            />
          ) : null}

          <LinaHelperSlot
            pose="explicando"
            title={`Simulação ativa: ${session.scenario.title}`}
            message={`Você está visualizando o protótipo como ${session.activeActor.label} (${session.activeActor.roleLabel}). ${session.activeActor.summary}.`}
          />

          {activeNav === 'registry' ? (
            <BeneficiaryRegistryPanel
              sessionId={session.sessionId}
              activeRole={session.activeActor.role}
              scenarioJurisdiction={session.scenario.jurisdictionCode}
            />
          ) : activeNav === 'cases' ? (
            <SuccessionCasesPanel
              sessionId={session.sessionId}
              activeRole={session.activeActor.role}
            />
          ) : activeNav === 'claim' ? (
            <BeneficiaryClaimPanel sessionId={session.sessionId} />
          ) : activeNav === 'audit' ? (
            <AuditTrailPanel
              sessionId={session.sessionId}
              activeRole={session.activeActor.role}
            />
          ) : (
            <SectionCard
              title={activeItem.label}
              description={`${session.scenario.headline} · ${session.scenario.jurisdictionLabel}`}
              badge={<StatusBadge tone="info">{session.activeActor.role}</StatusBadge>}
            >
              <EmptyState
                title="Fluxos de negócio serão conectados nas próximas etapas"
                description="O acesso de demonstração sem login, o isolamento por sessão, o cadastro de beneficiários e a troca de cenário/perfil fictício já estão ativos no servidor. Os demais módulos entrarão na sequência da Fase 3."
              />
            </SectionCard>
          )}
        </>
      )}
    </AppShell>
  );
}
