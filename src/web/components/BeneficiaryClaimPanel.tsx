import { useState } from 'react';
import type { DemoSessionState } from '../api/demoClient.js';
import { postAction } from '../api/workflowClient.js';
import { CaseWorkspacePanel } from './CaseWorkspacePanel.js';
import { ErrorState } from './FeedbackStates.js';
import { Icon } from './Icon.js';
interface LookupResponse { protocolCode: string; status: string; message: string; nextSteps: string[]; }
export function BeneficiaryClaimPanel({ session }: { session: DemoSessionState }) {
  const [referenceCode, setReferenceCode] = useState(()=>decodeURIComponent(window.location.hash.split('/')[2]??''));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LookupResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  async function lookup(assisted: boolean) {
    setBusy(true); setError(null); setResult(null);
    try { const res = await postAction<LookupResponse>(session.sessionId, '/api/claims/lookup', { referenceCode: assisted ? undefined : referenceCode, requestAssistedService: assisted }); setResult(res); setRevision(v => v+1); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível registrar sua consulta.'); }
    finally { setBusy(false); }
  }
  return <div className="stack-layout"><details className="lookup-disclosure" open={referenceCode?true:undefined}><summary><Icon name="claim"/><span><strong>Recebeu um código ou não sabia do investimento?</strong><small>Inicie uma consulta neutra ou solicite atendimento assistido.</small></span></summary><div className="lookup-content"><p>O primeiro contato não divulga valores, titulares ou outros beneficiários. Os dados são liberados conforme a conferência de identidade e as permissões do seu perfil.</p><form className="form-actions" onSubmit={e => { e.preventDefault(); void lookup(false); }}><label className="field-group"><span>Código de referência fictício</span><input required value={referenceCode} disabled={busy} onChange={e => setReferenceCode(e.target.value)} placeholder="Ex.: REF-OLIV-RAF-2026"/></label><button className="btn btn-primary" disabled={busy || !referenceCode.trim()}>Consultar código</button><button className="btn btn-secondary" type="button" disabled={busy} onClick={() => void lookup(true)}>Solicitar atendimento assistido</button></form>{error ? <ErrorState message={error}/> : null}{result ? <div className="notice notice-success" role="status"><strong>Protocolo {result.protocolCode}</strong><p>{result.message}</p><ul>{result.nextSteps.map(step => <li key={step}>{step}</li>)}</ul></div> : null}<p className="page-note">Atendimento e comunicação simulados. Consulte os protocolos na <a href="#/communication">Central de comunicação</a>. Nenhuma mensagem é enviada para fora da demonstração.</p></div></details><CaseWorkspacePanel key={revision} session={session} mode="claim"/></div>;
}
