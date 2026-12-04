import type {
  DemoScenarioDescriptor,
  DemoScenarioId,
} from '../api/demoClient.js';
import { LinaHelperSlot } from './LinaHelperSlot.js';
import { StatusBadge } from './StatusBadge.js';

export interface DemoAccessGateProps {
  scenarios: readonly DemoScenarioDescriptor[];
  selectedScenarioId: DemoScenarioId;
  onSelectScenario: (id: DemoScenarioId) => void;
  onEnterDemo: () => void;
  entering: boolean;
  errorMessage?: string | null;
}

export function DemoAccessGate({
  scenarios,
  selectedScenarioId,
  onSelectScenario,
  onEnterDemo,
  entering,
  errorMessage,
}: DemoAccessGateProps) {
  return (
    <div className="demo-gate">
      <LinaHelperSlot
        pose="ola"
        title="Acesse a demonstração sem cadastro ou login"
        message="Escolha uma das duas famílias fictícias abaixo e clique em Entrar na demonstração. Nenhum dado pessoal é solicitado e toda a simulação ocorre com registros sintéticos isolados nesta sessão."
      />

      <section className="section-card" aria-labelledby="demo-scenarios-title">
        <header className="section-card-header">
          <div>
            <h2 id="demo-scenarios-title" className="section-title">
              Cenários Fictícios Pré-carregados
            </h2>
            <p className="section-description">
              Selecione o cenário inicial para explorar os papéis de titular, beneficiário, pessoa de confiança, guardião, analista, executor e auditor.
            </p>
          </div>
          <StatusBadge tone="warn">Simulação 100% sintética</StatusBadge>
        </header>

        <div className="scenario-grid" role="radiogroup" aria-label="Cenários de demonstração">
          {scenarios.map((scenario) => {
            const isSelected = scenario.id === selectedScenarioId;
            return (
              <label
                key={scenario.id}
                className={`scenario-card ${isSelected ? 'is-selected' : ''}`}
              >
                <div className="scenario-card-top">
                  <input
                    type="radio"
                    name="demo-scenario"
                    value={scenario.id}
                    checked={isSelected}
                    onChange={() => onSelectScenario(scenario.id)}
                  />
                  <span className="scenario-title">{scenario.title}</span>
                  <StatusBadge tone={scenario.jurisdictionCode === 'LUMINA_A' ? 'info' : 'warn'}>
                    {scenario.jurisdictionCode}
                  </StatusBadge>
                </div>
                <p className="scenario-headline">{scenario.headline}</p>
                <ul className="scenario-list">
                  {scenario.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </label>
            );
          })}
        </div>

        {errorMessage ? (
          <p className="demo-inline-error" role="alert">
            {errorMessage}
          </p>
        ) : null}

        <div className="demo-gate-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={entering}
            onClick={onEnterDemo}
          >
            {entering ? 'Iniciando sessão isolada...' : 'Entrar na demonstração'}
          </button>
          <span className="demo-privacy-note">
            Acesso direto sem conta · Sem envio de mensagens ou movimentação financeira real.
          </span>
        </div>
      </section>
    </div>
  );
}

