import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { BeneficiaryClaimRecord, SuccessionCaseRecord, ActorRole } from '../db/types.js';
import { withTransaction } from '../db/client.js';
import { workflowNow } from '../db/clock.js';
import { requestTransition } from '../stateMachine/transitionService.js';
import type { CaseCommand, ClaimCommand } from '../stateMachine/transitionTable.js';
import { EntityNotFoundError, PermissionDeniedError } from '../stateMachine/errors.js';
import { evaluateJurisdictionRules } from '../jurisdictions/jurisdictionEngine.js';
import type { JurisdictionRuleDefinition } from '../jurisdictions/ruleRegistry.js';
import { loadRuleRegistry } from '../jurisdictions/storedRuleRegistry.js';
import { previewPayoutOptions, type PayoutOptionsPreview } from '../claims/payoutChoiceService.js';
import { assertCaseAccess, isOperationalActor, type DomainActor } from './accessControl.js';
import { listCaseEventEvidences } from './eventEvidenceService.js';
import { listCaseNotifications } from './notificationService.js';
import { getWitnessProgress } from './witnessConfirmationService.js';
import { listCaseOpinions } from '../compliance/complianceOpinionService.js';
import { listCaseContestations } from './contestationService.js';

type EventList = Awaited<ReturnType<typeof listCaseEventEvidences>>;
type NotificationList = Awaited<ReturnType<typeof listCaseNotifications>>;
type OpinionList = Awaited<ReturnType<typeof listCaseOpinions>>;
type ContestationList = Awaited<ReturnType<typeof listCaseContestations>>;
export interface WorkspaceClaim {
  id:string; beneficiaryId:string; beneficiaryName:string; state:string; isMinor:boolean;
  identityVerified:boolean; referenceCode:string; percentage:number|null; grossCredits:string|null;
  guardian:{id:string;guardianId:string;validationStatus:string;evidenceId:string|null}|null;
  identityEvidences:Array<{id:string;documentCode:string;validationStatus:string;simulatedFaceResult:string|null}>;
  choice:{id:string;optionType:string;destinationType:string;destinationRef:string}|null;
  execution:{id:string;executionType:string;grossCredits:string;penaltyCredits:string;netCredits:string;executedAt:string}|null;
  capabilities:{submitIdentity:boolean;reviewIdentity:boolean;submitGuardian:boolean;reviewGuardian:boolean;choose:boolean;execute:boolean};
  payoutOptions:PayoutOptionsPreview|null;
}
export interface CaseWorkspace {
  case:{id:string;structureId:string;structureCode:string;holderName:string;state:string;structureJurisdictionCode:string;structureRuleVersion:string;registryVersionId:string;reportedAt:string;contestationDeadlineAt:string|null;lockVersion:number};
  appliedRule:JurisdictionRuleDefinition|null;
  claims:WorkspaceClaim[];
  evidences:EventList;notifications:NotificationList;
  witnessProgress:Awaited<ReturnType<typeof getWitnessProgress>>;
  opinions:OpinionList;contestations:ContestationList;
  timeline:Array<{id:string;action:string;actorRole:string;occurredAt:string;previousState:string|null;newState:string|null}>;
  capabilities:{submitEventEvidence:boolean;reviewEventEvidence:boolean;notify:boolean;confirm:boolean;contest:boolean;resolveContestation:boolean;issueOpinion:boolean;advance:boolean};
  nextAction:{title:string;description:string;responsibleRole:string};
  simulationNow:string;
}

