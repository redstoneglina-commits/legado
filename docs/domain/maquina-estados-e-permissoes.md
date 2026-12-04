# Máquina de Estados e Matriz de Permissões — Cartório Digital D-6

> **Status:** Rascunho para revisão e aprovação humana (Fase 1 — sem código, enums, endpoints ou migrations).  
> **Pré-condições atendidas:** [00_CONTEXTO_GERAL.md](../../Prompts/00_CONTEXTO_GERAL.md), [requisitos-d6.md](../product/requisitos-d6.md) e [regras-jurisdicoes-e-casos.md](./regras-jurisdicoes-e-casos.md).

---

## 1. Visão Geral das Três Dimensões de Estado

O sistema **nunca** utiliza um único status global para representar todo o processo, pois diferentes beneficiários podem estar em etapas distintas de verificação, guarda, contestação ou execução:

1. **Dimensão 1 — Registro do Titular (`Registro`):** controla o ciclo de vida das versões cadastrais (`DRAFT`, `ACTIVE`, `SUPERSEDED`, `REVOKED`, `FROZEN_FOR_CASE`).
2. **Dimensão 2 — Caso Sucessório (`Caso`):** controla o evento sucessório, evidência do evento, quórum 2-de-3, prazo e estado de contestação, revisão de compliance e encerramento (`EVENT_REPORTED` até `CLOSED`).
3. **Dimensão 3 — Solicitação Individual do Beneficiário (`Solicitação`):** controla a jornada individual de cada parcela (`NOTIFIED` até `EXECUTED_PORTABILITY` / `EXECUTED_REDEMPTION` / `BLOCKED` / `REJECTED`).

---

## 2. Diagrama Mermaid — Visão Integrada dos Estados

```mermaid
flowchart TD
    subgraph REG["Dimensão 1: Registro do Titular"]
        R_DRAFT["DRAFT"] -->|"Ativar (soma=100%, sem duplicidade, 3 testemunhas)"| R_ACTIVE["ACTIVE"]
        R_ACTIVE -->|"Nova versão ativada"| R_SUPERSEDED["SUPERSEDED"]
        R_ACTIVE -->|"Revogação pelo titular"| R_REVOKED["REVOKED"]
        R_ACTIVE -->|"Evento reportado (snapshot congelado)"| R_FROZEN["FROZEN_FOR_CASE"]
    end

    subgraph CASO["Dimensão 2: Caso Sucessório"]
        C_REP["EVENT_REPORTED"] --> C_EVPEND["EVENT_EVIDENCE_PENDING"]
        C_REP -->|"Evidência inicial íntegra"| C_EVVAL["EVENT_VALIDATED"]
        C_EVPEND -->|"Evidência validada"| C_EVVAL
        C_EVVAL --> C_NOTIF["BENEFICIARIES_NOTIFIED"]
        C_NOTIF --> C_CLAIMS["CLAIMS_IN_PROGRESS"]
        C_CLAIMS --> C_CONF["CONFIRMATIONS_PENDING"]
        C_CONF -->|"2 de 3 distintas confirmaram"| C_CONTOPEN["CONTESTATION_OPEN"]
        C_CONTOPEN -->|"Contestação protocolada"| C_CONTESTED["CONTESTED"]
        C_CLAIMS -->|"Contestação protocolada"| C_CONTESTED
        C_CONF -->|"Contestação protocolada"| C_CONTESTED
        C_CONTOPEN -->|"Prazo expirado sem contestação"| C_COMP["COMPLIANCE_REVIEW"]
        C_CONTESTED -->|"Resolução humana libera prosseguimento"| C_COMP
        C_CONTESTED -->|"Resolução humana invalida caso"| C_REJ["REJECTED"]
        C_COMP -->|"Falta documento/guardião/regra"| C_REQDOC["REQUEST_DOCUMENTS"]
        C_REQDOC -->|"Documentos reenviados"| C_COMP
        C_COMP -->|"Parecer APPROVE"| C_APP["APPROVED"]
        C_COMP -->|"Parecer REJECT"| C_REJ
        C_APP -->|"Todas parcelas finalizadas"| C_CLOSED["CLOSED"]
        C_REJ -->|"Encerramento formal"| C_CLOSED
    end

    subgraph SOL["Dimensão 3: Solicitação Individual por Beneficiário"]
        S_NOTIF["NOTIFIED"] -->|"Início com código ref / pedido"| S_START["CLAIM_STARTED"]
        S_START -->|"Envio prova sintética"| S_IDPEND["IDENTITY_PENDING"]
        S_IDPEND -->|"Verificação aprovada (não autoconfirmada)"| S_IDVER["IDENTITY_VERIFIED"]
        S_IDVER -->|"Menor de idade"| S_GRDPEND["GUARDIAN_REVIEW_PENDING"]
        S_IDVER -->|"Adulto sem bloqueio"| S_CHOICE["CHOICE_PENDING"]
        S_GRDPEND -->|"Guardião verificado + revisão humana"| S_CHOICE
        S_CHOICE -->|"Escolha válida + guardas do caso OK"| S_READY["READY_TO_EXECUTE"]
        S_READY -->|"Executar portabilidade (1x)"| S_PORT["EXECUTED_PORTABILITY"]
        S_READY -->|"Executar resgate (1x)"| S_RED["EXECUTED_REDEMPTION"]
        S_IDPEND -->|"Divergência / contestação"| S_BLK["BLOCKED"]
        S_CHOICE -->|"Contestação aberta"| S_BLK
        S_READY -->|"Contestação antes do commit"| S_BLK
        S_BLK -->|"Resolução humana libera"| S_CHOICE
        S_BLK -->|"Parecer REJECT"| S_REJ["REJECTED"]
    end
```

