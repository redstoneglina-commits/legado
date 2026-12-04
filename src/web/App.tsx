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
import { LoginScreen } from './components/LoginScreen.js';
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

const ROLE_NAV_ACCESS: Record<string, readonly string[]> = {
  HOLDER: ['overview', 'registry', 'cases', 'audit'],
  BENEFICIARY: ['overview', 'claim', 'cases'],
  TRUSTED_PERSON: ['overview', 'cases'],
  GUARDIAN: ['overview', 'claim', 'cases'],
  COMPLIANCE: ['overview', 'cases', 'compliance', 'audit'],
  EXECUTOR: ['overview', 'cases', 'payout', 'audit'],
  AUDITOR: ['overview', 'cases', 'audit'],
};

function getNavItemsForRole(role: string): readonly NavItem[] {
  const allowed = ROLE_NAV_ACCESS[role];
  if (!allowed) {
    return BASE_NAV_ITEMS;
  }
  return BASE_NAV_ITEMS.filter((item) => allowed.includes(item.id));
}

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

  async function handleLogin(actorId?: string) {
    setBusy(true);
    setErrorMessage(null);
    try {
      let created = await enterDemo(selectedScenarioId);
      if (actorId && actorId !== created.activeActor.actorId) {
        created = await switchActor(created.sessionId, actorId);
      }
      setSession(created);
      setActiveNav('overview');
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

  if (loading) {
    return (
      <div className="login-page">
        <div className="proto-banner" role="note">
          Protótipo Educacional — Ambiente de Demonstração com Dados Sintéticos (Sem Validade Jurídica ou Financeira Real)
        </div>
        <main className="login-main">
          <LoadingState label="Carregando ambiente Cartório Digital..." />
        </main>
      </div>
    );
  }

  if (!session) {
    if (scenarios.length === 0) {
      return (
        <div className="login-page">
          <main className="login-main">
            <ErrorState
              message={
                errorMessage ??
                'Catálogo de demonstração indisponível no momento.'
              }
              onRetry={() => void bootstrap()}
            />
          </main>
        </div>
      );
    }

    return (
      <LoginScreen
        scenarios={scenarios}
        selectedScenarioId={selectedScenarioId}
        onSelectScenario={setSelectedScenarioId}
        onLogin={(actorId) => void handleLogin(actorId)}
        busy={busy}
        errorMessage={errorMessage}
      />
    );
  }

  const navItems = getNavItemsForRole(session.activeActor.role);
  const effectiveNav = navItems.some((item) => item.id === activeNav)
    ? activeNav
    : 'overview';
  const activeItem =
    navItems.find((item) => item.id === effectiveNav) ?? navItems[0]!;

  return (
    <AppShell
      navItems={navItems}
      activeNavId={effectiveNav}
      onSelectNav={setActiveNav}
      topSlot={
        <DemoSessionBar
          session={session}
          scenarios={scenarios}
          busy={busy}
          onSwitchScenario={handleSwitchScenario}
          onSwitchActor={handleSwitchActor}
          onReset={handleReset}
          onExit={handleExitDemo}
        />
      }
    >
      {errorMessage ? (
        <ErrorState
          message={errorMessage}
          onRetry={() => setErrorMessage(null)}
        />
      ) : null}

      <LinaHelperSlot
        pose="explicando"
        title={`Sessão ativa: ${session.activeActor.label} (${session.activeActor.roleLabel})`}
        message={`${session.scenario.title} · ${session.scenario.jurisdictionLabel}. ${session.activeActor.summary}.`}
      />

      {effectiveNav === 'overview' ? (
        <SectionCard
          title="Visão Geral do Caso"
          description={`${session.scenario.headline} · ${session.scenario.jurisdictionLabel}`}
          badge={<StatusBadge tone="info">{session.activeActor.roleLabel}</StatusBadge>}
        >
          <div className="overview-kpi-grid">
            <div className="overview-kpi-card">
              <p className="overview-kpi-label">Perfil Conectado</p>
              <p className="overview-kpi-value">{session.activeActor.label}</p>
            </div>
            <div className="overview-kpi-card">
              <p className="overview-kpi-label">Jurisdição</p>
              <p className="overview-kpi-value">{session.scenario.jurisdictionLabel}</p>
            </div>
            <div className="overview-kpi-card">
              <p className="overview-kpi-label">Módulos Liberados</p>
              <p className="overview-kpi-value">{navItems.length} áreas</p>
            </div>
          </div>
          <ul>
            {session.scenario.highlights.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </SectionCard>
      ) : effectiveNav === 'registry' ? (
        <BeneficiaryRegistryPanel
          sessionId={session.sessionId}
          activeRole={session.activeActor.role}
          scenarioJurisdiction={session.scenario.jurisdictionCode}
        />
      ) : effectiveNav === 'cases' ? (
        <SuccessionCasesPanel
          sessionId={session.sessionId}
          activeRole={session.activeActor.role}
        />
      ) : effectiveNav === 'claim' ? (
        <BeneficiaryClaimPanel sessionId={session.sessionId} />
      ) : effectiveNav === 'audit' ? (
        <AuditTrailPanel
          sessionId={session.sessionId}
          activeRole={session.activeActor.role}
        />
      ) : (
        <SectionCard
          title={activeItem.label}
          description={`${session.scenario.headline} · ${session.scenario.jurisdictionLabel}`}
          badge={<StatusBadge tone="info">{session.activeActor.roleLabel}</StatusBadge>}
        >
          <EmptyState
            title={`Módulo ${activeItem.label}`}
            description="Selecione uma das ações disponíveis no menu lateral para operar este fluxo."
          />
        </SectionCard>
      )}
    </AppShell>
  );
}
