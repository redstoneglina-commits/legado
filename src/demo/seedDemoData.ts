import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { storeSyntheticDocument } from '../documents/syntheticDocument.js';
import { fileURLToPath } from 'node:url';
import type { Pool, PoolClient } from 'pg';
import { createDbPool, withTransaction } from '../db/client.js';
import { recordAuditEvent } from '../audit/auditService.js';
import { assertDemoModeAllowed } from './demoSessionService.js';
import {
  DEMO_FIXTURES,
  validateDemoFixtures,
  type DemoFixturesBundle,
} from './demoFixtures.js';

export interface SeedDemoResult {
  seededTag: 'DEMO_SYNTHETIC';
  holdersCount: number;
  casesCount: number;
  claimsCount: number;
}

/**
 * Carrega as fixtures sintéticas das famílias Oliveira e Nascimento de forma idempotente.
 * Bloqueia execução fora do ambiente de demonstração (`APP_MODE=real_production` ou `DEMO_MODE=false`).
 */
export async function seedDemoData(
  pool: Pool,
  bundle: DemoFixturesBundle = DEMO_FIXTURES
): Promise<SeedDemoResult> {
  assertDemoModeAllowed();
  validateDemoFixtures(bundle);

  await withTransaction(pool, client => seedDemoDataOnClient(client, bundle));

  return {
    seededTag: bundle.tag,
    holdersCount: bundle.holders.length,
    casesCount: bundle.cases.length,
    claimsCount: bundle.claims.length,
  };
}