---

## 3. Transições Documentadas por Dimensão

> **Convenção para respostas quando bloqueada:** toda tentativa inválida ou não autorizada deve retornar rejeição explícita no servidor sem alterar o estado, mantendo integridade transacional e registrando tentativa relevante quando aplicável.

### 3.1 Dimensão 1 — Registro do Titular

| # | Estado Anterior | Comando / Evento | Ator Permitido | Pré-condições | Validações | Estado Novo | Evento de Auditoria | Resposta Quando Bloqueada |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **R1** | `(inexistente)` / `ACTIVE` | `CREATE_REGISTRY_DRAFT` (Criar rascunho / nova versão) | `Titular` (AT-01) ou `Assessor` (AT-04) assistido | Não existe caso sucessório ativo/aberto bloqueando a estrutura | Dados sintéticos válidos; sem PII real | `DRAFT` | `REGISTRY_DRAFT_CREATED` | `409/422`: estrutura congelada por caso em curso ou dados sintéticos inválidos |
| **R2** | `DRAFT` | `UPDATE_REGISTRY_DRAFT` (Alterar beneficiários/percentuais) | `Titular` (AT-01) ou `Assessor` (AT-04) | Registro está em `DRAFT` | Sem duplicidade de beneficiário; percentuais > 0 e ≤ 100 | `DRAFT` | `REGISTRY_DRAFT_UPDATED` | `409`: somente versões `DRAFT` são editáveis |
| **R3** | `DRAFT` | `ACTIVATE_REGISTRY_VERSION` (Ativar versão) | `Titular` (AT-01) ou `Assessor` (AT-04) | Não há caso aberto para a estrutura | Soma dos percentuais **= 100%**; sem beneficiário duplicado; **3 pessoas de confiança distintas** (sem sobreposição) | `ACTIVE` (e `ACTIVE` anterior passa para `SUPERSEDED`) | `REGISTRY_VERSION_ACTIVATED` + `REGISTRY_VERSION_SUPERSEDED` | `422`: soma ≠ 100%, beneficiário duplicado ou quórum de 3 testemunhas inválido |
| **R4** | `ACTIVE` | `REVOKE_REGISTRY_VERSION` (Revogar instrução) | `Titular` (AT-01) | Versão está `ACTIVE` e não há caso aberto | Motivo de revogação preenchido; autoria confirmada | `REVOKED` (histórico preservado) | `REGISTRY_VERSION_REVOKED` | `409`: registro já congelado por caso sucessório ou ator não é o titular |
| **R5** | `ACTIVE` | `FREEZE_SNAPSHOT_ON_EVENT` (Congelar snapshot na abertura do caso) | Sistema (disparado por `REPORT_SUCCESSION_EVENT`) | Versão está `ACTIVE`; evento reportado | Copia integralmente beneficiários, percentuais, jurisdições e 3 `witnessId` para snapshot imutável do caso | `FROZEN_FOR_CASE` | `REGISTRY_SNAPSHOT_FROZEN` | `409/422`: não existe versão `ACTIVE` ou já existe caso ativo congelado |

