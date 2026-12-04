import { expectedContextHeaders } from '../api/demoClient.js';
import { useEffect, useState } from 'react';
import { label, dateTime } from '../format.js';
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
  actorLabels?:Record<string,string>;
}

export function AuditTrailPanel({
  sessionId,
  activeRole,actorLabels={},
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
        headers: { 'x-demo-session-id': sessionId, ...expectedContextHeaders() },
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
      title="Trilha de auditoria"
      description="Consulta de ações, transições, regras e bloqueios. Os registros são somente leitura."
      badge={<StatusBadge tone="neutral">{total} evento(s)</StatusBadge>}
    >
      <div className="allocation-grid" style={{ marginBottom: '1rem' }}>
        <label className="field-group">
          <span>Identificador do caso</span>
          <input
            type="text"
            value={caseId}
            onChange={(e) => setCaseId(e.target.value)}
            placeholder="Ex.: case-oliv-001"
          />
        </label>
        <label className="field-group">
          <span>Identificador do participante</span>
          <input
            type="text"
            value={actorId}
            onChange={(e) => setActorId(e.target.value)}
            placeholder="Ex.: ana-demo-01"
          />
        </label>
        <label className="field-group"><span>Ação registrada</span><input type="text" value={action} onChange={e => setAction(e.target.value)} placeholder="Ex.: PORTABILITY_EXECUTED"/></label>
        <label className="field-group"><span>Estado do processo</span><select value={state} onChange={e => setState(e.target.value)}><option value="">Todos os estados</option>{['EVENT_REPORTED','EVENT_EVIDENCE_PENDING','EVENT_VALIDATED','BENEFICIARIES_NOTIFIED','CLAIMS_IN_PROGRESS','CONFIRMATIONS_PENDING','CONTESTATION_OPEN','CONTESTED','COMPLIANCE_REVIEW','REQUEST_DOCUMENTS','APPROVED','REJECTED','CLOSED','NOTIFIED','CLAIM_STARTED','IDENTITY_PENDING','IDENTITY_VERIFIED','GUARDIAN_REVIEW_PENDING','CHOICE_PENDING','READY_TO_EXECUTE','EXECUTED_PORTABILITY','EXECUTED_REDEMPTION','BLOCKED'].map(value => <option key={value} value={value}>{label(value)}</option>)}</select></label>
      </div>

      <div className="demo-bar-buttons" style={{ marginBottom: '1rem' }}>
        <button
          type="button"
          className="btn btn-primary"
          disabled={loading}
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
                      <strong>{label(ev.action)}</strong>{' '}
                      <StatusBadge tone={isBlocked ? 'danger' : isSimulatedExec ? 'success' : 'info'}>
                        {label(ev.outcome)}
                      </StatusBadge>
                      {isSimulatedExec ? (
                        <>
                          {' '}
                          <StatusBadge tone="warn">Execução Simulada</StatusBadge>
                        </>
                      ) : null}
                    </div>
                    <span className="timeline-meta">
                      {dateTime(ev.occurred_at)}
                    </span>
                  </div>
                  <p className="timeline-note">
                    <strong>Ator:</strong> {actorLabels[ev.actor_id]??label(ev.actor_role)}
                    {ev.previous_state || ev.new_state
                      ? ` · Estado: ${ev.previous_state ? label(ev.previous_state) : 'Início'} → ${ev.new_state ? label(ev.new_state) : 'Sem alteração'}`
                      : ''}
                    {ev.rule_version ? ` · Regra: ${ev.rule_version}` : ''}
                  </p>
                  <details className="disclosure"><summary>Referências técnicas do evento</summary><dl className="technical-list"><div><dt>Ação</dt><dd><code>{ev.action}</code></dd></div><div><dt>Correlação</dt><dd><code>{ev.correlation_id}</code></dd></div><div><dt>Motivo</dt><dd>{label(ev.reason_code)}</dd></div><div><dt>Identificador do ator</dt><dd><code>{ev.actor_id}</code></dd></div><div><dt>Caso / parcela</dt><dd>{ev.case_id ?? '—'} / {ev.claim_id ?? '—'}</dd></div></dl></details>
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