function nextAction(state:string,claims:WorkspaceClaim[],hasOpenContestation:boolean,deadline:Date|null):CaseWorkspace['nextAction'] {
  if(hasOpenContestation || state==='CONTESTED') return {title:'Revisar a contestação',description:'O processo permanece bloqueado até a decisão fundamentada do analista.',responsibleRole:'Analista'};
  if(state==='EVENT_REPORTED'||state==='EVENT_EVIDENCE_PENDING') return {title:'Conferir o evento comunicado',description:'Envie o documento fictício do evento e solicite a conferência humana.',responsibleRole:'Assessor e analista'};
  if(state==='EVENT_VALIDATED') return {title:'Comunicar os beneficiários',description:'Registre as comunicações simuladas para localizar cada pessoa e abrir os próximos passos.',responsibleRole:'Assessor'};
  if(['BENEFICIARIES_NOTIFIED','CLAIMS_IN_PROGRESS','CONFIRMATIONS_PENDING'].includes(state)) return {title:'Confirmar o evento e verificar identidades',description:'São necessárias duas confirmações independentes e a verificação de cada beneficiário.',responsibleRole:'Pessoas de confiança e analista'};
  if(state==='CONTESTATION_OPEN' && deadline && deadline.getTime()>workflowNow().getTime()) return {title:'Aguardar o prazo de contestação',description:'O prazo protege as partes. Na demonstração, o analista pode avançar o relógio de teste e reavaliar o caso.',responsibleRole:'Analista'};
  if(state==='REQUEST_DOCUMENTS') return {title:'Apresentar os documentos solicitados',description:'A decisão humana permanece registrada e exige nova conferência antes de prosseguir.',responsibleRole:'Assessor e analista'};
  if(state==='REJECTED') return {title:'Caso rejeitado',description:'A decisão e sua justificativa ficam preservadas no histórico. Não há execução autorizada.',responsibleRole:'Analista'};
  if(state==='CLOSED') return {title:'Processo concluído',description:'Consulte as decisões, os comprovantes simulados e a trilha de auditoria.',responsibleRole:'Auditor'};
  if(claims.some(c=>c.capabilities.execute)) return {title:'Executar a escolha autorizada',description:'O executor confere novamente todas as condições antes de registrar a saída simulada.',responsibleRole:'Executor'};
  if(claims.some(c=>c.state==='CHOICE_PENDING')) return {title:'Escolher como receber',description:'Cada beneficiário habilitado compara portabilidade e resgate conforme as regras aplicáveis.',responsibleRole:'Beneficiário ou representante'};
  return {title:'Concluir a análise de cada solicitação',description:'Confira identidades, representação quando necessária e emita parecer fundamentado para cada beneficiário.',responsibleRole:'Analista'};
}

