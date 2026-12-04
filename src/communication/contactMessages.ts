import { randomUUID } from 'node:crypto';
import type { Pool,PoolClient } from 'pg';
import type { ActorRole } from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { PreconditionFailedError } from '../stateMachine/errors.js';
export const MESSAGE_TEMPLATES={
  ASSISTED:'Solicito atendimento assistido para entender a jornada e apresentar os documentos fictícios necessários. Nenhum patrimônio ou titularidade foi confirmado.',
  ORIENTATION:'Solicito orientação sobre as próximas etapas do laboratório. Consulte o protocolo e o módulo correspondente ao seu perfil.',
  CONTACT:'Existe uma solicitação de contato no laboratório LEGADO. Consulte a sua área de trabalho. A mensagem não confirma valores ou titularidade.',
  REVIEW:'Há uma etapa fictícia que pode exigir conferência. Consulte suas atribuições no caso; nenhuma decisão ou operação é autorizada por esta mensagem.',
  RECEIVED:'Recebi a comunicação simulada. As próximas etapas serão realizadas pelos módulos autorizados do sistema.'
} as const;
export type ContactTopic=keyof typeof MESSAGE_TEMPLATES;
type Actor={actorId:string;role:ActorRole};
export async function registerContactMessage(db:Pool|PoolClient,sender:Actor,recipient:Actor,topic:ContactTopic,protocol=`MSG-${randomUUID().slice(0,12).toUpperCase()}`){
  if(sender.actorId===recipient.actorId || !Object.hasOwn(MESSAGE_TEMPLATES,topic))throw new PreconditionFailedError('Destinatário ou tipo de comunicação inválido.');
  // All messages are neutral and predefined. They never carry case details or personal data.
  if(Number((await db.query<{n:string}>("SELECT count(*)::text AS n FROM contact_messages WHERE sender_id=$1 AND created_at>NOW()-INTERVAL '1 hour'",[sender.actorId])).rows[0]?.n??0)>=60)throw new PreconditionFailedError('Limite de comunicações simuladas por hora atingido.');
  const id=`msg-${randomUUID()}`;
  await db.query('INSERT INTO contact_messages(id,sender_id,sender_role,recipient_id,recipient_role,topic,protocol_code,body) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,sender.actorId,sender.role,recipient.actorId,recipient.role,topic,protocol,MESSAGE_TEMPLATES[topic]]);
  await recordAuditEvent(db,{actorId:sender.actorId,actorRole:sender.role,action:'CONTACT_MESSAGE_RECORDED',entityType:'contact_messages',entityId:id,newState:'SENT_SIMULATED',correlationId:`corr-${randomUUID()}`,outcome:'SUCCESS',reasonCode:'SYNTHETIC_COMMUNICATION',metadata:{recipientId:recipient.actorId,topic,protocolCode:protocol}});
  return {id,protocol};
}
