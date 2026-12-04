import { useState, type FormEvent } from 'react';
import type {
  DemoScenarioDescriptor,
  DemoScenarioId,
} from '../api/demoClient.js';

export interface LoginScreenProps {
  scenarios: readonly DemoScenarioDescriptor[];
  selectedScenarioId: DemoScenarioId;
  onSelectScenario: (scenarioId: DemoScenarioId) => void;
  onLogin: (actorId?: string) => void;
  busy: boolean;
  errorMessage: string | null;
}

export function LoginScreen({
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  onLogin,
  busy,
  errorMessage,
}: LoginScreenProps) {
  const [email, setEmail] = useState('bruno.oliveira@cartorio.demo');
  const [password, setPassword] = useState('demo-d6-2026');
  const [localError, setLocalError] = useState<string | null>(null);

  const activeScenario =
    scenarios.find((s) => s.id === selectedScenarioId) ?? scenarios[0];

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password.trim()) {
      setLocalError('Informe e-mail e senha para entrar.');
      return;
    }
    setLocalError(null);
    onLogin(activeScenario?.defaultActorId);
  }

  return (
    <div className="login-page">
      <div className="proto-banner" role="note">
        Protótipo Educacional — Ambiente de Demonstração com Dados Sintéticos (Sem Validade Jurídica ou Financeira Real)
      </div>

      <main className="login-main">
        <section className="login-card" aria-labelledby="login-title">
          <div className="login-brand">
            <div className="brand-mark" aria-hidden="true">
              CD
            </div>
            <div>
              <h1 id="login-title" className="brand-title">
                Cartório Digital
              </h1>
              <p className="brand-subtitle">
                Planejamento Sucessório &amp; Custódia Digital · D-6
              </p>
            </div>
          </div>

          <div className="login-scenario-row">
            <label htmlFor="login-scenario-select" className="login-label">
              Ambiente / Família Fictícia
            </label>
            <select
              id="login-scenario-select"
              className="login-input"
              value={selectedScenarioId}
              disabled={busy}
              onChange={(e) =>
                onSelectScenario(e.target.value as DemoScenarioId)
              }
            >
              {scenarios.map((scenario) => (
                <option key={scenario.id} value={scenario.id}>
                  {scenario.title} ({scenario.jurisdictionLabel})
                </option>
              ))}
            </select>
          </div>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <div className="login-field">
              <label htmlFor="login-email" className="login-label">
                E-mail
              </label>
              <input
                id="login-email"
                type="email"
                className="login-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@cartorio.demo"
                autoComplete="username"
                disabled={busy}
              />
            </div>

            <div className="login-field">
              <label htmlFor="login-password" className="login-label">
                Senha
              </label>
              <input
                id="login-password"
                type="password"
                className="login-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                disabled={busy}
              />
            </div>

            {localError || errorMessage ? (
              <p className="login-error" role="alert">
                {localError ?? errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              className="btn-primary login-submit"
              disabled={busy}
            >
              {busy ? 'Autenticando...' : 'Entrar'}
            </button>
          </form>

          {activeScenario ? (
            <div className="quick-role-section">
              <p className="quick-role-title">
                Acesso rápido por papel ({activeScenario.title})
              </p>
              <div className="quick-role-grid">
                {activeScenario.actors.map((actor) => (
                  <button
                    key={actor.actorId}
                    type="button"
                    className="quick-role-btn"
                    disabled={busy}
                    onClick={() => onLogin(actor.actorId)}
                  >
                    <span className="quick-role-name">{actor.label}</span>
                    <span className="quick-role-badge">{actor.roleLabel}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}

