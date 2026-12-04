import { registerContactMessage,MESSAGE_TEMPLATES,type ContactTopic } from '../communication/contactMessages.js';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import type { DemoSessionState } from '../demo/demoSessionService.js';
import { loadRuleRegistry } from '../jurisdictions/storedRuleRegistry.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import { assertCaseAccess, assertClaimAccess } from '../cases/accessControl.js';
import { validateSyntheticText } from '../documents/syntheticDocument.js';
import { PermissionDeniedError, PreconditionFailedError, EntityNotFoundError } from '../stateMachine/errors.js';
import { readJsonBody, sendJson } from './http.js';

export async function handleWorkspaceResources(pool:Pool,session:DemoSessionState,req:IncomingMessage,res:ServerResponse):Promise<boolean>{
  const path=new URL(req.url??'/','http://localhost').pathname;
  const method=req.method??'GET';
  const actor={actorId:session.activeActor.actorId,role:session.activeActor.role};
  const planning=['HOLDER','ADVISOR','ANALYST','AUDITOR'].includes(actor.role);
  if(path==='/api/resources/communication'&&method==='GET'){
    const messages=await pool.query(`SELECT id,sender_id AS "senderId",sender_role AS "senderRole",recipient_id AS "recipientId",recipient_role AS "recipientRole",topic,protocol_code AS protocol,body,created_at AS "createdAt",read_at AS "readAt" FROM contact_messages WHERE sender_id=$1 OR recipient_id=$1 ORDER BY created_at DESC LIMIT 200`,[actor.actorId]);
    const notices=await pool.query(`SELECT n.id,n.reference_code AS "referenceCode",n.neutral_message AS "neutralMessage",n.channel,n.sent_at AS "sentAt",n.status FROM simulated_notifications n WHERE n.status='DELIVERED_SIMULATED' AND (($2='BENEFICIARY' AND n.beneficiary_id=$1) OR ($2='GUARDIAN' AND (EXISTS(SELECT 1 FROM guardian_links g WHERE g.case_id=n.case_id AND g.beneficiary_id=n.beneficiary_id AND g.guardian_id=$1 AND g.validation_status<>'REJECTED') OR (NOT EXISTS(SELECT 1 FROM guardian_links g WHERE g.case_id=n.case_id AND g.beneficiary_id=n.beneficiary_id) AND EXISTS(SELECT 1 FROM beneficiary_guardian_designations d WHERE d.beneficiary_id=n.beneficiary_id AND d.guardian_id=$1))))) ORDER BY n.sent_at DESC LIMIT 100`,[actor.actorId,actor.role]);
    sendJson(res,200,{messages:messages.rows,notices:notices.rows});return true;
  }
  if(path==='/api/resources/communication'&&method==='POST'){
    const b=await readJsonBody(req);const recipient=session.scenario.actors.find(a=>a.actorId===b.recipientId);
    if(!recipient||recipient.actorId===actor.actorId)throw new PreconditionFailedError('Destinatário indisponível.');
    const canContact=['HOLDER','ADVISOR','ANALYST'].includes(actor.role)||recipient.role==='ADVISOR';
    if(!canContact)throw new PermissionDeniedError('Use o atendimento assistido para contatar a equipe de gestão.');
    if(typeof b.topic!=='string'||!Object.hasOwn(MESSAGE_TEMPLATES,b.topic))throw new PreconditionFailedError('Selecione um tipo de comunicação.');
    const topic=b.topic as ContactTopic;
    if(topic==='ASSISTED'&&recipient.role!=='ADVISOR')throw new PreconditionFailedError('Atendimento assistido deve ser direcionado ao assessor.');
    const message=await withTransaction(pool,db=>registerContactMessage(db,actor,{actorId:recipient.actorId,role:recipient.role},topic));sendJson(res,201,message);return true;
  }
  const readMessage=path.match(/^\/api\/resources\/communication\/([^/]+)\/read$/);
  if(readMessage&&method==='POST'){
    const result=await pool.query('UPDATE contact_messages SET read_at=COALESCE(read_at,NOW()) WHERE id=$1 AND recipient_id=$2 RETURNING id',[decodeURIComponent(readMessage[1]!),actor.actorId]);
    if(!result.rowCount)throw new EntityNotFoundError('Comunicação não encontrada.');sendJson(res,200,{ok:true});return true;
  }
  if(path==='/api/resources/rules'&&method==='GET'){
    const rules=Object.values(await loadRuleRegistry(pool));
    const active=await pool.query<{version:string}>('SELECT version FROM jurisdiction_rule_sets WHERE is_active=TRUE');
    sendJson(res,200,{rules:rules.map(r=>({...r,active:active.rows.some(x=>x.version===r.version)}))});return true;
  }
  if(path==='/api/resources/rules'&&method==='POST'){
    if(actor.role!=='ANALYST')throw new PermissionDeniedError('Somente o analista pode registrar regras de laboratório.');
    const body=await readJsonBody(req);
    const code=typeof body.code==='string'?body.code.trim().toUpperCase():'';
    if(!/^[A-Z][A-Z0-9_]{2,29}$/.test(code))throw new PreconditionFailedError('Código deve ter 3 a 30 letras, números ou sublinhados.');
    const name=validateSyntheticText(body.name,80);
    const integer=(key:string,min:number,max:number)=>{const n=body[key];if(typeof n!=='number'||!Number.isInteger(n)||n<min||n>max)throw new PreconditionFailedError(`Parâmetro ${key} inválido.`);return n;};
    const hours=integer('hours',1,720),age=integer('age',1,30),months=integer('months',0,1200),bps=integer('bps',0,10000);
    if(typeof body.mandatory!=='boolean'||typeof body.wallet!=='boolean')throw new PreconditionFailedError('Defina revisão humana e destino.');
    const id=`rule-${randomUUID()}`,version=`${code}@1.0.0`;
    await withTransaction(pool,async db=>{
      if((await db.query('SELECT 1 FROM jurisdiction_rule_sets WHERE jurisdiction_code=$1',[code])).rowCount)throw new PreconditionFailedError('Código existente. Uma regra publicada não é sobrescrita.');
      if(Number((await db.query<{n:string}>('SELECT count(*)::text AS n FROM jurisdiction_rule_sets')).rows[0]?.n??0)>=30)throw new PreconditionFailedError('Limite de 30 regras por espaço de laboratório.');
      await db.query(`INSERT INTO jurisdiction_rule_sets(id,jurisdiction_code,version,display_name,confirmation_quorum,contestation_window_hours,requires_mandatory_analyst,minor_majority_age,resgate_penalty_months_threshold,resgate_penalty_rate_bps,allows_personal_wallet_portability,rules_payload) VALUES($1,$2,$3,$4,2,$5,$6,$7,$8,$9,$10,'{"synthetic":true}'::jsonb)`,[id,code,version,`${name} (fictícia)`,hours,body.mandatory,age,months,bps,body.wallet]);
      await recordAuditEvent(db,{actorId:actor.actorId,actorRole:actor.role,action:'JURISDICTION_RULE_REGISTERED',entityType:'jurisdiction_rule_sets',entityId:id,outcome:'SUCCESS',reasonCode:'SYNTHETIC_RECORD_CREATED',correlationId:`corr-${randomUUID()}`,metadata:{jurisdictionCode:code,ruleVersion:version}});
    });sendJson(res,201,{id,version});return true;
  }
  if(path==='/api/resources/people'&&method==='GET'){
    const rows=await pool.query<{id:string;name:string;role:string;contact:string;detail:string}>(`SELECT id,synthetic_name AS name,'HOLDER' AS role,'CANAL-TITULAR-'||id AS contact,'Titular fictício' AS detail FROM holders UNION ALL SELECT id,synthetic_name,'BENEFICIARY',synthetic_contact_channel,'Residência: '||residence_jurisdiction_code||' · Idade fictícia: '||fictitious_age::text FROM beneficiaries UNION ALL SELECT id,synthetic_name,'TRUSTED_PERSON',synthetic_contact_channel,relationship_label FROM trusted_persons UNION ALL SELECT id,synthetic_name,'GUARDIAN',synthetic_contact_channel,'Representante fictício' FROM guardians ORDER BY role,name`);
    // Only expose the actual contacts to roles allowed to manage the family directory.
    // Other participants receive their own profile and institutional service channels.
    const people=rows.rows.filter(p=>planning||p.id===actor.actorId);
    for(const staff of session.scenario.actors.filter(a=>['ADVISOR','ANALYST','EXECUTOR','AUDITOR'].includes(a.role))){
      if(planning||staff.role==='ADVISOR'||staff.actorId===actor.actorId)people.push({id:staff.actorId,name:staff.label,role:staff.role,contact:staff.role==='ADVISOR'?'ATENDIMENTO-LEGADO':'CANAL-'+staff.role,detail:staff.summary});
    }
    sendJson(res,200,{people});return true;
  }
  if(path==='/api/resources/people'&&method==='POST'){
    if(!['HOLDER','ADVISOR'].includes(actor.role))throw new PermissionDeniedError('Somente titular ou assessor pode cadastrar contatos.');
    const b=await readJsonBody(req);const name=validateSyntheticText(b.name,80),contact=validateSyntheticText(b.contact,100),detail=validateSyntheticText(b.detail??'Contato fictício',80);
    if(!['TRUSTED_PERSON','GUARDIAN'].includes(String(b.role)))throw new PreconditionFailedError('Cadastre beneficiários na distribuição; aqui cadastre pessoas de confiança ou representantes.');
    const id=`${b.role==='GUARDIAN'?'grd':'wit'}-${randomUUID()}`;
    await withTransaction(pool,async db=>{
      if(b.role==='TRUSTED_PERSON' && (await db.query('SELECT 1 FROM trusted_persons WHERE lower(synthetic_contact_channel)=lower($1)',[contact])).rowCount)throw new PreconditionFailedError('Já existe uma pessoa de confiança nesse canal fictício. Use três contatos distintos.');
      if(b.role==='GUARDIAN')await db.query('INSERT INTO guardians(id,synthetic_name,synthetic_doc_ref,synthetic_contact_channel) VALUES($1,$2,$3,$4)',[id,name,`DOC-FICTICIO-${id}`,contact]);
      else await db.query('INSERT INTO trusted_persons(id,synthetic_name,relationship_label,synthetic_contact_channel) VALUES($1,$2,$3,$4)',[id,name,detail,contact]);
      await recordAuditEvent(db,{actorId:actor.actorId,actorRole:actor.role,action:'SYNTHETIC_CONTACT_CREATED',entityType:'people',entityId:id,outcome:'SUCCESS',reasonCode:'SYNTHETIC_RECORD_CREATED',correlationId:`corr-${randomUUID()}`,metadata:{role:b.role}});
    });sendJson(res,201,{id});return true;
  }
  if(path==='/api/resources/guardian-designations'&&method==='POST'){
    if(!['HOLDER','ADVISOR'].includes(actor.role))throw new PermissionDeniedError('Perfil não autorizado.');
    const b=await readJsonBody(req);const beneficiaryId=String(b.beneficiaryId??''),guardianId=String(b.guardianId??'');
    await withTransaction(pool,async db=>{
      const eligible=await db.query(`SELECT 1 FROM registry_allocations a JOIN registry_versions v ON v.id=a.registry_version_id JOIN structures s ON s.id=v.structure_id JOIN beneficiaries b ON b.id=a.beneficiary_id JOIN jurisdiction_rule_sets r ON r.jurisdiction_code=s.jurisdiction_code AND r.is_active=TRUE WHERE a.beneficiary_id=$1 AND v.status='ACTIVE' AND b.fictitious_age<r.minor_majority_age AND ($2='ADVISOR' OR s.holder_id=$3) AND NOT EXISTS(SELECT 1 FROM succession_cases c WHERE c.structure_id=s.id AND c.state NOT IN ('CLOSED','REJECTED'))`,[beneficiaryId,actor.role,actor.actorId]);
      if(!eligible.rowCount||!(await db.query('SELECT 1 FROM guardians WHERE id=$1',[guardianId])).rowCount)throw new PreconditionFailedError('Selecione menor de registro ativo e representante cadastrado. Para caso aberto, use a revisão de representação.');
      await db.query('DELETE FROM beneficiary_guardian_designations WHERE beneficiary_id=$1',[beneficiaryId]);
      await db.query('INSERT INTO beneficiary_guardian_designations(beneficiary_id,guardian_id,designation_note) VALUES($1,$2,$3)',[beneficiaryId,guardianId,'Indicação fictícia; exige revisão humana no caso.']);
      await recordAuditEvent(db,{actorId:actor.actorId,actorRole:actor.role,action:'GUARDIAN_DESIGNATED',entityType:'beneficiary_guardian_designations',entityId:beneficiaryId,outcome:'SUCCESS',reasonCode:'SYNTHETIC_RECORD_CREATED',correlationId:`corr-${randomUUID()}`,metadata:{guardianId}});
    });sendJson(res,201,{ok:true});return true;
  }
  const doc=path.match(/^\/api\/resources\/documents\/([^/]+)$/);
  if(doc&&method==='GET'){
    const evidenceId=decodeURIComponent(doc[1]!);
    const ev=(await pool.query<{case_id:string;claim_id:string|null;document_code:string;evidence_kind:string;submitted_by_actor_id:string;content:string|null;sha256:string|null}>(`SELECT e.case_id,e.claim_id,e.document_code,e.evidence_kind,e.submitted_by_actor_id,d.content,d.sha256 FROM evidences e LEFT JOIN synthetic_documents d ON d.evidence_id=e.id WHERE e.id=$1`,[evidenceId])).rows[0];
    if(!ev)throw new EntityNotFoundError('Documento não encontrado.');
    if(ev.claim_id){await assertClaimAccess(pool,ev.claim_id,actor);if(!['ANALYST','ADVISOR','AUDITOR'].includes(actor.role)&&ev.submitted_by_actor_id!==actor.actorId)throw new PermissionDeniedError('Conteúdo reservado ao responsável pela evidência e equipe de conferência.');}
    else {await assertCaseAccess(pool,ev.case_id,actor);if(!(ev.evidence_kind==='CONTESTATION'?['ANALYST','ADVISOR','AUDITOR']:['ANALYST','ADVISOR','AUDITOR','HOLDER','TRUSTED_PERSON']).includes(actor.role)&&ev.submitted_by_actor_id!==actor.actorId)throw new PermissionDeniedError('Conteúdo reservado.');}
    sendJson(res,200,{documentCode:ev.document_code,content:ev.content,sha256:ev.sha256,legacy:ev.content===null});return true;
  }
  return false;
}
