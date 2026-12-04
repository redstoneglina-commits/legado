import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Pool } from 'pg';
import type { AuditEventRecord } from '../db/types.js';
import {
  DemoModeDisabledError,
  DemoSessionNotFoundError,
  getDemoSession,
} from '../demo/demoSessionService.js';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

export async function handleAuditRequest(
  pool: Pool,
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  const method = (req.method ?? 'GET').toUpperCase();

  if (path !== '/api/audit/events') {
    return false;
  }

  if (method !== 'GET') {
    sendJson(res, 405, {
      error: 'METHOD_NOT_ALLOWED',
      message: 'A trilha de auditoria é estritamente somente leitura.',
    });
    return true;
  }

  try {
    const rawSession = req.headers['x-demo-session-id'];
    const sessionId = typeof rawSession === 'string' ? rawSession.trim() : '';
    if (!sessionId) {
      sendJson(res, 403, {
        error: 'AUDIT_ACCESS_DENIED',
        message: 'Sessão de demonstração obrigatória para consultar auditoria.',
      });
      return true;
    }

    const session = await getDemoSession(pool, sessionId);
    const role = session.activeActor.role;
    if (role !== 'AUDITOR' && role !== 'ANALYST') {
      sendJson(res, 403, {
        error: 'AUDIT_ACCESS_DENIED',
        message: `Perfil ${role} não possui permissão para consultar o painel de auditoria.`,
      });
      return true;
    }

    const caseId = url.searchParams.get('caseId')?.trim() || undefined;
    const actorId = url.searchParams.get('actorId')?.trim() || undefined;
    const action = url.searchParams.get('action')?.trim() || undefined;
    const state = url.searchParams.get('state')?.trim() || undefined;
    const from = url.searchParams.get('from')?.trim() || undefined;
    const to = url.searchParams.get('to')?.trim() || undefined;
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      50,
      Math.max(1, Number(url.searchParams.get('pageSize') ?? 20) || 20)
    );
    const offset = (page - 1) * pageSize;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (caseId) {
      params.push(caseId);
      conditions.push(`case_id = $${params.length}`);
    }
    if (actorId) {
      params.push(actorId);
      conditions.push(`actor_id = $${params.length}`);
    }
    if (action) {
      params.push(action);
      conditions.push(`action = $${params.length}`);
    }
    if (state) {
      params.push(state);
      conditions.push(
        `(previous_state = $${params.length} OR new_state = $${params.length})`
      );
    }
    if (from) {
      params.push(from);
      conditions.push(`occurred_at >= $${params.length}::timestamptz`);
    }
    if (to) {
      params.push(to);
      conditions.push(`occurred_at <= $${params.length}::timestamptz`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM audit_events ${whereClause}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? '0');

    const queryParams = [...params, pageSize, offset];
    const rowsRes = await pool.query<AuditEventRecord>(
      `SELECT id, occurred_at, correlation_id, idempotency_key,
              actor_id, actor_role, action, entity_type, entity_id,
              case_id, claim_id, previous_state, new_state, rule_version,
              outcome, reason_code, summary_redacted
       FROM audit_events
       ${whereClause}
       ORDER BY occurred_at ASC, id ASC
       LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}`,
      queryParams
    );

    sendJson(res, 200, {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      events: rowsRes.rows,
    });
    return true;
  } catch (error) {
    if (
      error instanceof DemoModeDisabledError ||
      error instanceof DemoSessionNotFoundError
    ) {
      sendJson(res, error.httpStatus, {
        error: error.code,
        message: error.message,
      });
      return true;
    }
    sendJson(res, 500, {
      error: 'INTERNAL_ERROR',
      message: 'Erro interno ao consultar trilha de auditoria.',
    });
    return true;
  }
}

