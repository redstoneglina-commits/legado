import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon.js';

export interface NavItem { id: string; label: string; }
export interface AppShellProps {
  navItems: readonly NavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  topSlot?: ReactNode;
  actorLabel?: string;
  roleLabel?: string;
  children: ReactNode;
}
export function Brand() {
  return <div className="brand"><div className="brand-mark" aria-hidden="true"><svg width="26" height="29" viewBox="0 0 26 29" fill="none"><path d="M4 3v23h18M10 3v17h12M16 3v11h6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square"/></svg></div><div><p className="brand-title">LEGADO</p><p className="brand-subtitle">Registros sucessórios</p></div></div>;
}
export function AppShell({ navItems, activeNavId, onSelectNav, topSlot, actorLabel, roleLabel, children }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const previousNav = useRef(activeNavId);
  useEffect(() => {
    if (previousNav.current !== activeNavId) mainRef.current?.focus();
    previousNav.current = activeNavId;
  }, [activeNavId]);
  function handleSelect(id: string) { onSelectNav(id); setMobileMenuOpen(false); }
  return <>
    <a className="skip-link" href="#conteudo-principal" onClick={e => { e.preventDefault(); mainRef.current?.focus(); }}>Ir para o conteúdo principal</a>
    <header className="app-header"><div className="app-header-inner"><Brand/><div className="header-context"><span className="environment-label">Ambiente de demonstração</span><span className="header-profile"><span className="avatar-small" aria-hidden="true">{actorLabel?.[0] ?? 'L'}</span><span><strong>{actorLabel}</strong><small>{roleLabel}</small></span></span><button type="button" className="btn btn-secondary menu-toggle" aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'} aria-expanded={mobileMenuOpen} aria-controls="navegacao-principal" onClick={() => setMobileMenuOpen(v => !v)}><Icon name={mobileMenuOpen ? 'close' : 'menu'}/><span>Menu</span></button></div></div></header>
    <div className="app-layout">
      <aside className={`app-sidebar ${mobileMenuOpen ? 'is-open' : ''}`}><nav id="navegacao-principal" aria-label="Navegação principal"><p className="nav-caption">Seu espaço de trabalho</p><ul className="nav-list">{navItems.map(item => <li key={item.id}><a href={`#/${item.id}`} className="nav-button" aria-current={item.id === activeNavId ? 'page' : undefined} onClick={e => { e.preventDefault(); handleSelect(item.id); }}><Icon name={item.id}/><span>{item.label}</span></a></li>)}</ul></nav><div className="sidebar-note"><Icon name="compliance" size={24}/><strong>Clareza em cada decisão.</strong><p>Dados fictícios. Revisão humana nos pontos que exigem julgamento.</p><span>Desafio D-6 · Hacklab Glina</span></div></aside>
      <div className="app-content">{topSlot}<main ref={mainRef} id="conteudo-principal" className="app-main" tabIndex={-1}>{children}</main><footer className="app-footer"><span>LEGADO · Protótipo educacional</span><span>Créditos, documentos e jurisdições fictícios. Nenhuma transferência real.</span></footer></div>
    </div>
  </>;
}
