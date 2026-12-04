# PROMPT 27 — Testes automatizados do fluxo D-6

## Responsabilidade única
Criar e executar testes automatizados dos fluxos e invariantes do D-6. Não alterar regras de negócio para fazer testes passarem.

## Pré-condições
Leia todos os documentos aprovados e inspecione os testes existentes.

## Casos obrigatórios
1. Soma de percentuais diferente de 100%.
2. Beneficiário duplicado.
3. Nova versão e preservação do histórico.
4. Revogação sem apagar versão anterior.
5. Alteração após snapshot do caso.
6. Beneficiário que desconhecia o investimento.
7. Tentativa de ver saldo antes de identidade verificada.
8. Documento sintético ausente/inconsistente.
9. Duas confirmações da mesma pessoa não contam como duas.
10. Duas pessoas distintas completam 2-de-3.
11. Duas confirmações simultâneas.
12. Menor sem guardião não executa.
13. Brumália bloqueia carteira pessoal para residente local.
14. Regra desconhecida não aprova.
15. Brumália sem revisão de analista não aprova.
16. Contestação aberta bloqueia execução.
17. Contestação concorrente com execução.
18. Parecer `REQUEST_DOCUMENTS` bloqueia execução.
19. Penalidade correta nos limiares A/B.
20. Duas execuções simultâneas resultam em no máximo uma execução.
21. Retry com a mesma chave de idempotência não duplica recibo.
22. Auditoria registra ator, estado e versão de regra.
23. Usuário sem permissão não altera estado nem executa.

## Processo
- use o framework de testes já presente;
- não adicione dependência sem autorização;
- não apague ou enfraqueça testes existentes;
- não substitua testes reais por snapshots vazios;
- execute testes unitários e integração disponíveis;
- reporte testes não executáveis e a causa.

## Critério de aceite
Entregar relatório com comandos, quantidade de testes, aprovados, falhos e não executados. Não declare cobertura ou aprovação sem evidência. Pare.
