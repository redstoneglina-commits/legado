# Plano de Arquitetura Técnica — Cartório Digital D-6

> **Status:** **Aprovado pelo usuário** (encerramento da Fase 1; pronto para iniciar Fase 2).  
> **Pré-condições atendidas:** [00_CONTEXTO_GERAL.md](../../Prompts/00_CONTEXTO_GERAL.md), auditoria do repositório (Prompt 01), [requisitos-d6.md](../product/requisitos-d6.md), [regras-jurisdicoes-e-casos.md](../domain/regras-jurisdicoes-e-casos.md) e [maquina-estados-e-permissoes.md](../domain/maquina-estados-e-permissoes.md).

---

## 1. Situação da Stack Confirmada pela Auditoria e Proposta Mínima

### 1.1 Reafirmação da Auditoria (Fatos Observados)
A auditoria do repositório (Prompt 01) confirmou que **não existe código de aplicação, manifesto de dependências ou stack pré-configurada** no workspace atual (apenas a pasta `Prompts/` e os documentos `docs/` produzidos na Fase 1).

No ambiente de execução local foram confirmados apenas os seguintes runtimes:
- **Node.js `v24.21.0`** e **`npm.cmd` `11.19.0`** (com ressalva de que `npm` via `npm.ps1` falha no PowerShell por política de execução local, devendo usar `npm.cmd`);
- **Python `3.14.7`** (`python`, `py`, `pip`);
- **Docker** instalado;
- Conectores MCP disponíveis para **GitHub** e **Neon** (PostgreSQL serverless).
- `git`, `pnpm` e `yarn` **não** estão no `PATH`.

### 1.2 Stack Proposta para Aprovação (Projeto Novo)
Como não há stack pré-existente para preservar, propõe-se uma arquitetura **monolito modular full-stack em TypeScript sobre Node.js `v24.21.0`**, por maximizar velocidade de entrega, compartilhamento de tipos de domínio entre servidor e interface, facilidade de testes concorrentes e compatibilidade com publicação pública gratuita no navegador:

- **Backend / Núcleo de Domínio (`[Proposta]`):** Node.js + TypeScript, servidor HTTP leve (ex.: Fastify ou Express) expondo camada de aplicação/API onde residem **exclusivamente no servidor** a máquina de estados, o motor determinístico de jurisdições, o controle de permissões e a trilha de auditoria.
- **Persistência (`[Proposta]`):** Banco relacional ACID com suporte a transações e restrições de unicidade:
  - **Opção A (Recomendada para demo pública persistente):** **PostgreSQL (Neon)** em produção/demo pública + **SQLite** em memória/arquivo local para testes automatizados rápidos (ou Postgres local/Docker).
  - **Opção B (Mais simples se deploy em container único):** **SQLite** em arquivo local com modo WAL (`node:sqlite` ou driver SQLite em TypeScript), com o risco documentado de efemeridade em hosts stateless.
- **Frontend (`[Proposta]`):** SPA em **React + TypeScript + Vite**, interface limpa e acessível, usando a paleta recomendada para a mascote Lina (azul-petróleo, laranja queimado, marrom e bege) sem dependência obrigatória de servidor de autenticação externo.
- **Testes (`[Proposta]`):** Executor TypeScript (ex.: Vitest ou `node:test`) cobrindo testes unitários do motor de jurisdições e máquina de estados, testes de integração via camada HTTP/serviço e testes de concorrência real contra o banco.

> **Nota:** Nomes concretos de pastas, arquivos, tabelas e rotas **não** são tratados aqui como fatos existentes; serão definidos somente após aprovação deste plano e na abertura da Fase 2 (`06_MODELO_DE_DADOS.md` em diante).

---

## 2. Diagrama de Componentes

