import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import { withDemoSessionScope } from '../demo/demoIsolation.js';
import { handleDemoRequest } from './demoRouter.js';
import { handleRegistryRequest } from './registryRouter.js';
import { handleCasesRequest } from './casesRouter.js';
import { handleClaimsRequest } from './claimsRouter.js';
import { handleAuditRequest } from './auditRouter.js';
import { createWorkspace, loginWorkspace, logoutWorkspace, resolveAccess } from '../demo/workspaceAuth.js';
import { handleWorkspaceResources } from './workspaceResourcesRouter.js';
import { sendJson, readJsonBody } from './http.js';

/** Both local HTTP and Vercel use this exact isolation boundary. */
export async function handleApiRequest(pool: Pool, req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const path=new URL(req.url??'/', 'http://localhost').pathname;
    const method=req.method??'GET';
    const raw=req.headers['x-demo-session-id'];
    const credential=typeof raw==='string'?raw.trim():'';
    if(method==='POST'&&path==='/api/workspace/signup'){sendJson(res,201,await createWorkspace(pool,await readJsonBody(req)));return;}
    if(method==='POST'&&path==='/api/workspace/login'){sendJson(res,200,await loginWorkspace(pool,await readJsonBody(req)));return;}
    if(method==='POST'&&path==='/api/workspace/logout'){await logoutWorkspace(pool,credential);sendJson(res,200,{ok:true});return;}
    if(path==='/api/demo/catalog'||path==='/api/demo/enter'){if(await handleDemoRequest(pool,req,res))return;}
    const sessionId=credential?await resolveAccess(pool,credential):'';
    if (!sessionId) {
      sendJson(res, 401, { error: 'SESSION_REQUIRED', message: 'Entre na demonstração para continuar.' });
      return;
    }
    req.headers['x-demo-session-id']=sessionId;
    if(await handleDemoRequest(pool,req,res,credential))return;
    await withDemoSessionScope(pool, sessionId, async (scoped,session) => {
      const expected=req.headers['x-demo-context'];
      if(typeof expected==='string'&&expected!==`${session.scenario.id}:${session.activeActor.actorId}:${session.resetCount}`){sendJson(res,409,{error:'STALE_CONTEXT',message:'O perfil ou cenário mudou em outra aba. Atualize a página antes de continuar.'});return;}
      if(await handleWorkspaceResources(scoped,session,req,res))return;
      if (await handleRegistryRequest(scoped, req, res)) return;
      if (await handleCasesRequest(scoped, req, res)) return;
      if (await handleClaimsRequest(scoped, req, res)) return;
      if (await handleAuditRequest(scoped, req, res)) return;
      sendJson(res, 404, { error: 'NOT_FOUND', message: 'Endpoint não encontrado.' });
    });
  } catch (error) {
    if (res.writableEnded) return;
    const known = error as { httpStatus?: number; code?: string; message?: string };
    if (typeof known.httpStatus === 'number' && known.httpStatus >= 400 && known.httpStatus < 500) {
      sendJson(res, known.httpStatus, { error: known.code, message: known.message });
      return;
    }
    sendJson(res, 500, {
      error: 'INTERNAL_ERROR',
      message: 'Não foi possível concluir a solicitação. Confira a configuração e as migrations do servidor.',
    });
  }
}
