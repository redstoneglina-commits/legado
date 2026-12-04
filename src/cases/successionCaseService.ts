import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type {
  ActorRole,
  CaseState,
  FrozenRegistrySnapshot,
} from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import {
  EntityNotFoundError,
  PermissionDeniedError,
  PreconditionFailedError,
} from '../stateMachine/errors.js';
import { assertCaseAccess, assertStructureAccess } from './accessControl.js';
import { workflowNow } from '../db/clock.js';
import { requestTransition } from '../stateMachine/transitionService.js';

export interface CaseActorContext {
  actorId: string;
  role: ActorRole;
}

export interface OpenSuccessionCaseInput {
  structureId: string;
  declaredEventDate: string;
  notes?: string;
  correlationId?: string;
  auditMetadata?: Record<string, unknown>;
}

export interface SuccessionCaseSummary {
  id: string;
  structureId: string;
  structureCode: string;
  structureJurisdictionCode: string;
  structureRuleVersion: string;
  registryVersionId: string;
  state: CaseState;
  reportedByActorId: string;
  reportedByRole: ActorRole;
  reportedAt: string;
  lockVersion: number;
}

export class DuplicateSuccessionCaseError extends Error {
  readonly code = 'DUPLICATE_SUCCESSION_CASE';
  readonly httpStatus = 409;

  constructor(message: string) {
    super(message);
    this.name = 'DuplicateSuccessionCaseError';
  }
}

const ALLOWED_OPEN_ROLES: ReadonlySet<ActorRole> = new Set([
  'ADVISOR',
  'TRUSTED_PERSON',
  'GUARDIAN',
  'BENEFICIARY',
]);

