# Arquitetura Técnica — Cartório Digital D-6

A aplicação segue uma arquitetura modular em TypeScript onde **toda decisão normativa, autorização e transição de estado ocorre no servidor**:

- **Persistência (`src/db/`, `migrations/`):** PostgreSQL 18 (Neon) com 5 migrations reversíveis, restrições de unicidade (`(case_id, trusted_person_id)`, `(claim_id)`, `(idempotency_key)`), segregação `approved_by_actor_id <> executed_by_actor_id` e triggers impedindo mutação de `audit_events`, `registry_versions` históricas e `frozen_snapshot`.
- **Auditoria (`src/audit/`):** serviço central `recordAuditEvent` e `executeWithMandatoryAudit`, com sanitização contra PII/segredos e política de leitura restrita por papel.
- **Máquina de Estados (`src/stateMachine/`):** porta única `requestTransition` com trava `FOR UPDATE` + `lock_version` otimista e auditoria na mesma transação ACID.
- **Domínio (`src/registry/`, `src/cases/`, `src/claims/`, `src/jurisdictions/`, `src/compliance/`, `src/executions/`):**
  - Motor determinístico puro em `src/jurisdictions/jurisdictionEngine.ts` (sem I/O, sem LLM).
  - Cálculos de resgate em `BigInt` (centavos) sem ponto flutuante binário.
- **API HTTP & Frontend (`src/server/`, `src/web/`):** API REST leve sobre `node:http` e SPA React + Vite com paleta institucional da mascote Lina.

Para detalhes completos do modelo e transições, consulte [plano-tecnico.md](architecture/plano-tecnico.md) e [maquina-estados-e-permissoes.md](domain/maquina-estados-e-permissoes.md).

