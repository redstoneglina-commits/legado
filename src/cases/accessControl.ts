import type { Pool, PoolClient } from 'pg';
import type { ActorRole, FrozenRegistrySnapshot } from '../db/types.js';
import { EntityNotFoundError, PermissionDeniedError, PreconditionFailedError } from '../stateMachine/errors.js';

export type DomainActor = { actorId: string; role: ActorRole };
type Db = Pick<Pool | PoolClient, 'query'>;
const STAFF: ReadonlySet<ActorRole> = new Set(['ADVISOR', 'ANALYST', 'EXECUTOR', 'AUDITOR', 'SYSTEM']);
export function isOperationalActor(actor: DomainActor): boolean { return STAFF.has(actor.role); }

export async function assertStructureAccess(db: Db, structureId: string, actor: DomainActor): Promise<void> {
  const res = await db.query<{ holder_id: string }>('SELECT holder_id FROM structures WHERE id = $1', [structureId]);
  if (!res.rows[0]) throw new EntityNotFoundError('Estrutura não encontrada.');
  if (STAFF.has(actor.role) || (actor.role === 'HOLDER' && res.rows[0].holder_id === actor.actorId)) return;
  if (actor.role === 'BENEFICIARY') {
    const linked = await db.query(`SELECT 1 FROM registry_allocations a JOIN registry_versions v ON v.id=a.registry_version_id WHERE v.structure_id=$1 AND a.beneficiary_id=$2 AND v.status IN ('ACTIVE','FROZEN_FOR_CASE') LIMIT 1`, [structureId,actor.actorId]);
    if (linked.rows[0]) return;
  }
  if (actor.role === 'TRUSTED_PERSON') {
    const linked = await db.query(`SELECT 1 FROM registry_trusted_persons t JOIN registry_versions v ON v.id=t.registry_version_id WHERE v.structure_id=$1 AND t.trusted_person_id=$2 AND v.status IN ('ACTIVE','FROZEN_FOR_CASE') LIMIT 1`, [structureId,actor.actorId]);
    if (linked.rows[0]) return;
  }
  if (actor.role === 'GUARDIAN') {
    const linked = await db.query(`SELECT 1 FROM guardian_links g JOIN succession_cases c ON c.id=g.case_id WHERE c.structure_id=$1 AND g.guardian_id=$2 LIMIT 1`, [structureId,actor.actorId]);
    if (linked.rows[0]) return;
    const designated=await db.query(`SELECT 1 FROM beneficiary_guardian_designations g JOIN registry_allocations a ON a.beneficiary_id=g.beneficiary_id JOIN registry_versions v ON v.id=a.registry_version_id WHERE v.structure_id=$1 AND g.guardian_id=$2 AND v.status IN ('ACTIVE','FROZEN_FOR_CASE') AND NOT EXISTS(SELECT 1 FROM beneficiary_claims cl JOIN succession_cases sc ON sc.id=cl.case_id JOIN guardian_links gl ON gl.claim_id=cl.id WHERE sc.structure_id=v.structure_id AND cl.beneficiary_id=g.beneficiary_id AND gl.guardian_id<>g.guardian_id) LIMIT 1`,[structureId,actor.actorId]);
    if(designated.rows[0]) return;
  }
  throw new PermissionDeniedError('Este perfil não possui vínculo com a estrutura solicitada.');
}

export async function assertCaseAccess(db: Db, caseId: string, actor: DomainActor): Promise<void> {
  const res=await db.query<{structure_id:string;frozen_snapshot:FrozenRegistrySnapshot}>('SELECT structure_id, frozen_snapshot FROM succession_cases WHERE id=$1',[caseId]);
  const row=res.rows[0];
  if(!row) throw new EntityNotFoundError('Caso não encontrado.');
  if(STAFF.has(actor.role)) return;
  if(actor.role==='BENEFICIARY' && row.frozen_snapshot.allocations.some(a=>a.beneficiaryId===actor.actorId)) return;
  if(actor.role==='TRUSTED_PERSON' && row.frozen_snapshot.trustedPersons.some(w=>w.witnessId===actor.actorId)) return;
  if(actor.role==='HOLDER') return assertStructureAccess(db,row.structure_id,actor);
  if(actor.role==='GUARDIAN') {
    const linked=await db.query('SELECT 1 FROM guardian_links WHERE case_id=$1 AND guardian_id=$2 LIMIT 1',[caseId,actor.actorId]);
    if(linked.rows[0]) return;
    const designated=await db.query(`SELECT 1 FROM beneficiary_guardian_designations WHERE guardian_id=$1 AND beneficiary_id=ANY($2::text[]) AND NOT EXISTS(SELECT 1 FROM beneficiary_claims cl JOIN guardian_links gl ON gl.claim_id=cl.id WHERE cl.case_id=$3 AND cl.beneficiary_id=beneficiary_guardian_designations.beneficiary_id AND gl.guardian_id<>$1) LIMIT 1`,[actor.actorId,row.frozen_snapshot.allocations.map(a=>a.beneficiaryId),caseId]);
    if(designated.rows[0]) return;
  }
  throw new PermissionDeniedError('Este perfil não possui vínculo com o caso solicitado.');
}

export async function assertClaimAccess(db:Db,claimId:string,actor:DomainActor,options:{requireIdentity?:boolean;requireVerifiedGuardian?:boolean}={}):Promise<void>{
  const res=await db.query<{beneficiary_id:string;identity_verified_at:Date|null}>('SELECT beneficiary_id, identity_verified_at FROM beneficiary_claims WHERE id=$1',[claimId]);
  const row=res.rows[0];
  if(!row) throw new EntityNotFoundError('Solicitação não encontrada.');
  if(!STAFF.has(actor.role)) {
    let allowed=actor.role==='BENEFICIARY' && row.beneficiary_id===actor.actorId;
    if(actor.role==='GUARDIAN') {
      const linked=await db.query<{validation_status:string}>('SELECT validation_status FROM guardian_links WHERE claim_id=$1 AND guardian_id=$2',[claimId,actor.actorId]);
      allowed=Boolean(linked.rows[0]) && (!options.requireVerifiedGuardian || linked.rows[0]?.validation_status==='HUMAN_VERIFIED');
      if(!allowed&&!options.requireVerifiedGuardian&&!(await db.query('SELECT 1 FROM guardian_links WHERE claim_id=$1',[claimId])).rows.length){
        const designated=await db.query('SELECT 1 FROM beneficiary_guardian_designations WHERE beneficiary_id=$1 AND guardian_id=$2',[row.beneficiary_id,actor.actorId]);
        allowed=Boolean(designated.rows[0]);
      }
    }
    if(!allowed) throw new PermissionDeniedError('Este perfil não pode acessar a solicitação de outro beneficiário.');
  }
  if(options.requireIdentity && !row.identity_verified_at) throw new PreconditionFailedError('Confirme a identidade antes de consultar valores ou opções de recebimento.');
}

/** All writers acquire the case before any claim/child row, avoiding inverse locks. */
export async function lockCaseForClaim(client:PoolClient,claimId:string):Promise<string>{
  const res=await client.query<{case_id:string}>('SELECT case_id FROM beneficiary_claims WHERE id=$1',[claimId]);
  if(!res.rows[0]) throw new EntityNotFoundError('Solicitação não encontrada.');
  const caseId=res.rows[0].case_id;
  await client.query('SELECT id FROM succession_cases WHERE id=$1 FOR UPDATE',[caseId]);
  return caseId;
}