---

### 3.2 Dimensão 2 — Caso Sucessório

| # | Estado Anterior | Comando / Evento | Ator Permitido | Pré-condições | Validações | Estado Novo | Evento de Auditoria | Resposta Quando Bloqueada |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **C1** | `(inexistente)` | `REPORT_SUCCESSION_EVENT` (Comunicar evento) | `Pessoa de Confiança` (AT-03), `Beneficiário` (AT-02), `Guardião` (AT-06) ou `Assessor` (AT-04) | Estrutura possui versão `ACTIVE` e não tem caso aberto; **nunca por timer/inatividade** | Evidência sintética anexada ou protocolo inicial válido; fixa versões vigentes das regras (`LUMINA_A@1.0.0` / `BRUMALIA_B@1.0.0`) | `EVENT_REPORTED` | `CASE_EVENT_REPORTED` (com `correlacao_id` e versão de regra) | `403/409`: ator não autorizado, versão revogada/inexistente ou caso já aberto |
| **C2** | `EVENT_REPORTED` | `CHECK_EVENT_EVIDENCE` (Avaliar evidência do evento) | Sistema / `Analista` (AT-05) | Caso em `EVENT_REPORTED` | Checagem de integridade (hash simulado) e formato sintético; separada de autorização/regra | `EVENT_VALIDATED` (se íntegra e consistente) ou `EVENT_EVIDENCE_PENDING` (se incompleta/divergente) | `EVENT_EVIDENCE_VALIDATED` ou `EVENT_EVIDENCE_PENDING` | `422`: evidência adulterada (hash divergente) ou sem metadados mínimos |
| **C3** | `EVENT_EVIDENCE_PENDING` | `SUBMIT_OR_VALIDATE_EVENT_EVIDENCE` (Reenviar / validar humanamente evidência) | `Assessor` (AT-04), `Pessoa de Confiança` (AT-03) para envio; `Analista` (AT-05) para validação humana | Caso em `EVENT_EVIDENCE_PENDING` | Integridade sintética confirmada + revisão humana do Analista quando houve divergência | `EVENT_VALIDATED` (ou `REJECTED` se fraude sintética constatada) | `EVENT_EVIDENCE_HUMAN_VALIDATED` | `403/422`: ator não é Analista na aprovação de divergência ou evidência ainda inválida |
| **C4** | `EVENT_VALIDATED` | `NOTIFY_BENEFICIARIES` (Emitir notificações simuladas) | Sistema / `Assessor` (AT-04) | Caso em `EVENT_VALIDATED` | Gera canais simulados neutros e códigos de referência (ex.: `REF-OLIV-RAF-2026`); cria solicitações individuais em `NOTIFIED` | `BENEFICIARIES_NOTIFIED` | `BENEFICIARIES_NOTIFIED` | `409`: evento ainda não validado |
| **C5** | `BENEFICIARIES_NOTIFIED` | `OPEN_CLAIMS_PHASE` (Receber primeira reivindicação ou abrir coleta) | `Beneficiário` (AT-02), `Guardião` (AT-06), `Assessor` (AT-04) | Caso em `BENEFICIARIES_NOTIFIED` | Ao menos uma reivindicação iniciada ou transição automática imediata após notificação | `CLAIMS_IN_PROGRESS` | `CASE_CLAIMS_STARTED` | `409`: notificações ainda não emitidas |
| **C6** | `CLAIMS_IN_PROGRESS` | `OPEN_CONFIRMATIONS` (Abrir votação 2-de-3) | Sistema / `Assessor` (AT-04) / `Pessoa de Confiança` (AT-03) | Caso em `CLAIMS_IN_PROGRESS`; snapshot tem 3 `witnessId` distintos | Solicitações em curso | `CONFIRMATIONS_PENDING` | `CONFIRMATIONS_OPENED` | `409`: caso ainda não em fase de reivindicações |
| **C7** | `CONFIRMATIONS_PENDING` | `SUBMIT_WITNESS_CONFIRMATION` (Confirmar ou recusar 2-de-3) | `Pessoa de Confiança` (AT-03) do snapshot | Caso em `CONFIRMATIONS_PENDING` | `witnessId` pertence ao snapshot; **nunca votou antes neste caso**; **não é o próprio solicitante/reivindicante**; ao atingir 2 `CONFIRM` distintos avança; se 2 `REJECT` distintos impossibilitam quórum, encaminha para revisão/rejeição | `CONTESTATION_OPEN` (ao atingir 2 `CONFIRM` distintos e iniciar contagem da janela) ou permanece `CONFIRMATIONS_PENDING` (1 voto) ou `COMPLIANCE_REVIEW` (se 2 `REJECT`) | `WITNESS_CONFIRMED` / `WITNESS_REJECTED` / `QUORUM_2_OF_3_REACHED` | `403/409`: autoconfirmação proibida, voto duplicado do mesmo `witnessId` (mesmo por canal distinto) ou ator fora do snapshot |
| **C8** | `CLAIMS_IN_PROGRESS`, `CONFIRMATIONS_PENDING`, `CONTESTATION_OPEN`, `COMPLIANCE_REVIEW`, `APPROVED` | `OPEN_CONTESTATION` (Registrar contestação formal) | `Beneficiário` (AT-02), `Pessoa de Confiança` (AT-03), `Guardião` (AT-06) ou `Assessor` (AT-04) | Caso não está `CLOSED` nem `REJECTED` (se já houver parcela executada, ver regra de concorrência na Seção 6) | Motivo e evidência sintética da contestação presentes; prazo verificado (ou registro tardio encaminhado para análise humana) | `CONTESTED` (e bloqueia execução de parcelas elegíveis) | `CONTESTATION_REGISTERED` + `CASE_BLOCKED_BY_CONTESTATION` | `422`: contestação sem justificativa/evidência sintética |
| **C9** | `CONTESTATION_OPEN` | `CLOSE_CONTESTATION_WINDOW` (Encerrar janela sem contestação) | Sistema / `Analista` (AT-05) / `Assessor` (AT-04) | Caso em `CONTESTATION_OPEN` | Tempo decorrido ≥ prazo fictício da regra da estrutura (`72h` em `LUMINA_A`, `5 dias` em `BRUMALIA_B`); **zero** contestações abertas | `COMPLIANCE_REVIEW` | `CONTESTATION_WINDOW_ELAPSED` | `409`: prazo de contestação ainda não expirou ou existe contestação aberta |
| **C10** | `CONTESTED` | `RESOLVE_CONTESTATION` (Decisão humana sobre contestação) | `Analista` (AT-05) exclusivamente | Caso em `CONTESTED` | Decisão humana explícita com parecer fundamentado (`DISMISS_AND_PROCEED`, `UPHOLD_AND_REJECT`, `REQUEST_MORE_EVIDENCE`) | `COMPLIANCE_REVIEW` (se improcedente), `REQUEST_DOCUMENTS` (se faltam provas) ou `REJECTED` (se contestação procede contra validade do caso) | `CONTESTATION_RESOLVED_BY_HUMAN` | `403/422`: ator não é Analista ou decisão sem justificativa registrada |
| **C11** | `COMPLIANCE_REVIEW` | `ISSUE_COMPLIANCE_OPINION` (Emitir parecer determinístico + revisão) | `Analista` (AT-05) — ou sistema determinístico **somente** em `LUMINA_A` adulto, consistente, sem menor e sem contestação | Caso em `COMPLIANCE_REVIEW`; quórum 2-de-3 satisfeito; sem contestação aberta | Executa motor determinístico com versão congelada; em `BRUMALIA_B`, menor, divergência ou regra não mapeada exige assinatura de `Analista` (AT-05); registra justificativa, pendências e nota jurídica/humana | `APPROVED` (`APPROVE`), `REQUEST_DOCUMENTS` (`REQUEST_DOCUMENTS`) ou `REJECTED` (`REJECT`) | `COMPLIANCE_OPINION_ISSUED` | `403/409`: contestação aberta bloqueando aprovação, falta 2-de-3 ou tentativa de aprovar sem Analista quando obrigatório |
| **C12** | `REQUEST_DOCUMENTS` | `RESUBMIT_CASE_DOCUMENTS` (Reenviar documentos faltantes) | `Beneficiário` (AT-02), `Guardião` (AT-06) ou `Assessor` (AT-04) | Caso em `REQUEST_DOCUMENTS` | Novos documentos sintéticos anexados com integridade verificada | `COMPLIANCE_REVIEW` | `CASE_DOCUMENTS_RESUBMITTED` | `422`: nenhum documento novo anexado |
| **C13** | `APPROVED` ou `REJECTED` | `CLOSE_CASE` (Encerrar caso) | Sistema / `Analista` (AT-05) / `Executor` (AT-07) | Caso em `APPROVED` (com todas as parcelas ativas em `EXECUTED_PORTABILITY`, `EXECUTED_REDEMPTION` ou `REJECTED`) ou `REJECTED` | Nenhuma parcela pendente de execução ou contestação aberta sem resolução | `CLOSED` | `CASE_CLOSED` | `409`: ainda há parcelas não finalizadas ou contestação aberta |

