# ORDEM DE EXECUÇÃO — Cartório Digital Glina D-6

Execute um arquivo por vez no Google Antigravity. Não cole todos os prompts juntos.

## Fase 1 — Entendimento e planejamento (sem programação)
1. `00_CONTEXTO_GERAL.md` — contexto persistente do projeto.
2. `01_AUDITORIA_REPOSITORIO.md` — somente leitura; primeiro prompt operacional.
3. `02_ESPECIFICACAO_FUNCIONAL.md` — requisitos.
4. `03_REGULAMENTO_FICTICIO_E_CASOS.md` — jurisdições e famílias fictícias.
5. `04_MAQUINA_ESTADOS_E_PERMISSOES.md` — estados e controles.
6. `05_PLANO_ARQUITETURA.md` — arquitetura baseada no repositório real.

**Pare aqui para revisão humana.** Não iniciar código até aprovar stack, requisitos, regras e estados.

## Fase 2 — Fundação técnica
7. `06_MODELO_DE_DADOS.md`
8. `07_SERVICO_AUDITORIA.md`
9. `08_SERVICO_TRANSICOES.md`
10. `09_FUNDACAO_INTERFACE.md`
11. `10_MODO_DEMONSTRACAO.md`
12. `28_DADOS_DEMO.md`

## Fase 3 — Funções de negócio, uma por vez
13. `11_CADASTRO_BENEFICIARIOS.md`
14. `12_HISTORICO_E_REVOGACAO.md`
15. `13_REGISTRO_EVENTO_SUCESSORIO.md`
16. `14_VALIDACAO_EVIDENCIA_EVENTO.md`
17. `15_NOTIFICACAO_BENEFICIARIO.md`
18. `16_REIVINDICACAO_BENEFICIO.md`
19. `17_VERIFICACAO_IDENTIDADE.md`
20. `18_CONFIRMACOES_2_DE_3.md`
21. `19_MOTOR_JURISDICOES.md`
22. `20_PARECER_COMPLIANCE.md`
23. `21_CONTESTACAO.md`
24. `22_MENOR_E_GUARDIAO.md`
25. `23_ESCOLHA_DO_BENEFICIARIO.md`
26. `24_EXECUCAO_PORTABILIDADE.md`
27. `25_EXECUCAO_RESGATE.md`
28. `26_PAINEL_AUDITORIA.md`

## Fase 4 — Qualidade e entrega
29. `27_TESTES_AUTOMATIZADOS.md`
30. `29_DOCUMENTACAO_LICENCAS_IA.md`
31. `30_PUBLICACAO_DEMO.md`
32. `31_REVISAO_FINAL_ACEITE.md`

## Prioridade se o prazo estiver apertado
O edital informa submissão até 4/12/2026 às 23h59 (horário de Brasília), sujeito a alteração oficial. Se o prazo continuar esse, priorize uma fatia vertical demonstrável:
1. auditoria, requisitos, regras e estados;
2. modelo de dados, serviço de transições e auditoria;
3. modo demo e dados das duas famílias;
4. cadastro/histórico;
5. evento, comunicação, reivindicação e verificação;
6. confirmação 2-de-3;
7. motor de jurisdições e parecer;
8. escolha, portabilidade/resgate simulados;
9. contestação e menor/guardião;
10. testes, documentação e demo pública.

Não sacrifique testes de segurança ou bloqueios de execução para acrescentar funcionalidades visuais. Se o prazo exigir reduzir escopo, declare explicitamente o que ficou fora.

## Regra de execução
Cada prompt termina com uma parada obrigatória. Só avance depois de revisar o relatório e os testes. Se o Antigravity encontrar uma ambiguidade, não permita que ele invente uma decisão: traga a dúvida para aprovação.

## Primeiro passo prático
Abra a pasta correta do projeto no Antigravity, forneça `00_CONTEXTO_GERAL.md` como contexto e execute apenas `01_AUDITORIA_REPOSITORIO.md`. Traga o relatório para a próxima etapa.
