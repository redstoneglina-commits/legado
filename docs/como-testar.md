> Para os novos fluxos da versão 0.3 (login, cenário vazio, pessoas, documentos, jurisdições e mensagens), siga primeiro [ALTERACOES_0.3.md](ALTERACOES_0.3.md). Os casos anteriores continuam como roteiro de regressão.

# Como testar — Legado 0.2

Todos os dados, documentos, canais e créditos da demonstração são fictícios. As ações ficam na sessão atual e na família selecionada.

## Acesso e dois pontos de partida

Na entrada, escolha Oliveira ou Nascimento. Em “Trocar perfil ou cenário” você pode selecionar titular, beneficiário, representante, pessoa de confiança, assessor, analista, executor ou auditor.

- **Restaurar estudo de caso:** recompõe o cenário preparado, com etapas já percorridas para evidenciar as exceções.
- **Começar pelo cadastro:** restaura a distribuição inicial editável e remove os casos da família na sessão atual. Use essa opção para demonstrar o processo completo.

A confirmação de reinício informa quais alterações da própria sessão serão descartadas. Outro navegador possui dados independentes.

## Jornada completa: família Oliveira

1. Como **titular Helena**, escolha “Começar pelo cadastro”. Confira Bruno 45%, Júlia 35% e Rafael 20%. Experimente uma soma inválida e confira a mensagem; depois salve uma alteração válida e consulte o histórico. A revogação vale antes da abertura do evento; se a testar, registre uma nova versão válida para continuar.
2. Troque para **assessor**, comunique o evento na estrutura e envie um documento textual fictício. A versão de beneficiários passa a ficar congelada para esse caso.
3. Como **analista**, confira a evidência e registre uma justificativa. Como **assessor**, registre as notificações simuladas.
4. Como **Rafael**, abra sua solicitação usando o código mostrado na comunicação da sessão. A resposta inicial é neutra. Envie o documento e o vínculo sintéticos, escolhendo um resultado de identificação simulada.
5. Como **analista**, revise a identidade. O sistema encaminha um adulto à escolha; para Júlia, exige a etapa de representação.
6. Como **Beatriz** e depois **Carlos**, registre uma confirmação em cada perfil. Repetir a mesma pessoa não produz duas confirmações.
7. Como **analista**, confira o prazo de 72 horas. No controle da demonstração, avance o relógio de teste se quiser percorrer a espera durante a apresentação. Reavalie o processo: avançar o relógio não valida documentos, não cria votos e não emite aprovação.
8. Emita um parecer fundamentado para Rafael. “Pedir documentos” continua sendo uma decisão pendente, mesmo que as verificações automáticas estejam atendidas. Um novo parecer humano deve explicar a mudança de decisão.
9. Como **Rafael**, compare portabilidade e resgate. Para sua parcela de 20.000 créditos, a regra da estrutura Oliveira aplica 2%: penalidade de 400 e valor líquido de 19.600 créditos. Registre a escolha permitida.
10. Como **executor**, execute a operação simulada autorizada. Como **auditor**, confira quem fez cada etapa, as regras aplicadas e o resultado. O auditor não altera o processo.

Os papéis disponíveis e a próxima ação são apresentados conforme o estado atual. Uma etapa pendente não é resolvida apenas pela troca de perfil.

## Exceções para apresentar

**Menor de idade:** Júlia exige identidade conferida, documentação da representante Marta e revisão humana da representação. A indicação de Marta como contato não equivale a representação validada. O destino permitido é uma subconta custodial simulada; o recebimento direto fica bloqueado.

**Contestação:** no estudo de caso Nascimento, Pedro contesta a alteração de 50/50 para 70/30. A liberação exige decisão do analista e ausência de outras contestações abertas. Se forem solicitados mais documentos, apresente um documento complementar, valide-o e registre uma nova decisão. Resolver uma de duas contestações não desbloqueia a outra, nem dispensa identidade ou prazo.

**Jurisdições diferentes:** Brumália exige análise humana; para Pedro, residente em Brumália, a portabilidade usa custódia local. Sua parcela de 24.000 créditos tem penalidade fictícia de 4% antes de 24 meses: 960 de penalidade e 23.040 líquidos. A residência em outro país não troca a regra de penalidade da estrutura.

**Descoberta do investimento:** a consulta por referência ou pedido de atendimento assistido começa sem revelar patrimônio. As mensagens são registros da simulação; nenhum e-mail, SMS ou atendimento externo é enviado.

## Testes automatizados

Use Node.js 22.12+ e PostgreSQL. Execute `npm ci`, configure o ambiente e aplique `npm run migrate:up` para o banco da aplicação.

Para a suíte de integração, crie **outro banco descartável**, como `legado_test`, e configure `TEST_DATABASE_URL`. O helper recusa nomes sem `test_`/`_test` e recusa o mesmo destino de `DATABASE_URL`. A suíte pode apagar e recriar dados somente nesse banco de teste. Sem a variável, testes de banco são ignorados; isso não comprova uma validação completa.

```sh
npm run check
npm test
```

A suíte cobre regras, registros, permissões, snapshots, documentos, confirmações concorrentes, contestação, representação, escolhas, idempotência, isolamento de sessão e jornadas HTTP. Consulte [VALIDACAO.md](VALIDACAO.md) para os resultados finais e os limites da verificação visual.
