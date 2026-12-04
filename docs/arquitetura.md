> Atualização 0.3: autenticação de espaço de laboratório, diretório, comunicação interna, documentos textuais e regras cadastráveis foram acrescentados. Consulte [ALTERACOES_0.3.md](ALTERACOES_0.3.md). O modelo de atores simulados não equivale a identidades reais.

# Arquitetura — Legado 0.2

O Legado usa React e Vite na interface, TypeScript na API e nos serviços de domínio, e PostgreSQL para persistência. A decisão de permitir uma operação fica no servidor.

## Interface e API

`src/web` contém entrada da demonstração, navegação por perfil, registros, espaço do caso, solicitação do beneficiário e auditoria. As telas consultam o estado persistido e recebem capacidades calculadas para o perfil ativo. A mudança de pessoa ou cenário invalida a tela anterior para evitar exibir dados de outro contexto.

`src/server` contém as rotas HTTP. `api/index.ts` adapta a mesma aplicação à função Vercel; `devServer.ts` atende ao desenvolvimento local. O frontend é compilado em `dist/web`. `npm run dev` inicia API e Vite no mesmo comando.

## Isolamento da demonstração

As tabelas públicas de controle registram sessões e suas instâncias. Cada combinação sessão/família recebe um schema PostgreSQL privado com apenas as fixtures daquela família. O dispatcher resolve a sessão, escolhe seu schema e fornece um pool limitado à conexão da requisição. O `search_path` do domínio não procura tabelas públicas como alternativa.

O reinício recria somente a instância da família solicitada. “Cadastro” prepara os registros antes do evento; “estudo de caso” carrega etapas preparadas. O identificador da sessão permite acesso a uma demonstração com troca de perfis intencional: não constitui autenticação de pessoas reais.

O relógio de teste é armazenado no controle da sessão e aplicado por `AsyncLocalStorage` durante a requisição. O analista pode avançá-lo; guardas de prazo consultam esse relógio, sem alterar globalmente `Date` nem dispensar as demais condições.

## Domínio, transações e acesso

| Área | Responsabilidade |
| --- | --- |
| `registry` | Distribuições válidas, versões, histórico e revogação |
| `cases` | Evento, documentos, comunicação, confirmações, contestação e orquestração |
| `claims` | Acesso inicial neutro, identidade, representação e escolha |
| `jurisdictions` | Avaliação determinística das regras versionadas |
| `compliance` | Parecer por beneficiário e justificativa humana |
| `executions` | Guardas finais, portabilidade e resgate simulados |
| `audit` | Registro de ações e política de consulta |

`accessControl.ts` verifica vínculos entre ator, estrutura, caso e beneficiário. Um titular não altera a estrutura de outro titular; um beneficiário não acessa a solicitação de outra pessoa; a escolha por representante depende de vínculo validado. Leitores de auditoria não executam transições.

`requestTransition` verifica o comando, o papel e o estado permitido, trava os registros e incrementa `lock_version`. O domínio compõe suas pré-condições dentro da transação. Operações sobre solicitações travam o caso antes da parcela, reduzindo a possibilidade de ordens de bloqueio inversas. Unicidade no banco impede voto duplicado por pessoa, escolha duplicada e execução duplicada por parcela.

`caseWorkflowService` reavalia fatos persistidos: abre as fases corretas, encerra o prazo quando decorrido e reconhece a aprovação de parcelas elegíveis. Não inventa votos, documentos ou decisões humanas. Uma parcela de menor ainda pendente não autoriza sua execução porque outra parcela do caso foi aprovada; a execução revalida as condições individuais.

## Histórico e regras

A migration 006 acrescenta snapshots de atributos de beneficiários em cada distribuição e o estado anterior de parcelas bloqueadas. Em dados anteriores à atualização, o preenchimento usa os atributos ainda disponíveis; não recupera versões históricas que já tenham sido sobrescritas antes da correção.

As operações carregam as regras de `jurisdiction_rule_sets`, com versões fixadas no caso e na solicitação. A migration 008 protege os parâmetros das versões. Uma nova regra exige uma nova versão, preservando a interpretação das antigas. Novas jurisdições podem usar o mesmo formato parametrizado no banco; não há tela de cadastro de países e regras que exijam lógica nova continuam exigindo implementação.

O motor é determinístico e não usa LLM. Uma regra ausente ou incompatível bloqueia a aprovação. A penalidade de resgate é calculada com inteiros (`BigInt`) em centésimos de crédito.

## Persistência e manutenção

As migrations estão em `migrations` e são registradas em `schema_migrations`. A instalação nova usa `migrate:up`; a atualização de um banco 001–005 também pode usar `ATUALIZAR_BANCO.sql`.

A limpeza de sessões antigas é manual, via `npm run demo:cleanup`. Por padrão, apresenta uma simulação das sessões inativas há 168 horas. A exclusão depende de `--apply`; o limite mínimo aceito é 24 horas. Não há agendamento automático dessa limpeza.

Para o estado de testes e builds desta entrega, veja [VALIDACAO.md](VALIDACAO.md). Os documentos de planejamento em subpastas preservam o histórico do projeto; esta página descreve a versão 0.2.
