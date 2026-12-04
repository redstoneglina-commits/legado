import { requestApi,postAction } from './workflowClient.js';
export interface Person {id:string;name:string;role:string;contact:string;detail:string}
export interface Rule {jurisdictionCode:string;version:string;displayName:string;confirmationQuorum:number;contestationWindowHours:number;requiresMandatoryAnalyst:boolean;minorMajorityAge:number;resgatePenaltyMonthsThreshold:number;resgatePenaltyRateBps:number;allowsPersonalWalletPortability:boolean;active:boolean}
export const getPeople=(sessionId:string)=>requestApi<{people:Person[]}>(sessionId,'/api/resources/people').then(r=>r.people);
export const getRules=(sessionId:string)=>requestApi<{rules:Rule[]}>(sessionId,'/api/resources/rules').then(r=>r.rules);
export const addPerson=(sessionId:string,payload:unknown)=>postAction(sessionId,'/api/resources/people',payload);
export const addRule=(sessionId:string,payload:unknown)=>postAction(sessionId,'/api/resources/rules',payload);
export const designateGuardian=(sessionId:string,payload:unknown)=>postAction(sessionId,'/api/resources/guardian-designations',payload);
export const getDocument=(sessionId:string,id:string)=>requestApi<{documentCode:string;content:string|null;sha256:string|null;legacy:boolean}>(sessionId,`/api/resources/documents/${encodeURIComponent(id)}`);
export interface ContactMessage {id:string;senderId:string;senderRole:string;recipientId:string;recipientRole:string;topic:string;protocol:string;body:string;createdAt:string;readAt:string|null}
export interface CaseNotice {id:string;referenceCode:string;neutralMessage:string;channel:string;sentAt:string;status:string}
export const getCommunication=(sessionId:string)=>requestApi<{messages:ContactMessage[];notices:CaseNotice[]}>(sessionId,'/api/resources/communication');
export const sendCommunication=(sessionId:string,recipientId:string,topic:string)=>postAction<{id:string;protocol:string}>(sessionId,'/api/resources/communication',{recipientId,topic});
export const readCommunication=(sessionId:string,id:string)=>postAction(sessionId,`/api/resources/communication/${encodeURIComponent(id)}/read`,{});
