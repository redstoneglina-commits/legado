import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { ActorRole, FrozenRegistrySnapshot } from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import {
  EntityNotFoundError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../stateMachine/errors.js';
import { requestTransition } from '../stateMachine/transitionService.js';

export type SimulatedChannel = 'EMAIL_SIMULATED' | 'SMS_SIMULATED' | 'IN_APP_SIMULATED';
export type NotificationStatus =
  | 'PREPARED'
  | 'SENT_SIMULATED'
  | 'DELIVERED_SIMULATED'
  | 'FAILED_SIMULATED';

export interface SimulatedNotificationRecord {
  id: string;
  caseId: string;
  beneficiaryId: string;
  referenceCode: string;
  channel: SimulatedChannel;
  maskedRecipient: string;
  neutralMessage: string;
  status: NotificationStatus;
  attemptCount: number;
  lastErrorCode: string | null;
  assistedAdvisorPath: string;
  sentAt: string;
}

function maskSyntheticRecipient(beneficiaryId: string, channel: SimulatedChannel): string {
  const shortId = beneficiaryId.slice(-4);
  if (channel === 'SMS_SIMULATED') {
    return `canal-sms-simulado://***-${shortId}`;
  }
  if (channel === 'EMAIL_SIMULATED') {
    return `canal-email-simulado://***-${shortId}`;
  }
  return `canal-app-simulado://***-${shortId}`;
}

function buildNeutralMessage(referenceCode: string): string {
  return (
    `[SIMULAÇÃO] Existe uma comunicação no Cartório Digital que pode exigir sua atenção. ` +
    `Código de referência: ${referenceCode}. ` +
    `Por proteção de informações, detalhes e valores só são exibidos após verificação de identidade ou atendimento assistido.`
  );
}

function mapRow(r: {
  id: string;
  case_id: string;
  beneficiary_id: string;
  reference_code: string;
  channel: SimulatedChannel;
  masked_recipient: string;
  neutral_message: string;
  status: NotificationStatus;
  attempt_count: number;
  last_error_code: string | null;
  assisted_advisor_path: string;
  sent_at: Date;
}): SimulatedNotificationRecord {
  return {
    id: r.id,
    caseId: r.case_id,
    beneficiaryId: r.beneficiary_id,
    referenceCode: r.reference_code,
    channel: r.channel,
    maskedRecipient: r.masked_recipient,
    neutralMessage: r.neutral_message,
    status: r.status,
    attemptCount: r.attempt_count,
    lastErrorCode: r.last_error_code,
    assistedAdvisorPath: r.assisted_advisor_path,
    sentAt: new Date(r.sent_at).toISOString(),
  };
}

export async function listCaseNotifications(
  pool: Pool,
  caseId: string
): Promise<SimulatedNotificationRecord[]> {
  const res = await pool.query<Parameters<typeof mapRow>[0]>(
    `SELECT * FROM simulated_notifications WHERE case_id = $1 ORDER BY sent_at ASC, id ASC`,
    [caseId]
  );
  return res.rows.map(mapRow);
}

export async function notifyCaseBeneficiaries(
  pool: Pool,
  input: {
    caseId: string;
    channel?: SimulatedChannel;
    simulateFailureForBeneficiaryIds?: string[];
    unavailableChannels?: SimulatedChannel[];
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<SimulatedNotificationRecord[]> {
  if (actor.role !== 'ADVISOR' && actor.role !== 'SYSTEM') {
    throw new PermissionDeniedError(
      `Papel ${actor.role} não pode disparar notificações simuladas.`
    );
  }

  const channel: SimulatedChannel = input.channel ?? 'IN_APP_SIMULATED';
  const correlationId = input.correlationId ?? `corr-notif-${randomUUID()}`;
  const failSet = new Set(input.simulateFailureForBeneficiaryIds ?? []);
  const unavailableSet = new Set(input.unavailableChannels ?? []);

  await withTransaction(pool, async (client) => {
    const tr = await requestTransition(pool, {
      domain: 'CASE',
      entityId: input.caseId,
      command: 'NOTIFY_BENEFICIARIES',
      actorId: actor.actorId,
      actorRole: actor.role,
      correlationId,
      txClient: client,
      metadata: { channel },
    });

    const caseRes = await client.query<{ frozen_snapshot: FrozenRegistrySnapshot }>(
      'SELECT frozen_snapshot FROM succession_cases WHERE id = $1',
      [tr.entityId]
    );
    const snapshot = caseRes.rows[0]?.frozen_snapshot;
    if (!snapshot) {
      throw new EntityNotFoundError(`Snapshot do caso ${input.caseId} não encontrado.`);
    }

    for (const alloc of snapshot.allocations) {
      const notifId = `notif-${randomUUID().slice(0, 10)}`;
      const refCode = `REF-SIM-${randomUUID().slice(0, 8).toUpperCase()}`;
      const isUnavailable = unavailableSet.has(channel);
      const isSimulatedFail = failSet.has(alloc.beneficiaryId);
      const status: NotificationStatus =
        isUnavailable || isSimulatedFail ? 'FAILED_SIMULATED' : 'DELIVERED_SIMULATED';
      const errorCode = isUnavailable
        ? 'CHANNEL_UNAVAILABLE'
        : isSimulatedFail
          ? 'SIMULATED_DELIVERY_FAILURE'
          : null;

      await client.query(
        `INSERT INTO simulated_notifications (
           id, case_id, beneficiary_id, reference_code, channel,
           masked_recipient, neutral_message, status, attempt_count,
           last_idempotency_key, last_error_code, assisted_advisor_path
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,1,$9,$10,$11)
         ON CONFLICT (case_id, beneficiary_id) DO NOTHING`,
        [
          notifId,
          input.caseId,
          alloc.beneficiaryId,
          refCode,
          channel,
          maskSyntheticRecipient(alloc.beneficiaryId, channel),
          buildNeutralMessage(refCode),
          status,
          `init-${input.caseId}-${alloc.beneficiaryId}`,
          errorCode,
          `/atendimento-assistido?ref=${refCode}`,
        ]
      );

      await recordAuditEvent(client, {
        caseId: input.caseId,
        actorId: actor.actorId,
        actorRole: actor.role,
        action: 'SIMULATED_NOTIFICATION_DISPATCHED',
        entityType: 'simulated_notifications',
        entityId: notifId,
        newState: status,
        correlationId,
        outcome: status === 'FAILED_SIMULATED' ? 'ERROR' : 'SUCCESS',
        reasonCode: errorCode ?? 'DELIVERED_SIMULATED',
        metadata: {
          channel,
          beneficiaryId: alloc.beneficiaryId,
          referenceCode: refCode,
        },
      });
    }
  });

  return listCaseNotifications(pool, input.caseId);
}

export async function resendSimulatedNotification(
  pool: Pool,
  input: {
    notificationId: string;
    idempotencyKey: string;
    simulateFailure?: boolean;
    channelUnavailable?: boolean;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<SimulatedNotificationRecord> {
  if (actor.role !== 'ADVISOR' && actor.role !== 'SYSTEM') {
    throw new PermissionDeniedError(
      `Papel ${actor.role} não pode reenviar notificações simuladas.`
    );
  }
  if (!input.idempotencyKey?.trim()) {
    throw new PreconditionFailedError('idempotencyKey é obrigatória para reenvio.');
  }

  const correlationId = input.correlationId ?? `corr-resend-${randomUUID()}`;

  return withTransaction(pool, async (client) => {
    const res = await client.query<
      Parameters<typeof mapRow>[0] & { last_idempotency_key: string | null }
    >('SELECT * FROM simulated_notifications WHERE id = $1 FOR UPDATE', [
      input.notificationId,
    ]);
    const existing = res.rows[0];
    if (!existing) {
      throw new EntityNotFoundError(
        `Notificação ${input.notificationId} não encontrada.`
      );
    }

    if (existing.last_idempotency_key === input.idempotencyKey.trim()) {
      return mapRow(existing);
    }

    const nextStatus: NotificationStatus =
      input.channelUnavailable || input.simulateFailure
        ? 'FAILED_SIMULATED'
        : 'DELIVERED_SIMULATED';
    const nextError = input.channelUnavailable
      ? 'CHANNEL_UNAVAILABLE'
      : input.simulateFailure
        ? 'SIMULATED_DELIVERY_FAILURE'
        : null;

    const updated = await client.query<Parameters<typeof mapRow>[0]>(
      `UPDATE simulated_notifications
       SET status = $2,
           attempt_count = attempt_count + 1,
           last_idempotency_key = $3,
           last_error_code = $4,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [existing.id, nextStatus, input.idempotencyKey.trim(), nextError]
    );

    await recordAuditEvent(client, {
      caseId: existing.case_id,
      actorId: actor.actorId,
      actorRole: actor.role,
      action: 'SIMULATED_NOTIFICATION_RESENT',
      entityType: 'simulated_notifications',
      entityId: existing.id,
      previousState: existing.status,
      newState: nextStatus,
      correlationId,
      idempotencyKey: input.idempotencyKey.trim(),
      outcome: nextStatus === 'FAILED_SIMULATED' ? 'ERROR' : 'SUCCESS',
      reasonCode: nextError ?? 'RESENT_SIMULATED',
      metadata: {
        channel: existing.channel,
        attemptCount: existing.attempt_count + 1,
      },
    });

    return mapRow(updated.rows[0]!);
  });
}

