import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { ActorRole, RegistryStatus } from '../db/types.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { withTransaction } from '../db/client.js';
import { ConcurrencyConflictError, PermissionDeniedError } from '../stateMachine/errors.js';
import { assertStructureAccess } from '../cases/accessControl.js';
import { requestTransition } from '../stateMachine/transitionService.js';
import {
  assertCanEditRegistry,
  RegistryLockedError,
  RegistryNotFoundError,
  RegistryValidationError,
  validateDistributionInput,
  type JurisdictionCode,
  type SaveDistributionInput,
} from './registryValidator.js';

export interface RegistryActorContext {
  actorId: string;
  role: ActorRole;
}

export interface StructureListItem {
  id: string;
  structureCode: string;
  holderId: string;
  holderName: string;
  jurisdictionCode: string;
  totalCredits: string | null; // Oculto para beneficiários não verificados
  investmentMonths: number;
  hasOpenCase: boolean;
  openCaseState: string | null;
  activeVersionNumber: number | null;
  activeVersionStatus: RegistryStatus | null;
}

export interface RegistryAllocationDetail {
  id: string;
  beneficiaryId: string;
  syntheticName: string;
  syntheticDocRef: string;
  residenceJurisdictionCode: JurisdictionCode;
  fictitiousAge: number;
  syntheticContactChannel: string;
  percentage: number;
  unawareOfInvestment: boolean;
  instructionNote: string;
}

export interface RegistryDetailsResponse {
  structure: StructureListItem;
  canEdit: boolean;
  lockReason: string | null;
  privacyRedacted: boolean;
  activeVersion: {
    id: string;
    versionNumber: number;
    status: RegistryStatus;
    instructionsNote: string;
    lockVersion: number;
  } | null;
  allocations: RegistryAllocationDetail[];
  trustedPersons: Array<{
    id: string;
    syntheticName: string;
    relationshipLabel: string;
  }>;
}

function canViewFullDistribution(role: ActorRole): boolean {
  return (
    role === 'HOLDER' ||
    role === 'ADVISOR' ||
    role === 'ANALYST' ||
    role === 'AUDITOR'
  );
}

async function resolveDefaultTrustedPersons(
  client: PoolClient,
  preferredIds?: [string, string, string]
): Promise<[string, string, string]> {
  if (preferredIds) {
    const checkRes = await client.query<{ id: string }>(
      'SELECT id FROM trusted_persons WHERE id = ANY($1)',
      [preferredIds]
    );
    if (checkRes.rows.length !== 3) {
      throw new RegistryValidationError(
        'Uma ou mais pessoas de confiança informadas não existem no cadastro sintético.'
      );
    }
    return preferredIds;
  }

  const res = await client.query<{ id: string }>(
    'SELECT id FROM trusted_persons ORDER BY id ASC LIMIT 3'
  );
  if (res.rows.length < 3) {
    throw new RegistryValidationError(
      'São necessárias ao menos 3 pessoas de confiança sintéticas cadastradas na base.'
    );
  }
  return [res.rows[0]!.id, res.rows[1]!.id, res.rows[2]!.id];
}