---

### 3.3 Dimensão 3 — Solicitação Individual de Cada Beneficiário

| # | Estado Anterior | Comando / Evento | Ator Permitido | Pré-condições | Validações | Estado Novo | Evento de Auditoria | Resposta Quando Bloqueada |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **S1** | `(inexistente)` | `CREATE_BENEFICIARY_CLAIM_SLOT` (Ao notificar caso) | Sistema | Caso atingiu `BENEFICIARIES_NOTIFIED` | Cria entrada por beneficiário do snapshot; marca flag se desconhecia investimento | `NOTIFIED` | `BENEFICIARY_NOTIFIED` (sem expor PII/valores em log público) | `409`: snapshot indisponível |
| **S2** | `NOTIFIED` | `START_CLAIM` (Iniciar reivindicação / informar código de referência) | `Beneficiário` (AT-02), `Guardião` (AT-06) ou `Assessor` (AT-04) | Solicitação em `NOTIFIED` | Código de referência válido (quando aplicável, ex.: `REF-OLIV-RAF-2026`); antes da verificação da identidade **não exibe** valores/percentuais/terceiros | `CLAIM_STARTED` | `CLAIM_STARTED` | `403/404`: código de referência inválido ou ator não vinculado |
| **S3** | `CLAIM_STARTED` | `SUBMIT_IDENTITY_PROOF` (Enviar documento sintético e prova simulada) | `Beneficiário` (AT-02), `Guardião` (AT-06) ou `Assessor` (AT-04) | Solicitação em `CLAIM_STARTED` | Documento rotulado como sintético; sem biometria real | `IDENTITY_PENDING` | `IDENTITY_PROOF_SUBMITTED` | `422`: ausência de documento sintético ou recusa por formato inválido |
| **S4** | `IDENTITY_PENDING` | `VERIFY_IDENTITY` (Validar identidade do beneficiário) | `Analista` (AT-05) ou sistema de conferência documental sintética (**nunca** o próprio `Beneficiário` AT-02) | Solicitação em `IDENTITY_PENDING` | Ator **≠ beneficiário**; integridade do documento sintético OK e dados consistentes com snapshot; se divergente, vai para `BLOCKED` (revisão humana) | `IDENTITY_VERIFIED` (ou `BLOCKED` se divergente) | `IDENTITY_VERIFIED` ou `IDENTITY_DIVERGENCE_BLOCKED` | `403`: **beneficiário tentou confirmar a própria identidade** ou outra pessoa sem papel tentou validar |
| **S5** | `IDENTITY_VERIFIED` | `ROUTE_AGE_ELIGIBILITY` (Verificar maioridade) | Sistema / `Analista` (AT-05) | Solicitação em `IDENTITY_VERIFIED` | Compara idade fictícia do snapshot com parâmetro de maioridade (`18 anos`): se menor (ex.: Júlia, 16 anos) exige guardião; se adulto vai para escolha | `GUARDIAN_REVIEW_PENDING` (menor) ou `CHOICE_PENDING` (adulto) | `GUARDIAN_REQUIRED_FOR_MINOR` ou `CLAIM_ELIGIBLE_FOR_CHOICE` | `422`: idade fictícia ausente (fail-closed) |
| **S6** | `GUARDIAN_REVIEW_PENDING` | `VALIDATE_GUARDIAN_REPRESENTATION` (Validar guardião e revisão humana) | `Analista` (AT-05) após envio do `Guardião` (AT-06) | Solicitação em `GUARDIAN_REVIEW_PENDING` | Documento sintético de guarda anexado e íntegro; guardião `AT-06` identificado; revisão humana explícita registrada | `CHOICE_PENDING` (restrita a conta/subconta custodial simulada) ou `BLOCKED` | `GUARDIAN_VALIDATED_BY_HUMAN` | `403/422`: ator não é Analista ou falta documento de representação |
| **S7** | `CHOICE_PENDING` | `SELECT_PAYOUT_OPTION` (Escolher portabilidade ou resgate) | `Beneficiário` (AT-02) adulto ou `Guardião` (AT-06) validado para menor | Solicitação em `CHOICE_PENDING`; identidade verificada | Motor de jurisdições verifica se destino é permitido (ex.: em `BRUMALIA_B`, residente não pode escolher carteira pessoal; menor não pode escolher recebimento direto); verifica todas as guardas do caso | `READY_TO_EXECUTE` (se guardas do caso e parecer `APPROVE` já OK) ou permanece aguardando guardas do caso | `PAYOUT_OPTION_SELECTED` | `403/422`: menor tentando escolher direto, destino proibido pela jurisdição (ex.: carteira pessoal em Brumália) ou caso ainda bloqueado/sem parecer `APPROVE` |
| **S8** | `READY_TO_EXECUTE` | `EXECUTE_PORTABILITY` (Executar portabilidade simulada) | `Executor` (AT-07) — **nunca** o `Analista` que aprovou | Solicitação em `READY_TO_EXECUTE`; escolha = `PORTABILITY`; todas as 12 guardas da Seção 4 satisfeitas | Trava atômica de idempotência por parcela; revalida ausência de contestação aberta antes do commit | `EXECUTED_PORTABILITY` | `PORTABILITY_EXECUTED` (com destino custodial/pessoal e `correlacao_id`) | `403/409`: **Analista tentou executar o que aprovou**, contestação gravada antes do commit, destino não permitido ou parcela já executada |
| **S9** | `READY_TO_EXECUTE` | `EXECUTE_REDEMPTION` (Executar resgate simulado com penalidade) | `Executor` (AT-07) — **nunca** o `Analista` que aprovou | Solicitação em `READY_TO_EXECUTE`; escolha = `REDEMPTION`; todas as 12 guardas satisfeitas | Calcula penalidade determinística pela regra congelada (`2%` se <12m em `LUMINA_A`, `4%` se <24m em `BRUMALIA_B`); trava atômica de idempotência; revalida zero contestação | `EXECUTED_REDEMPTION` | `REDEMPTION_EXECUTED` (com bruto, penalidade, líquido, versão da regra) | `403/409`: Analista tentou executar, menor tentando resgate direto proibido, contestação antes do commit ou parcela já executada |
| **S10** | `IDENTITY_PENDING`, `CHOICE_PENDING`, `READY_TO_EXECUTE` (ou qualquer não terminal) | `BLOCK_CLAIM` / `UNBLOCK_CLAIM` | Sistema (ao abrir contestação/divergência) / `Analista` (AT-05) (ao resolver) | Ocorrência de contestação, divergência ou contestação pós-execução | Se bloqueio por contestação aberta, só desbloqueia após `RESOLVE_CONTESTATION` do Analista | `BLOCKED` ↔ `CHOICE_PENDING` (ou `REJECTED`) | `CLAIM_BLOCKED` / `CLAIM_UNBLOCKED` | `403`: tentativa de desbloqueio sem resolução humana registrada |
| **S11** | `BLOCKED`, `COMPLIANCE_REVIEW` (caso) | `REJECT_CLAIM` | `Analista` (AT-05) / Sistema (quando caso vai para `REJECTED`) | Decisão humana ou parecer `REJECT` | Justificativa registrada | `REJECTED` | `CLAIM_REJECTED` | `403/409`: parcela já executada (não pode sofrer rollback silencioso) |

