import type {
  DemoScenarioDescriptor,
  DemoScenarioId,
  DemoSessionState,
} from '../api/demoClient.js';
import { StatusBadge } from './StatusBadge.js';

export interface DemoSessionBarProps {
  session: DemoSessionState;
  scenarios: readonly DemoScenarioDescriptor[];
  busy: boolean;
  onSwitchScenario: (scenarioId: DemoScenarioId) => void;
  onSwitchActor: (actorId: string) => void;
  onReset: () => void;
  onExit: () => void;
}

export function DemoSessionBar({
  session,
  scenarios,
  busy,
  onSwitchScenario,
  onSwitchActor,
  onReset,
  onExit,
}: DemoSessionBarProps) {
  return (
    <section
      className="demo-bar"
      aria-label="Controles do modo demonstração"
    >
      <div className="demo-bar-inner">
        <div className="demo-bar-identity">
          <StatusBadge tone="warn">SIMULAÇÃO FICTÍCIA</StatusBadge>
          <span className="demo-session-code" title={session.sessionId}>
            Sessão isolada: {session.sessionId.slice(0, 13)}…
          </span>
          {session.resetCount > 0 ? (
            <StatusBadge tone="neutral">
              Reinícios: {session.resetCount}
            </StatusBadge>
          ) : null}
        </div>

        <div className="demo-bar-controls">
          <label className="demo-select-group">
            <span>Cenário</span>
            <select
              aria-label="Selecionar cenário fictício"
              value={session.scenario.id}
              disabled={busy}
              onChange={(e) =>
                onSwitchScenario(e.target.value as DemoScenarioId)
              }
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.jurisdictionCode})
                </option>
              ))}
            </select>
          </label>

          <label className="demo-select-group">
            <span>Perfil ativo</span>
            <select
              aria-label="Selecionar perfil de demonstração"
              value={session.activeActor.actorId}
              disabled={busy}
              onChange={(e) => onSwitchActor(e.target.value)}
            >
              {session.scenario.actors.map((actor) => (
                <option key={actor.actorId} value={actor.actorId}>
                  {actor.label} — {actor.roleLabel}
                </option>
              ))}
            </select>
          </label>

          <div className="demo-bar-buttons">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={onReset}
            >
              Reiniciar cenário
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={onExit}
            >
              Tela inicial
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