export async function listStructures(
  pool: Pool,
  actor: RegistryActorContext
): Promise<StructureListItem[]> {
  const showBalance = canViewFullDistribution(actor.role);

  const res = await pool.query<{
    id: string;
    structure_code: string;
    holder_id: string;
    holder_name: string;
    jurisdiction_code: string;
    total_credits: string;
    investment_months: number;
    open_case_state: string | null;
    version_number: number | null;
    version_status: RegistryStatus | null;
  }>(`
    SELECT
      s.id,
      s.structure_code,
      s.holder_id,
      h.synthetic_name AS holder_name,
      s.jurisdiction_code,
      s.total_credits::text,
      s.investment_months,
      sc.state AS open_case_state,
      rv.version_number,
      rv.status AS version_status
    FROM structures s
    JOIN holders h ON h.id = s.holder_id
    LEFT JOIN LATERAL (
      SELECT state FROM succession_cases
      WHERE structure_id = s.id AND state NOT IN ('CLOSED', 'REJECTED')
      LIMIT 1
    ) sc ON TRUE
    LEFT JOIN LATERAL (
      SELECT version_number, status FROM registry_versions
      WHERE structure_id = s.id
      ORDER BY version_number DESC
      LIMIT 1
    ) rv ON TRUE
    ORDER BY s.created_at ASC, s.structure_code ASC
  `);

  const visible = [];
  for (const row of res.rows) {
    try { await assertStructureAccess(pool, row.id, actor); visible.push(row); }
    catch (error) { if (!(error instanceof PermissionDeniedError)) throw error; }
  }
  const verifiedStructures=new Set<string>();
  if(actor.role==='BENEFICIARY'||actor.role==='GUARDIAN'){
    const verified=await pool.query<{structure_id:string}>(`SELECT DISTINCT c.structure_id FROM beneficiary_claims cl JOIN succession_cases c ON c.id=cl.case_id LEFT JOIN guardian_links g ON g.claim_id=cl.id WHERE cl.identity_verified_at IS NOT NULL AND (($2='BENEFICIARY' AND cl.beneficiary_id=$1) OR ($2='GUARDIAN' AND g.guardian_id=$1 AND g.validation_status='HUMAN_VERIFIED'))`,[actor.actorId,actor.role]);
    for(const row of verified.rows) verifiedStructures.add(row.structure_id);
  }
  const isProtected=(id:string)=>['BENEFICIARY','GUARDIAN'].includes(actor.role)&&!verifiedStructures.has(id);
  return visible.map((row) => ({
    id: row.id,
    structureCode: row.structure_code,
    holderId: isProtected(row.id)?'':row.holder_id,
    holderName: isProtected(row.id)?'Informação protegida':row.holder_name,
    jurisdictionCode: row.jurisdiction_code,
    totalCredits: showBalance ? row.total_credits : null,
    investmentMonths: row.investment_months,
    hasOpenCase: row.open_case_state !== null,
    openCaseState: row.open_case_state,
    activeVersionNumber: row.version_number,
    activeVersionStatus: row.version_status,
  }));
}