---

## 4. Guardas Mínimas Obrigatórias para Executar (`EXECUTE_PORTABILITY` / `EXECUTE_REDEMPTION`)

Nenhuma parcela pode sair de `READY_TO_EXECUTE` para `EXECUTED_*` sem que **todas as 12 guardas abaixo** sejam verificadas no servidor dentro da mesma transação de execução:

1. **Evento validado:** caso já passou por `EVENT_VALIDATED`.
2. **Identidade do beneficiário verificada:** solicitação já passou por `IDENTITY_VERIFIED` (por terceiros/sistema/Analista, nunca autoconfirmada).
3. **Duas confirmações válidas de pessoas distintas:** exatamente ≥ 2 votos `CONFIRM` de `witnessId` distintos dentre os 3 do snapshot, sem autoconfirmação.
4. **Prazo de contestação encerrado:** janela fictícia (`72h` em `LUMINA_A`; `5 dias` em `BRUMALIA_B`) integralmente expirada.
5. **Nenhuma contestação aberta:** zero registros de contestação com status aberto no caso ou na parcela no instante do commit.
6. **Documentos exigidos presentes:** evidência do evento, identidade do beneficiário e (quando menor) documento do guardião anexados e íntegros.
7. **Revisão humana concluída quando aplicável:** obrigatória em `BRUMALIA_B`, menor de idade, contestação, divergência ou regra não mapeada.
8. **Parecer `APPROVE`:** parecer vigente do caso/parcela é estritamente `APPROVE` (nunca `REQUEST_DOCUMENTS` ou `REJECT`).
9. **Escolha registrada:** opção `PORTABILITY` ou `REDEMPTION` registrada por ator elegível (`Beneficiário` adulto ou `Guardião` validado).
10. **Destino permitido:** validado pelo motor determinístico de jurisdições (ex.: residente em `BRUMALIA_B` nunca porta para carteira pessoal; menor somente para conta/subconta custodial simulada).
11. **Parcela ainda não executada:** inexistência prévia de execução para a parcela (garantia de idempotência e execução única).
12. **Snapshot do registro e versões das regras preservados:** vínculo imutável com o snapshot `FROZEN_FOR_CASE` e com as versões exatas de regra da estrutura e do destino.