export async function getCaseWorkspace(pool:Pool,caseId:string,actor:DomainActor):Promise<CaseWorkspace> {
  await assertCaseAccess(pool,caseId,actor);
  const caseRes=await pool.query<SuccessionCaseRecord & {structure_code:string;holder_name:string}>(`
    SELECT c.*,s.structure_code,h.synthetic_name AS holder_name FROM succession_cases c
    JOIN structures s ON s.id=c.structure_id JOIN holders h ON h.id=s.holder_id WHERE c.id=$1`,[caseId]);
  const sc=caseRes.rows[0];
  if(!sc) throw new EntityNotFoundError('Caso não encontrado.');
  const broad=isOperationalActor(actor)||actor.role==='HOLDER';
  const claimsRes=await pool.query<BeneficiaryClaimRecord>('SELECT * FROM beneficiary_claims WHERE case_id=$1 ORDER BY id',[caseId]);
  const guardianRes=await pool.query<{id:string;claim_id:string;guardian_id:string;validation_status:string;evidence_id:string|null}>('SELECT * FROM guardian_links WHERE case_id=$1',[caseId]);
  const designatedRes=await pool.query<{beneficiary_id:string}>('SELECT beneficiary_id FROM beneficiary_guardian_designations WHERE guardian_id=$1',[actor.actorId]);
  const ownIds=new Set(claimsRes.rows.filter(c=>c.beneficiary_id===actor.actorId || (actor.role==='GUARDIAN' && (guardianRes.rows.some(g=>g.claim_id===c.id && g.guardian_id===actor.actorId)||(!guardianRes.rows.some(g=>g.claim_id===c.id)&&designatedRes.rows.some(d=>d.beneficiary_id===c.beneficiary_id))))).map(c=>c.id));
  const visible=claimsRes.rows.filter(c=>broad||ownIds.has(c.id));
  const ownIdentityVerified=visible.some(c=>ownIds.has(c.id)&&Boolean(c.identity_verified_at)&&(actor.role!=='GUARDIAN'||guardianRes.rows.some(g=>g.claim_id===c.id&&g.guardian_id===actor.actorId&&g.validation_status==='HUMAN_VERIFIED')));
  const protectedIdentity=['BENEFICIARY','GUARDIAN'].includes(actor.role)&&!ownIdentityVerified;
  const evidences=await listCaseEventEvidences(pool,caseId);
  const notifications=await listCaseNotifications(pool,caseId);
  const witnessProgress=await getWitnessProgress(pool,caseId);
  const opinions=await listCaseOpinions(pool,caseId);
  const contestations=await listCaseContestations(pool,caseId);
  const openContestation=contestations.some(c=>c.status==='OPEN');
  const deadline=sc.contestation_deadline_at?new Date(sc.contestation_deadline_at):null;
  const claims:WorkspaceClaim[]=[];
  for(const cl of visible){
    const own=ownIds.has(cl.id);
    const guardian=guardianRes.rows.find(g=>g.claim_id===cl.id);
    const amountVisible=broad || (own && Boolean(cl.identity_verified_at) && (actor.role!=='GUARDIAN'||(guardian?.guardian_id===actor.actorId&&guardian.validation_status==='HUMAN_VERIFIED')));
    const identityRes=await pool.query<{id:string;document_code:string;validation_status:string;metadata_redacted:{simulatedFaceResult?:string}}>("SELECT * FROM evidences WHERE claim_id=$1 AND evidence_kind='IDENTITY' ORDER BY created_at DESC,id DESC",[cl.id]);
    const choiceRes=await pool.query<{id:string;option_type:string;destination_type:string;destination_ref:string}>('SELECT * FROM beneficiary_choices WHERE claim_id=$1',[cl.id]);
    const choice=choiceRes.rows[0];
    const executionRes=await pool.query<{id:string;execution_type:string;gross_credits:string;penalty_credits:string;net_credits:string;executed_at:Date}>('SELECT * FROM payout_executions WHERE claim_id=$1',[cl.id]);
    const execution=executionRes.rows[0];
    const allowedChoice=(actor.role==='BENEFICIARY'&&actor.actorId===cl.beneficiary_id&&!cl.is_minor_at_open)||(actor.role==='GUARDIAN'&&guardian?.guardian_id===actor.actorId&&guardian.validation_status==='HUMAN_VERIFIED');
    let payoutOptions:PayoutOptionsPreview|null=null;
    if(cl.identity_verified_at && (isOperationalActor(actor)||allowedChoice)) payoutOptions=await previewPayoutOptions(pool,cl.id,actor);
    const latestOpinion=opinions.find(o=>o.claimId===cl.id||o.claimId===null);
    claims.push({
      id:cl.id,beneficiaryId:cl.beneficiary_id,beneficiaryName:sc.frozen_snapshot.allocations.find(a=>a.beneficiaryId===cl.beneficiary_id)?.syntheticName??'Beneficiário',
      state:cl.state,isMinor:cl.is_minor_at_open,identityVerified:Boolean(cl.identity_verified_at),referenceCode:own||isOperationalActor(actor)?cl.reference_code:'',
      percentage:amountVisible?Number(cl.snapshot_percentage):null,grossCredits:amountVisible?cl.snapshot_gross_credits:null,
      guardian:guardian?{id:guardian.id,guardianId:guardian.guardian_id,validationStatus:guardian.validation_status,evidenceId:guardian.evidence_id}:null,
      identityEvidences:identityRes.rows.map(e=>({id:e.id,documentCode:e.document_code,validationStatus:e.validation_status,simulatedFaceResult:e.metadata_redacted?.simulatedFaceResult??null})),
      choice:choice&&amountVisible?{id:choice.id,optionType:choice.option_type,destinationType:choice.destination_type,destinationRef:choice.destination_ref}:null,
      execution:execution&&amountVisible?{id:execution.id,executionType:execution.execution_type,grossCredits:execution.gross_credits,penaltyCredits:execution.penalty_credits,netCredits:execution.net_credits,executedAt:new Date(execution.executed_at).toISOString()}:null,
      capabilities:{
        submitIdentity:(own||actor.role==='ADVISOR')&&['CLAIM_STARTED','IDENTITY_PENDING'].includes(cl.state),
        reviewIdentity:actor.role==='ANALYST'&&cl.state==='IDENTITY_PENDING'&&identityRes.rows.length>0,
        submitGuardian:cl.is_minor_at_open&&(actor.role==='ADVISOR'||(actor.role==='GUARDIAN'&&own))&&['IDENTITY_VERIFIED','GUARDIAN_REVIEW_PENDING'].includes(cl.state),
        reviewGuardian:actor.role==='ANALYST'&&cl.state==='GUARDIAN_REVIEW_PENDING'&&guardian?.validation_status==='PENDING',
        choose:allowedChoice&&cl.state==='CHOICE_PENDING'&&!openContestation,
        execute:actor.role==='EXECUTOR'&&sc.state==='APPROVED'&&cl.state==='READY_TO_EXECUTE'&&!openContestation&&Boolean(deadline&&deadline.getTime()<=workflowNow().getTime())&&latestOpinion?.outcome==='APPROVE'
      },payoutOptions
    });
  }
  const timelineRes=await pool.query<{id:string;action:string;actor_role:string;occurred_at:Date;previous_state:string|null;new_state:string|null}>(`
    SELECT id,action,actor_role,occurred_at,previous_state,new_state FROM audit_events
    WHERE case_id=$1 AND ($2::boolean OR claim_id=ANY($3::text[]) OR (claim_id IS NULL AND entity_type='succession_cases'))
    ORDER BY occurred_at DESC,id DESC LIMIT 40`,[caseId,broad,Array.from(ownIds)]);
  const registeredWitness=sc.frozen_snapshot.trustedPersons.some(w=>w.witnessId===actor.actorId);
  return {
    case:{id:sc.id,structureId:sc.structure_id,structureCode:sc.structure_code,holderName:protectedIdentity?'Informação protegida':sc.holder_name,state:sc.state,structureJurisdictionCode:sc.structure_jurisdiction_code,structureRuleVersion:sc.structure_rule_version,registryVersionId:sc.registry_version_id,reportedAt:new Date(sc.reported_at).toISOString(),contestationDeadlineAt:deadline?.toISOString()??null,lockVersion:sc.lock_version},
    appliedRule:(await loadRuleRegistry(pool))[sc.structure_rule_version]??null,
    claims,evidences:broad||registeredWitness?evidences:[],notifications:notifications.filter(n=>isOperationalActor(actor)||visible.some(c=>ownIds.has(c.id)&&c.beneficiary_id===n.beneficiaryId)||n.beneficiaryId===actor.actorId),witnessProgress:['BENEFICIARY','GUARDIAN'].includes(actor.role)?{...witnessProgress,votes:[]}:witnessProgress,
    opinions:protectedIdentity?[]:opinions.filter(o=>broad||(o.claimId!==null&&ownIds.has(o.claimId))),
    contestations:broad?contestations:contestations.filter(c=>c.openedByActorId===actor.actorId||(c.claimId!==null&&ownIds.has(c.claimId))),
    timeline:timelineRes.rows.map(t=>({id:t.id,action:t.action,actorRole:t.actor_role,occurredAt:new Date(t.occurred_at).toISOString(),previousState:t.previous_state,newState:t.new_state})),
    capabilities:{
      submitEventEvidence:['ADVISOR','BENEFICIARY','GUARDIAN','TRUSTED_PERSON'].includes(actor.role)&&['EVENT_REPORTED','EVENT_EVIDENCE_PENDING','REQUEST_DOCUMENTS'].includes(sc.state),
      reviewEventEvidence:actor.role==='ANALYST'&&['EVENT_REPORTED','EVENT_EVIDENCE_PENDING','REQUEST_DOCUMENTS'].includes(sc.state)&&evidences.length>0,
      notify:actor.role==='ADVISOR'&&sc.state==='EVENT_VALIDATED',
      confirm:actor.role==='TRUSTED_PERSON'&&registeredWitness&&!witnessProgress.votes.some(v=>v.witnessId===actor.actorId)&&['CLAIMS_IN_PROGRESS','CONFIRMATIONS_PENDING','CONTESTATION_OPEN','COMPLIANCE_REVIEW'].includes(sc.state),
      contest:['BENEFICIARY','GUARDIAN','TRUSTED_PERSON','ADVISOR'].includes(actor.role)&&['CLAIMS_IN_PROGRESS','CONFIRMATIONS_PENDING','CONTESTATION_OPEN','COMPLIANCE_REVIEW','APPROVED','CONTESTED'].includes(sc.state)&&(!deadline||deadline.getTime()>=workflowNow().getTime()),
      resolveContestation:actor.role==='ANALYST'&&openContestation,
      issueOpinion:actor.role==='ANALYST'&&claims.length>0&&!['CLOSED','REJECTED'].includes(sc.state),
      advance:['ANALYST','ADVISOR','EXECUTOR'].includes(actor.role)&&!['CLOSED','REJECTED'].includes(sc.state)
    },nextAction:nextAction(sc.state,claims,openContestation,deadline),simulationNow:workflowNow().toISOString()
  };
}

