import { useState } from 'react';
import type { DemoScenarioDescriptor, DemoScenarioId } from '../api/demoClient.js';
import { personName } from '../format.js';
import { Brand } from './AppShell.js';
import { Icon } from './Icon.js';

export interface LoginScreenProps {
  scenarios: readonly DemoScenarioDescriptor[];
  selectedScenarioId: DemoScenarioId;
  onSelectScenario: (scenarioId: DemoScenarioId) => void;
  onLogin: (actorId?: string) => void;
  busy: boolean;
  errorMessage: string | null;
}
export function LoginScreen({ scenarios, selectedScenarioId, onSelectScenario, onLogin, busy, errorMessage }: LoginScreenProps) {
  const active = scenarios.find(s => s.id === selectedScenarioId) ?? scenarios[0];
  const [actorId, setActorId] = useState('');
  const selectedActor = active?.actors.find(a => a.actorId === actorId) ?? active?.actors.find(a => a.actorId === active.defaultActorId);
  return <div className="entry-page">
    <header className="entry-header"><Brand/><span className="environment-label">Demonstração · Desafio D-6</span></header>
    <main className="entry-main">
      <section className="entry-story" aria-labelledby="entry-title"><div className="eyebrow">Um registro. Um caminho claro.</div><h1 id="entry-title">O que importa para uma família merece continuidade.</h1><p className="entry-lead">Organize beneficiários, acompanhe evidências e entenda cada decisão de sucessão em um só lugar.</p><div className="entry-pillars"><div><Icon name="registry"/><span>Instruções com histórico</span></div><div><Icon name="people"/><span>Confirmações independentes</span></div><div><Icon name="compliance"/><span>Regras claras por jurisdição</span></div></div><div className="entry-illustration" aria-hidden="true"><div className="entry-document"><span className="document-line long"/><span className="document-line"/><div className="document-people"><span/><span/><span/></div><div className="document-check"><Icon name="check" size={24}/></div><span className="document-line long"/><span className="document-line"/></div><div className="entry-stamp"><Icon name="lock" size={19}/><span>Cada etapa deixa um registro.</span></div></div></section>
      <section className="entry-card" aria-labelledby="demo-entry-title"><div className="eyebrow">Explore o Legado</div><h2 id="demo-entry-title">Escolha uma história para começar</h2><p className="muted">Você pode alternar os perfis durante a demonstração e acompanhar o processo por diferentes perspectivas.</p>
        <fieldset className="scenario-fieldset" disabled={busy}><legend>Família fictícia</legend><div className="scenario-grid">{scenarios.map(s => <label key={s.id} className={`scenario-card ${s.id === selectedScenarioId ? 'is-selected' : ''}`}><input type="radio" name="scenario" value={s.id} checked={s.id === selectedScenarioId} onChange={() => { onSelectScenario(s.id); setActorId(''); }}/><span className="scenario-card-body"><strong>{s.title.replace(' [DEMO]', '')}</strong><span>{s.jurisdictionCode === 'LUMINA_A' ? 'Lúmina · jurisdição A' : 'Brumália · jurisdição B'}</span><small>{s.id === 'familia-oliveira' ? 'Representação de menor e beneficiário que desconhecia o investimento.' : 'Contestação entre familiares e revisão obrigatória de analista.'}</small></span></label>)}</div></fieldset>
        <label className="field-group"><span>Perspectiva inicial</span><select value={selectedActor?.actorId ?? ''} disabled={busy} onChange={e => setActorId(e.target.value)}>{active?.actors.map(a => <option key={a.actorId} value={a.actorId}>{personName(a.label)} · {a.roleLabel}</option>)}</select></label>
        {errorMessage ? <div className="feedback-box feedback-error" role="alert">{errorMessage}</div> : null}
        <button type="button" className="btn btn-primary entry-submit" disabled={busy || !active} onClick={() => onLogin(selectedActor?.actorId)}>{busy ? 'Preparando seu ambiente...' : 'Explorar demonstração'}</button>
        <div className="entry-disclaimer"><Icon name="about" size={18}/><p>As famílias, documentos, créditos e regras são fictícios. A demonstração não exige senha nem dados pessoais e não movimenta valores.</p></div>
      </section>
    </main><footer className="entry-footer">Tecnologia para organizar o processo. Decisões jurídicas e humanas permanecem com as pessoas responsáveis.</footer>
  </div>;
}