---

## 5. Matriz de Permissões (`Ator × Ação`)

Separação estrita entre **Solicitar**, **Confirmar**, **Analisar**, **Executar** e **Auditar**:

| Ação / Categoria | Titular (`AT-01`) | Beneficiário (`AT-02`) | Pessoa de Confiança (`AT-03`) | Assessor (`AT-04`) | Analista (`AT-05`) | Guardião (`AT-06`) | Executor (`AT-07`) | Auditor (`AT-08`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Cadastro (Solicitar/Alterar/Revogar antes do evento)** | ✅ | ❌ | ❌ | ✅ *(assistido)* | ❌ | ❌ | ❌ | ❌ |
| **Comunicar evento sucessório (`Solicitar`)** | ❌ | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Iniciar reivindicação e escolher saída (`Solicitar`)** | ❌ | ✅ *(adulto)* | ❌ | ✅ *(assistido no início)* | ❌ | ✅ *(pelo menor)* | ❌ | ❌ |
| **Enviar documento/prova de identidade (`Solicitar`)** | ❌ | ✅ | ❌ | ✅ *(assistido)* | ❌ | ✅ *(pelo menor)* | ❌ | ❌ |
| **Confirmar própria identidade** | ❌ | ❌ **Proibido** | ❌ | ❌ | ✅ *(validar)* | ❌ | ❌ | ❌ |
| **Confirmar evento 2-de-3 (`Confirmar`)** | ❌ | ❌ **Proibido** | ✅ *(máx. 1x; não próprio pedido)* | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Confirmar em nome de outra pessoa** | ❌ | ❌ **Proibido** | ❌ **Proibido** | ❌ **Proibido** | ❌ | ❌ **Proibido** | ❌ | ❌ |
| **Abrir contestação (`Solicitar`)** | ❌ | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Validar evidência divergente / guardião / resolver contestação (`Analisar`)** | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Emitir parecer `APPROVE`/`REJECT`/`REQUEST_DOCUMENTS` (`Analisar`)** | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Executar portabilidade / resgate (`Executar`)** | ❌ | ❌ | ❌ | ❌ | ❌ **Proibido*** | ❌ | ✅ | ❌ |
| **Alterar registro congelado ou regra** | ❌ **Proibido após evento** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ **Proibido** | ❌ |
| **Consultar trilha de auditoria e snapshots (`Auditar`)** | ✅ *(próprio)* | ✅ *(próprio após verif.)* | ❌ *(só confirmação)* | ✅ *(operacional)* | ✅ *(para revisão)* | ✅ *(do menor)* | ✅ *(execuções)* | ✅ **Somente leitura total** |

*\*Regra de segregação de funções:* **o Analista (`AT-05`) não executa a operação que aprovou**. Mesmo em ambiente de demonstração onde o usuário troca de perfil no seletor demo, o ator/identificador que assinou o parecer `APPROVE` fica impedido no servidor de assinar a execução (`EXECUTE_PORTABILITY` / `EXECUTE_REDEMPTION`) daquela mesma parcela.

---

## 6. Regras de Concorrência e Resultados Esperados

| Cenário de Concorrência | Mecanismo Esperado no Servidor | Resultado Esperado |
| :--- | :--- | :--- |
| **1. Duas confirmações simultâneas (de pessoas distintas `wit-01` e `wit-02`)** | Transação atômica com trava por registro do caso / controle otimista de versão | Ambas são gravadas com ordem serializada; ao gravar a 2ª confirmação distinta, exatamente uma transação promove o caso para `CONTESTATION_OPEN` sem duplicar transição nem perder voto. |
| **2. Duplicidade de confirmação pela mesma pessoa (`wit-01` duas vezes ou por dois canais)** | Restrição de unicidade `(caso_id, witness_id)` + checagem antes da escrita | A primeira confirmação é aceita; a segunda falha com rejeição explícita (`409 Conflict` / já confirmou) e **não** incrementa a contagem nem gera segunda confirmação. |
| **3. Contestação concorrente com tentativa de execução** | Transação serializada / trava pessimista no registro do caso antes do commit da execução | **Caso A (contestação gravada antes do commit da execução):** a execução **falha imediatamente** (`409` — caso bloqueado por contestação) e nenhuma saída ocorre.<br>**Caso B (contestação submetida após execução já confirmada):** **não fazer rollback automático**; gravar registro de contestação pós-execução, marcar alerta/bloqueio nas parcelas remanescentes e encaminhar o caso imediatamente para **revisão humana** do Analista (`AT-05`). |
| **4. Alteração do titular durante análise do caso** | Bloqueio por estado `FROZEN_FOR_CASE` e presença de caso aberto na estrutura | Toda tentativa de editar ou revogar o registro enquanto existir caso aberto é rejeitada (`409`); o snapshot congelado na abertura do caso permanece 100% imutável. |
| **5. Duas execuções simultâneas para a mesma parcela (duplo clique / retry)** | Chave de idempotência por parcela + trava transacional + verificação de estado `READY_TO_EXECUTE` | Somente a primeira requisição executa (`EXECUTED_PORTABILITY` ou `EXECUTED_REDEMPTION`); a segunda recebe o resultado já existente de forma idempotente (ou rejeição de transição já executada sem duplicar saída/créditos). **Nunca** há duas execuções para a mesma parcela. |
| **6. Atualização de regra de jurisdição após abertura do caso** | Snapshot de versão da regra gravado no caso (`regra_estrutura_versao`, `regra_destino_versao`) | O caso em andamento continua sendo avaliado e liquidado **exclusivamente** pelas versões exatas das regras gravadas na sua abertura (ou no parecer). Novas versões de regra afetam apenas novos casos abertos após a atualização. |

---

## Pontos para Aprovação Humana Antes do Prompt 05

1. **Segregação `Analista` vs. `Executor`:** mantive estritamente que o `Analista` (`AT-05`) nunca pode executar a parcela que aprovou, exigindo o perfil `Executor` (`AT-07`) — o que no modo demo será fácil de testar com um clique no seletor de perfis. Confirma?
2. **Transição `LUMINA_A` adulto sem analista adicional:** para casos adultos, consistentes e sem contestação em `LUMINA_A`, o caso transita de `CONTESTATION_OPEN` → `COMPLIANCE_REVIEW` → `APPROVED` via motor determinístico (registrando parecer `APPROVE` automático com justificativa e versão da regra, sem exigir assinatura manual de Analista, mantendo `AT-05` obrigatório para `BRUMALIA_B`, menores, divergências e contestações). Confirma essa modelagem?
3. **Resolução de contestação pós-execução (sem rollback automático):** conforme exigido pelo prompt, se uma contestação chegar após uma parcela já ter sido executada (`EXECUTED_*`), ela não sofre rollback automático, mas gera registro para revisão humana e bloqueia parcelas ainda não executadas do caso. Confirma?

