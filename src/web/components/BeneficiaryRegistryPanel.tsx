import { useEffect, useState } from 'react';
import {
  createPreEventStructureApi,
  fetchRegistryDetails,
  fetchRegistryHistory,
  fetchStructures,
  revokeActiveVersionApi,
  saveDistributionApi,
  type JurisdictionCode,
  type RegistryAllocationDetail,
  type RegistryDetailsResponse,
  type RegistryHistoryResponse,
  type RegistryVersionHistoryItem,
  type StructureListItem,
} from '../api/registryClient.js';
import { EmptyState, ErrorState, LoadingState } from './FeedbackStates.js';
import { SectionCard } from './SectionCard.js';
import { StatusBadge, type BadgeTone } from './StatusBadge.js';

export interface BeneficiaryRegistryPanelProps {
  sessionId: string;
  activeRole: string;
  scenarioJurisdiction: JurisdictionCode;
}

function createEmptyAllocation(index: number): RegistryAllocationDetail {
  const num = index + 1;
  return {
    syntheticName: `Beneficiário Sintético ${num} [DEMO]`,
    syntheticDocRef: `SYNTHETIC-DOC-NEW-${Date.now().toString().slice(-4)}-${num}`,
    residenceJurisdictionCode: 'LUMINA_A',
    fictitiousAge: 30,
    syntheticContactChannel: `canal-demo://novo/ben-${num}`,
    percentage: 0,
    unawareOfInvestment: false,
    instructionNote: '',
  };
}

function versionBadge(status: RegistryVersionHistoryItem['status']): {
  label: string;
  tone: BadgeTone;
} {
  switch (status) {
    case 'ACTIVE':
      return { label: 'Ativa', tone: 'success' };
    case 'SUPERSEDED':
      return { label: 'Substituída', tone: 'neutral' };
    case 'REVOKED':
      return { label: 'Revogada', tone: 'danger' };
    case 'FROZEN_FOR_CASE':
      return { label: 'Congelada para caso', tone: 'warn' };
    default:
      return { label: status, tone: 'info' };
  }
}

