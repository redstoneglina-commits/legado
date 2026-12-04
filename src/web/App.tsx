import { useEffect, useState } from 'react';
import { accessWorkspace, exitWorkspace, advanceDemoClock, enterDemo, fetchDemoCatalog, fetchDemoSession, getStoredDemoSessionId, resetScenario, setStoredDemoSessionId, switchActor, switchScenario, type ActorRole, type DemoScenarioDescriptor, type DemoScenarioId, type DemoSessionState } from './api/demoClient.js';
import { AppShell, type NavItem } from './components/AppShell.js';
import { AuditTrailPanel } from './components/AuditTrailPanel.js';
import { BeneficiaryRegistryPanel } from './components/BeneficiaryRegistryPanel.js';
import { BeneficiaryClaimPanel } from './components/BeneficiaryClaimPanel.js';
import { CaseWorkspacePanel } from './components/CaseWorkspacePanel.js';
import { LoginScreen } from './components/LoginScreen.js';
import { DemoSessionBar } from './components/DemoSessionBar.js';
import { AboutPanel } from './components/AboutPanel.js';
import { ErrorState, LoadingState } from './components/FeedbackStates.js';
import { CommunicationPanel } from './components/CommunicationPanel.js';
import { PeoplePanel, RulesPanel, DocumentsPanel } from './components/ResourcesPanels.js';
import { personName } from './format.js';
const BASE_NAV: readonly NavItem[] = [
  { id: 'overview', label: 'Visão geral' }, { id: 'registry', label: 'Beneficiários e registros' }, { id: 'cases', label: 'Acompanhamento do caso' },
  { id: 'claim', label: 'Meu atendimento' }, { id: 'compliance', label: 'Análise e pareceres' }, { id: 'payout', label: 'Execução e comprovantes' },
  { id: 'people', label: 'Pessoas e contatos' }, { id: 'communication', label: 'Comunicação' }, { id: 'rules', label: 'Países e regras' }, { id: 'documents', label: 'Documentos e modelos' }, { id: 'audit', label: 'Trilha de auditoria' }, { id: 'about', label: 'Sobre a demonstração' },
];
const ACCESS: Record<ActorRole, readonly string[]> = {
  HOLDER: ['overview','registry','cases','about'], BENEFICIARY: ['overview','claim','cases','about'],
  TRUSTED_PERSON: ['overview','cases','about'], GUARDIAN: ['overview','claim','cases','about'],
  ADVISOR: ['overview','registry','cases','claim','about'], ANALYST: ['overview','registry','cases','compliance','audit','about'],
  EXECUTOR: ['overview','cases','payout','audit','about'], AUDITOR: ['overview','cases','audit','about'], SYSTEM: ['overview','about'],
};
function initialNav() { return window.location.hash.replace(/^#\/?/, '').split('/')[0] || 'overview'; }
export function App() {
  const [activeNav, setActiveNav] = useState(initialNav);
  const [scenarios, setScenarios] = useState<readonly DemoScenarioDescriptor[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<DemoScenarioId>('familia-oliveira');
  const [session, setSession] = useState<DemoSessionState | null>(null);
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const allowed = session ? [...(ACCESS[session.activeActor.role] ?? ['about']),'people','communication','rules','documents'] : ['overview'];
  const navItems = BASE_NAV.filter(n => allowed.includes(n.id));
  const nav = allowed.includes(activeNav) ? activeNav : navItems[0]?.id ?? 'about';
  function navigate(id: string) { setActiveNav(id); window.location.hash = `/${id}`; }
  async function bootstrap() {
    setLoading(true); setError(null);
    try {
      const catalog = await fetchDemoCatalog(); setScenarios(catalog.scenarios); if (catalog.scenarios[0]) setSelectedScenarioId(catalog.scenarios[0].id);
      const id = getStoredDemoSessionId(); if (id) { try { setSession(await fetchDemoSession(id)); } catch { setStoredDemoSessionId(null); } }
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível carregar a demonstração.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void bootstrap(); const update = () => setActiveNav(initialNav()); window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update); }, []);
  useEffect(() => {
    if (session && activeNav !== nav) {
      setActiveNav(nav);
      window.history.replaceState(window.history.state, '', `#/${nav}`);
    }
  }, [activeNav, nav, session]);
  useEffect(() => { const name = BASE_NAV.find(n => n.id === nav)?.label; document.title = session && name ? `${name} · Legado` : 'Legado — Registros sucessórios'; }, [nav, session]);
  async function mutateSession(fn: () => Promise<DemoSessionState>) {
    if (busy) return; setBusy(true); setError(null);
    try { setSession(await fn()); } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível atualizar a demonstração.'); } finally { setBusy(false); }
  }
  async function enter(actorId?: string) { await mutateSession(async () => { let next = await enterDemo(selectedScenarioId); if (actorId && actorId !== next.activeActor.actorId) next = await switchActor(next.sessionId, actorId); navigate('overview'); return next; }); }
  if (loading) return <div className="loading-page"><LoadingState label="Preparando o Legado..."/></div>;
  if (!session) return scenarios.length ? <LoginScreen scenarios={scenarios} selectedScenarioId={selectedScenarioId} onSelectScenario={setSelectedScenarioId} onLogin={id => void enter(id)} onWorkspace={(mode,payload)=>void mutateSession(async()=>{const next=await accessWorkspace(mode,payload);navigate(mode==='signup'?'registry':'overview');return next;})} busy={busy} errorMessage={error}/> : <div className="loading-page"><ErrorState title="Demonstração indisponível" message={error || 'Não foi possível carregar o catálogo de cenários.'} onRetry={() => void bootstrap()}/></div>;
  async function refreshProfiles(){if(session)await mutateSession(()=>fetchDemoSession(session!.sessionId));}
  const contextKey = `${session.sessionId}:${session.scenario.id}:${session.activeActor.actorId}:${session.resetCount}:${session.clockOffsetHours ?? 0}`;
  return <AppShell navItems={navItems} activeNavId={nav} onSelectNav={navigate} actorLabel={personName(session.activeActor.label)} roleLabel={session.activeActor.roleLabel} topSlot={<DemoSessionBar session={session} scenarios={scenarios} busy={busy} onSwitchActor={id => void mutateSession(() => switchActor(session.sessionId, id))} onSwitchScenario={id => void mutateSession(() => switchScenario(session.sessionId, id))} onReset={startingPoint => void mutateSession(() => resetScenario(session.sessionId, session.scenario.id, startingPoint))} onRefresh={()=>void refreshProfiles()} onExit={()=>{void (async()=>{setBusy(true);try{await exitWorkspace(session.sessionId);setSession(null);navigate('overview');}catch(e){setError(e instanceof Error?e.message:'Falha ao sair. Tente novamente.');}finally{setBusy(false);}})();}} onAdvanceClock={hours => void mutateSession(() => advanceDemoClock(session.sessionId, hours))}/>}>
    {error ? <ErrorState message={error}/> : null}
    <div key={`${contextKey}:${nav}`}>
      {nav === 'registry' ? <BeneficiaryRegistryPanel sessionId={session.sessionId} activeRole={session.activeActor.role} scenarioJurisdiction={session.scenario.jurisdictionCode} onChanged={()=>void refreshProfiles()} actorLabels={Object.fromEntries(session.scenario.actors.map(actor => [actor.actorId, `${personName(actor.label)} (${actor.roleLabel})`]))}/> : nav === 'claim' ? <BeneficiaryClaimPanel session={session}/> : nav === 'audit' ? <AuditTrailPanel sessionId={session.sessionId} activeRole={session.activeActor.role} actorLabels={Object.fromEntries(session.scenario.actors.map(a=>[a.actorId,`${personName(a.label)} · ${a.roleLabel}`]))}/> : nav === 'people' ? <PeoplePanel session={session} onChanged={()=>void refreshProfiles()}/> : nav === 'communication' ? <CommunicationPanel session={session}/> : nav === 'rules' ? <RulesPanel session={session}/> : nav === 'documents' ? <DocumentsPanel/> : nav === 'about' ? <AboutPanel/> : <CaseWorkspacePanel session={session} mode={nav === 'compliance' ? 'compliance' : nav === 'payout' ? 'payout' : nav === 'cases' ? 'cases' : 'overview'} onNavigate={navigate}/>}
    </div>
  </AppShell>;
}
