import { randomBytes, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { createDemoInstance, poolForClient, withSessionLock, assertSessionCapacity } from './demoIsolation.js';
import { assertDemoModeAllowed, DemoValidationError, getDemoSession, type DemoSessionState } from './demoSessionService.js';
import { getDemoScenario } from './demoCatalog.js';
import {digest,parseWorkspaceCredentials,hashPassword,verifyPassword} from './workspaceCredentials.js';
async function issueToken(db:Pool|PoolClient,sessionId:string):Promise<string>{
  const token=`lab_${randomBytes(32).toString('hex')}`;
  await db.query('DELETE FROM public.workspace_tokens WHERE session_id=$1 AND expires_at<=NOW()',[sessionId]);
  await db.query("INSERT INTO public.workspace_tokens(token_hash,session_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '24 hours')",[digest(token),sessionId]); return token;
}
export async function createWorkspace(pool:Pool,body:Record<string,unknown>):Promise<DemoSessionState>{
  assertDemoModeAllowed(); const {alias,password}=parseWorkspaceCredentials(body);
  const name=typeof body.name==='string'?body.name.trim():'';
  if(name.length<2||name.length>80||/[\d@]/.test(name))throw new DemoValidationError('Informe um nome fictício de titular, sem dados pessoais.');
  const scenario=getDemoScenario(typeof body.scenarioId==='string'?body.scenarioId:'familia-oliveira'); if(!scenario)throw new DemoValidationError('Jurisdição inicial inválida.');
  const hash=await hashPassword(password); const id=`demo_${randomUUID()}`;
  return withSessionLock(pool,id,async client=>{
    try {
      await client.query('BEGIN');
      await assertSessionCapacity(client,true);
      await client.query("INSERT INTO public.demo_sessions(id,scenario_id,active_actor_id,active_actor_role,starting_point,workspace_name) VALUES($1,$2,'hold-lab','HOLDER','registration',$3)",[id,scenario.id,name]);
      const inserted=await client.query('INSERT INTO public.workspace_accounts(alias,session_id,password_hash) VALUES($1,$2,$3) ON CONFLICT(alias) DO NOTHING RETURNING alias',[alias,id,hash]);
      if(!inserted.rowCount)throw new DemoValidationError('Usuário indisponível. Escolha outro nome de acesso.');
      await client.query('COMMIT');
      await createDemoInstance(client,id,scenario.id,false,'registration');
      const state=await getDemoSession(poolForClient(client),id);
      return {...state,sessionId:await issueToken(client,id)};
    }catch(error){await client.query('ROLLBACK').catch(()=>{}); /* Only this newly generated session can be removed. */
      const instances=await client.query('SELECT 1 FROM public.demo_instances WHERE session_id=$1',[id]);
      if(!instances.rowCount)await client.query('DELETE FROM public.demo_sessions WHERE id=$1',[id]); throw error;}
  });
}
export async function loginWorkspace(pool:Pool,body:Record<string,unknown>):Promise<DemoSessionState>{
  assertDemoModeAllowed(); const {alias,password}=parseWorkspaceCredentials(body);
  const row=(await pool.query<{session_id:string;password_hash:string;locked_until:Date|null}>('SELECT session_id,password_hash,locked_until FROM public.workspace_accounts WHERE alias=$1',[alias])).rows[0];
  const denied=()=>Object.assign(new Error('Credenciais inválidas ou acesso temporariamente bloqueado.'),{httpStatus:401,code:'INVALID_CREDENTIALS'});
  if(!row){await verifyPassword(password,'00000000000000000000000000000000:'+ '0'.repeat(128));throw denied();}
  return withSessionLock(pool,row.session_id,async client=>{
    const account=(await client.query<typeof row>('SELECT session_id,password_hash,locked_until FROM public.workspace_accounts WHERE alias=$1',[alias])).rows[0];
    if(!account||(account.locked_until&&new Date(account.locked_until)>new Date()))throw denied();
    if(!await verifyPassword(password,account.password_hash)){
      await client.query("UPDATE public.workspace_accounts SET failed_attempts=CASE WHEN failed_attempts>=5 THEN 1 ELSE failed_attempts+1 END, locked_until=CASE WHEN failed_attempts=4 THEN NOW()+INTERVAL '15 minutes' ELSE NULL END WHERE alias=$1",[alias]);throw denied();
    }
    await client.query('UPDATE public.workspace_accounts SET failed_attempts=0,locked_until=NULL WHERE alias=$1',[alias]);
    const state=await getDemoSession(poolForClient(client),account.session_id);
    await client.query('UPDATE public.demo_sessions SET updated_at=NOW() WHERE id=$1',[account.session_id]);
    return {...state,sessionId:await issueToken(client,account.session_id)};
  });
}
/** Translate bearer credentials into internal session IDs; never accept a workspace ID itself. */
export async function resolveAccess(pool:Pool,credential:string):Promise<string>{
  if(/^lab_[a-f0-9]{64}$/.test(credential)){
    const row=(await pool.query<{session_id:string}>('SELECT session_id FROM public.workspace_tokens WHERE token_hash=$1 AND expires_at>NOW()',[digest(credential)])).rows[0];
    if(row)return row.session_id;
  }else if(/^demo_[a-f0-9-]{36}$/.test(credential)){
    const row=(await pool.query<{id:string}>('SELECT id FROM public.demo_sessions WHERE id=$1 AND workspace_name IS NULL',[credential])).rows[0]; if(row)return row.id;
  }
  throw Object.assign(new Error('Sessão expirada ou inválida. Entre novamente.'),{httpStatus:401,code:'SESSION_REQUIRED'});
}
export async function logoutWorkspace(pool:Pool,credential:string):Promise<void>{if(/^lab_[a-f0-9]{64}$/.test(credential))await pool.query('DELETE FROM public.workspace_tokens WHERE token_hash=$1',[digest(credential)]);}
