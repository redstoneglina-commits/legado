import type { BadgeTone } from './components/StatusBadge.js';

const labels: Record<string, string> = {
  HOLDER: 'Titular', BENEFICIARY: 'Beneficiário', TRUSTED_PERSON: 'Pessoa de confiança',
  ADVISOR: 'Assessor', ANALYST: 'Analista', GUARDIAN: 'Representante', EXECUTOR: 'Executor', AUDITOR: 'Auditor', SYSTEM: 'Sistema',
  EVENT_REPORTED: 'Evento comunicado', EVENT_EVIDENCE_PENDING: 'Documentos do evento pendentes', EVENT_VALIDATED: 'Evento conferido',
  BENEFICIARIES_NOTIFIED: 'Beneficiários comunicados', CLAIMS_IN_PROGRESS: 'Verificações em andamento', CONFIRMATIONS_PENDING: 'Aguardando confirmações',
  CONTESTATION_OPEN: 'Prazo de contestação aberto', CONTESTED: 'Em contestação', COMPLIANCE_REVIEW: 'Em análise de regras',
  REQUEST_DOCUMENTS: 'Documentos adicionais necessários', REJECTED: 'Recusado', APPROVED: 'Aprovado', CLOSED: 'Concluído',
  NOTIFIED: 'Comunicado', CLAIM_STARTED: 'Atendimento iniciado', IDENTITY_PENDING: 'Identidade em análise', IDENTITY_VERIFIED: 'Identidade conferida',
  GUARDIAN_REVIEW_PENDING: 'Representação em análise', CHOICE_PENDING: 'Aguardando escolha', READY_TO_EXECUTE: 'Pronto para execução',
  EXECUTED_PORTABILITY: 'Portabilidade concluída', EXECUTED_REDEMPTION: 'Resgate concluído', BLOCKED: 'Bloqueado',
  DRAFT: 'Rascunho', ACTIVE: 'Ativa', SUPERSEDED: 'Substituída', REVOKED: 'Revogada', FROZEN_FOR_CASE: 'Preservada no caso',
  PENDING: 'Pendente', VERIFIED: 'Conferido', VALIDATED: 'Validado', HUMAN_VERIFIED: 'Representação validada', HUMAN_REVIEW_REQUIRED: 'Revisão humana necessária',
  DIVERGENT: 'Divergência encontrada', INVALID: 'Inválido', CONFIRM: 'Confirmado', REJECT: 'Recusado', APPROVE: 'Aprovado',
  OPEN: 'Aberta', RESOLVED_DISMISSED: 'Resolvida — prosseguir', RESOLVED_UPHELD: 'Resolvida — procedente', RESOLVED_NEEDS_EVIDENCE: 'Novas evidências solicitadas',
  PORTABILITY: 'Portabilidade', REDEMPTION: 'Resgate', PERSONAL_WALLET_SIMULATED: 'Carteira pessoal simulada',
  CUSTODIAL_LOCAL_SIMULATED: 'Custódia local aprovada', CUSTODIAL_SUBACCOUNT_SIMULATED: 'Subconta com representação', REDEMPTION_SIMULATED: 'Conta de resgate simulada',
  EMAIL_SIMULATED: 'E-mail simulado', SMS_SIMULATED: 'SMS simulado', IN_APP_SIMULATED: 'Aplicativo simulado', PREPARED: 'Preparada',
  SENT_SIMULATED: 'Envio simulado', DELIVERED_SIMULATED: 'Entrega simulada', FAILED_SIMULATED: 'Falha simulada',
  SUCCESS: 'Registrado', DENIED: 'Acesso negado', ERROR: 'Erro',
  SIMULATED_MATCH: 'Correspondência simulada', SIMULATED_NO_MATCH: 'Divergência simulada', SIMULATED_REVIEW: 'Revisão simulada necessária',
  CONTACT_MESSAGE_RECORDED: 'Comunicação interna registrada', SYNTHETIC_CONTACT_CREATED: 'Contato fictício cadastrado', JURISDICTION_RULE_REGISTERED: 'Nova regra de jurisdição registrada', SYNTHETIC_STRUCTURE_CREATED: 'Estrutura fictícia cadastrada', GUARDIAN_DESIGNATED: 'Representante indicado pelo titular', SYNTHETIC_RECORD_CREATED: 'Registro fictício criado', SYNTHETIC_COMMUNICATION: 'Comunicação interna simulada',
  DEMO_FIXTURE_SEEDED: 'Cenário de demonstração preparado', DEMO_CLOCK_ADVANCED: 'Relógio da demonstração avançado',
  CASE_OPENED: 'Caso aberto', SUCCESSION_CASE_OPENED: 'Evento comunicado e registro preservado', EVENT_EVIDENCE_SUBMITTED: 'Documento do evento apresentado',
  EVENT_EVIDENCE_REVIEWED: 'Documento do evento conferido', BENEFICIARIES_NOTIFIED_SIMULATED: 'Comunicação simulada registrada',
  WITNESS_CONFIRMATION_RECORDED: 'Manifestação de pessoa de confiança registrada', WITNESS_CONFIRMATION_SUBMITTED: 'Manifestação registrada',
  COMPLIANCE_OPINION_ISSUED: 'Parecer de regras emitido', IDENTITY_PROOF_SUBMITTED: 'Prova fictícia de identidade apresentada',
  IDENTITY_REVIEWED: 'Identidade conferida', CONTESTATION_OPENED: 'Contestação registrada', CONTESTATION_RESOLVED: 'Contestação analisada',
  BENEFICIARY_CHOICE_REGISTERED: 'Escolha do beneficiário registrada', PORTABILITY_EXECUTED: 'Portabilidade simulada executada',
  REDEMPTION_EXECUTED: 'Resgate simulado executado', REGISTRY_DISTRIBUTION_SAVED: 'Nova versão de beneficiários salva', REGISTRY_VERSION_REVOKED: 'Versão do registro revogada',
  ASSISTED_CLAIM_REQUESTED: 'Atendimento assistido solicitado', CASE_EVENT_REPORTED: 'Evento sucessório comunicado', CLAIM_LOOKUP_NEUTRAL: 'Consulta neutra registrada',
  CLAIM_REFERENCE_EXPIRED: 'Referência expirada consultada', EVENT_EVIDENCE_REQUEST_DOCUMENTS: 'Complemento do documento do evento solicitado',
  GUARDIAN_REPRESENTATION_SUBMITTED: 'Representação fictícia apresentada', IDENTITY_REQUEST_DOCUMENTS: 'Documentos adicionais de identidade solicitados',
  REGISTRY_CHANGE_BLOCKED_BY_CASE: 'Alteração do registro impedida por caso aberto', REGISTRY_REVOCATION_BLOCKED_BY_CASE: 'Revogação impedida por caso aberto',
  SIMULATED_NOTIFICATION_DISPATCHED: 'Comunicação simulada registrada', SIMULATED_NOTIFICATION_RESENT: 'Nova tentativa de comunicação simulada',
  REGISTRY_VERSION_ACTIVATED: 'Versão do registro ativada', REGISTRY_VERSION_SUPERSEDED: 'Versão anterior substituída', REGISTRY_SNAPSHOT_FROZEN: 'Registro preservado para o caso',
  EVENT_EVIDENCE_VALIDATED: 'Documento do evento validado', CASE_CLAIMS_STARTED: 'Atendimentos dos beneficiários abertos', CONFIRMATIONS_OPENED: 'Confirmações independentes abertas',
  QUORUM_REJECTED_ESCALATED: 'Manifestação divergente encaminhada à análise', CASE_BLOCKED_BY_CONTESTATION: 'Caso bloqueado por contestação',
  CONTESTATION_WINDOW_ELAPSED: 'Prazo de contestação encerrado', CONTESTATION_RESOLVED_BY_HUMAN: 'Contestação resolvida por analista',
  CONTESTATION_RESOLVED_NEEDS_DOCUMENTS: 'Documentos adicionais solicitados na contestação', CONTESTATION_UPHELD_REJECTED: 'Contestação acolhida',
  COMPLIANCE_OPINION_APPROVED: 'Condições do caso aprovadas', COMPLIANCE_OPINION_REQUEST_DOCUMENTS: 'Parecer solicita documentos adicionais',
  CASE_REJECTED: 'Caso recusado', CASE_DOCUMENTS_RESUBMITTED: 'Documentos do caso reapresentados', CASE_CLOSED: 'Processo concluído',
  GUARDIAN_REQUIRED_FOR_MINOR: 'Representação de menor solicitada', CLAIM_ELIGIBLE_FOR_CHOICE: 'Beneficiário habilitado para escolha',
  GUARDIAN_VALIDATED_BY_HUMAN: 'Representação validada por analista', CLAIM_MARKED_READY_TO_EXECUTE: 'Parcela preparada para execução',
  CLAIM_BLOCKED: 'Parcela bloqueada', CLAIM_UNBLOCKED: 'Parcela desbloqueada', CLAIM_REJECTED: 'Parcela recusada',
  ADDITIONAL_EVIDENCE_REVIEWED: 'Documento complementar conferido', CONTESTATION_ADDITIONAL_DOCUMENTS_REQUESTED: 'Novas evidências solicitadas na contestação',
};

