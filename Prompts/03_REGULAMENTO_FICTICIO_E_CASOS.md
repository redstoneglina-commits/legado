# PROMPT 03 — Regulamento fictício A/B e famílias de demonstração

## Responsabilidade única
Definir as regras didáticas das duas jurisdições e os dados sintéticos das duas famílias. **Não implementar o motor de regras.**

## Pré-condições
Leia `00_CONTEXTO_GERAL.md` e `docs/product/requisitos-d6.md`. Se o documento de requisitos não existir, pare.

## Arquivo permitido
Criar ou atualizar somente `docs/domain/regras-jurisdicoes-e-casos.md`.

## Aviso obrigatório
As jurisdições abaixo são inteiramente inventadas. Não representam leis ou países reais. Todas as regras, prazos, percentuais e valores são hipóteses didáticas criadas para o protótipo.

## Jurisdição A — República de Lúmina (`LUMINA_A`)
- Estrutura domiciliada em Lúmina.
- Exige 2 confirmações de 3 pessoas de confiança distintas.
- Prazo fictício de contestação: 72 horas após notificação válida.
- Revisão humana obrigatória em caso de menor, contestação, divergência documental ou regra não mapeada.
- Caso adulto, sem contestação e com documentos consistentes: não exige analista adicional obrigatório.
- Beneficiário adulto residente em Lúmina pode receber portabilidade em carteira pessoal simulada.
- Beneficiário menor não recebe diretamente: exige guardião verificado, revisão humana e subconta custodial simulada.
- Resgate antecipado: penalidade de 2% sobre a parcela bruta se o investimento tiver menos de 12 meses completos; a partir de 12 meses completos, 0%.

## Jurisdição B — Federação de Brumália (`BRUMALIA_B`)
- Estrutura domiciliada em Brumália.
- Exige 2 confirmações de 3 pessoas de confiança distintas.
- Exige revisão de analista de compliance em todos os casos.
- Prazo fictício de contestação: 5 dias corridos após notificação válida.
- Beneficiário residente em Brumália não pode receber portabilidade diretamente em carteira pessoal; somente em conta custodial local simulada, previamente aprovada.
- Resgate simulado é permitido após parecer e cumprimento das demais guardas.
- Menor exige guardião verificado e revisão humana.
- Resgate antecipado: penalidade de 4% sobre a parcela bruta se o investimento tiver menos de 24 meses completos; a partir de 24 meses completos, 0%.

## Precedência das regras
1. Jurisdição da estrutura determina confirmações, prazo de contestação, necessidade de analista e penalidade.
2. Jurisdição de residência do beneficiário determina os destinos de portabilidade permitidos.
3. Menoridade acrescenta guardião e revisão humana.
4. Contestação aberta bloqueia execução.
5. Regra ausente, evidência insuficiente ou jurisdição não reconhecida nunca resulta em aprovação automática.
6. O parecer registra as versões das regras da estrutura e do destino.

## Família 1 — Oliveira
- Titular: Helena Oliveira.
- Estrutura: `LUMINA_A`.
- Valor total fictício: 100.000 créditos.
- Tempo de investimento: 8 meses.
- Registro versão 1: Bruno 50%, Júlia 50%.
- Registro versão 2 ativa: Bruno 45%, Júlia 35%, Rafael 20%.
- A versão 2 revoga/substitui a versão 1; a versão 1 continua no histórico.
- Bruno: adulto, residente em Lúmina; escolhe portabilidade para carteira pessoal simulada.
- Júlia: 16 anos, residente em Lúmina; exige guardiã Marta Oliveira, verificação da representação, revisão humana e subconta custodial simulada.
- Rafael: adulto, residente em Brumália; desconhecia o investimento e inicia a solicitação por comunicação neutra. Escolhe resgate. Parcela bruta: 20.000 créditos. Penalidade: 2% = 400 créditos. Líquido simulado: 19.600 créditos.

## Família 2 — Nascimento
- Titular: Augusto Nascimento.
- Estrutura: `BRUMALIA_B`.
- Valor total fictício: 80.000 créditos.
- Tempo de investimento: 18 meses.
- Registro versão 1: Camila 50%, Pedro 50%.
- Registro versão 2 ativa: Camila 70%, Pedro 30%.
- A versão 2 substitui a versão 1, sem apagar o histórico.
- Camila: adulta, residente em Lúmina.
- Pedro: adulto, residente em Brumália.
- Pedro contesta a alteração da versão 1 para a versão 2.
- O caso fica bloqueado enquanto a contestação estiver aberta.
- Se a análise humana liberar a versão 2, a portabilidade de Pedro só pode ir para conta custodial local simulada, nunca para carteira pessoal.
- Para resgate, como a estrutura é B e o investimento tem 18 meses, a penalidade é 4% da parcela bruta. Se Pedro resgatar sua parcela de 24.000 créditos, a penalidade será 960 créditos e o líquido simulado será 23.040 créditos.

## Pessoas de confiança
Crie três pessoas fictícias por família com `witnessId` estável e distinto. Não use contatos reais. Duas confirmações devem ser de duas pessoas diferentes. Uma mesma pessoa não conta duas vezes, mesmo que envie respostas por canais distintos. A confirmação é corroborativa e não substitui a verificação documental ou a análise humana.

## Documentos sintéticos
Defina exemplos textuais com rótulo visível `DOCUMENTO FICTÍCIO — NÃO VÁLIDO`. Não use CPF, RG, passaporte, certidão, e-mail ou telefone real. O protótipo não deve receber documentos reais.

## Entregas do documento
- tabela comparativa das regras A/B;
- matriz estrutura × destino;
- cálculo demonstrado de cada penalidade;
- duas famílias e versões do registro;
- contatos de confiança sintéticos;
- modelos de comunicação e evidência;
- casos aprovados, pendentes, contestados e bloqueados;
- itens que dependem de decisão humana.

## Restrições
Não escreva código. Não associe Lúmina/Brumália a países reais. Não altere silenciosamente os valores acima. Se identificar uma inconsistência, explique e peça decisão.