```mermaid
flowchart TB
    subgraph CLIENT["Camada de Apresentação (Navegador — SPA)"]
        DEMO_BAR["Seletor de Modo Demo (Perfis Fictícios e Reset)"]
        UI_REG["Visão Titular / Assessor (Cadastro e Histórico)"]
        UI_CASE["Visão Caso, Evidências, 2-de-3 e Contestações"]
        UI_BEN["Visão Beneficiário / Guardião (Código Ref + Escolha)"]
        UI_COMP["Visão Analista Compliance (Parecer e Revisão Humana)"]
        UI_EXEC["Visão Executor (Portabilidade / Resgate Idempotente)"]
        UI_AUD["Visão Auditor (Leitura Imutável da Trilha)"]
    end

    subgraph API["Fronteira HTTP / Aplicação (Servidor)"]
        AUTH_DEMO["Resolvedor de Contexto Demo & Guardas RBAC"]
        CMD_BUS["Orquestrador de Comandos de Caso"]
    end

    subgraph DOMAIN["Núcleo de Domínio (100% Determinístico no Servidor)"]
        SM["Serviço de Transições (Autoridade Única da Máquina de Estados)"]
        REG_SVC["Serviço de Registro e Versionamento"]
        EVT_SVC["Serviço de Eventos Sucessórios e Snapshot"]
        EVD_SVC["Serviço de Evidências (Integridade Sintética)"]
        CLM_SVC["Serviço de Reivindicação, Identidade e Guardião"]
        WIT_SVC["Serviço de Confirmações 2-de-3"]
        JUR_ENG["Motor Determinístico de Jurisdições (A/B Versionado)"]
        OPN_SVC["Serviço de Parecer de Compliance"]
        CNT_SVC["Serviço de Contestações e Bloqueios"]
        PAY_SVC["Serviço de Escolha e Execução Simulada (Idempotente)"]
        AUD_SVC["Serviço de Auditoria (Append-Only + Redação PII)"]
    end

    subgraph DB["Persistência Relacional ACID"]
        STORE[("Banco Relacional: Versões, Snapshots, Casos, Parcelas, Votos, Pareceres, Execuções e Auditoria")]
    end

    CLIENT -->|"Comandos + Perfil Demo Ativo"| API
    AUTH_DEMO --> CMD_BUS
    CMD_BUS --> SM
    SM --> REG_SVC & EVT_SVC & EVD_SVC & CLM_SVC & WIT_SVC & CNT_SVC & OPN_SVC & PAY_SVC
    OPN_SVC --> JUR_ENG
    PAY_SVC --> JUR_ENG
    SM --> AUD_SVC
    REG_SVC & EVT_SVC & EVD_SVC & CLM_SVC & WIT_SVC & CNT_SVC & OPN_SVC & PAY_SVC & AUD_SVC --> STORE
```

---

## 3. Mapa de Responsabilidades (Limites Estritos entre Módulos)

Para evitar acoplamento e mistura entre as três verificações (integridade da evidência, aplicabilidade da regra e autorização da operação), os 11 domínios têm limites fechados:

| Módulo / Serviço | Responsabilidade Única | O que NÃO faz (Limite Explícito) |
| :--- | :--- | :--- |
| **1. Registro de Beneficiários** | Gerir rascunhos e validações estruturais (soma = 100%, sem duplicidade de beneficiário, 3 `witnessId` distintos). | Não cria caso sucessório nem apaga versões antigas. |
| **2. Versionamento** | Numerar versões (`v1`, `v2`, ...), marcar `SUPERSEDED` ou `REVOKED` e manter histórico imutável. | Não altera snapshot já congelado de um caso aberto. |
| **3. Eventos Sucessórios** | Abrir o caso mediante comunicação explícita (nunca por inatividade), disparar congelamento de snapshot e fixar versões das regras. | Não valida integridade de arquivo sozinho nem aprova pagamentos. |
| **4. Evidências** | Registrar metadados sintéticos, verificar integridade por resumo criptográfico simulado e sinalizar divergência para revisão humana. | **Não** prova validade jurídica real e **não** decide aplicabilidade de regra nem permissão de ator. |
| **5. Reivindicação e Verificação** | Controlar código de referência neutro, ocultar dados privados antes da verificação, processar verificação por terceiros/analista e vincular guardião de menor. | **Não** permite autoconfirmação de identidade pelo beneficiário nem libera saída direta para menor. |
| **6. Confirmações 2-de-3** | Registrar votos `CONFIRM`/`REJECT` de `witnessId` do snapshot, garantir máx. 1 voto por pessoa e bloquear autoconfirmação. | Não substitui revisão documental, parecer de compliance ou análise humana. |
| **7. Motor de Jurisdições** | Função pura e determinística que recebe `(regra_estrutura_versao, regra_destino_versao, perfil, tempo_meses, documentos)` e retorna elegibilidade, destinos permitidos, exigência de analista e cálculo de penalidade. | **Sem I/O, sem banco e sem IA generativa.** Nunca aprova por padrão em caso não mapeado (`fail-closed`). |
| **8. Parecer** | Consolidar resultado determinístico do motor + assinatura do Analista (quando exigida), gravar `APPROVE`/`REJECT`/`REQUEST_DOCUMENTS`, pendências e nota jurídica/humana. | Não executa portabilidade nem resgate; quem aprova fica impedido de executar. |
| **9. Contestação** | Abrir contestação com motivo/evidência sintética, aplicar bloqueio imediato no servidor e registrar resolução humana do Analista. | Não pode ser encerrada automaticamente por timeout nem por executor/beneficiário. |
| **10. Escolha e Execução Simulada** | Validar opção (`PORTABILITY` ou `REDEMPTION`) contra o motor, aplicar cálculo de penalidade e gravar execução única idempotente via perfil `Executor`. | Não altera registro nem regra; não faz rollback automático de contestação pós-execução. |
| **11. Auditoria** | Persistir eventos append-only (`ator`, `papel`, `acao`, `instante`, `estado_anterior`, `estado_novo`, `versao_regra`, `correlacao_id`) com redação de dados sensíveis/documentos. | Nunca expõe PII ou conteúdo de documentos; nunca oferece endpoint de edição/exclusão de log. |

---

## 4. Máquina de Estados como Autoridade Única

1. **Ponto único de transição:** Nenhum controlador HTTP ou serviço de tela pode atualizar colunas de status diretamente. Toda mudança de estado em **Registro**, **Caso** ou **Solicitação Individual** passa obrigatoriamente pelo **Serviço de Transições (`SM`)**.
2. **Tabela declarativa de transições:** O `SM` mantém o grafo explícito das transições documentadas em [maquina-estados-e-permissoes.md](../domain/maquina-estados-e-permissoes.md) (`R1–R5`, `C1–C13`, `S1–S11`).
3. **Ordem rígida de execução em cada comando:**
   1. Validar ator e papel no servidor (`RBAC` + segregação de funções).
   2. Abrir transação ACID no banco e carregar estado atual com controle de concorrência (`version` otimista ou `SELECT ... FOR UPDATE` em Postgres).
   3. Verificar se `(estado_atual, comando)` existe na tabela de transições permitidas.
   4. Avaliar todas as pré-condições e guardas (incluindo contestação aberta, 2-de-3 e regras do motor).
   5. Aplicar mudança de estado + gravar registro de auditoria na **mesma transação**.
   6. Em qualquer falha de guarda/permissão, abortar a transação sem mutar estado e retornar erro estruturado explicando a regra/guarda violada.

---

## 5. Fluxos de Dados Principais

### 5.1 Fluxo de Abertura de Caso e Congelamento de Snapshot + Regras
```mermaid
sequenceDiagram
    participant Ator as Comunicante (AT-02/03/04/06)
    participant API as Servidor / Orquestrador
    participant SM as Serviço de Transições
    participant DB as Banco Relacional (Transação ACID)
    participant AUD as Auditoria

    Ator->>API: REPORT_SUCCESSION_EVENT + evidência sintética
    API->>SM: Validar papel + existência de versão ACTIVE
    SM->>DB: Iniciar transação
    SM->>DB: Copiar versão ACTIVE (beneficiários, %, idades, 3 witnessIds) -> Snapshot FROZEN_FOR_CASE
    SM->>DB: Fixar versões ativas das regras (ex: LUMINA_A@1.0.0 / BRUMALIA_B@1.0.0)
    SM->>DB: Criar Caso (EVENT_REPORTED) + Registrar Evidência (hash simulado)
    SM->>AUD: Gravar eventos CASE_EVENT_REPORTED + REGISTRY_SNAPSHOT_FROZEN
    DB-->>API: Commit atômico
    API-->>Ator: Identificador do caso + status (sem expor valores privados)
```