/** Used by isolated-session creation inside its existing atomic transaction. */
export async function seedDemoDataOnClient(client: PoolClient, bundle: DemoFixturesBundle): Promise<void> {
  assertDemoModeAllowed();
  validateDemoFixtures(bundle);
    for (const rule of bundle.jurisdictionRuleSets) {
      await client.query(
        `INSERT INTO jurisdiction_rule_sets (
           id, jurisdiction_code, version, display_name, contestation_window_hours,
           requires_mandatory_analyst, minor_majority_age, resgate_penalty_months_threshold,
           resgate_penalty_rate_bps, allows_personal_wallet_portability, rules_payload
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          rule.id,
          rule.jurisdictionCode,
          rule.version,
          rule.displayName,
          rule.contestationWindowHours,
          rule.requiresMandatoryAnalyst,
          rule.minorMajorityAge,
          rule.resgatePenaltyMonthsThreshold,
          rule.resgatePenaltyRateBps,
          rule.allowsPersonalWalletPortability,
          JSON.stringify({ syntheticTag: bundle.tag }),
        ]
      );
    }

    for (const holder of bundle.holders) {
      await client.query(
        `INSERT INTO holders (id, synthetic_name, synthetic_doc_ref)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO NOTHING`,
        [holder.id, holder.syntheticName, holder.syntheticDocRef]
      );
    }

    for (const str of bundle.structures) {
      await client.query(
        `INSERT INTO structures (id, holder_id, structure_code, jurisdiction_code, total_credits, investment_months)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [
          str.id,
          str.holderId,
          str.structureCode,
          str.jurisdictionCode,
          str.totalCredits,
          str.investmentMonths,
        ]
      );
    }

    for (const ben of bundle.beneficiaries) {
      await client.query(
        `INSERT INTO beneficiaries (
           id, synthetic_name, synthetic_doc_ref, residence_jurisdiction_code,
           fictitious_age, synthetic_contact_channel
         ) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [
          ben.id,
          ben.syntheticName,
          ben.syntheticDocRef,
          ben.residenceJurisdictionCode,
          ben.fictitiousAge,
          ben.syntheticContactChannel,
        ]
      );
    }

    for (const wit of bundle.trustedPersons) {
      await client.query(
        `INSERT INTO trusted_persons (id, synthetic_name, relationship_label, synthetic_contact_channel)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO NOTHING`,
        [wit.id, wit.syntheticName, wit.relationshipLabel, wit.syntheticContactChannel]
      );
    }

    for (const grd of bundle.guardians) {
      await client.query(
        `INSERT INTO guardians (id, synthetic_name, synthetic_doc_ref, synthetic_contact_channel)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO NOTHING`,
        [grd.id, grd.syntheticName, grd.syntheticDocRef, grd.syntheticContactChannel]
      );
    }

    // Initial contact designation is distinct from a human-verified representation.
    // Preserve it when the demo restarts before the first succession case.
    for (const link of DEMO_FIXTURES.guardianLinks) {
      if (!bundle.beneficiaries.some(x => x.id === link.beneficiaryId)
          || !bundle.guardians.some(x => x.id === link.guardianId)) continue;
      await client.query(
        `INSERT INTO beneficiary_guardian_designations (beneficiary_id, guardian_id, designation_note)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [link.beneficiaryId, link.guardianId, 'Designação fictícia de contato; representação depende de revisão humana.']
      );
    }

    for (const reg of bundle.registryVersions) {
      const existing = await client.query<{ id: string }>(
        'SELECT id FROM registry_versions WHERE id = $1',
        [reg.id]
      );
      if (existing.rows.length > 0) {
        continue;
      }

      // Cria como DRAFT para permitir inserção de parcelas/testemunhas respeitando os triggers
      await client.query(
        `INSERT INTO registry_versions (
           id, structure_id, version_number, status, instructions_note,
           revocation_reason, created_by_actor_id
         ) VALUES ($1, $2, $3, 'DRAFT', $4, $5, $6)`,
        [
          reg.id,
          reg.structureId,
          reg.versionNumber,
          reg.instructionsNote,
          reg.revocationReason,
          reg.createdByActorId,
        ]
      );

      for (const alloc of reg.allocations) {
        await client.query(
          `INSERT INTO registry_allocations (
             id, registry_version_id, beneficiary_id, percentage,
             unaware_of_investment, instruction_note
           ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            alloc.id,
            reg.id,
            alloc.beneficiaryId,
            alloc.percentage.toFixed(2),
            alloc.unawareOfInvestment,
            alloc.instructionNote,
          ]
        );
      }

      for (let idx = 0; idx < reg.trustedPersonIds.length; idx++) {
        const witId = reg.trustedPersonIds[idx]!;
        await client.query(
          `INSERT INTO registry_trusted_persons (id, registry_version_id, trusted_person_id, slot_order)
           VALUES ($1, $2, $3, $4)`,
          [`rtp-${reg.id}-${idx + 1}`, reg.id, witId, idx + 1]
        );
      }

      await client.query(
        `UPDATE registry_versions
         SET status = $2,
             activated_at = NOW(),
             frozen_at = CASE WHEN $2 = 'FROZEN_FOR_CASE' THEN NOW() ELSE NULL END
         WHERE id = $1`,
        [reg.id, reg.finalStatus]
      );
    }

    for (const c of bundle.cases) {
      await client.query(
        `INSERT INTO succession_cases (
           id, structure_id, registry_version_id, structure_rule_set_id,
           structure_jurisdiction_code, structure_rule_version, frozen_snapshot,
           state, reported_by_actor_id, reported_by_role, contestation_deadline_at,
           reported_at, created_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,COALESCE($12::timestamptz,NOW()),COALESCE($12::timestamptz,NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [
          c.id,
          c.structureId,
          c.registryVersionId,
          c.structureRuleSetId,
          c.structureJurisdictionCode,
          c.structureRuleVersion,
          JSON.stringify(c.frozenSnapshot),
          c.state,
          c.reportedByActorId,
          c.reportedByRole,
          c.contestationDeadlineAt,
          c.reportedAt ?? null,
        ]
      );
    }

    for (const cl of bundle.claims) {
      await client.query(
        `INSERT INTO beneficiary_claims (
           id, case_id, beneficiary_id, state, unaware_of_investment,
           reference_code, destination_jurisdiction_code, destination_rule_set_id,
           destination_rule_version, snapshot_percentage, snapshot_gross_credits,
           is_minor_at_open, identity_verified_by_actor_id, identity_verified_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (id) DO NOTHING`,
        [
          cl.id,
          cl.caseId,
          cl.beneficiaryId,
          cl.state,
          cl.unawareOfInvestment,
          cl.referenceCode,
          cl.destinationJurisdictionCode,
          cl.destinationRuleSetId,
          cl.destinationRuleVersion,
          cl.snapshotPercentage,
          cl.snapshotGrossCredits,
          cl.isMinorAtOpen,
          cl.identityVerifiedByActorId,
          cl.identityVerifiedByActorId ? new Date() : null,
        ]
      );
    }

    // Prepared study cases include the actual neutral messages and reference codes.
    for (const cl of bundle.claims) {
      const sc=bundle.cases.find(c=>c.id===cl.caseId);
      if (!cl.referenceCode || !sc) continue;
      const contact=bundle.beneficiaries.find(b=>b.id===cl.beneficiaryId)?.syntheticContactChannel??cl.beneficiaryId;
      const sentAt=sc.contestationDeadlineAt?new Date(new Date(sc.contestationDeadlineAt).getTime()-(bundle.jurisdictionRuleSets.find(r=>r.id===sc.structureRuleSetId)?.contestationWindowHours??72)*3600000):new Date();
      await client.query(`INSERT INTO simulated_notifications(id,case_id,beneficiary_id,reference_code,channel,masked_recipient,neutral_message,status,assisted_advisor_path,sent_at)
        VALUES($1,$2,$3,$4,'IN_APP_SIMULATED',$5,$6,'DELIVERED_SIMULATED',$7,$8) ON CONFLICT(case_id,beneficiary_id) DO NOTHING`,[
        `notif-fixture-${cl.id}`,cl.caseId,cl.beneficiaryId,cl.referenceCode,`canal-app-simulado://***-${contact.slice(-4)}`,
        `[SIMULAÇÃO] Existe uma comunicação que pode exigir sua atenção. Referência: ${cl.referenceCode}. Detalhes somente após a verificação de identidade.`,
        `/atendimento-assistido?ref=${cl.referenceCode}`,sentAt]);
    }

    for (const evd of bundle.evidences) {
      const eventDates = evd.evidenceKind === 'EVENT' ? bundle.cases.find(c => c.id === evd.caseId) : undefined;
      const content = `DOCUMENTO FICTÍCIO — NÃO VÁLIDO\nEstudo de caso LEGADO / Hacklab Glina\nCódigo: ${evd.documentCode}\nTipo: ${evd.evidenceKind}\nCaso: ${evd.caseId}\n${evd.claimId ? `Solicitação: ${evd.claimId}\n` : ''}Conteúdo de laboratório para exemplificar a comunicação, o vínculo ou a conferência. Não é certidão, identidade ou documento jurídico real.\nResultado preparado: ${evd.validationStatus}.`;
      const computed = `demo-sha256-${createHash('sha256').update(content).digest('hex').slice(0,16)}`;
      const inserted=await client.query(
        `INSERT INTO evidences (
           id, case_id, claim_id, evidence_kind, synthetic_label, document_code,
           declared_hash, computed_hash, integrity_status, validation_status,
           submitted_by_actor_id, validated_by_actor_id, metadata_redacted,
           validated_at, created_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,COALESCE($15::timestamptz,NOW()))
         ON CONFLICT (id) DO NOTHING RETURNING id`,
        [
          evd.id,
          evd.caseId,
          evd.claimId,
          evd.evidenceKind,
          evd.syntheticLabel,
          evd.documentCode,
          evd.integrityStatus==='VERIFIED'?computed:evd.declaredHash,
          computed,
          evd.integrityStatus,
          evd.validationStatus,
          evd.submittedByActorId,
          evd.validatedByActorId,
          JSON.stringify(evd.metadataRedacted),
          evd.validatedByActorId ? (eventDates?.eventValidatedAt ?? new Date()) : null,
          eventDates?.reportedAt ?? null,
        ]
      );
      if(inserted.rowCount) await storeSyntheticDocument(client,evd.id,content);
    }

    for (const gl of bundle.guardianLinks) {
      await client.query(
        `INSERT INTO guardian_links (
           id, case_id, claim_id, beneficiary_id, guardian_id, evidence_id, validation_status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [
          gl.id,
          gl.caseId,
          gl.claimId,
          gl.beneficiaryId,
          gl.guardianId,
          gl.evidenceId,
          gl.validationStatus,
        ]
      );
    }

    for (const wc of bundle.witnessConfirmations) {
      await client.query(
        `INSERT INTO witness_confirmations (
           id, case_id, trusted_person_id, decision, channel, submitted_by_actor_id, notes
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO NOTHING`,
        [
          wc.id,
          wc.caseId,
          wc.trustedPersonId,
          wc.decision,
          wc.channel,
          wc.submittedByActorId,
          wc.notes,
        ]
      );
    }

    for (const cnt of bundle.contestations) {
      await client.query(
        `INSERT INTO contestations (
           id, case_id, claim_id, opened_by_actor_id, opened_by_role, reason, evidence_id, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [
          cnt.id,
          cnt.caseId,
          cnt.claimId,
          cnt.openedByActorId,
          cnt.openedByRole,
          cnt.reason,
          cnt.evidenceId,
          cnt.status,
        ]
      );
    }

    for (const op of bundle.complianceOpinions) {
      await client.query(
        `INSERT INTO compliance_opinions (
           id, case_id, claim_id, outcome, rationale, pending_items, human_legal_note,
           structure_rule_code, structure_rule_version, destination_rule_code,
           destination_rule_version, issued_by_actor_id, issued_by_role, is_deterministic_auto
         ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (id) DO NOTHING`,
        [
          op.id,
          op.caseId,
          op.claimId,
          op.outcome,
          op.rationale,
          JSON.stringify(op.pendingItems),
          op.humanLegalNote,
          op.structureRuleCode,
          op.structureRuleVersion,
          op.destinationRuleCode,
          op.destinationRuleVersion,
          op.issuedByActorId,
          op.issuedByRole,
          op.isDeterministicAuto,
        ]
      );
    }

    for (const ch of bundle.choices) {
      await client.query(
        `INSERT INTO beneficiary_choices (
           id, case_id, claim_id, option_type, destination_type, destination_ref,
           chosen_by_actor_id, chosen_by_role
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [
          ch.id,
          ch.caseId,
          ch.claimId,
          ch.optionType,
          ch.destinationType,
          ch.destinationRef,
          ch.chosenByActorId,
          ch.chosenByRole,
        ]
      );
    }

    for (const ex of bundle.executions) {
      await client.query(
        `INSERT INTO payout_executions (
           id, case_id, beneficiary_id, claim_id, choice_id, opinion_id,
           execution_type, idempotency_key, gross_credits, penalty_rate_bps,
           penalty_credits, net_credits, structure_rule_version, destination_rule_version,
           approved_by_actor_id, executed_by_actor_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         ON CONFLICT (id) DO NOTHING`,
        [
          ex.id,
          ex.caseId,
          ex.beneficiaryId,
          ex.claimId,
          ex.choiceId,
          ex.opinionId,
          ex.executionType,
          ex.idempotencyKey,
          ex.grossCredits,
          ex.penaltyRateBps,
          ex.penaltyCredits,
          ex.netCredits,
          ex.structureRuleVersion,
          ex.destinationRuleVersion,
          ex.approvedByActorId,
          ex.executedByActorId,
        ]
      );
    }

    // Registra fixture inicial na auditoria apenas se ainda não existir evento seed para o caso
    for (const c of bundle.cases) {
      const existingAudit = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM audit_events
         WHERE case_id = $1 AND action = 'DEMO_FIXTURE_SEEDED'`,
        [c.id]
      );
      if (existingAudit.rows[0]?.count === '0') {
        await recordAuditEvent(client, {
          caseId: c.id,
          actorId: 'system-demo-seeder',
          actorRole: 'SYSTEM',
          action: 'DEMO_FIXTURE_SEEDED',
          entityType: 'succession_cases',
          entityId: c.id,
          newState: c.state,
          ruleVersion: c.structureRuleVersion,
          correlationId: `demo-seed-${c.id}`,
          outcome: 'SUCCESS',
          reasonCode: 'DEMO_FIXTURE_LOADED',
          metadata: {
            fixtureTag: bundle.tag,
            note: 'Cenário de demonstração pré-carregado com dados sintéticos.',
          },
        });
      }
    }
}

async function runCli(): Promise<void> {
  const pool = createDbPool();
  try {
    const result = await seedDemoData(pool);
    console.log(
      `Fixtures demo carregadas (${result.seededTag}): ${result.holdersCount} titulares, ${result.casesCount} casos, ${result.claimsCount} parcelas.`
    );
  } finally {
    await pool.end();
  }
}

const isMain =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  runCli().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
