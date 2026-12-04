import { describe,it,before,after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { safeTestDatabaseUrl,cleanTestDemoSchemas } from './testDatabase.js';
import { createDbPool } from '../src/db/client.js';
import { withWorkflowClock } from '../src/db/clock.js';
import { migrateUp,migrateDown } from '../src/db/migrator.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import { createPreEventStructure,saveValidDistribution } from '../src/registry/beneficiaryRegistryService.js';
import { getRegistryHistory,revokeActiveRegistryVersion } from '../src/registry/registryHistoryService.js';
import { openSuccessionCase } from '../src/cases/successionCaseService.js';
import { submitSyntheticEventEvidence,reviewEventEvidence } from '../src/cases/eventEvidenceService.js';
import { notifyCaseBeneficiaries } from '../src/cases/notificationService.js';
import { startClaimByReferenceCode } from '../src/claims/claimStartService.js';
import { submitSimulatedIdentityProof,reviewIdentityVerification } from '../src/claims/identityVerificationService.js';
import { submitWitnessConfirmation } from '../src/cases/witnessConfirmationService.js';
import { getCaseWorkspace,advanceCaseWorkflow } from '../src/cases/caseWorkflowService.js';
import { issueComplianceOpinion } from '../src/compliance/complianceOpinionService.js';
import { registerBeneficiaryChoice,previewPayoutOptions } from '../src/claims/payoutChoiceService.js';
import { executeSimulatedRedemption } from '../src/executions/redemptionService.js';
import { openContestation,resolveContestation } from '../src/cases/contestationService.js';
import { PermissionDeniedError,PreconditionFailedError,ConcurrencyConflictError } from '../src/stateMachine/errors.js';

const testUrl=safeTestDatabaseUrl();
const holder={actorId:'hold-oliv-01',role:'HOLDER' as const};
const advisor={actorId:'adv-demo-01',role:'ADVISOR' as const};
const analyst={actorId:'ana-demo-01',role:'ANALYST' as const};
const executor={actorId:'exec-demo-01',role:'EXECUTOR' as const};
const t0=new Date('2030-01-01T12:00:00Z');

describe('Regressões da auditoria: domínio e jornada real',{skip:!testUrl},()=>{
  let pool:Pool;
  before(async()=>{pool=createDbPool(testUrl!);await cleanTestDemoSchemas(pool);await migrateDown(pool,undefined,100);await migrateUp(pool);await seedDemoData(pool);});
  after(async()=>{await pool?.end();});

  async function prepare(){
    const tag=randomUUID().slice(0,8),beneficiaryId=`ben-flow-${tag}`;
    const structure=await createPreEventStructure(pool,{holderId:holder.actorId,jurisdictionCode:'LUMINA_A',totalCredits:10000,investmentMonths:8},holder);
    const alloc={beneficiaryId,syntheticName:'Pessoa antes [DEMO]',syntheticDocRef:`DOC-${tag}`,residenceJurisdictionCode:'LUMINA_A' as const,fictitiousAge:29,syntheticContactChannel:`canal-demo://${tag}`,percentage:100};
    const input={structureId:structure.structureId,instructionsNote:'Instrução inicial fictícia',trustedPersonIds:['wit-oliv-01','wit-oliv-02','wit-oliv-03'] as [string,string,string],allocations:[alloc]};
    await saveValidDistribution(pool,input,holder);
    await saveValidDistribution(pool,{...input,expectedVersionNumber:1,allocations:[{...alloc,syntheticName:'Pessoa depois [DEMO]',fictitiousAge:30}]},holder);
    const history=await getRegistryHistory(pool,structure.structureId,holder);
    assert.equal(history.versions[1]!.allocations[0]!.syntheticName,'Pessoa antes [DEMO]');
    assert.equal(history.versions[1]!.allocations[0]!.fictitiousAge,29);
    assert.equal(history.versions[0]!.allocations[0]!.syntheticName,'Pessoa depois [DEMO]');
    const otherHolder={actorId:'hold-nasc-01',role:'HOLDER' as const};
    await assert.rejects(()=>saveValidDistribution(pool,input,otherHolder),PermissionDeniedError);
    await assert.rejects(()=>getRegistryHistory(pool,structure.structureId,otherHolder),PermissionDeniedError);
    await assert.rejects(()=>revokeActiveRegistryVersion(pool,{structureId:structure.structureId,reason:'Revogação indevida'},otherHolder),PermissionDeniedError);
    const sc=await openSuccessionCase(pool,{structureId:structure.structureId,declaredEventDate:'2030-01-01'},advisor);
    const event=await submitSyntheticEventEvidence(pool,{caseId:sc.id,documentCode:`EVENT-${tag}`,syntheticText:'DOCUMENTO FICTÍCIO — NÃO VÁLIDO: evento de teste'},advisor);
    await reviewEventEvidence(pool,{caseId:sc.id,evidenceId:event.id,decision:'VALIDATED',reason:'Conferência sintética do evento'},analyst);
    const [notification]=await notifyCaseBeneficiaries(pool,{caseId:sc.id},advisor);
    await startClaimByReferenceCode(pool,{referenceCode:notification!.referenceCode},{actorId:'ben-outsider',role:'BENEFICIARY'});
    assert.equal((await pool.query('SELECT id FROM beneficiary_claims WHERE case_id=$1',[sc.id])).rows.length,0);
    const beneficiary={actorId:beneficiaryId,role:'BENEFICIARY' as const};
    await startClaimByReferenceCode(pool,{referenceCode:notification!.referenceCode},beneficiary);
    const claimId=(await pool.query<{id:string}>('SELECT id FROM beneficiary_claims WHERE case_id=$1',[sc.id])).rows[0]!.id;
    return {caseId:sc.id,claimId,beneficiary};
  }

  it('preserva histórico, impede acesso cruzado e percorre da indicação até uma única execução concorrente',async()=>{
    let flow:Awaited<ReturnType<typeof prepare>>;
    await withWorkflowClock(t0,async()=>{
      flow=await prepare();
      const {caseId,claimId,beneficiary}=flow;
      const privateView=await getCaseWorkspace(pool,caseId,beneficiary);
      assert.equal(privateView.claims[0]!.grossCredits,null);
      assert.equal(privateView.case.holderName,'Informação protegida');
      assert.deepEqual(privateView.witnessProgress.votes,[]);
      await assert.rejects(()=>previewPayoutOptions(pool,claimId,beneficiary),PreconditionFailedError);
      await assert.rejects(()=>submitSimulatedIdentityProof(pool,{claimId,syntheticDocCode:'DOC-INDEVIDO',bondProofRef:'VINC-INDEVIDO',simulatedFaceResult:'SIMULATED_MATCH'},{actorId:'ben-outsider',role:'BENEFICIARY'}),PermissionDeniedError);
      await assert.rejects(()=>advanceCaseWorkflow(pool,caseId,{actorId:'audit-demo-01',role:'AUDITOR'}),PermissionDeniedError);
      const proof=await submitSimulatedIdentityProof(pool,{claimId,syntheticDocCode:'DOC-FLOW',bondProofRef:'VINC-FLOW',simulatedFaceResult:'SIMULATED_MATCH'},beneficiary);
      const verified=await reviewIdentityVerification(pool,{claimId,evidenceId:proof.evidenceId,decision:'VERIFIED',reason:'Identidade sintética conferida'},analyst);
      assert.equal(verified.claimState,'CHOICE_PENDING');
      await Promise.all(['wit-oliv-01','wit-oliv-02'].map(witnessId=>submitWitnessConfirmation(pool,{caseId,witnessId,decision:'CONFIRM'},{actorId:witnessId,role:'TRUSTED_PERSON'})));
      const quorum=await submitWitnessConfirmation(pool,{caseId,witnessId:'wit-oliv-01',decision:'CONFIRM'},{actorId:'wit-oliv-01',role:'TRUSTED_PERSON'});
      assert.equal(quorum.confirmCount,2);
      await registerBeneficiaryChoice(pool,{claimId,optionType:'REDEMPTION',destinationType:'REDEMPTION_SIMULATED',destinationRef:'resgate-ficticio'},beneficiary);
      const opinion=await issueComplianceOpinion(pool,{caseId,claimId,requestedOutcome:'APPROVE',rationale:'Conferência anterior ao término do prazo'},analyst);
      assert.equal(opinion.outcome,'REQUEST_DOCUMENTS');
      await assert.rejects(()=>executeSimulatedRedemption(pool,{claimId,idempotencyKey:'early-execution'},executor),PreconditionFailedError);
    });
    await withWorkflowClock(new Date(t0.getTime()+73*3600000),async()=>{
      const {caseId,claimId}=flow!;
      const awaiting=await advanceCaseWorkflow(pool,caseId,analyst);
      assert.equal(awaiting.case.state,'COMPLIANCE_REVIEW');
      const documents=await issueComplianceOpinion(pool,{caseId,claimId,requestedOutcome:'REQUEST_DOCUMENTS',rationale:'Analista solicita documento complementar específico'},analyst);
      assert.equal(documents.outcome,'REQUEST_DOCUMENTS');
      assert.ok(documents.pendingItems.some(p=>p.includes('documento complementar')));
      assert.equal((await advanceCaseWorkflow(pool,caseId,analyst)).case.state,'COMPLIANCE_REVIEW');
      const approved=await issueComplianceOpinion(pool,{caseId,claimId,requestedOutcome:'APPROVE',rationale:'Documento complementar conferido e requisitos atendidos'},analyst);
      assert.equal(approved.outcome,'APPROVE');
      assert.equal((await advanceCaseWorkflow(pool,caseId,analyst)).case.state,'APPROVED');
      const receipts=await Promise.all([1,2].map(()=>executeSimulatedRedemption(pool,{claimId,idempotencyKey:'flow-execute-once'},executor)));
      assert.equal(receipts[0]!.executionId,receipts[1]!.executionId);
      assert.equal(receipts[0]!.penaltyCredits,'200.00');
      assert.equal(receipts[0]!.netCredits,'9800.00');
      await assert.rejects(()=>executeSimulatedRedemption(pool,{claimId,idempotencyKey:'another-key'},executor),ConcurrencyConflictError);
      assert.equal((await pool.query('SELECT id FROM payout_executions WHERE claim_id=$1',[claimId])).rows.length,1);
      assert.equal((await advanceCaseWorkflow(pool,caseId,executor)).case.state,'CLOSED');
    });
  });

  it('mantém bloqueio com outra contestação aberta e restaura identidade pendente sem saltar etapas',async()=>{
    await withWorkflowClock(t0,async()=>{
      const {caseId,claimId,beneficiary}=await prepare();
      await submitSimulatedIdentityProof(pool,{claimId,syntheticDocCode:'DOC-PENDING',bondProofRef:'VINC-PENDING',simulatedFaceResult:'SIMULATED_REVIEW'},beneficiary);
      const first=await openContestation(pool,{caseId,category:'Divergência',reason:'Solicita conferência dos documentos'},beneficiary);
      const second=await openContestation(pool,{caseId,category:'Divergência',reason:'Pessoa de confiança solicita revisão'},{actorId:'wit-oliv-01',role:'TRUSTED_PERSON'});
      await resolveContestation(pool,{contestationId:first.id,decision:'DISMISS_AND_PROCEED',resolutionNotes:'Primeira divergência esclarecida'},analyst);
      let view=await getCaseWorkspace(pool,caseId,analyst);
      assert.equal(view.case.state,'CONTESTED');
      assert.equal(view.claims[0]!.state,'BLOCKED');
      await resolveContestation(pool,{contestationId:second.id,decision:'DISMISS_AND_PROCEED',resolutionNotes:'Segunda divergência esclarecida'},analyst);
      view=await getCaseWorkspace(pool,caseId,analyst);
      assert.equal(view.claims[0]!.state,'IDENTITY_PENDING');
      assert.equal(view.claims[0]!.identityVerified,false);
      await assert.rejects(()=>registerBeneficiaryChoice(pool,{claimId,optionType:'REDEMPTION',destinationType:'REDEMPTION_SIMULATED',destinationRef:'atalho-invalido'},beneficiary),PreconditionFailedError);
    });
  });

  it('exige documento complementar validado antes de liberar contestação que pediu mais evidências',async()=>{
    await withWorkflowClock(t0,async()=>{
      const {caseId,claimId,beneficiary}=await prepare();
      await submitSimulatedIdentityProof(pool,{claimId,syntheticDocCode:'DOC-EXTRA',bondProofRef:'VINC-EXTRA',simulatedFaceResult:'SIMULATED_REVIEW'},beneficiary);
      const contest=await openContestation(pool,{caseId,category:'Documento',reason:'Solicita conferência complementar'},beneficiary);
      const requested=await resolveContestation(pool,{contestationId:contest.id,decision:'REQUEST_MORE_EVIDENCE',resolutionNotes:'Apresentar documento complementar fictício'},analyst);
      assert.equal(requested.status,'OPEN');
      assert.equal((await getCaseWorkspace(pool,caseId,analyst)).case.state,'REQUEST_DOCUMENTS');
      const dismiss=()=>resolveContestation(pool,{contestationId:contest.id,decision:'DISMISS_AND_PROCEED',resolutionNotes:'Documento complementar conferido pelo analista'},analyst);
      await assert.rejects(dismiss,PreconditionFailedError);
      const additional=await submitSyntheticEventEvidence(pool,{caseId,documentCode:'DOC-COMPLEMENTO',syntheticText:'DOCUMENTO FICTÍCIO — NÃO VÁLIDO: complemento solicitado'},advisor);
      assert.equal(additional.evidenceKind,'ADDITIONAL');
      await assert.rejects(dismiss,PreconditionFailedError);
      await reviewEventEvidence(pool,{caseId,evidenceId:additional.id,decision:'VALIDATED',reason:'Documento complementar íntegro e conferido'},analyst);
      await dismiss();
      const view=await getCaseWorkspace(pool,caseId,analyst);
      assert.equal(view.case.state,'COMPLIANCE_REVIEW');
      assert.equal(view.claims[0]!.state,'IDENTITY_PENDING');
    });
  });
});
