import type { AuditActorContext, AuditQueryFilter } from './auditTypes.js';

export class AuditAccessDeniedError extends Error {
  readonly code = 'AUDIT_ACCESS_DENIED';

  constructor(message: string) {
    super(message);
    this.name = 'AuditAccessDeniedError';
  }
}

/**
 * Política de acesso à trilha de auditoria (nunca expõe consulta pública irrestrita).
 *
 * Limitação documentada: a persistência append-only é protegida pela lógica da aplicação
 * e por trigger BEFORE UPDATE OR DELETE no PostgreSQL (`trg_audit_events_no_update_delete`);
 * não constitui blockchain, ledger distribuído nem prova automática de validade jurídica.
 */
export function assertCanReadAuditTrail(
  actor: AuditActorContext,
  filter: AuditQueryFilter
): void {
  if (!actor || !actor.actorId || !actor.role) {
    throw new AuditAccessDeniedError(
      'Identificação de ator obrigatória para consultar a trilha de auditoria.'
    );
  }

  switch (actor.role) {
    case 'AUDITOR':
    case 'ANALYST':
      return;

    case 'ADVISOR':
    case 'EXECUTOR':
      if (!filter.caseId) {
        throw new AuditAccessDeniedError(
          `Perfil ${actor.role} só pode consultar auditoria filtrada por caseId.`
        );
      }
      return;

    case 'HOLDER':
      if (!filter.caseId || !actor.ownedCaseIds?.includes(filter.caseId)) {
        throw new AuditAccessDeniedError(
          'Titular só pode consultar auditoria de caso vinculado à sua estrutura.'
        );
      }
      return;

    case 'BENEFICIARY':
    case 'GUARDIAN':
      if (!filter.claimId || !actor.verifiedClaimIds?.includes(filter.claimId)) {
        throw new AuditAccessDeniedError(
          'Beneficiário ou guardião só pode consultar auditoria da própria solicitação após verificação.'
        );
      }
      return;

    case 'TRUSTED_PERSON':
    case 'SYSTEM':
    default:
      throw new AuditAccessDeniedError(
        `Perfil ${actor.role} não possui permissão de leitura da trilha de auditoria.`
      );
  }
}