export async function getRegistryDetails(
  pool: Pool,
  structureId: string,
  actor: RegistryActorContext
): Promise<RegistryDetailsResponse> {
  const list = await listStructures(pool, actor);
  const structure = list.find((s) => s.id === structureId);
  if (!structure) {
    throw new RegistryNotFoundError(`Estrutura ${structureId} não encontrada.`);
  }

  const showFull = canViewFullDistribution(actor.role);

  const versionRes = await pool.query<{
    id: string;
    version_number: number;
    status: RegistryStatus;
    instructions_note: string;
    lock_version: number;
  }>(
    `SELECT id, version_number, status, instructions_note, lock_version
     FROM registry_versions
     WHERE structure_id = $1
     ORDER BY version_number DESC
     LIMIT 1`,
    [structureId]
  );

  const activeVersionRow = versionRes.rows[0] ?? null;

  let lockReason: string | null = null;
  if (structure.hasOpenCase) {
    lockReason = `Registro congelado para o caso sucessório (${structure.openCaseState}).`;
  } else if (actor.role !== 'HOLDER' && actor.role !== 'ADVISOR') {
    lockReason = `Perfil ${actor.role} possui acesso apenas de consulta.`;
  }

  if (!showFull) {
    return {
      structure,
      canEdit: false,
      lockReason:
        'Por proteção de informações, saldo e lista completa de beneficiários ficam ocultos para este perfil antes da verificação.',
      privacyRedacted: true,
      activeVersion: activeVersionRow
        ? {
            id: activeVersionRow.id,
            versionNumber: activeVersionRow.version_number,
            status: activeVersionRow.status,
            instructionsNote: '',
            lockVersion: activeVersionRow.lock_version,
          }
        : null,
      allocations: [],
      trustedPersons: [],
    };
  }

  let allocations: RegistryAllocationDetail[] = [];
  let trustedPersons: Array<{
    id: string;
    syntheticName: string;
    relationshipLabel: string;
  }> = [];

  if (activeVersionRow) {
    const allocRes = await pool.query<{
      id: string;
      beneficiary_id: string;
      synthetic_name: string;
      synthetic_doc_ref: string;
      residence_jurisdiction_code: JurisdictionCode;
      fictitious_age: number;
      synthetic_contact_channel: string;
      percentage: string;
      unaware_of_investment: boolean;
      instruction_note: string;
    }>(
      `SELECT
         ra.id,
         ra.beneficiary_id,
         ra.beneficiary_snapshot->>'syntheticName' AS synthetic_name,
         ra.beneficiary_snapshot->>'syntheticDocRef' AS synthetic_doc_ref,
         ra.beneficiary_snapshot->>'residenceJurisdictionCode' AS residence_jurisdiction_code,
         (ra.beneficiary_snapshot->>'fictitiousAge')::int AS fictitious_age,
         ra.beneficiary_snapshot->>'syntheticContactChannel' AS synthetic_contact_channel,
         ra.percentage::text,
         ra.unaware_of_investment,
         ra.instruction_note
       FROM registry_allocations ra
       JOIN beneficiaries b ON b.id = ra.beneficiary_id
       WHERE ra.registry_version_id = $1
       ORDER BY ra.percentage DESC, ra.beneficiary_snapshot->>'syntheticName' ASC`,
      [activeVersionRow.id]
    );

    allocations = allocRes.rows.map((r) => ({
      id: r.id,
      beneficiaryId: r.beneficiary_id,
      syntheticName: r.synthetic_name,
      syntheticDocRef: r.synthetic_doc_ref,
      residenceJurisdictionCode: r.residence_jurisdiction_code,
      fictitiousAge: r.fictitious_age,
      syntheticContactChannel: r.synthetic_contact_channel,
      percentage: Number(r.percentage),
      unawareOfInvestment: r.unaware_of_investment,
      instructionNote: r.instruction_note,
    }));

    const witRes = await pool.query<{
      id: string;
      synthetic_name: string;
      relationship_label: string;
    }>(
      `SELECT tp.id, tp.synthetic_name, tp.relationship_label
       FROM registry_trusted_persons rtp
       JOIN trusted_persons tp ON tp.id = rtp.trusted_person_id
       WHERE rtp.registry_version_id = $1
       ORDER BY rtp.slot_order ASC`,
      [activeVersionRow.id]
    );

    trustedPersons = witRes.rows.map((w) => ({
      id: w.id,
      syntheticName: w.synthetic_name,
      relationshipLabel: w.relationship_label,
    }));
  }

  return {
    structure,
    canEdit: !structure.hasOpenCase && (actor.role === 'HOLDER' || actor.role === 'ADVISOR'),
    lockReason,
    privacyRedacted: false,
    activeVersion: activeVersionRow
      ? {
          id: activeVersionRow.id,
          versionNumber: activeVersionRow.version_number,
          status: activeVersionRow.status,
          instructionsNote: activeVersionRow.instructions_note,
          lockVersion: activeVersionRow.lock_version,
        }
      : null,
    allocations,
    trustedPersons,
  };
}