export function BeneficiaryRegistryPanel({
  sessionId,
  activeRole,
  scenarioJurisdiction,
}: BeneficiaryRegistryPanelProps) {
  const [structures, setStructures] = useState<StructureListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [details, setDetails] = useState<RegistryDetailsResponse | null>(null);
  const [history, setHistory] = useState<RegistryHistoryResponse | null>(null);
  const [draftAllocations, setDraftAllocations] = useState<
    RegistryAllocationDetail[]
  >([]);
  const [instructionsNote, setInstructionsNote] = useState<string>('');
  const [revocationReason, setRevocationReason] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function loadAll(preferredId?: string) {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchStructures(sessionId);
      setStructures(list);
      const targetId =
        preferredId && list.some((s) => s.id === preferredId)
          ? preferredId
          : list[0]?.id ?? '';
      setSelectedId(targetId);

      if (targetId) {
        const [det, hist] = await Promise.all([
          fetchRegistryDetails(sessionId, targetId),
          fetchRegistryHistory(sessionId, targetId),
        ]);
        setDetails(det);
        setHistory(hist);
        setDraftAllocations(det.allocations);
        setInstructionsNote(det.activeVersion?.instructionsNote ?? '');
      } else {
        setDetails(null);
        setHistory(null);
      }
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Falha ao carregar estruturas.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [sessionId, activeRole]);

  async function handleSelectStructure(structureId: string) {
    setSelectedId(structureId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const [det, hist] = await Promise.all([
        fetchRegistryDetails(sessionId, structureId),
        fetchRegistryHistory(sessionId, structureId),
      ]);
      setDetails(det);
      setHistory(hist);
      setDraftAllocations(det.allocations);
      setInstructionsNote(det.activeVersion?.instructionsNote ?? '');
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Falha ao carregar detalhes.'
      );
    }
  }

  async function handleCreateEditableStructure() {
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await createPreEventStructureApi(sessionId, {
        jurisdictionCode: scenarioJurisdiction,
        totalCredits: 50000,
        investmentMonths: 6,
      });
      await loadAll(created.structureId);
      setSuccessMsg(
        `Estrutura pré-evento ${created.structureCode} criada para cadastro de beneficiários.`
      );
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível criar estrutura editável.'
      );
    } finally {
      setSaving(false);
    }
  }

  function updateRow(
    idx: number,
    patch: Partial<RegistryAllocationDetail>
  ) {
    setDraftAllocations((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
    setSuccessMsg(null);
  }

  function addRow() {
    setDraftAllocations((prev) => [...prev, createEmptyAllocation(prev.length)]);
    setSuccessMsg(null);
  }

  function removeRow(idx: number) {
    setDraftAllocations((prev) => prev.filter((_, i) => i !== idx));
    setSuccessMsg(null);
  }

  async function handleSaveDistribution() {
    if (!selectedId) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const expectedVersionNumber =
        details?.activeVersion?.status === 'ACTIVE'
          ? details.activeVersion.versionNumber
          : undefined;
      const updated = await saveDistributionApi(sessionId, selectedId, {
        instructionsNote,
        allocations: draftAllocations,
        expectedVersionNumber,
      });
      setDetails(updated);
      setDraftAllocations(updated.allocations);
      setInstructionsNote(updated.activeVersion?.instructionsNote ?? '');
      await loadAll(selectedId);
      setSuccessMsg(
        `Distribuição validada no servidor e salva como versão ${updated.activeVersion?.versionNumber ?? ''}.`
      );
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a distribuição.'
      );
    } finally {
      setSaving(false);
    }
  }

  const totalPct = draftAllocations.reduce(
    (sum, item) => sum + (Number.isFinite(item.percentage) ? item.percentage : 0),
    0
  );
  const roundedTotal = Math.round(totalPct * 100) / 100;
  const canCreatePreEvent = activeRole === 'HOLDER' || activeRole === 'ADVISOR';

  if (loading) {
    return <LoadingState label="Carregando registros de beneficiários..." />;
  }

  return (
    <div className="registry-panel">
      <SectionCard
        title="Cadastro e Distribuição de Beneficiários (Dados Sintéticos)"
        description="Selecione uma estrutura para inspecionar a distribuição ou crie uma estrutura pré-evento para testar adição, edição e validação de 100%."
        badge={
          details?.canEdit ? (
            <StatusBadge tone="success">Editável</StatusBadge>
          ) : (
            <StatusBadge tone="warn">Somente leitura / Congelado</StatusBadge>
          )
        }
      >
        <div className="registry-toolbar">
          <label className="demo-select-group">
            <span>Estrutura patrimonial fictícia</span>
            <select
              aria-label="Selecionar estrutura patrimonial"
              value={selectedId}
              onChange={(e) => void handleSelectStructure(e.target.value)}
            >
              {structures.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.structureCode} — {s.holderName} ({s.jurisdictionCode})
                  {s.hasOpenCase ? ` [Caso ${s.openCaseState}]` : ' [Pré-evento]'}
                </option>
              ))}
            </select>
          </label>

          {canCreatePreEvent ? (
            <button
              type="button"
              className="btn btn-accent"
              disabled={saving}
              onClick={() => void handleCreateEditableStructure()}
            >
              Nova estrutura pré-evento (editável)
            </button>
          ) : null}
        </div>

        {errorMsg ? (
          <div style={{ marginTop: '1rem' }}>
            <ErrorState message={errorMsg} />
          </div>
        ) : null}

        {successMsg ? (
          <div className="feedback-box" role="status" style={{ marginTop: '1rem' }}>
            <p className="feedback-title">Distribuição salva com sucesso</p>
            <p className="feedback-text">{successMsg}</p>
          </div>
        ) : null}

        {!details ? (
          <EmptyState
            title="Nenhuma estrutura disponível"
            description="Crie uma estrutura pré-evento como Titular ou Assessor para iniciar o cadastro."
          />
        ) : details.privacyRedacted ? (
          <EmptyState
            title="Informações protegidas para este perfil"
            description={
              details.lockReason ??
              'Por segurança, o saldo da estrutura e a distribuição de terceiros não são exibidos para este perfil.'
            }
          />
        ) : (
          <div className="registry-content">
            <div className="registry-summary-strip">
              <span>
                <strong>Valor fictício:</strong> {details.structure.totalCredits} créditos
              </span>
              <span>
                <strong>Jurisdição da estrutura:</strong> {details.structure.jurisdictionCode}
              </span>
              <span>
                <strong>Versão atual:</strong>{' '}
                {details.activeVersion
                  ? `v${details.activeVersion.versionNumber} (${details.activeVersion.status})`
                  : 'Nenhuma versão salva ainda'}
              </span>
            </div>

            {details.lockReason ? (
              <p className="registry-lock-note" role="note">
                {details.lockReason}
              </p>
            ) : null}

            <div className="field-group">
              <label htmlFor="registry-instructions">
                Instruções gerais do titular (sintético — não informar CPF, documento real ou senha)
              </label>
              <input
                id="registry-instructions"
                type="text"
                value={instructionsNote}
                disabled={!details.canEdit || saving}
                onChange={(e) => setInstructionsNote(e.target.value)}
                placeholder="Ex.: Distribuição sintética para fins educacionais"
              />
            </div>

            <div className="allocations-list">
              {draftAllocations.length === 0 ? (
                <EmptyState
                  title="Nenhum beneficiário na versão em edição"
                  description="Adicione beneficiários fictícios até totalizar exatamente 100%."
                />
              ) : (
                draftAllocations.map((row, idx) => (
                  <div key={row.id ?? `draft-${idx}`} className="allocation-row">
                    <div className="allocation-grid">
                      <label className="field-group">
                        <span>Nome fictício</span>
                        <input
                          type="text"
                          value={row.syntheticName}
                          disabled={!details.canEdit || saving}
                          onChange={(e) =>
                            updateRow(idx, { syntheticName: e.target.value })
                          }
                        />
                      </label>

                      <label className="field-group">
                        <span>ID sintético (sem CPF/RG real)</span>
                        <input
                          type="text"
                          value={row.syntheticDocRef}
                          disabled={!details.canEdit || saving}
                          onChange={(e) =>
                            updateRow(idx, { syntheticDocRef: e.target.value })
                          }
                        />
                      </label>

                      <label className="field-group">
                        <span>Jurisdição de residência</span>
                        <select
                          value={row.residenceJurisdictionCode}
                          disabled={!details.canEdit || saving}
                          onChange={(e) =>
                            updateRow(idx, {
                              residenceJurisdictionCode: e.target
                                .value as JurisdictionCode,
                            })
                          }
                        >
                          <option value="LUMINA_A">LUMINA_A (Lúmina)</option>
                          <option value="BRUMALIA_B">BRUMALIA_B (Brumália)</option>
                        </select>
                      </label>

                      <label className="field-group">
                        <span>Idade fictícia</span>
                        <input
                          type="number"
                          min={0}
                          max={130}
                          value={row.fictitiousAge}
                          disabled={!details.canEdit || saving}
                          onChange={(e) =>
                            updateRow(idx, {
                              fictitiousAge: Number(e.target.value),
                            })
                          }
                        />
                      </label>

                      <label className="field-group">
                        <span>Percentual (%)</span>
                        <input
                          type="number"
                          step="0.01"
                          value={row.percentage}
                          disabled={!details.canEdit || saving}
                          onChange={(e) =>
                            updateRow(idx, {
                              percentage: Number(e.target.value),
                            })
                          }
                        />
                      </label>

                      <label className="field-group">
                        <span>Canal sintético</span>
                        <input
                          type="text"
                          value={row.syntheticContactChannel}
                          disabled={!details.canEdit || saving}
                          onChange={(e) =>
                            updateRow(idx, {
                              syntheticContactChannel: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>

                    <div className="allocation-footer">
                      <label className="checkbox-inline">
                        <input
                          type="checkbox"
                          checked={row.unawareOfInvestment}
                          disabled={!details.canEdit || saving}
                          onChange={(e) =>
                            updateRow(idx, {
                              unawareOfInvestment: e.target.checked,
                            })
                          }
                        />
                        <span>Beneficiário desconhece o investimento</span>
                      </label>

                      {details.canEdit ? (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={saving}
                          onClick={() => removeRow(idx)}
                        >
                          Remover
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="distribution-summary">
              <div>
                <strong>Total da distribuição:</strong>{' '}
                <span>{roundedTotal.toFixed(2)}%</span>{' '}
                {roundedTotal === 100 ? (
                  <StatusBadge tone="success">100% válido</StatusBadge>
                ) : roundedTotal < 100 ? (
                  <StatusBadge tone="warn">
                    Faltam {(100 - roundedTotal).toFixed(2)}%
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="danger">
                    Excedeu {(roundedTotal - 100).toFixed(2)}%
                  </StatusBadge>
                )}
              </div>

              {details.canEdit ? (
                <div className="demo-bar-buttons">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={saving}
                    onClick={addRow}
                  >
                    Adicionar beneficiário fictício
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={saving}
                    onClick={() => void handleSaveDistribution()}
                  >
                    {saving ? 'Validando e salvando...' : 'Salvar nova versão'}
                  </button>
                </div>
              ) : null}
            </div>

            {details.canEdit &&
            activeRole === 'HOLDER' &&
            details.activeVersion?.status === 'ACTIVE' ? (
              <div className="revoke-box">
                <label className="field-group" style={{ flex: 1 }}>
                  <span>Motivo sintético para revogar versão ativa (v{details.activeVersion.versionNumber})</span>
                  <input
                    type="text"
                    value={revocationReason}
                    disabled={saving}
                    onChange={(e) => setRevocationReason(e.target.value)}
                    placeholder="Ex.: Titular decidiu revogar instrução anterior"
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-accent"
                  disabled={saving}
                  onClick={async () => {
                    if (!selectedId) return;
                    setSaving(true);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    try {
                      await revokeActiveVersionApi(sessionId, selectedId, {
                        reason: revocationReason,
                        expectedVersionNumber: details.activeVersion?.versionNumber,
                      });
                      setRevocationReason('');
                      await loadAll(selectedId);
                      setSuccessMsg('Versão ativa revogada com preservação integral do histórico.');
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : 'Erro ao revogar versão.'
                      );
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  Revogar versão ativa
                </button>
              </div>
            ) : null}
          </div>
        )}
      </SectionCard>

      {history && !history.privacyRedacted ? (
        <SectionCard
          title="Linha do Tempo de Versões do Registro"
          description="Versões anteriores permanecem consultáveis e nunca são apagadas ou sobrescritas. Casos sucessórios abertos apontam para seu snapshot congelado."
          badge={<StatusBadge tone="neutral">{history.versions.length} versão(ões)</StatusBadge>}
        >
          {history.versions.length === 0 ? (
            <EmptyState
              title="Nenhuma versão gravada ainda"
              description="Salve uma distribuição válida (100%) acima para iniciar a linha do tempo."
            />
          ) : (
            <ol className="timeline-list">
              {history.versions.map((ver) => {
                const badge = versionBadge(ver.status);
                return (
                  <li key={ver.id} className="timeline-item">
                    <div className="timeline-item-header">
                      <div>
                        <strong>Versão {ver.versionNumber}</strong>{' '}
                        <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                      </div>
                      <span className="timeline-meta">
                        Criada por {ver.createdByActorId} em{' '}
                        {new Date(ver.createdAt).toLocaleString('pt-BR')}
                      </span>
                    </div>

                    {ver.instructionsNote ? (
                      <p className="timeline-note">
                        <strong>Instruções:</strong> {ver.instructionsNote}
                      </p>
                    ) : null}

                    {ver.revocationReason ? (
                      <p className="timeline-revocation">
                        <strong>Motivo da revogação:</strong> {ver.revocationReason}
                        {ver.revokedAt
                          ? ` (${new Date(ver.revokedAt).toLocaleString('pt-BR')})`
                          : ''}
                      </p>
                    ) : null}

                    {ver.usedByCases.length > 0 ? (
                      <p className="timeline-snapshot-note">
                        <strong>Snapshot congelado em caso(s):</strong>{' '}
                        {ver.usedByCases
                          .map((c) => `${c.caseId} (${c.state})`)
                          .join(', ')}
                      </p>
                    ) : null}

                    <ul className="timeline-allocations">
                      {ver.allocations.map((a) => (
                        <li key={`${ver.id}-${a.beneficiaryId}`}>
                          {a.syntheticName} · {a.residenceJurisdictionCode} ·{' '}
                          <strong>{a.percentage.toFixed(2)}%</strong>
                          {a.unawareOfInvestment ? ' · desconhecia investimento' : ''}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ol>
          )}
        </SectionCard>
      ) : null}
    </div>
  );
}

