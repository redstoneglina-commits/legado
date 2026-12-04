import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { RegistryStatus } from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import { ConcurrencyConflictError, PermissionDeniedError } from '../stateMachine/errors.js';
import { assertStructureAccess } from '../cases/accessControl.js';
import { requestTransition } from '../stateMachine/transitionService.js';
import type { RegistryActorContext } from './beneficiaryRegistryService.js';
import {
  RegistryLockedError,
  RegistryNotFoundError,
  RegistryPermissionError,
  RegistryValidationError,
  type JurisdictionCode,
} from './registryValidator.js';

export interface RegistryVersionHistoryItem {
  id: string;
  versionNumber: number;
  status: RegistryStatus;
  instructionsNote: string;
  revocationReason: string | null;
  createdByActorId: string;
  createdAt: string;
  activatedAt: string | null;
  revokedAt: string | null;
  frozenAt: string | null;
  lockVersion: number;
  usedByCases: Array<{
    caseId: string;
    state: string;
    reportedAt: string;
  }>;
  allocations: Array<{
    beneficiaryId: string;
    syntheticName: string;
    syntheticDocRef: string;
    residenceJurisdictionCode: JurisdictionCode;
    fictitiousAge: number;
    percentage: number;
    unawareOfInvestment: boolean;
  }>;
  trustedPersons: Array<{
    id: string;
    syntheticName: string;
  }>;
}

export interface RegistryHistoryResponse {
  structureId: string;
  structureCode: string;
  privacyRedacted: boolean;
  versions: RegistryVersionHistoryItem[];
}

export interface RevokeRegistryVersionInput {
  structureId: string;
  reason: string;
  expectedVersionNumber?: number;
}

const REAL_PII_PATTERNS: RegExp[] = [
  /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/,
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
];

function validateSyntheticReason(reason: string): string {
  if (typeof reason !== 'string' || reason.trim().length < 5) {
    throw new RegistryValidationError(
      'Informe um motivo sintético de revogação com pelo menos 5 caracteres.'
    );
  }
  const trimmed = reason.trim().slice(0, 300);
  for (const pat of REAL_PII_PATTERNS) {
    if (pat.test(trimmed)) {
      throw new RegistryValidationError(
        'O motivo de revogação não pode conter CPF ou e-mail real.'
      );
    }
  }
  return trimmed;
}

function canReadHistoryDetails(role: RegistryActorContext['role']): boolean {
  return (
    role === 'HOLDER' ||
    role === 'ADVISOR' ||
    role === 'ANALYST' ||
    role === 'AUDITOR'
  );
}

export async function getRegistryHistory(
  pool: Pool,
  structureId: string,
  actor: RegistryActorContext
): Promise<RegistryHistoryResponse> {
  await assertStructureAccess(pool, structureId, actor);
  const strRes = await pool.query<{ id: string; structure_code: string }>(
    'SELECT id, structure_code FROM structures WHERE id = $1',
    [structureId]
  );
  const str = strRes.rows[0];
  if (!str) {
    throw new RegistryNotFoundError(`Estrutura ${structureId} não encontrada.`);
  }

  const showDetails = canReadHistoryDetails(actor.role);
  if (!showDetails) {
    return {
      structureId: str.id,
      structureCode: str.structure_code,
      privacyRedacted: true,
      versions: [],
    };
  }

  const verRes = await pool.query<{
    id: string;
    version_number: number;
    status: RegistryStatus;
    instructions_note: string;
    revocation_reason: string | null;
    created_by_actor_id: string;
    created_at: Date;
    activated_at: Date | null;
    revoked_at: Date | null;
    frozen_at: Date | null;
    lock_version: number;
  }>(
    `SELECT *
     FROM registry_versions
     WHERE structure_id = $1
     ORDER BY version_number DESC`,
    [structureId]
  );

  const versions: RegistryVersionHistoryItem[] = [];

  for (const v of verRes.rows) {
    const casesRes = await pool.query<{
      id: string;
      state: string;
      reported_at: Date;
    }>(
      `SELECT id, state, reported_at
       FROM succession_cases
       WHERE registry_version_id = $1
       ORDER BY reported_at DESC`,
      [v.id]
    );

    const allocRes = await pool.query<{
      beneficiary_id: string;
      synthetic_name: string;
      synthetic_doc_ref: string;
      residence_jurisdiction_code: JurisdictionCode;
      fictitious_age: number;
      percentage: string;
      unaware_of_investment: boolean;
    }>(
      `SELECT
         ra.beneficiary_id,
         ra.beneficiary_snapshot->>'syntheticName' AS synthetic_name,
         ra.beneficiary_snapshot->>'syntheticDocRef' AS synthetic_doc_ref,
         ra.beneficiary_snapshot->>'residenceJurisdictionCode' AS residence_jurisdiction_code,
         (ra.beneficiary_snapshot->>'fictitiousAge')::int AS fictitious_age,
         ra.percentage::text,
         ra.unaware_of_investment
       FROM registry_allocations ra
       JOIN beneficiaries b ON b.id = ra.beneficiary_id
       WHERE ra.registry_version_id = $1
       ORDER BY ra.percentage DESC, ra.beneficiary_snapshot->>'syntheticName' ASC`,
      [v.id]
    );

    const witRes = await pool.query<{
      id: string;
      synthetic_name: string;
    }>(
      `SELECT tp.id, tp.synthetic_name
       FROM registry_trusted_persons rtp
       JOIN trusted_persons tp ON tp.id = rtp.trusted_person_id
       WHERE rtp.registry_version_id = $1
       ORDER BY rtp.slot_order ASC`,
      [v.id]
    );

    versions.push({
      id: v.id,
      versionNumber: v.version_number,
      status: v.status,
      instructionsNote: v.instructions_note,
      revocationReason: v.revocation_reason,
      createdByActorId: v.created_by_actor_id,
      createdAt: new Date(v.created_at).toISOString(),
      activatedAt: v.activated_at ? new Date(v.activated_at).toISOString() : null,
      revokedAt: v.revoked_at ? new Date(v.revoked_at).toISOString() : null,
      frozenAt: v.frozen_at ? new Date(v.frozen_at).toISOString() : null,
      lockVersion: v.lock_version,
      usedByCases: casesRes.rows.map((c) => ({
        caseId: c.id,
        state: c.state,
        reportedAt: new Date(c.reported_at).toISOString(),
      })),
      allocations: allocRes.rows.map((a) => ({
        beneficiaryId: a.beneficiary_id,
        syntheticName: a.synthetic_name,
        syntheticDocRef: a.synthetic_doc_ref,
        residenceJurisdictionCode: a.residence_jurisdiction_code,
        fictitiousAge: a.fictitious_age,
        percentage: Number(a.percentage),
        unawareOfInvestment: a.unaware_of_investment,
      })),
      trustedPersons: witRes.rows.map((w) => ({
        id: w.id,
        syntheticName: w.synthetic_name,
      })),
    });
  }

  return {
    structureId: str.id,
    structureCode: str.structure_code,
    privacyRedacted: false,
    versions,
  };
}

