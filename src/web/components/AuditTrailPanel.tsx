import { useEffect, useState } from 'react';
import { EmptyState, ErrorState, LoadingState } from './FeedbackStates.js';
import { SectionCard } from './SectionCard.js';
import { StatusBadge } from './StatusBadge.js';

interface AuditItem {
  id: string;
  occurred_at: string;
  correlation_id: string;
  idempotency_key: string | null;
  actor_id: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  case_id: string | null;
  claim_id: string | null;
  previous_state: string | null;
  new_state: string | null;
  rule_version: string | null;
  outcome: 'SUCCESS' | 'DENIED' | 'BLOCKED' | 'ERROR';
  reason_code: string;
  summary_redacted: Record<string, unknown>;
}

export interface AuditTrailPanelProps {
  sessionId: string;
  activeRole: string;
}

export function AuditTrailPanel({
  sessionId,
  activeRole,
}: AuditTrailPanelProps) {
  const [caseId, setCaseId] = useState('');
  const [actorId, setActorId] = useState('');
  const [action, setAction] = useState('');
  const [state, setState] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [events, setEvents] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadEvents(targetPage = page) {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: '15',
      });
      if (caseId.trim()) params.set('caseId', caseId.trim());
      if (actorId.trim()) params.set('actorId', actorId.trim());
      if (action.trim()) params.set('action', action.trim());
      if (state.trim()) params.set('state', state.trim());

      const res = await fetch(`/api/audit/events?${params.toString()}`, {
        headers: { 'x-demo-session-id': sessionId },
      });
      const data = (await res.json()) as {
        message?: string;
        events?: AuditItem[];
        total?: number;
        totalPages?: number;
        page?: number;
      };
      if (!res.ok) {
        throw new Error(data.message ?? 'Acesso negado à trilha de auditoria.');
      }
      setEvents(data.events ?? []);
      setTotal(data.total ?? 0);
      setTotalPages(data.totalPages ?? 1);
      setPage(data.page ?? 1);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao consultar auditoria.'
      );
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadEvents(1);
  }, [sessionId, activeRole]);

  return (
    <SectionCard
      title="Trilha de Auditoria (Somente Leitura)"
      description="Consulta cronológica de eventos, transições, versões de regras e bloqueios. Sem edição ou exclusão."
      badge={<StatusBadge tone="neutral">{total} evento(s)</StatusBadge>}
    >
      <div className="allocation-grid" style={{ marginBottom: '1rem' }}>
        <label className="field-group">
          <span>Caso (caseId)</span>
          <input
            type="text"
            value={caseId}
            onChange={(e) => setCaseId(e.target.value)}
            placeholder="Ex.: case-oliv-001"
          />
        </label>
        <label className="field-group">
          <span>Ator (actorId)</span>
          <input
            type="text"
            value={actorId}
            onChange={(e) => setActorId(e.target.value)}
            placeholder="Ex.: ana-demo-01"
          />
        </label>
        <label className="field-group">
          <span>Ação / Estado</span>
          <input
            type="text"
            value={action || state}
            onChange={(e) => {
              setAction(e.target.value);
              setState('');
            }}
            placeholder="Ex.: PORTABILITY_EXECUTED"
          />
        </label>
      </div>

      <div className="demo-bar-buttons" style={{ marginBottom: '1rem' }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void loadEvents(1)}
        >
          Aplicar filtros
        </button>
      </div>

      {loading ? (
        <LoadingState label="Consultando trilha de auditoria..." />
      ) : errorMsg ? (
        <ErrorState message={errorMsg} />
      ) : events.length === 0 ? (
        <EmptyState
          title="Nenhum evento encontrado"
          description="Ajuste os filtros ou execute ações na demonstração."
        />
      ) : (
        <>
          <ol className="timeline-list">
            {events.map((ev) => {
              const isBlocked = ev.outcome === 'BLOCKED' || ev.outcome === 'DENIED';
              const isSimulatedExec =
                ev.action === 'PORTABILITY_EXECUTED' ||
                ev.action === 'REDEMPTION_EXECUTED';
              return (
                <li key={ev.id} className="timeline-item">
                  <div className="timeline-item-header">
                    <div>
                      <strong>{ev.action}</strong>{' '}
                      <StatusBadge tone={isBlocked ? 'danger' : isSimulatedExec ? 'success' : 'info'}>
                        {ev.outcome}
                      </StatusBadge>
                      {isSimulatedExec ? (
                        <>
                          {' '}
                          <StatusBadge tone="warn">Execução Simulada</StatusBadge>
                        </>
                      ) : null}
                    </div>
                    <span className="timeline-meta">
                      {new Date(ev.occurred_at).toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <p className="timeline-note">
                    <strong>Ator:</strong> {ev.actor_id} ({ev.actor_role})
                    {ev.previous_state || ev.new_state
                      ? ` · Estado: ${ev.previous_state ?? '—'} → ${ev.new_state ?? '—'}`
                      : ''}
                    {ev.rule_version ? ` · Regra: ${ev.rule_version}` : ''}
                  </p>
                  <p className="timeline-meta">
                    Correlação: <code>{ev.correlation_id}</code> · Motivo: {ev.reason_code}
                  </p>
                </li>
              );
            })}
          </ol>

          <div className="distribution-summary" style={{ marginTop: '1rem' }}>
            <span>
              Página {page} de {totalPages}
            </span>
            <div className="demo-bar-buttons">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={page <= 1}
                onClick={() => void loadEvents(page - 1)}
              >
                Anterior
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={page >= totalPages}
                onClick={() => void loadEvents(page + 1)}
              >
                Próxima
              </button>
            </div>
          </div>
        </>
      )}
    </SectionCard>
  );
}

