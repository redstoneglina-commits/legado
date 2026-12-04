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
  onWorkspace: (mode:'login'|'signup',payload:{alias:string;password:string;name?:string;scenarioId?:DemoScenarioId})=>void;
  busy: boolean;
  errorMessage: string | null;
}
export function LoginScreen({ scenarios, selectedScenarioId, onSelectScenario, onLogin, onWorkspace, busy, errorMessage }: LoginScreenProps) {
  const active = scenarios.find(s => s.id === selectedScenarioId) ?? scenarios[0];
  const [actorId, setActorId] = useState('');
  const [mode,setMode]=useState<'login'|'signup'|'demo'>('demo');
  const [alias,setAlias]=useState(''); const [password,setPassword]=useState(''); const [name,setName]=useState('');
  const [agreed,setAgreed]=useState(false);
  const selectedActor = active?.actors.find(a => a.actorId === actorId) ?? active?.actors.find(a => a.actorId === active.defaultActorId);
  return <div className="entry-page">
    <header className="entry-header"><Brand/><span className="environment-label">Demonstração · Desafio D-6</span></header>
    <main className="entry-main">
      <section className="entry-story" aria-labelledby="entry-title"><div className="eyebrow">Um registro. Um caminho claro.</div><h1 id="entry-title">O que importa para uma família merece continuidade.</h1><p className="entry-lead">Organize beneficiários, acompanhe evidências e entenda cada decisão de sucessão em um só lugar.</p><div className="entry-pillars"><div><Icon name="registry"/><span>Instruções com histórico</span></div><div><Icon name="people"/><span>Confirmações independentes</span></div><div><Icon name="compliance"/><span>Regras claras por jurisdição</span></div></div><div className="entry-illustration" aria-hidden="true"><div className="entry-document"><span className="document-line long"/><span className="document-line"/><div className="document-people"><span/><span/><span/></div><div className="document-check"><Icon name="check" size={24}/></div><span className="document-line long"/><span className="document-line"/></div><div className="entry-stamp"><Icon name="lock" size={19}/><span>Cada etapa deixa um registro.</span></div></div></section>
      <section className="entry-card" aria-labelledby="demo-entry-title"><div className="eyebrow">Portal de acesso · LEGADO</div><h2 id="demo-entry-title">{mode==='demo'?'Conheça a demonstração':mode==='signup'?'Crie seu próprio cenário':'Acesse seu espaço'}</h2><p className="muted">{mode==='demo'?'Explore os perfis das duas famílias ou crie um espaço exclusivo para montar sua própria sucessão.':mode==='signup'?'Comece sem estruturas ou beneficiários. Cadastre tudo e alterne os papéis fictícios durante o laboratório.':'Entre com as credenciais fictícias que você criou. Seus registros ficam separados dos estudos de caso.'}</p>
        <div className="entry-mode" aria-label="Tipo de acesso">{([['demo','Perfis prontos'],['signup','Criar cenário'],['login','Entrar']] as const).map(([id,text])=><button type="button" key={id} className={mode===id?'selected':''} aria-pressed={mode===id} disabled={busy} onClick={()=>{setMode(id);setPassword('');}}>{text}</button>)}</div>
        {mode==='demo'?<>
        <fieldset className="scenario-fieldset" disabled={busy}><legend>Família fictícia</legend><div className="scenario-grid">{scenarios.map(s => <label key={s.id} className={`scenario-card ${s.id === selectedScenarioId ? 'is-selected' : ''}`}><input type="radio" name="scenario" value={s.id} checked={s.id === selectedScenarioId} onChange={() => { onSelectScenario(s.id); setActorId(''); }}/><span className="scenario-card-body"><strong>{s.title.replace(' [DEMO]', '')}</strong><span>{s.jurisdictionCode === 'LUMINA_A' ? 'Lúmina · jurisdição A' : 'Brumália · jurisdição B'}</span><small>{s.id === 'familia-oliveira' ? 'Representação de menor e beneficiário que desconhecia o investimento.' : 'Contestação entre familiares e revisão obrigatória de analista.'}</small></span></label>)}</div></fieldset>
        <label className="field-group"><span>Perspectiva inicial</span><select value={selectedActor?.actorId ?? ''} disabled={busy} onChange={e => setActorId(e.target.value)}>{active?.actors.map(a => <option key={a.actorId} value={a.actorId}>{personName(a.label)} · {a.roleLabel}</option>)}</select></label>
        <button type="button" className="btn btn-primary entry-submit" disabled={busy || !active} onClick={() => onLogin(selectedActor?.actorId)}>{busy ? 'Preparando seu ambiente...' : 'Explorar demonstração'}</button>
        </>:<form className="entry-account-form" onSubmit={e=>{e.preventDefault(); if(mode==='signup'&&!agreed)return; onWorkspace(mode,{alias,password,name:mode==='signup'?name:undefined,scenarioId:selectedScenarioId});}}>
          {mode==='signup'?<><label className="field-group"><span>Nome fictício do titular</span><input required minLength={2} maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Clara Horizonte" disabled={busy}/></label><label className="field-group"><span>Jurisdição inicial do espaço</span><select value={selectedScenarioId} onChange={e=>onSelectScenario(e.target.value as DemoScenarioId)} disabled={busy}>{scenarios.map(s=><option key={s.id} value={s.id}>{s.jurisdictionLabel}</option>)}</select></label></>:null}
          <label className="field-group"><span>Usuário fictício</span><input required autoComplete="username" minLength={3} maxLength={40} pattern="[a-zA-Z0-9_\-]{3,40}" value={alias} onChange={e=>setAlias(e.target.value)} placeholder="ex.: banca_06" disabled={busy}/></label>
          <label className="field-group"><span>Senha exclusiva do laboratório</span><input required type="password" autoComplete={mode==='signup'?'new-password':'current-password'} minLength={10} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} disabled={busy} placeholder="Mínimo de 10 caracteres"/></label>
          {mode==='signup'?<label className="checkbox-inline"><input type="checkbox" required checked={agreed} onChange={e=>setAgreed(e.target.checked)}/><span>Vou usar somente nomes, documentos e canais de contato fictícios.</span></label>:null}
          <button type="submit" className="btn btn-primary entry-submit" disabled={busy||(mode==='signup'&&!agreed)}>{busy?'Preparando ambiente…':mode==='signup'?'Criar espaço próprio':'Entrar no espaço'}</button>
        </form>}
        {errorMessage?<div className="feedback-box feedback-error" role="alert">{errorMessage}</div>:null}
        <div className="entry-disclaimer"><Icon name="about" size={18}/><p>As famílias, documentos, créditos e regras são fictícios. Perfis prontos não exigem senha. O espaço próprio usa credenciais de laboratório, não identidade real. Nenhum valor é movimentado.</p></div>
      </section>
    </main><footer className="entry-footer">Tecnologia para organizar o processo. Decisões jurídicas e humanas permanecem com as pessoas responsáveis.</footer>
  </div>;
}
