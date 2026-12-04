import { useState } from 'react';
import { LinaHelperSlot } from './LinaHelperSlot.js';
import { SectionCard } from './SectionCard.js';
import { StatusBadge } from './StatusBadge.js';

interface LookupResponse {
  protocolCode: string;
  status: string;
  message: string;
  nextSteps: string[];
}

export interface BeneficiaryClaimPanelProps {
  sessionId: string;
}

export function BeneficiaryClaimPanel({ sessionId }: BeneficiaryClaimPanelProps) {
  const [referenceCode, setReferenceCode] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [result, setResult] = useState<LookupResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function submitLookup(requestAssistedService: boolean) {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/claims/lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-demo-session-id': sessionId,
        },
        body: JSON.stringify({
          referenceCode: requestAssistedService ? undefined : referenceCode,
          requestAssistedService,
        }),
      });
      const data = (await res.json()) as LookupResponse & { message?: string };
      if (!res.ok) {
        throw new Error(data.message ?? 'Falha ao consultar possível benefício.');
      }
      setResult(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao registrar solicitação.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="registry-panel">
      <LinaHelperSlot
        pose="pensando"
        title="Consultar possível benefício"
        message="Se você recebeu um código de referência sintético e não sabia do investimento, informe-o abaixo. Por proteção, valores, titularidade e outros beneficiários não são exibidos antes da verificação de identidade."
      />

      <SectionCard
        title="Consultar possível benefício"
        description="Entrada neutra por código de referência fictício ou solicitação de atendimento assistido."
        badge={<StatusBadge tone="info">Protegido antes da verificação</StatusBadge>}
      >
        <div className="registry-toolbar">
          <label className="field-group" style={{ flex: 1 }}>
            <span>Código de referência sintético (ex.: REF-OLIV-RAF-2026)</span>
            <input
              type="text"
              value={referenceCode}
              disabled={submitting}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder="Informe o código recebido na notificação simulada"
            />
          </label>

          <div className="demo-bar-buttons">
            <button
              type="button"
              className="btn btn-primary"
              disabled={submitting}
              onClick={() => void submitLookup(false)}
            >
              Consultar com código
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={submitting}
              onClick={() => void submitLookup(true)}
            >
              Não possuo código (atendimento assistido)
            </button>
          </div>
        </div>

        {errorMsg ? (
          <p className="demo-inline-error" role="alert" style={{ marginTop: '1rem' }}>
            {errorMsg}
          </p>
        ) : null}

        {result ? (
          <div className="feedback-box" role="status" style={{ marginTop: '1rem' }}>
            <p className="feedback-title">
              Protocolo registrado: {result.protocolCode}
            </p>
            <p className="feedback-text">{result.message}</p>
            <ul className="timeline-allocations">
              {result.nextSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </SectionCard>
    </div>
  );
}

