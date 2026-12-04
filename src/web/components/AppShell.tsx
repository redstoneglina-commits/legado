import { useState, type ReactNode } from 'react';

export interface NavItem {
  id: string;
  label: string;
}

export interface AppShellProps {
  navItems: readonly NavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  topSlot?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  navItems,
  activeNavId,
  onSelectNav,
  topSlot,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function handleSelect(id: string) {
    onSelectNav(id);
    setMobileMenuOpen(false);
  }

  return (
    <>
      <a className="skip-link" href="#conteudo-principal">
        Ir para o conteúdo principal
      </a>

      <div className="proto-banner" role="note">
        Protótipo Educacional — Ambiente de Demonstração com Dados Sintéticos (Sem Validade Jurídica ou Financeira Real)
      </div>

      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              CD
            </div>
            <div>
              <h1 className="brand-title">Cartório Digital</h1>
              <p className="brand-subtitle">
                Protótipo D-6 · Hacklab Glina
              </p>
            </div>
          </div>

          <button
            type="button"
            className="menu-toggle"
            aria-expanded={mobileMenuOpen}
            aria-controls="navegacao-principal"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            {mobileMenuOpen ? 'Fechar menu' : 'Menu'}
          </button>
        </div>
      </header>

      {topSlot}

      <div className="app-layout">
        <nav
          id="navegacao-principal"
          className={`app-nav ${mobileMenuOpen ? 'is-open' : ''}`}
          aria-label="Navegação principal"
        >
          <ul className="nav-list">
            {navItems.map((item) => {
              const isActive = item.id === activeNavId;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="nav-button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleSelect(item.id)}
                  >
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <main id="conteudo-principal" className="app-main" tabIndex={-1}>
          {children}
        </main>
      </div>

      <footer className="app-footer">
        Protótipo técnico de demonstração. Regras reais, movimentação de valores e revisão jurídica formal estão fora do escopo deste ambiente.
      </footer>
    </>
  );
}

