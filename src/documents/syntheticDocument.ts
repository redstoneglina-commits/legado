import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { PreconditionFailedError } from '../stateMachine/errors.js';
export function validateSyntheticText(value:unknown,max=12000):string {
  if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw new PreconditionFailedError(`Informe um texto fictício de 1 a ${max} caracteres.`);
  const text=value.trim();
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))throw new PreconditionFailedError('O anexo deve conter apenas texto válido.');
  if(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{11}\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\+\d{2}\s?\(?\d{2}\)?\s?\d{4,5}-?\d{4}/i.test(text))throw new PreconditionFailedError('Use somente dados fictícios; não envie CPF, e-mail, telefone ou documentos reais.');
  return text;
}
export async function storeSyntheticDocument(db:PoolClient,id:string,content:string):Promise<void>{
  const text=validateSyntheticText(content);
  await db.query('INSERT INTO synthetic_documents(evidence_id,content,sha256) VALUES($1,$2,$3)',[id,text,createHash('sha256').update(text,'utf8').digest('hex')]);
}