### 5.2 Fluxo de Proteção de Privacidade (Beneficiário que Desconhecia)
- Enquanto a solicitação individual estiver em `NOTIFIED`, `CLAIM_STARTED` ou `IDENTITY_PENDING`, as consultas ao servidor retornam **apenas** um payload mínimo neutro (`caso_ref`, código de referência informado, status da verificação e instruções para envio de documento sintético).
- Percentual, valor bruto da parcela, lista de outros beneficiários e detalhes do patrimônio são **omitidos no servidor** (não apenas escondidos no frontend) até que a solicitação atinja `IDENTITY_VERIFIED`.

### 5.3 Fluxo de Execução Simulada (Atomicidade e Idempotência)
1. O `Executor` (`AT-07`, distinto do `Analista` que emitiu o parecer) envia `EXECUTE_PORTABILITY` ou `EXECUTE_REDEMPTION` acompanhado de `idempotencyKey`.
2. Dentro de transação ACID com lock na linha do caso e na linha da parcela:
   - Se já existir execução gravada para aquela parcela (ou mesma `idempotencyKey`), retorna o recibo existente de forma idempotente **sem criar nova execução**.
   - Caso contrário, revalida **todas as 12 guardas** (evento validado, identidade verificada, 2-de-3 distintos, prazo de contestação encerrado, **zero contestação aberta**, documentos presentes, revisão humana quando exigida, parecer `APPROVE`, escolha válida, destino permitido pelo motor, snapshot/regras preservados).
   - Se qualquer contestação tiver sido gravada antes do commit, a transação falha com conflito (`409`).
   - Se aprovado nas 12 guardas, grava o registro único de execução (com cálculo de penalidade do motor), move a parcela para `EXECUTED_PORTABILITY` ou `EXECUTED_REDEMPTION` e grava a auditoria no mesmo commit.
   - Se uma contestação for enviada **após** o commit da execução, a execução confirmada **não sofre rollback automático**: registra-se a contestação pós-execução e encaminha-se o caso para revisão humana (`COMPLIANCE_REVIEW` / `BLOCKED` nas parcelas restantes).

---

## 6. Estratégia de Persistência

- **Modelo relacional normalizado com imutabilidade histórica:**
  - Versões de registro nunca são sobrescritas após sair de `DRAFT`; casos referenciam um **snapshot JSON/relacional congelado** e os identificadores exatos das versões de regra aplicadas.
  - A tabela de auditoria é estritamente `INSERT`-only pela aplicação.
- **Integridade por restrições de banco (defense in depth):**
  - Chave única `(case_id, witness_id)` na tabela de confirmações impede fisicamente voto duplo do mesmo `witnessId`.
  - Chave única `(claim_id)` na tabela de execuções de saída impede fisicamente mais de uma execução por parcela, mesmo sob falha de lógica acima.
  - Coluna `version` (otimista) e locks transacionais na mutação de caso/parcela serializam confirmações simultâneas e contestação concorrente.
- **Seed idempotente das 2 famílias:**
  - Na inicialização (e via botão explícito **"Resetar Dados Demo"** no modo demonstração), o sistema carrega exatamente as Famílias Oliveira e Nascimento com suas versões `v1` e `v2`, 3 `witnessId` por família e cenários pré-configurados sem duplicar dados.

---

## 7. Política de Dados Sintéticos, Privacidade e Logs

- **Proibição de PII e documentos reais:** campos de cadastro e upload simulado validam formato sintético e exibem aviso persistente de ambiente educacional (`DOCUMENTO FICTÍCIO — NÃO VÁLIDO`). Não há captura de câmera/biometria nem envio externo de e-mail/SMS/WhatsApp.
- **Logs operacionais e trilha de auditoria:**
  - Logs de servidor (stdout/arquivo) registram apenas `correlacao_id`, rota, status HTTP, duração e código de erro — **nunca** corpos de requisição com documentos, códigos de referência secretos ou nomes completos.
  - A trilha de auditoria registra apenas IDs sintéticos (`actor_id`, `role`, `action`, `timestamp_utc`, `previous_state`, `new_state`, `rule_versions`, `correlation_id`).