function validateDeclaredEventDate(dateStr: string): string {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    throw new PreconditionFailedError(
      'Data declarada do evento deve estar no formato YYYY-MM-DD.'
    );
  }
  const parsed = new Date(`${dateStr.trim()}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new PreconditionFailedError('Data declarada do evento inválida.');
  }
  return dateStr.trim();
}

export async function listSuccessionCases(
  pool: Pool,
  actor?: CaseActorContext
): Promise<SuccessionCaseSummary[]> {
  const res = await pool.query<{
    id: string;
    structure_id: string;
    structure_code: string;
    structure_jurisdiction_code: string;
    structure_rule_version: string;
    registry_version_id: string;
    state: CaseState;
    reported_by_actor_id: string;
    reported_by_role: ActorRole;
    reported_at: Date;
    lock_version: number;
  }>(
    `SELECT
       sc.id,
       sc.structure_id,
       s.structure_code,
       sc.structure_jurisdiction_code,
       sc.structure_rule_version,
       sc.registry_version_id,
       sc.state,
       sc.reported_by_actor_id,
       sc.reported_by_role,
       sc.reported_at,
       sc.lock_version
     FROM succession_cases sc
     JOIN structures s ON s.id = sc.structure_id
     ORDER BY sc.reported_at DESC`
  );

  const visible=[];
  for(const row of res.rows){
    try { if(actor) await assertCaseAccess(pool,row.id,actor); visible.push(row); }
    catch(error){ if(!(error instanceof PermissionDeniedError)) throw error; }
  }
  return visible.map((r) => ({
    id: r.id,
    structureId: r.structure_id,
    structureCode: r.structure_code,
    structureJurisdictionCode: r.structure_jurisdiction_code,
    structureRuleVersion: r.structure_rule_version,
    registryVersionId: r.registry_version_id,
    state: r.state,
    reportedByActorId: r.reported_by_actor_id,
    reportedByRole: r.reported_by_role,
    reportedAt: new Date(r.reported_at).toISOString(),
    lockVersion: r.lock_version,
  }));
}

/**
 * Abre um novo caso sucessório congelando o snapshot da versão ACTIVE
 * e fixando a versão vigente da regra de jurisdição.
 * Não valida evidência, não envia notificações e não executa saídas.
 */
export async function openSuccessionCase(
  pool: Pool,
  input: OpenSuccessionCaseInput,
  actor: CaseActorContext
): Promise<SuccessionCaseSummary> {
  if (!ALLOWED_OPEN_ROLES.has(actor.role)) {
    throw new PermissionDeniedError(
      `Papel ${actor.role} não tem permissão para abrir caso sucessório.`
    );
  }

  await assertStructureAccess(pool,input.structureId,actor);
  const declaredEventDate = validateDeclaredEventDate(input.declaredEventDate);
  const correlationId = input.correlationId ?? `corr-case-${randomUUID()}`;

  return withTransaction(pool, async (client) => {
    const strRes = await client.query<{
      id: string;
      holder_id: string;
      structure_code: string;
      jurisdiction_code: string;
      total_credits: string;
      investment_months: number;
    }>(
      `SELECT id, holder_id, structure_code, jurisdiction_code, total_credits::text, investment_months
       FROM structures
       WHERE id = $1
       FOR UPDATE`,
      [input.structureId]
    );
    const structure = strRes.rows[0];
    if (!structure) {
      throw new EntityNotFoundError(
        `Titular/estrutura ${input.structureId} não encontrado.`
      );
    }

    const openRes = await client.query<{ id: string; state: string }>(
      `SELECT id, state FROM succession_cases
       WHERE structure_id = $1 AND state NOT IN ('CLOSED', 'REJECTED')
       LIMIT 1`,
      [structure.id]
    );
    if (openRes.rows[0]) {
      throw new DuplicateSuccessionCaseError(
        `Já existe caso sucessório aberto (${openRes.rows[0].id} — ${openRes.rows[0].state}) para esta estrutura.`
      );
    }

    const activeRegRes = await client.query<{
      id: string;
      version_number: number;
      lock_version: number;
    }>(
      `SELECT id, version_number, lock_version
       FROM registry_versions
       WHERE structure_id = $1 AND status = 'ACTIVE'
       FOR UPDATE`,
      [structure.id]
    );
    const activeReg = activeRegRes.rows[0];
    if (!activeReg) {
      throw new PreconditionFailedError(
        'Não há versão ACTIVE do registro de beneficiários para abrir o caso.'
      );
    }

    const allocRes = await client.query<{
      beneficiary_id: string;
      synthetic_name: string;
      residence_jurisdiction_code: string;
      fictitious_age: number;
      percentage: string;
      unaware_of_investment: boolean;
      synthetic_contact_channel: string;
    }>(
      `SELECT
         ra.beneficiary_id,
         ra.beneficiary_snapshot->>'syntheticName' AS synthetic_name,
         ra.beneficiary_snapshot->>'residenceJurisdictionCode' AS residence_jurisdiction_code,
         (ra.beneficiary_snapshot->>'fictitiousAge')::int AS fictitious_age,
         ra.percentage::text,
         ra.beneficiary_snapshot->>'syntheticContactChannel' AS synthetic_contact_channel,
         ra.unaware_of_investment
       FROM registry_allocations ra
       JOIN beneficiaries b ON b.id = ra.beneficiary_id
       WHERE ra.registry_version_id = $1`,
      [activeReg.id]
    );

    const witRes = await client.query<{
      trusted_person_id: string;
      synthetic_name: string;
      slot_order: 1 | 2 | 3;
    }>(
      `SELECT rtp.trusted_person_id, tp.synthetic_name, rtp.slot_order
       FROM registry_trusted_persons rtp
       JOIN trusted_persons tp ON tp.id = rtp.trusted_person_id
       WHERE rtp.registry_version_id = $1
       ORDER BY rtp.slot_order ASC`,
      [activeReg.id]
    );

    // Beneficiário só pode abrir se fizer parte do registro ativo da estrutura
    if (
      actor.role === 'BENEFICIARY' &&
      !allocRes.rows.some((a) => a.beneficiary_id === actor.actorId)
    ) {
      throw new PermissionDeniedError(
        'Beneficiário sem vínculo com esta estrutura não pode abrir caso sucessório.'
      );
    }

    const ruleRes = await client.query<{ id: string; version: string }>(
      `SELECT id, version
       FROM jurisdiction_rule_sets
       WHERE jurisdiction_code = $1 AND is_active = TRUE
       ORDER BY created_at DESC
       LIMIT 1`,
      [structure.jurisdiction_code]
    );
    const activeRule = ruleRes.rows[0];
    if (!activeRule) {
      throw new PreconditionFailedError(
        `Regra de jurisdição ativa não encontrada para ${structure.jurisdiction_code}.`
      );
    }

    const frozenSnapshot: FrozenRegistrySnapshot = {
      registryVersionId: activeReg.id,
      versionNumber: activeReg.version_number,
      structureId: structure.id,
      structureCode: structure.structure_code,
      structureJurisdictionCode: structure.jurisdiction_code,
      totalCredits: structure.total_credits,
      investmentMonths: structure.investment_months,
      allocations: allocRes.rows.map((a) => ({
        beneficiaryId: a.beneficiary_id,
        syntheticName: a.synthetic_name,
        residenceJurisdictionCode: a.residence_jurisdiction_code,
        fictitiousAge: a.fictitious_age,
        percentage: a.percentage,
        unawareOfInvestment: a.unaware_of_investment,
        syntheticContactChannel: a.synthetic_contact_channel,
      })),
      trustedPersons: witRes.rows.map((w) => ({
        witnessId: w.trusted_person_id,
        syntheticName: w.synthetic_name,
        slotOrder: w.slot_order,
      })),
    };

    // Congela a versão ACTIVE via Serviço Central de Transições
    await requestTransition(pool, {
      domain: 'REGISTRY',
      entityId: activeReg.id,
      command: 'FREEZE_REGISTRY_FOR_CASE',
      actorId: actor.actorId,
      actorRole: actor.role,
      expectedLockVersion: activeReg.lock_version,
      correlationId,
      txClient: client,
      metadata: {
        structureId: structure.id,
        declaredEventDate,
      },
    });

    const caseId = `case-${randomUUID().slice(0, 10)}`;
    await client.query(
      `INSERT INTO succession_cases (
         id, structure_id, registry_version_id, structure_rule_set_id,
         structure_jurisdiction_code, structure_rule_version, frozen_snapshot,
         state, reported_by_actor_id, reported_by_role
       ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,'EVENT_REPORTED',$8,$9)`,
      [
        caseId,
        structure.id,
        activeReg.id,
        activeRule.id,
        structure.jurisdiction_code,
        activeRule.version,
        JSON.stringify(frozenSnapshot),
        actor.actorId,
        actor.role,
      ]
    );

    await recordAuditEvent(client, {
      caseId,
      actorId: actor.actorId,
      actorRole: actor.role,
      action: 'CASE_EVENT_REPORTED',
      entityType: 'succession_cases',
      entityId: caseId,
      newState: 'EVENT_REPORTED',
      ruleVersion: activeRule.version,
      correlationId,
      outcome: 'SUCCESS',
      reasonCode: 'EVENT_REPORTED',
      metadata: {
        structureId: structure.id,
        declaredEventDate,
        registryVersionId: activeReg.id,
        ...(input.auditMetadata ?? {}),
      },
    });

    // Coloca o caso no estado inicial pendente de validação da evidência via Serviço de Transições
    const transition = await requestTransition(pool, {
      domain: 'CASE',
      entityId: caseId,
      command: 'MARK_EVENT_EVIDENCE_PENDING',
      actorId: 'system-case-opener',
      actorRole: 'SYSTEM',
      expectedLockVersion: 1,
      correlationId,
      ruleVersion: activeRule.version,
      txClient: client,
      metadata: {
        declaredEventDate,
      },
    });

    return {
      id: caseId,
      structureId: structure.id,
      structureCode: structure.structure_code,
      structureJurisdictionCode: structure.jurisdiction_code,
      structureRuleVersion: activeRule.version,
      registryVersionId: activeReg.id,
      state: transition.newState as CaseState,
      reportedByActorId: actor.actorId,
      reportedByRole: actor.role,
      reportedAt: workflowNow().toISOString(),
      lockVersion: transition.lockVersion,
    };
  });
}

