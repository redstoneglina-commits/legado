import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { ActorRole, FrozenRegistrySnapshot } from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import { registerContactMessage } from '../communication/contactMessages.js';
import { requestTransition } from '../stateMachine/transitionService.js';

export interface NeutralClaimResponse {
  protocolCode: string;
  status: 'RECEIVED_NEUTRAL' | 'ASSISTED_REQUEST_OPENED';
  message: string;
  nextSteps: string[];
  // Campos sensíveis explicitamente ausentes antes da verificação de identidade
}

const NEUTRAL_MESSAGE =
  'Recebemos sua solicitação. Por proteção de informações, não confirmamos valores, titularidade ou detalhes antes da verificação de identidade.';

const NEXT_STEPS = [
  'Guarde o número de protocolo informado acima.',
  'Na próxima etapa, apresente seu documento sintético para verificação de identidade.',
  'Se não possuir código de referência, utilize o atendimento assistido com um assessor.',
];

export async function startClaimByReferenceCode(
  pool: Pool,
  input: {
    referenceCode?: string;
    requestAssistedService?: boolean;
    simulatedExpired?: boolean;
    correlationId?: string;
  },
  actor: { actorId: string; role: ActorRole }
): Promise<NeutralClaimResponse> {
  const correlationId = input.correlationId ?? `corr-claim-${randomUUID()}`;
  const protocolCode = `PROT-${randomUUID().slice(0, 8).toUpperCase()}`;

  if (input.requestAssistedService || !input.referenceCode?.trim()) {
    await withTransaction(pool,async client=>{
    if(actor.role!=='ADVISOR')await registerContactMessage(client,actor,{actorId:'adv-demo-01',role:'ADVISOR'},'ASSISTED',protocolCode);
    await recordAuditEvent(client, {
      actorId: actor.actorId,
      actorRole: actor.role,
      action: 'ASSISTED_CLAIM_REQUESTED',
      entityType: 'beneficiary_claims',
      entityId: protocolCode,
      newState: 'ASSISTED_REQUEST_OPENED',
      correlationId,
      outcome: 'SUCCESS',
      reasonCode: 'NO_REFERENCE_CODE_ASSISTED',
      metadata: { protocolCode },
    });
    });

    return {
      protocolCode,
      status: 'ASSISTED_REQUEST_OPENED',
      message:
        'Solicitação de atendimento assistido registrada. Um assessor orientará a verificação inicial sem expor dados prévios.',
      nextSteps: NEXT_STEPS,
    };
  }

  const refCode = input.referenceCode.trim().toUpperCase();

  if (input.simulatedExpired) {
    await recordAuditEvent(pool, {
      actorId: actor.actorId,
      actorRole: actor.role,
      action: 'CLAIM_REFERENCE_EXPIRED',
      entityType: 'beneficiary_claims',
      entityId: protocolCode,
      correlationId,
      outcome: 'BLOCKED',
      reasonCode: 'REFERENCE_CODE_EXPIRED',
      metadata: { protocolCode },
    });

    return {
      protocolCode,
      status: 'RECEIVED_NEUTRAL',
      message: NEUTRAL_MESSAGE,
      nextSteps: NEXT_STEPS,
    };
  }

  await withTransaction(pool, async (client) => {
    const notifRes = await client.query<{
      case_id: string;
      beneficiary_id: string;
      reference_code: string;
    }>(
      `SELECT case_id, beneficiary_id, reference_code
       FROM simulated_notifications
       WHERE UPPER(reference_code) = $1
       LIMIT 1`,
      [refCode]
    );
    const notif = notifRes.rows[0];

    if (!notif) {
      await recordAuditEvent(client, {
        actorId: actor.actorId,
        actorRole: actor.role,
        action: 'CLAIM_LOOKUP_NEUTRAL',
        entityType: 'beneficiary_claims',
        entityId: protocolCode,
        correlationId,
        outcome: 'DENIED',
        reasonCode: 'REFERENCE_NOT_FOUND_NEUTRAL',
        metadata: { protocolCode },
      });
      return;
    }

    // Neutral response never authorizes a different beneficiary's claim.
    let canStart=actor.role==='ADVISOR' || (actor.role==='BENEFICIARY' && actor.actorId===notif.beneficiary_id);
    if(actor.role==='GUARDIAN'){
      const linked=await client.query('SELECT 1 FROM guardian_links WHERE case_id=$1 AND beneficiary_id=$2 AND guardian_id=$3',[notif.case_id,notif.beneficiary_id,actor.actorId]);
      canStart=Boolean(linked.rows[0]);
      if(!canStart){
        const designated=await client.query('SELECT 1 FROM beneficiary_guardian_designations d WHERE d.beneficiary_id=$1 AND d.guardian_id=$2 AND NOT EXISTS (SELECT 1 FROM guardian_links g WHERE g.case_id=$3 AND g.beneficiary_id=d.beneficiary_id)',[notif.beneficiary_id,actor.actorId,notif.case_id]);
        canStart=Boolean(designated.rows[0]);
      }
    }
    if(!canStart) return;

    const caseRes = await client.query<{
      id: string;
      state: string;
      frozen_snapshot: FrozenRegistrySnapshot;
    }>(
      'SELECT id, state, frozen_snapshot FROM succession_cases WHERE id = $1 FOR UPDATE',
      [notif.case_id]
    );
    const sc = caseRes.rows[0];
    if (!sc) return;

    if (sc.state === 'BENEFICIARIES_NOTIFIED') {
      await requestTransition(pool, {
        domain: 'CASE',
        entityId: sc.id,
        command: 'OPEN_CLAIMS_PHASE',
        actorId: actor.actorId,
        actorRole: actor.role,
        correlationId,
        txClient: client,
      });
    }

    const existingClaimRes = await client.query<{ id: string; state: string; lock_version: number }>(
      `SELECT id, state, lock_version
       FROM beneficiary_claims
       WHERE case_id = $1 AND beneficiary_id = $2
       FOR UPDATE`,
      [notif.case_id, notif.beneficiary_id]
    );

    let claimId = existingClaimRes.rows[0]?.id;
    let claimState = existingClaimRes.rows[0]?.state;
    let claimLock = existingClaimRes.rows[0]?.lock_version ?? 1;

    if (!claimId) {
      const alloc = sc.frozen_snapshot.allocations.find(
        (a) => a.beneficiaryId === notif.beneficiary_id
      );
      if (!alloc) return;

      const destRuleRes = await client.query<{ id: string; version: string }>(
        `SELECT id, version FROM jurisdiction_rule_sets
         WHERE jurisdiction_code = $1 AND is_active = TRUE
         ORDER BY created_at DESC LIMIT 1`,
        [alloc.residenceJurisdictionCode]
      );
      const destRule = destRuleRes.rows[0];
      if (!destRule) return;

      const grossCredits = (
        (Number(sc.frozen_snapshot.totalCredits) * Number(alloc.percentage)) /
        100
      ).toFixed(2);

      claimId = `claim-${randomUUID().slice(0, 10)}`;
      claimState = 'NOTIFIED';
      claimLock = 1;

      await client.query(
        `INSERT INTO beneficiary_claims (
           id, case_id, beneficiary_id, state, unaware_of_investment,
           reference_code, destination_jurisdiction_code, destination_rule_set_id,
           destination_rule_version, snapshot_percentage, snapshot_gross_credits,
           is_minor_at_open
         ) VALUES ($1,$2,$3,'NOTIFIED',$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          claimId,
          sc.id,
          notif.beneficiary_id,
          alloc.unawareOfInvestment,
          notif.reference_code,
          alloc.residenceJurisdictionCode,
          destRule.id,
          destRule.version,
          alloc.percentage,
          grossCredits,
          alloc.fictitiousAge < 18,
        ]
      );
    }

    if (claimState === 'NOTIFIED') {
      await requestTransition(pool, {
        domain: 'CLAIM',
        entityId: claimId,
        command: 'START_CLAIM',
        actorId: actor.actorId,
        actorRole: actor.role,
        expectedLockVersion: claimLock,
        correlationId,
        txClient: client,
        metadata: { protocolCode },
      });
    }
  });

  return {
    protocolCode,
    status: 'RECEIVED_NEUTRAL',
    message: NEUTRAL_MESSAGE,
    nextSteps: NEXT_STEPS,
  };
}