- **CORS e superfície de API:** CORS configurado explicitamente para a origem do frontend da demo; sem exposição pública de chaves ou segredos.

---

## 8. Modo Demonstração Público (Sem Conta Obrigatória)

Para cumprir os requisitos do edital (abrir no navegador sem cadastro, login obrigatório ou instalação):
- **Barra de Controle Demo (isolada):** um switcher visível no topo da aplicação permite ao avaliador alternar instantaneamente entre os papéis fictícios (`Titular`, `Beneficiário Bruno/Rafael/Pedro/Camila`, `Guardiã Marta`, `Pessoa de Confiança wit-01..03`, `Assessor`, `Analista`, `Executor`, `Auditor`) enviando cabeçalho/contexto de sessão demo simulada ao servidor.
- **Autenticação real desacoplada (não implementada como barreira):** o servidor valida rigorosamente o papel informado no contexto demo contra a matriz de permissões (permitindo inclusive demonstrar erros reais de `403 Forbidden` quando o avaliador tenta, por exemplo, fazer o Beneficiário confirmar a própria identidade ou o Analista executar o que aprovou).
- **Isolamento explícito:** banner permanente informando *"Protótipo Educacional — Dados e Regras Fictícias (Sem Valor Jurídico ou Financeiro Real)"* e botão de reset seguro dos cenários demo para repetir testes em janela anônima.

---

## 9. Estratégia de Testes

1. **Testes Unitários (Núcleo Puro):**
   - Motor de jurisdições (`LUMINA_A@1.0.0`, `BRUMALIA_B@1.0.0`, matriz estrutura × destino, cálculos exatos de 2% e 4% e casos limite de 12 e 24 meses, comportamento `fail-closed` para jurisdição desconhecida).
   - Validador de cadastro (soma = 100%, duplicidade, 3 testemunhas distintas).
   - Máquina de estados (todas as transições válidas e rejeição de transições proibidas).
2. **Testes de Integração (Servidor + Banco):**
   - Ciclo completo da Família 1 (Oliveira): v1→v2, snapshot congelado, comunicação neutra de Rafael + bloqueio de informações pré-verificação, menor Júlia + guardiã Marta, 2-de-3, portabilidade de Bruno e resgate de Rafael (19.600 líquidos).
   - Ciclo da Família 2 (Nascimento): contestação de Pedro bloqueando v2, resolução humana liberando v2 e bloqueio de carteira pessoal em Brumália.
   - Segurança server-side: rejeição de autoconfirmação de identidade, rejeição de Analista executando o que aprovou, Auditor tentando mutação.
3. **Testes de Concorrência (`Promise.all` contra transações reais):**
   - Duas confirmações simultâneas de testemunhas distintas (`wit-01` + `wit-02`).
   - Dois envios simultâneos do mesmo `witnessId` (apenas 1 aceito).
   - Contestação concorrente com tentativa de execução (antes do commit → execução falha; após commit → sem rollback + revisão humana).
   - Duas execuções simultâneas para a mesma parcela (idempotência garantindo exatamente 1 execução).
   - Tentativa de alteração do titular durante análise (rejeitada) e alteração de regra não afetando caso já aberto.

---

## 10. Dependências Candidatas e Licenças Conhecidas

> **Restrição cumprida:** Nenhuma dependência foi instalada. Todas as licenças listadas abaixo referem-se às licenças conhecidas dos projetos upstream e **deverão ser verificadas objetivamente no `package.json` / lockfile antes da instalação**, garantindo conformidade com a proibição de copyleft do edital.