/**
 * Revoga a versão ACTIVE do registro antes da abertura de evento sucessório.
 * Preserva integralmente o histórico e bloqueia se houver caso aberto.
 */
export async function revokeActiveRegistryVersion(
  pool: Pool,
  input: RevokeRegistryVersionInput,
  actor: RegistryActorContext,
  correlationId = `corr-rev-${randomUUID()}`
): Promise<RegistryHistoryResponse> {
  if (actor.role !== 'HOLDER') {
    throw new RegistryPermissionError(
      `Somente o Titular (HOLDER) pode revogar a versão ativa. Papel atual: ${actor.role}.`
    );
  }

  const structureId = input.structureId?.trim();
  if (!structureId) {
    throw new RegistryValidationError('structureId é obrigatório.');
  }
  const cleanReason = validateSyntheticReason(input.reason);

  await withTransaction(pool, async (client) => {
    const strRes = await client.query<{ id: string; holder_id: string }>(
      'SELECT id, holder_id FROM structures WHERE id = $1 FOR UPDATE',
      [structureId]
    );
    if (strRes.rows.length === 0) {
      throw new RegistryNotFoundError(`Estrutura ${structureId} não encontrada.`);
    }

    if (strRes.rows[0]!.holder_id !== actor.actorId) {
      throw new PermissionDeniedError('O titular só pode revogar sua própria indicação.');
    }

    const openCaseRes = await client.query<{
      id: string;
      state: string;
      registry_version_id: string;
    }>(
      `SELECT id, state, registry_version_id
       FROM succession_cases
       WHERE structure_id = $1 AND state NOT IN ('CLOSED', 'REJECTED')
       LIMIT 1`,
      [structureId]
    );
    if (openCaseRes.rows[0]) {
      const openCase = openCaseRes.rows[0];
      await recordAuditEvent(pool, {
        caseId: openCase.id,
        actorId: actor.actorId,
        actorRole: actor.role,
        action: 'REGISTRY_REVOCATION_BLOCKED_BY_CASE',
        entityType: 'registry_versions',
        entityId: openCase.registry_version_id,
        previousState: 'FROZEN_FOR_CASE',
        newState: 'FROZEN_FOR_CASE',
        correlationId,
        outcome: 'BLOCKED',
        reasonCode: 'CASE_SNAPSHOT_FROZEN',
        metadata: {
          structureId,
          caseState: openCase.state,
          attemptedAction: 'REVOKE_REGISTRY_VERSION',
        },
      });
      throw new RegistryLockedError(
        `Revogação bloqueada para o caso ${openCase.id} (${openCase.state}): o snapshot do caso já foi congelado e não pode ser revogado.`
      );
    }

    const activeRes = await client.query<{
      id: string;
      version_number: number;
      lock_version: number;
    }>(
      `SELECT id, version_number, lock_version
       FROM registry_versions
       WHERE structure_id = $1 AND status = 'ACTIVE'
       FOR UPDATE`,
      [structureId]
    );
    const active = activeRes.rows[0];
    if (!active) {
      throw new RegistryValidationError(
        'Não existe versão ACTIVE para revogar nesta estrutura.'
      );
    }

    if (
      input.expectedVersionNumber !== undefined &&
      active.version_number !== input.expectedVersionNumber
    ) {
      throw new ConcurrencyConflictError(
        `Conflito de concorrência: esperada versão ativa ${input.expectedVersionNumber}, atual ${active.version_number}.`
      );
    }

    await client.query(
      `UPDATE registry_versions
       SET revocation_reason = $2,
           revoked_at = NOW()
       WHERE id = $1`,
      [active.id, cleanReason]
    );

    await requestTransition(pool, {
      domain: 'REGISTRY',
      entityId: active.id,
      command: 'REVOKE_REGISTRY_VERSION',
      actorId: actor.actorId,
      actorRole: actor.role,
      expectedLockVersion: active.lock_version,
      correlationId,
      txClient: client,
      metadata: {
        structureId,
        versionNumber: active.version_number,
        revocationReason: cleanReason,
      },
    });
  });

  return getRegistryHistory(pool, structureId, actor);
}

