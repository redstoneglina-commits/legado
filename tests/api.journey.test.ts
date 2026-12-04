import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { handleApiRequest } from '../src/server/apiRouter.js';
import type { CaseWorkspace } from '../src/cases/caseWorkflowService.js';
import { cleanTestDemoSchemas, safeTestDatabaseUrl } from './testDatabase.js';

loadEnvFile();
const connection = safeTestDatabaseUrl();

describe('Jornada completa pela API, sem alterar estados por SQL', { skip: !connection }, () => {
  let pool: Pool;
  let server: Server;
  let origin: string;
  let sessionId = '';

  async function call<T>(method: string, path: string, body?: unknown, expected?: number): Promise<T> {
    const response = await fetch(origin + path, {
      method, headers: { 'Content-Type':'application/json', 'x-demo-session-id':sessionId },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json() as T;
    if (expected !== undefined) assert.equal(response.status, expected, `${path}: ${JSON.stringify(result)}`);
    else assert.ok(response.ok, `${method} ${path}: ${response.status} ${JSON.stringify(result)}`);
    return result;
  }
  const actor = (actorId: string) => call('POST','/api/demo/switch-actor',{actorId});
  const workspace = (caseId: string) => call<CaseWorkspace>('GET',`/api/cases/${caseId}/workspace`);
  before(async () => {
    pool=createDbPool(connection);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool,undefined,100);
    await migrateUp(pool);
    server=createServer((req,res)=>{void handleApiRequest(pool,req,res);});
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    origin=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(async () => {
    await new Promise<void>((resolve,reject)=>server?.close(error=>error?reject(error):resolve()));
    await pool?.end();
  });

  it('abre caso novo, verifica identidade e quórum, respeita prazo e executa resgate uma única vez', async () => {
    const session=await call<{sessionId:string}>('POST','/api/demo/enter',{scenarioId:'familia-oliveira'});
    sessionId=session.sessionId;
    await call('POST','/api/demo/reset',{startingPoint:'registration'});
    const structures=await call<{structures:Array<{id:string}>}>('GET','/api/registry/structures');
    assert.equal(structures.structures.length,1);
    await actor('adv-demo-01');
    const created=await call<{id:string}>('POST','/api/cases',{
      structureId:structures.structures[0]!.id,
      declaredEventDate:new Date().toISOString().slice(0,10),
      notes:'Comunicação inteiramente fictícia para testar o percurso completo.',
    });
    const caseId=created.id;
    const evidence=await call<{id:string}>('POST',`/api/cases/${caseId}/evidences`,{
      documentCode:'DOC-FICTICIO-EVENTO-JORNADA',
      syntheticText:'DOCUMENTO FICTÍCIO — NÃO VÁLIDO. Comunicação sintética do evento para a demonstração.',
    });
    await actor('ana-demo-01');
    await call('POST',`/api/cases/${caseId}/evidences/${evidence.id}/review`,{decision:'VALIDATED',reason:'Evidência fictícia conferida na simulação.'});
    await actor('adv-demo-01');
    const communications=await call<{notifications:Array<{beneficiaryId:string;referenceCode:string}>}>('POST',`/api/cases/${caseId}/notifications`,{channel:'EMAIL_SIMULATED'});
    const reference=communications.notifications.find(n=>n.beneficiaryId==='ben-oliv-rafael')!.referenceCode;
    await actor('ben-oliv-rafael');
    const neutral=await call<Record<string,unknown>>('POST','/api/claims/lookup',{referenceCode:reference});
    assert.equal('grossCredits' in neutral,false);
    assert.equal('holderName' in neutral,false);
    const mine=await workspace(caseId);
    assert.equal(mine.claims.length,1);
    const claimId=mine.claims[0]!.id;
    assert.equal(mine.claims[0]!.grossCredits,null);
    await call('GET',`/api/claims/${claimId}/options`,undefined,422);
    const identity=await call<{evidenceId:string}>('POST',`/api/claims/${claimId}/identity-proof`,{
      syntheticDocCode:'ID-RAFAEL-FICTICIO',bondProofRef:'VINCULO-FAMILIAR-SIMULADO',simulatedFaceResult:'SIMULATED_MATCH',
    });
    await actor('ana-demo-01');
    await call('POST',`/api/claims/${claimId}/identity-review`,{evidenceId:identity.evidenceId,decision:'VERIFIED',reason:'Documento e vínculo sintéticos conferidos pelo analista.'});
    assert.equal((await workspace(caseId)).claims[0]!.state,'CHOICE_PENDING');
    const premature=await call<{outcome:string}>('POST',`/api/cases/${caseId}/opinions`,{claimId,requestedOutcome:'APPROVE',rationale:'Análise antes dos requisitos ainda não pode autorizar execução.'});
    assert.equal(premature.outcome,'REQUEST_DOCUMENTS');
    await actor('wit-oliv-01');
    const vote={witnessId:'wit-oliv-01',decision:'CONFIRM'};
    await call('POST',`/api/cases/${caseId}/confirmations`,vote);
    const repeated=await call<{confirmCount:number}>('POST',`/api/cases/${caseId}/confirmations`,vote);
    assert.equal(repeated.confirmCount,1);
    await actor('wit-oliv-02');
    await call('POST',`/api/cases/${caseId}/confirmations`,{witnessId:'wit-oliv-02',decision:'CONFIRM'});
    await actor('ana-demo-01');
    const beforeDeadline=await call<CaseWorkspace>('POST',`/api/cases/${caseId}/advance`);
    assert.equal(beforeDeadline.case.state,'CONTESTATION_OPEN');
    await call('POST','/api/demo/advance-clock',{hours:73});
    await call('POST',`/api/cases/${caseId}/advance`);
    const humanPending=await call<{outcome:string}>('POST',`/api/cases/${caseId}/opinions`,{claimId,requestedOutcome:'REQUEST_DOCUMENTS',rationale:'Analista ainda solicita revisão complementar sintética.'});
    assert.equal(humanPending.outcome,'REQUEST_DOCUMENTS');
    const approved=await call<{outcome:string}>('POST',`/api/cases/${caseId}/opinions`,{claimId,requestedOutcome:'APPROVE',rationale:'Revisão complementar concluída; regras fictícias e requisitos atendidos.'});
    assert.equal(approved.outcome,'APPROVE');
    await call('POST',`/api/cases/${caseId}/advance`);
    await actor('ben-oliv-rafael');
    const options=await call<{estimatedPenaltyCredits:string;estimatedNetRedemptionCredits:string}>('GET',`/api/claims/${claimId}/options`);
    assert.equal(options.estimatedPenaltyCredits,'400.00');
    assert.equal(options.estimatedNetRedemptionCredits,'19600.00');
    await call('POST',`/api/claims/${claimId}/choice`,{optionType:'REDEMPTION',destinationType:'REDEMPTION_SIMULATED',destinationRef:'DESTINO-RAFAEL-FICTICIO'});
    await call('POST',`/api/claims/${claimId}/execute-redemption`,{idempotencyKey:'jornada-rafael-unica'},403);
    await actor('exec-demo-01');
    const receipt=await call<{executionId:string;netCredits:string}>('POST',`/api/claims/${claimId}/execute-redemption`,{idempotencyKey:'jornada-rafael-unica'});
    const retry=await call<{executionId:string}>('POST',`/api/claims/${claimId}/execute-redemption`,{idempotencyKey:'jornada-rafael-unica'});
    assert.equal(receipt.executionId,retry.executionId);
    const completed=await workspace(caseId);
    assert.equal(completed.claims[0]!.state,'EXECUTED_REDEMPTION');
    assert.equal(completed.claims[0]!.execution?.netCredits,'19600.00');
    await actor('aud-demo-01');
    const readOnly=await workspace(caseId);
    assert.equal(readOnly.capabilities.advance,false);
    await call('POST',`/api/cases/${caseId}/advance`,{},403);
  });
});