| Categoria | Candidato Proposto | Licença Upstream Conhecida | Verificação Obrigatória Antes de Instalar |
| :--- | :--- | :--- | :--- |
| Linguagem / Build | `typescript`, `tsx` | Apache-2.0 / MIT | Conferir `package.json` após resolução |
| Frontend | `react`, `react-dom`, `vite` | MIT | Conferir `package.json` e plugins Vite |
| Estilização / Ícones | CSS próprio ou `tailwindcss` + `lucide-react` | MIT / ISC | Conferir licença exata de ícones e fontes (ex.: Google Fonts OFL/Apache) |
| Backend HTTP | `fastify` (ou `express`) | MIT | Conferir plugins adicionais (ex.: `@fastify/cors` MIT) |
| Validação de Schema | `zod` | MIT | Conferir `package.json` |
| Persistência | `pg` (para Neon Postgres) ou `node:sqlite` (nativo Node 24) / `better-sqlite3` | MIT | Conferir dependências transitivas (evitar GPL/AGPL) |
| Testes | `vitest` (ou `node:test` nativo) | MIT (ou nativa Node) | Conferir subdependências no lockfile |

---

## 11. Ordem de Implementação Alinhada ao Plano de Execução

Seguindo `ORDEM_DE_EXECUCAO.md` após aprovação da Fase 1:
1. **Fundação Técnica (Fase 2):** `06_MODELO_DE_DADOS.md` → `07_SERVICO_AUDITORIA.md` → `08_SERVICO_TRANSICOES.md` → `09_FUNDACAO_INTERFACE.md` → `10_MODO_DEMONSTRACAO.md` → `28_DADOS_DEMO.md`.
2. **Núcleo de Negócio (Fase 3):** Cadastro/histórico (`11`, `12`) → Evento/evidência (`13`, `14`) → Notificação/reivindicação/verificação (`15`, `16`, `17`) → Quórum 2-de-3 (`18`) → Motor de jurisdições e parecer (`19`, `20`) → Contestação e Menor/Guardião (`21`, `22`) → Escolha, Portabilidade, Resgate e Painel de Auditoria (`23`, `24`, `25`, `26`).
3. **Qualidade e Entrega (Fase 4):** Testes automatizados (`27`) → Documentação, licenças e IA (`29`) → Publicação da demo (`30`) → Revisão final de aceite (`31`).

---

## 12. Riscos e Trade-offs Técnicos

| Risco / Trade-off | Impacto | Mitigação Planejada |
| :--- | :--- | :--- |
| **Persistência em hospedagem gratuita para demo pública:** SQLite em arquivo pode resetar em plataformas serverless/efêmeras. | Médio/Alto | Usar **Neon PostgreSQL** (via conexão configurada no deploy) como banco da demo pública e SQLite/Postgres local para testes, mantendo SQL/camada de repositório compatível. |
| **Política de execução PowerShell (`npm.ps1`)** no ambiente local Windows. | Baixo | Padronizar execução via `npm.cmd` (já testado e operacional na auditoria). |
| **Escopo extenso vs. prazo curto** | Alto | Construir primeiro o núcleo transacional + motor determinístico + seed das 2 famílias (fatia vertical completa e testável), mantendo UI enxuta e clara antes de refinamentos visuais. |
| **Verificação de licenças de terceiros (proibição de copyleft)** | Médio | Manter número mínimo de dependências externas (apenas pacotes amplamente usados sob MIT/ISC/Apache-2.0) e rodar inventário de licenças antes da entrega (`Prompt 29`). |

---

## Decisões Aprovadas pelo Usuário (Encerramento da Fase 1)

Decisões registradas em 2026-12-04:

1. **Stack aprovada:** **TypeScript full-stack** (Node.js `v24.21.0` + backend HTTP TypeScript + React + Vite).
2. **Banco de dados aprovado:** **PostgreSQL (Neon)** para persistência da aplicação e da demo pública (mantendo camada compatível para testes automatizados).
3. **Hospedagem aprovada:** **Vercel** (arquitetura compatível com deploy serverless/functions + frontend estático na Vercel conectado ao Neon PostgreSQL).
4. **Fase 1 aprovada:** especificações (`02`), regulamento fictício e casos (`03`), máquina de estados e permissões (`04`) e plano de arquitetura (`05`) aprovados para iniciar a Fase 2 (`06_MODELO_DE_DADOS.md`).