/** Idempotent orchestration: re-evaluates persisted facts, never invents confirmations or human decisions. */
export async function advanceCaseWorkflow(pool:Pool,caseId:string,actor:DomainActor):Promise<CaseWorkspace>{
  if(!['ANALYST','ADVISOR','EXECUTOR'].includes(actor.role)) throw new PermissionDeniedError('Somente analista, assessor ou executor pode solicitar a reavaliação do processo.');
  await withTransaction(pool,async client=>{
    const result=await client.query<SuccessionCaseRecord>('SELECT * FROM succession_cases WHERE id=$1 FOR UPDATE',[caseId]);
    const sc=result.rows[0];
    if(!sc) throw new EntityNotFoundError('Caso não encontrado.');
    await assertCaseAccess(client,caseId,actor);
    let state:string=sc.state;
    const correlationId=`corr-workflow-${randomUUID()}`;
    const transition=async(command:CaseCommand)=>{
      const result=await requestTransition(pool,{domain:'CASE',entityId:caseId,command,actorId:'system-workflow',actorRole:'SYSTEM',correlationId,txClient:client,ruleVersion:sc.structure_rule_version,metadata:{triggeredByActorId:actor.actorId,triggeredByRole:actor.role}});
      state=result.newState;
    };
    const activeContests=await client.query("SELECT 1 FROM contestations WHERE case_id=$1 AND status='OPEN' LIMIT 1",[caseId]);
    const blocked=activeContests.rows.length>0||state==='CONTESTED'||['CLOSED','REJECTED','REQUEST_DOCUMENTS'].includes(state);
    if(blocked) return;
    if(state==='BENEFICIARIES_NOTIFIED') await transition('OPEN_CLAIMS_PHASE');
    if(state==='CLAIMS_IN_PROGRESS') await transition('OPEN_CONFIRMATIONS');
    const progress=await client.query<{count:string}>("SELECT COUNT(DISTINCT trusted_person_id)::text AS count FROM witness_confirmations WHERE case_id=$1 AND decision='CONFIRM'",[caseId]);
    const quorum=Number(progress.rows[0]?.count??'0')>=2;
    if(state==='CONFIRMATIONS_PENDING'&&quorum) await transition('OPEN_CONTESTATION_WINDOW');
    const deadlineClosed=Boolean(sc.contestation_deadline_at&&workflowNow().getTime()>=new Date(sc.contestation_deadline_at).getTime());
    if(state==='CONTESTATION_OPEN'&&quorum&&deadlineClosed) await transition('CLOSE_CONTESTATION_WINDOW');
    const claims=await client.query<BeneficiaryClaimRecord>('SELECT * FROM beneficiary_claims WHERE case_id=$1 ORDER BY id FOR UPDATE',[caseId]);
    for(const cl of claims.rows){
      if(cl.state==='IDENTITY_VERIFIED'&&cl.identity_verified_at){
        const command:ClaimCommand=cl.is_minor_at_open?'ROUTE_MINOR_TO_GUARDIAN':'ROUTE_ADULT_TO_CHOICE';
        await requestTransition(pool,{domain:'CLAIM',entityId:cl.id,command,actorId:'system-workflow',actorRole:'SYSTEM',correlationId,txClient:client});
      }
    }
    if(state==='COMPLIANCE_REVIEW'&&quorum&&deadlineClosed){
      const validEvent=await client.query("SELECT 1 FROM evidences WHERE case_id=$1 AND evidence_kind='EVENT' AND validation_status='VALIDATED' AND integrity_status='VERIFIED' LIMIT 1",[caseId]);
      if(!validEvent.rows[0]) return;
      const rules=await loadRuleRegistry(client);
      let hasApprovedClaim=false;
      for(const cl of claims.rows){
        if(!cl.identity_verified_at||['BLOCKED','REJECTED'].includes(cl.state)) continue;
        const opinion=await client.query<{outcome:string;issued_by_role:ActorRole}>(`SELECT outcome,issued_by_role FROM compliance_opinions WHERE case_id=$1 AND (claim_id=$2 OR claim_id IS NULL) ORDER BY created_at DESC,id DESC LIMIT 1`,[caseId,cl.id]);
        const latest=opinion.rows[0];
        if(latest?.outcome!=='APPROVE') continue;
        const allocation=sc.frozen_snapshot.allocations.find(a=>a.beneficiaryId===cl.beneficiary_id);
        const rule=evaluateJurisdictionRules({structureJurisdictionCode:sc.structure_jurisdiction_code,structureRuleVersion:sc.structure_rule_version,beneficiaryJurisdictionCode:cl.destination_jurisdiction_code,destinationRuleVersion:cl.destination_rule_version,fictitiousAge:allocation?.fictitiousAge??0,investmentMonths:sc.frozen_snapshot.investmentMonths,registryVersionNumber:sc.frozen_snapshot.versionNumber},rules);
        if(!rule.ruleMapped||(rule.requiresHumanReview&&latest.issued_by_role!=='ANALYST')) continue;
        if(cl.is_minor_at_open){
          const guardian=await client.query("SELECT 1 FROM guardian_links WHERE claim_id=$1 AND validation_status='HUMAN_VERIFIED'",[cl.id]);
          if(!guardian.rows[0]) continue;
        }
        hasApprovedClaim=true;
      }
      // Case approval opens execution only for individual claims with their own valid opinion and choice.
      if(hasApprovedClaim) await transition('APPROVE_CASE');
    }
    if(state==='APPROVED'&&claims.rows.length===sc.frozen_snapshot.allocations.length&&claims.rows.every(c=>['EXECUTED_PORTABILITY','EXECUTED_REDEMPTION','REJECTED'].includes(c.state))) {
      await transition('CLOSE_CASE');
      await client.query('UPDATE succession_cases SET closed_at=$2 WHERE id=$1',[caseId,workflowNow()]);
    }
  });
  return getCaseWorkspace(pool,caseId,actor);
}