export async function createPreEventStructure(
  pool: Pool,
  input: {
    holderId: string;
    jurisdictionCode: JurisdictionCode;
    totalCredits: number;
    investmentMonths: number;
  },
  actor: RegistryActorContext
): Promise<{ structureId: string; structureCode: string }> {
  assertCanEditRegistry(actor.role);

  if (!(await pool.query('SELECT 1 FROM jurisdiction_rule_sets WHERE jurisdiction_code=$1 AND is_active=TRUE',[input.jurisdictionCode])).rows.length) throw new RegistryValidationError('Jurisdição da estrutura não cadastrada.');
  if (typeof input.totalCredits !== 'number' || !Number.isFinite(input.totalCredits) || input.totalCredits < 0.01 || input.totalCredits > 1_000_000_000_000) {
    throw new RegistryValidationError('Valor total fictício deve ser maior que zero.');
  }
  if (!Number.isInteger(input.investmentMonths) || input.investmentMonths < 0 || input.investmentMonths > 1200) {
    throw new RegistryValidationError('Tempo de investimento em meses deve ser inteiro >= 0.');
  }

  const holderCheck = await pool.query<{ id: string }>(
    'SELECT id FROM holders WHERE id = $1',
    [input.holderId]
  );
  if (holderCheck.rows.length === 0) {
    throw new RegistryNotFoundError(`Titular ${input.holderId} não encontrado.`);
  }

  if (actor.role === 'HOLDER' && actor.actorId !== input.holderId) {
    throw new PermissionDeniedError('O titular só pode criar estruturas em seu próprio nome.');
  }

  const structureId = `str-pre-${randomUUID().slice(0, 8)}`;
  const structureCode = `EST-PRE-${randomUUID().slice(0, 6).toUpperCase()}`;

  await withTransaction(pool,async client=>{
  await client.query(
    `INSERT INTO structures (
       id, holder_id, structure_code, jurisdiction_code, total_credits, investment_months
     ) VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      structureId,
      input.holderId,
      structureCode,
      input.jurisdictionCode,
      input.totalCredits.toFixed(2),
      input.investmentMonths,
    ]
  );

  await recordAuditEvent(client,{actorId:actor.actorId,actorRole:actor.role,action:'SYNTHETIC_STRUCTURE_CREATED',entityType:'structures',entityId:structureId,correlationId:`corr-str-${randomUUID()}`,outcome:'SUCCESS',reasonCode:'SYNTHETIC_RECORD_CREATED',metadata:{structureCode,jurisdictionCode:input.jurisdictionCode}});
  });
  return { structureId, structureCode };
}

/**
 * Valida e persiste uma distribuição completa (soma = 100%, sem duplicidade).
 * Nenhuma distribuição inválida é persistida no banco.
 * Toda alteração de status usa exclusivamente o Serviço Central de Transições.
 */
export async function saveValidDistribution(
  pool: Pool,
  input: SaveDistributionInput,
  actor: RegistryActorContext,
  correlationId = `corr-reg-${randomUUID()}`
): Promise<RegistryDetailsResponse> {
  assertCanEditRegistry(actor.role);

  const structureId = input.structureId?.trim();
  if (!structureId) {
    throw new RegistryValidationError('structureId é obrigatório.');
  }

  await withTransaction(pool, async (client) => {
    const strRes = await client.query<{ id: string; holder_id: string }>(
      'SELECT id, holder_id FROM structures WHERE id = $1 FOR UPDATE',
      [structureId]
    );
    const structureRow = strRes.rows[0];
    if (!structureRow) {
      throw new RegistryNotFoundError(`Estrutura ${structureId} não encontrada.`);
    }

    if (actor.role === 'HOLDER' && actor.actorId !== structureRow.holder_id) {
      throw new PermissionDeniedError('O titular só pode alterar sua própria estrutura.');
    }

    const openCaseRes = await client.query<{ id: string; state: string; registry_version_id: string }>(
      `SELECT id, state, registry_version_id FROM succession_cases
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
        action: 'REGISTRY_CHANGE_BLOCKED_BY_CASE',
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
          attemptedAction: 'SAVE_DISTRIBUTION',
        },
      });
      throw new RegistryLockedError(
        `Alteração bloqueada para o caso ${openCase.id} (${openCase.state}): o snapshot congelado após a abertura do evento não pode ser alterado.`
      );
    }

    // Validação rigorosa no domínio antes de qualquer escrita
    const rules=await client.query<{jurisdiction_code:string}>('SELECT DISTINCT jurisdiction_code FROM jurisdiction_rule_sets WHERE is_active=TRUE');
    const validated = validateDistributionInput(input, structureRow.holder_id,new Set(rules.rows.map(r=>r.jurisdiction_code)));

    const activeVersionRes = await client.query<{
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
    const currentActive = activeVersionRes.rows[0];

    if (
      input.expectedVersionNumber !== undefined &&
      (currentActive?.version_number ?? 0) !== input.expectedVersionNumber
    ) {
      throw new ConcurrencyConflictError(
        `Conflito de concorrência: esperada versão ativa ${input.expectedVersionNumber}, atual ${currentActive?.version_number ?? 0}.`,
        {
          structureId,
          expectedVersionNumber: input.expectedVersionNumber,
          currentVersionNumber: currentActive?.version_number ?? 0,
        }
      );
    }

    const maxVerRes = await client.query<{ max_ver: number | null }>(
      'SELECT MAX(version_number) AS max_ver FROM registry_versions WHERE structure_id = $1',
      [structureId]
    );
    const nextVersionNumber = (maxVerRes.rows[0]?.max_ver ?? 0) + 1;

    if (currentActive) {
      await requestTransition(pool, {
        domain: 'REGISTRY',
        entityId: currentActive.id,
        command: 'SUPERSEDE_REGISTRY_VERSION',
        actorId: actor.actorId,
        actorRole: actor.role,
        expectedLockVersion: currentActive.lock_version,
        correlationId,
        txClient: client,
        metadata: {
          replacedByVersion: nextVersionNumber,
        },
      });
    }

    const existingTrusted = currentActive ? (await client.query<{trusted_person_id:string}>('SELECT trusted_person_id FROM registry_trusted_persons WHERE registry_version_id=$1 ORDER BY slot_order',[currentActive.id])).rows.map(r=>r.trusted_person_id) : [];
    const trustedIds = await resolveDefaultTrustedPersons(client,input.trustedPersonIds??(existingTrusted.length===3?existingTrusted as [string,string,string]:undefined));

    const newVersionId = `reg-${randomUUID().slice(0, 12)}`;
    await client.query(
      `INSERT INTO registry_versions (
         id, structure_id, version_number, status, instructions_note, created_by_actor_id
       ) VALUES ($1, $2, $3, 'DRAFT', $4, $5)`,
      [
        newVersionId,
        structureId,
        nextVersionNumber,
        validated.instructionsNote,
        actor.actorId,
      ]
    );

    for (const alloc of validated.allocations) {
      let beneficiaryId = alloc.beneficiaryId;

      if (beneficiaryId) {
        await client.query(
          `INSERT INTO beneficiaries (
             id, synthetic_name, synthetic_doc_ref, residence_jurisdiction_code,
             fictitious_age, synthetic_contact_channel
           ) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO UPDATE SET
             synthetic_name = EXCLUDED.synthetic_name,
             residence_jurisdiction_code = EXCLUDED.residence_jurisdiction_code,
             fictitious_age = EXCLUDED.fictitious_age,
             synthetic_contact_channel = EXCLUDED.synthetic_contact_channel`,
          [
            beneficiaryId,
            alloc.syntheticName,
            alloc.syntheticDocRef,
            alloc.residenceJurisdictionCode,
            alloc.fictitiousAge,
            alloc.syntheticContactChannel,
          ]
        );
      } else {
        const existingByDoc = await client.query<{ id: string }>(
          'SELECT id FROM beneficiaries WHERE synthetic_doc_ref = $1',
          [alloc.syntheticDocRef]
        );
        if (existingByDoc.rows[0]) {
          beneficiaryId = existingByDoc.rows[0].id;
          await client.query(
            `UPDATE beneficiaries
             SET synthetic_name = $2,
                 residence_jurisdiction_code = $3,
                 fictitious_age = $4,
                 synthetic_contact_channel = $5
             WHERE id = $1`,
            [
              beneficiaryId,
              alloc.syntheticName,
              alloc.residenceJurisdictionCode,
              alloc.fictitiousAge,
              alloc.syntheticContactChannel,
            ]
          );
        } else {
          beneficiaryId = `ben-${randomUUID().slice(0, 10)}`;
          await client.query(
            `INSERT INTO beneficiaries (
               id, synthetic_name, synthetic_doc_ref, residence_jurisdiction_code,
               fictitious_age, synthetic_contact_channel
             ) VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              beneficiaryId,
              alloc.syntheticName,
              alloc.syntheticDocRef,
              alloc.residenceJurisdictionCode,
              alloc.fictitiousAge,
              alloc.syntheticContactChannel,
            ]
          );
        }
      }

      await client.query(
        `INSERT INTO registry_allocations (
           id, registry_version_id, beneficiary_id, percentage,
           unaware_of_investment, instruction_note
         ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          `alloc-${randomUUID().slice(0, 10)}`,
          newVersionId,
          beneficiaryId,
          alloc.percentageFormatted,
          alloc.unawareOfInvestment,
          alloc.instructionNote,
        ]
      );
    }

    for (let idx = 0; idx < trustedIds.length; idx++) {
      await client.query(
        `INSERT INTO registry_trusted_persons (
           id, registry_version_id, trusted_person_id, slot_order
         ) VALUES ($1, $2, $3, $4)`,
        [`rtp-${randomUUID().slice(0, 10)}`, newVersionId, trustedIds[idx]!, idx + 1]
      );
    }

    await requestTransition(pool, {
      domain: 'REGISTRY',
      entityId: newVersionId,
      command: 'ACTIVATE_REGISTRY_VERSION',
      actorId: actor.actorId,
      actorRole: actor.role,
      expectedLockVersion: 1,
      correlationId,
      txClient: client,
      metadata: {
        structureId,
        versionNumber: nextVersionNumber,
        beneficiaryCount: validated.allocations.length,
        totalPercent: 100,
      },
    });
  });

  return getRegistryDetails(pool, structureId, actor);
}

