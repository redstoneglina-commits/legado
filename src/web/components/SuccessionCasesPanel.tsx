import { useEffect, useState } from 'react';
import {
  fetchCases,
  openCaseApi,
  type SuccessionCaseSummary,
} from '../api/casesClient.js';
import { fetchStructures, type StructureListItem } from '../api/registryClient.js';
import { EmptyState, ErrorState, LoadingState } from './FeedbackStates.js';
import { SectionCard } from './SectionCard.js';
import { StatusBadge } from './StatusBadge.js';

export interface SuccessionCasesPanelProps {
  sessionId: string;
  activeRole: string;
}

export function SuccessionCasesPanel({
  sessionId,
  activeRole,
}: SuccessionCasesPanelProps) {
  const [cases, setCases] = useState<SuccessionCaseSummary[]>([]);
  const [structures, setStructures] = useState<StructureListItem[]>([]);
  const [selectedStructureId, setSelectedStructureId] = useState<string>('');
  const [declaredDate, setDeclaredDate] = useState<string>('2026-12-01');
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [caseList, strList] = await Promise.all([
        fetchCases(sessionId),
        fetchStructures(sessionId),
      ]);
      setCases(caseList);
      setStructures(strList);
      const available = strList.find(
        (s) => !s.hasOpenCase && s.activeVersionStatus === 'ACTIVE'
      );
      setSelectedStructureId(available?.id ?? strList[0]?.id ?? '');
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Falha ao carregar casos.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [sessionId, activeRole]);

  async function handleOpenCase() {
    if (!selectedStructureId) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await openCaseApi(sessionId, {
        structureId: selectedStructureId,
        declaredEventDate: declaredDate,
      });
      setSuccessMsg(
        `Caso ${created.id} aberto em ${created.state} com snapshot congelado e regra ${created.structureRuleVersion}.`
      );
      await load();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Erro ao abrir caso sucessório.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <LoadingState label="Carregando casos sucessórios..." />;
  }

  return (
    <div className="registry-panel">
      <SectionCard
        title="Comunicação e Abertura de Caso Sucessório"
        description="Abertura explícita do evento sucessório (nunca por inatividade), congelando o snapshot da versão ativa e fixando a versão da regra de jurisdição."
        badge={<StatusBadge tone="info">{cases.length} caso(s)</StatusBadge>}
      >
        {errorMsg ? <ErrorState message={errorMsg} /> : null}

        {successMsg ? (
          <div className="feedback-box" role="status" style={{ marginBottom: '1rem' }}>
            <p className="feedback-title">Caso sucessório registrado</p>
            <p className="feedback-text">{successMsg}</p>
          </div>
        ) : null}

        <div className="registry-toolbar" style={{ marginBottom: '1rem' }}>
          <label className="field-group" style={{ flex: 1 }}>
            <span>Estrutura com registro ACTIVE</span>
            <select
              value={selectedStructureId}
              disabled={submitting}
              onChange={(e) => setSelectedStructureId(e.target.value)}
            >
              {structures.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.structureCode} ({s.jurisdictionCode}) —{' '}
                  {s.hasOpenCase
                    ? `Caso aberto (${s.openCaseState})`
                    : s.activeVersionStatus === 'ACTIVE'
                      ? `Pronta (v${s.activeVersionNumber} ACTIVE)`
                      : 'Sem versão ACTIVE'}
                </option>
              ))}
            </select>
          </label>

          <label className="field-group">
            <span>Data declarada do evento</span>
            <input
              type="date"
              value={declaredDate}
              disabled={submitting}
              onChange={(e) => setDeclaredDate(e.target.value)}
            />
          </label>

          <button
            type="button"
            className="btn btn-primary"
            disabled={submitting || !selectedStructureId}
            onClick={() => void handleOpenCase()}
          >
            {submitting ? 'Registrando...' : 'Abrir caso sucessório'}
          </button>
        </div>

        {cases.length === 0 ? (
          <EmptyState
            title="Nenhum caso sucessório registrado"
            description="Abra um caso a partir de uma estrutura com versão ACTIVE."
          />
        ) : (
          <ol className="timeline-list">
            {cases.map((c) => (
              <li key={c.id} className="timeline-item">
                <div className="timeline-item-header">
                  <div>
                    <strong>{c.id}</strong> · {c.structureCode}{' '}
                    <StatusBadge tone={c.state === 'CONTESTED' ? 'danger' : 'info'}>
                      {c.state}
                    </StatusBadge>
                  </div>
                  <span className="timeline-meta">
                    Regra: {c.structureRuleVersion}
                  </span>
                </div>
                <p className="timeline-note">
                  Comunicado por <strong>{c.reportedByActorId}</strong> ({c.reportedByRole}) em{' '}
                  {new Date(c.reportedAt).toLocaleString('pt-BR')} · Snapshot da versão{' '}
                  <code>{c.registryVersionId}</code>
                </p>
              </li>
            ))}
          </ol>
        )}
      </SectionCard>
    </div>
  );
}

