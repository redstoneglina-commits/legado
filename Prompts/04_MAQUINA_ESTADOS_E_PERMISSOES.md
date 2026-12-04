# PROMPT 04 — Máquina de estados e matriz de permissões

## Responsabilidade única
Definir estados, transições, guardas e permissões. **Não implementar código.**

## Pré-condições
Leia o contexto, requisitos e regulamento fictício aprovados.

## Arquivo permitido
Criar ou atualizar somente `docs/domain/maquina-estados-e-permissoes.md`.

## Modelagem
Modele três dimensões separadas:
1. Estado do registro do titular.
2. Estado global do caso sucessório.
3. Estado da solicitação de cada beneficiário.

Não use um único status para todo o caso, pois beneficiários diferentes podem ter verificações e resultados diferentes.

## Estados a avaliar
Caso:
`EVENT_REPORTED`, `EVENT_EVIDENCE_PENDING`, `EVENT_VALIDATED`, `BENEFICIARIES_NOTIFIED`, `CLAIMS_IN_PROGRESS`, `CONFIRMATIONS_PENDING`, `CONTESTATION_OPEN`, `CONTESTED`, `COMPLIANCE_REVIEW`, `REQUEST_DOCUMENTS`, `REJECTED`, `APPROVED`, `CLOSED`.

Solicitação individual:
`NOTIFIED`, `CLAIM_STARTED`, `IDENTITY_PENDING`, `IDENTITY_VERIFIED`, `GUARDIAN_REVIEW_PENDING`, `CHOICE_PENDING`, `READY_TO_EXECUTE`, `EXECUTED_PORTABILITY`, `EXECUTED_REDEMPTION`, `BLOCKED`, `REJECTED`.

Registro:
`DRAFT`, `ACTIVE`, `SUPERSEDED`, `REVOKED`, `FROZEN_FOR_CASE`.

## Para cada transição, documente
- estado anterior;
- comando/evento;
- ator permitido;
- pré-condições;
- validações;
- estado novo;
- evento de auditoria;
- resposta quando bloqueada.

Inclua registro, alteração, revogação, abertura de evento, validação da evidência, notificação, reivindicação, identidade, confirmações, contestação, parecer, escolha, execução e encerramento.

## Guardas mínimas para executar
- evento validado;
- identidade do beneficiário verificada;
- duas confirmações válidas de pessoas distintas;
- prazo de contestação encerrado;
- nenhuma contestação aberta;
- documentos exigidos presentes;
- revisão humana concluída quando aplicável;
- parecer `APPROVE`;
- escolha registrada;
- destino permitido;
- parcela ainda não executada;
- snapshot do registro e versões das regras preservados.

## Permissões
Crie matriz ator × ação. Separe solicitar, confirmar, analisar, executar e auditar.

Regras mínimas:
- beneficiário não confirma a própria identidade;
- pessoa de confiança não confirma duas vezes;
- beneficiário não confirma em nome de outra pessoa;
- analista não executa a operação que aprovou;
- executor não altera registro nem regra;
- auditor consulta, não modifica;
- titular altera registro antes do evento; após abertura, o snapshot do caso não pode ser alterado;
- contestação só pode ser resolvida por decisão humana registrada;
- menor exige guardião verificado e revisão humana.

## Concorrência
Especifique os resultados esperados:
- duas confirmações simultâneas;
- duplicidade de confirmação pela mesma pessoa;
- contestação concorrente com execução;
- alteração do titular durante análise;
- duas execuções simultâneas para a mesma parcela;
- atualização de regra após abertura do caso.

Nunca pode haver mais de uma execução por parcela. Se contestação for gravada antes do commit da execução, a execução deve falhar. Se surgir após execução confirmada, não faça rollback automático: registre e encaminhe para revisão humana.

## Entrega
Inclua tabelas e um diagrama Mermaid. Não escreva código nem crie enums, endpoints ou migrations. Aguarde aprovação.
