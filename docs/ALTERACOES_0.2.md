# Alterações da versão 0.2

Revisão preparada a partir do commit **`1a7c9ecadd8b5c6ee5bc2f437e8143737420212d`**, do repositório original Legado. A entrega foi organizada como projeto completo em ZIP; não houve push nem publicação automática.

## Interface e jornada

A entrada passa a apresentar a demonstração explicitamente, sem senha fictícia. A navegação foi reorganizada por tarefas e perfil, com visual institucional, estados traduzidos, controles de demonstração recolhíveis e informações sobre a próxima ação. O espaço do caso reúne documentos, comunicação, confirmações, solicitação, representação, pareceres, contestação e execução.

O painel utiliza dados persistidos da sessão. A troca de pessoa ou cenário invalida os dados anteriores. Informações patrimoniais são protegidas antes da verificação; o acesso do representante aos valores depende de representação validada. As ações disponíveis também são verificadas na API.

## Correções do domínio

- Sessão e família passam a usar dados isolados em schema PostgreSQL próprio; o reinício recompõe somente a instância solicitada.
- Dois pontos de partida permitem explorar um estudo preparado ou começar antes do evento e percorrer a jornada real.
- Titulares, beneficiários e representantes são vinculados aos objetos que podem acessar ou alterar.
- Versões de distribuição preservam atributos do beneficiário em snapshots, além dos percentuais e instruções.
- A identidade conferida encaminha o adulto à escolha e o menor à representação; a orquestração completa as transições de prazo e aprovação sem inventar condições atendidas.
- A decisão humana “Pedir documentos” é preservada. Uma contestação que pede evidência adicional permanece aberta até um novo documento validado e nova decisão.
- Resolver uma contestação não elimina outras abertas. O desbloqueio restaura a etapa anterior da solicitação, sem pular identidade ou representação.
- Operações sobre parcelas adotam a ordem de trava caso → solicitação; execuções concorrentes com a mesma chave recuperam um único resultado.
- O motor usa regras versionadas no banco como fonte das operações; parâmetros de versões existentes são protegidos e regras desconhecidas bloqueiam a aprovação.
- Testes destrutivos exigem conexão descartável explícita, sem fallback para o banco da aplicação.

## Banco e atualização

| Migration | Mudança principal |
| --- | --- |
| 006 | Snapshot de atributos, restauração de estado bloqueado e designação de representante |
| 007 | Controle das instâncias privadas de demonstração e relógio de teste |
| 008 | Proteção dos parâmetros de regras versionadas |

Aplique `npm run migrate:up`. Para bancos já em 001–005, `ATUALIZAR_BANCO.sql` oferece o caminho equivalente pelo editor SQL. As novas sessões não reutilizam tabelas de negócio compartilhadas da versão antiga.

O preenchimento de snapshots existentes usa os atributos disponíveis na base. Informações históricas já sobrescritas antes da correção não podem ser reconstruídas automaticamente.

## Operação e documentação

`npm run dev` inicia interface e API; `npm run check` confere tipos e build. A configuração Vercel inclui as migrations na função. Um utilitário manual oferece simulação e exclusão explícita de sessões antigas. O guia [COMECE_AQUI.md](../COMECE_AQUI.md) explica extração, substituição de arquivos, atualização do banco e publicação.

Os testes acrescentados verificam isolamento, acesso indevido, privacidade, decisões pendentes, snapshots, concorrência e jornadas completas sem forçar estados no banco. Resultados finais: [VALIDACAO.md](VALIDACAO.md).

A versão continua educacional: não inclui autenticação de pessoas reais, integração financeira, comunicações reais, biometria, interpretação de leis ou operação jurídica.
