import { getPeople,getRules,type Person,type Rule } from '../api/resourcesClient.js';
import { useEffect, useRef, useState } from 'react';
import { credits, jurisdiction, label, personName, dateTime } from '../format.js';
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
  onChanged?:()=>void;
  actorLabels?: Readonly<Record<string, string>>;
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
      return { label: label(status), tone: 'info' };
  }
}

export function BeneficiaryRegistryPanel({
  sessionId,
  activeRole,
  scenarioJurisdiction,
  actorLabels = {},
  onChanged,
}: BeneficiaryRegistryPanelProps) {
  const [rules,setRules]=useState<Rule[]>([]);
  const [trusted,setTrusted]=useState<Person[]>([]);
  const [trustedIds,setTrustedIds]=useState<string[]>([]);
  const [showCreate,setShowCreate]=useState(false);
  const [newJurisdiction,setNewJurisdiction]=useState(scenarioJurisdiction);
  const [newCredits,setNewCredits]=useState(50000);
  const [newMonths,setNewMonths]=useState(6);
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

  const requestId = useRef(0);
  async function loadAll(preferredId?: string) {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [list,availableRules,people]=await Promise.all([fetchStructures(sessionId),getRules(sessionId),getPeople(sessionId)]);
      setRules(availableRules.filter(r=>r.active));
      setTrusted(people.filter(p=>p.role==='TRUSTED_PERSON'));
      if (currentRequest !== requestId.current) return;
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
        if (currentRequest !== requestId.current) return;
        setDetails(det);
        setHistory(hist);
        setDraftAllocations(det.allocations);
        setInstructionsNote(det.activeVersion?.instructionsNote ?? '');
        setTrustedIds(det.trustedPersons.length===3?det.trustedPersons.map(p=>p.id):people.filter(p=>p.role==='TRUSTED_PERSON').slice(0,3).map(p=>p.id));
      } else {
        setDetails(null);
        setHistory(null);
        setTrustedIds([]);
      }
    } catch (error) {
      if (currentRequest !== requestId.current) return;
      setErrorMsg(
        error instanceof Error ? error.message : 'Falha ao carregar estruturas.'
      );
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
    return () => { requestId.current++; };
  }, [sessionId, activeRole]);

  async function handleSelectStructure(structureId: string) {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setDetails(null);
    setSelectedId(structureId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const [det, hist] = await Promise.all([
        fetchRegistryDetails(sessionId, structureId),
        fetchRegistryHistory(sessionId, structureId),
      ]);
      if (currentRequest !== requestId.current) return;
      setDetails(det);
      setHistory(hist);
      setDraftAllocations(det.allocations);
      setInstructionsNote(det.activeVersion?.instructionsNote ?? '');
      setTrustedIds(det.trustedPersons.length===3?det.trustedPersons.map(p=>p.id):trusted.slice(0,3).map(p=>p.id));
    } catch (error) {
      if (currentRequest !== requestId.current) return;
      setErrorMsg(
        error instanceof Error ? error.message : 'Falha ao carregar detalhes.'
      );
    } finally { if (currentRequest === requestId.current) setLoading(false); }
  }

  async function handleCreateEditableStructure() {
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await createPreEventStructureApi(sessionId, {
        jurisdictionCode: newJurisdiction,
        totalCredits: newCredits,
        investmentMonths: newMonths,
      });
      setShowCreate(false);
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
        trustedPersonIds:trustedIds as [string,string,string],
      });
      setDetails(updated);
      setDraftAllocations(updated.allocations);
      setInstructionsNote(updated.activeVersion?.instructionsNote ?? '');
      await loadAll(selectedId);
      onChanged?.();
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
      <div className="page-heading"><div><p className="eyebrow">Planejamento e histórico</p><h1>Beneficiários e registros</h1><p>Distribuição, instruções e versões preservadas para cada estrutura.</p></div></div>
      <SectionCard
        title="Registro de beneficiários"
        description="Consulte a versão vigente ou registre uma nova distribuição antes da abertura do caso. Os percentuais devem somar 100%."
        badge={
          details?.canEdit ? (
            <StatusBadge tone="success">Editável</StatusBadge>
          ) : (
            <StatusBadge tone="warn">Registro preservado</StatusBadge>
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
                  {s.structureCode} · {personName(s.holderName)}
                  {s.hasOpenCase ? ` · ${label(s.openCaseState)}` : ' · Antes do evento'}
                </option>
              ))}
            </select>
          </label>

          {canCreatePreEvent ? (
            <button
              type="button"
              className="btn btn-accent"
              disabled={saving}
              onClick={()=>setShowCreate(v=>!v)} aria-expanded={showCreate}
            >
              Cadastrar nova estrutura
            </button>
          ) : null}
        </div>

        {showCreate&&canCreatePreEvent?<form className="action-form" onSubmit={e=>{e.preventDefault();void handleCreateEditableStructure();}}><h3>Nova estrutura patrimonial fictícia</h3><div className="form-grid"><label className="field-group"><span>País da estrutura</span><select required value={newJurisdiction} onChange={e=>setNewJurisdiction(e.target.value)}>{rules.map(r=><option key={r.version} value={r.jurisdictionCode}>{r.displayName}</option>)}</select></label><label className="field-group"><span>Posição em créditos fictícios</span><input type="number" min="0.01" max="1000000000000" step="0.01" required value={newCredits} onChange={e=>setNewCredits(Number(e.target.value))}/></label><label className="field-group"><span>Tempo de investimento (meses)</span><input type="number" min={0} max={1200} required value={newMonths} onChange={e=>setNewMonths(Number(e.target.value))}/></label></div><button className="btn btn-primary" disabled={saving}>Criar estrutura</button></form>:null}
        {errorMsg ? (
          <div style={{ marginTop: '1rem' }}>
            <ErrorState message={errorMsg} />
          </div>
        ) : null}

        {successMsg ? (
          <div className="feedback-box" role="status" style={{ marginTop: '1rem' }}>
            <p className="feedback-title">Alteração registrada</p>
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
                <strong>Posição fictícia:</strong> {credits(details.structure.totalCredits)}
              </span>
              <span>
                <strong>Jurisdição da estrutura:</strong> {jurisdiction(details.structure.jurisdictionCode)}
              </span>
              <span>
                <strong>Versão atual:</strong>{' '}
                {details.activeVersion
                  ? `v${details.activeVersion.versionNumber} · ${label(details.activeVersion.status)}`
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
                Instruções gerais do titular (use somente dados fictícios)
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

            {!details.canEdit ? <div className="table-scroll"><table><caption className="sr-only">Beneficiários da versão preservada</caption><thead><tr><th scope="col">Beneficiário</th><th scope="col">Residência</th><th scope="col">Percentual</th><th scope="col">Instruções</th></tr></thead><tbody>{draftAllocations.map((row, idx) => <tr key={row.beneficiaryId ?? idx}><td><strong>{personName(row.syntheticName)}</strong><small>{row.fictitiousAge} anos{row.fictitiousAge < 18 ? ' · Representação necessária' : ''}</small></td><td>{jurisdiction(row.residenceJurisdictionCode)}</td><td><strong>{new Intl.NumberFormat('pt-BR').format(row.percentage)}%</strong></td><td>{row.instructionNote || 'Sem instrução adicional.'}{row.unawareOfInvestment ? <small>Desconhecia o investimento</small> : null}</td></tr>)}</tbody></table></div> : <div className="allocations-list">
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
                          {rules.map(r=><option key={r.version} value={r.jurisdictionCode}>{r.displayName}</option>)}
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

                    <label className="field-group" style={{ marginTop: '16px' }}><span>Instrução para este beneficiário</span><textarea rows={2} value={row.instructionNote} disabled={!details.canEdit || saving} onChange={e => updateRow(idx, { instructionNote: e.target.value })} placeholder="Ex.: Requerer representação quando aplicável"/></label>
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
            </div>}

            {details.canEdit?<div className="trusted-selection"><h3>Pessoas de confiança</h3><p className="page-note">Escolha três participantes distintos. Novos contatos podem ser cadastrados em <a href="#/people">Pessoas e contatos</a>. A seleção será preservada nesta versão.</p><div className="form-grid">{[0,1,2].map(i=><label className="field-group" key={i}><span>Pessoa de confiança {i+1}</span><select value={trustedIds[i]??''} onChange={e=>setTrustedIds(old=>{const next=[...old];next[i]=e.target.value;return next;})} disabled={saving}><option value="">Selecionar</option>{trusted.map(p=><option key={p.id} value={p.id} disabled={trustedIds.some((v,j)=>j!==i&&v===p.id)}>{p.name}</option>)}</select></label>)}</div></div>:null}
            <div className="distribution-summary">
              <div>
                <strong>Total da distribuição:</strong>{' '}
                <span>{new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(roundedTotal)}%</span>{' '}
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
                    disabled={saving || roundedTotal !== 100 || !draftAllocations.length || trustedIds.filter(Boolean).length!==3 || new Set(trustedIds).size!==3}
                    onClick={() => void handleSaveDistribution()}
                  >
                    {saving ? 'Validando e salvando...' : 'Salvar nova versão'}
                  </button>
                </div>
              ) : null}
            </div>

            {details.trustedPersons.length ? <div><h3>Pessoas de confiança indicadas</h3><p className="page-note">Duas confirmações independentes entre as três pessoas indicadas serão exigidas no caso.</p><div className="witness-grid" style={{ marginTop: '14px' }}>{details.trustedPersons.map(w => <div className="witness-card" key={w.id}><strong>{personName(w.syntheticName)}</strong><span className="muted">{w.relationshipLabel}</span></div>)}</div></div> : null}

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
          title="Histórico das instruções"
          description="As versões anteriores mantêm os atributos registrados à época. O caso usa a versão preservada na abertura."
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
                        Criada por {actorLabels[ver.createdByActorId] ?? (ver.createdByActorId === details?.structure.holderId ? `${personName(details.structure.holderName)} (Titular)` : ver.createdByActorId.startsWith('system') ? 'Sistema de demonstração' : 'Participante autorizado')} em{' '}
                        {dateTime(ver.createdAt)}
                      </span>
                    </div>

                    <details className="disclosure"><summary>Identificação do registro</summary><dl className="technical-list"><div><dt>Versão</dt><dd>{ver.id}</dd></div><div><dt>Responsável</dt><dd>{ver.createdByActorId}</dd></div></dl></details>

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
                          .map((c) => `${c.caseId} (${label(c.state)})`)
                          .join(', ')}
                      </p>
                    ) : null}

                    <ul className="timeline-allocations">
                      {ver.allocations.map((a) => (
                        <li key={`${ver.id}-${a.beneficiaryId}`}>
                          {personName(a.syntheticName)} · {jurisdiction(a.residenceJurisdictionCode)} ·{' '}
                          <strong>{new Intl.NumberFormat('pt-BR').format(a.percentage)}%</strong>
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