export function label(value: string | null | undefined): string {
  if (!value) return 'Não informado';
  return labels[value] ?? value.replaceAll('_', ' ').toLocaleLowerCase('pt-BR').replace(/^./, c => c.toLocaleUpperCase('pt-BR'));
}
export function tone(value: string): BadgeTone {
  if (['CONTESTED', 'REJECTED', 'BLOCKED', 'DENIED', 'DIVERGENT', 'ERROR', 'FAILED_SIMULATED'].includes(value)) return 'danger';
  if (['APPROVED', 'CLOSED', 'VALIDATED', 'VERIFIED', 'HUMAN_VERIFIED', 'CONFIRM', 'APPROVE', 'ACTIVE', 'SUCCESS', 'EXECUTED_PORTABILITY', 'EXECUTED_REDEMPTION'].includes(value)) return 'success';
  if (['REQUEST_DOCUMENTS', 'PENDING', 'CONTESTATION_OPEN', 'GUARDIAN_REVIEW_PENDING', 'IDENTITY_PENDING', 'HUMAN_REVIEW_REQUIRED', 'OPEN'].includes(value)) return 'warn';
  return 'neutral';
}
export function jurisdiction(code: string): string { return code === 'LUMINA_A' ? 'Lúmina · jurisdição A' : code === 'BRUMALIA_B' ? 'Brumália · jurisdição B' : code; }
export function credits(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return 'Protegido';
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value)) + ' créditos';
}
export function dateTime(value: string | null | undefined): string {
  if (!value) return 'Ainda não iniciado';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(date);
}
export function personName(value: string): string { return value.replace(/\s*\[DEMO\]/g, '').replace(/\s*[·—-]?\s*\d+\s*%.*$/, '').trim(); }
