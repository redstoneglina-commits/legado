# LEGADO 0.3.0 — candidato à validação integral

Objetivo: deixar a banca construir uma sucessão fictícia, não apenas explorar fixtures. Base: pacote 0.2.0, auditoria anterior e enunciado D-6 reenviado. Nenhuma publicação ou migração em produção foi executada na preparação.

## Mudanças

| Área | Entrega no código |
|---|---|
| Acesso | Portal em três modos; conta com alias, senha scrypt/salt, sessão expira em 24h, limite de falhas e logout; dados próprios em schema privado. Perfis continuam atores simulados. |
| Pessoas | Diretório, pesquisa, filtros, ficha, contatos fictícios, cadastro de pessoa de confiança/guardião, indicação de representante, seleção de três pessoas no registro. |
| Comunicação | Caixa interna neutra, mensagens predefinidas, protocolo, estado de leitura, atendimento assistido, notificação neutra com referência. Nenhum envio externo. |
| Jurisdições | Biblioteca comparativa e regra efetivamente congelada no caso; cadastro de país fictício parametrizado pelo analista; seletores e validações com catálogo ativo. |
| Evidências | Seis modelos textuais, upload local .txt/edição, armazenamento do conteúdo e SHA-256, consulta por vínculo e download. Registros legados sem texto não são reescritos. |
| Domínio | Validação de entradas malformadas, preservação das testemunhas já escolhidas e da distribuição congelada, correção do vínculo de guardião substituído nos caminhos revisados. |
| Infra | Conexão direta, descarte de conexão com falha de limpeza, contexto esperado de ator/cenário contra abas desatualizadas, limites de sessões, relógio separado por família. |
| Auditoria | Identificação legível de atores e códigos, eventos de criação de pessoas, regras e mensagens; detalhes técnicos mantidos. |

## Roteiro de aceitação — espaço próprio

1. Abra a aplicação. Selecione **Criar cenário**, informe um nome fictício e um alias exclusivo, senha inédita de laboratório, escolha Lúmina e confirme o compromisso de usar dados sintéticos. O espaço deve estar sem estruturas/beneficiários/casos, com três contatos iniciais substituíveis. Use senha diferente de qualquer conta real.
2. No menu **Pessoas e contatos**, cadastre três pessoas de confiança, com canais `CANAL-LAB-01` etc. Cadastre um representante se houver menor. O perfil do titular vem do cadastro inicial. A ficha deve mostrar identificação fictícia e contato; o diretório restringe a exposição dos demais participantes conforme perfil.
3. No registro sucessório, crie uma estrutura com jurisdição, créditos e meses. Cadastre um ou mais beneficiários; use um identificador `DOC-LAB-XXX`, canal fictício, idade e residência. Distribua 100% e escolha as três pessoas distintas. Salve. Teste total diferente de 100%, duplicidade e revogação antes de abrir o evento.
4. Em Pessoas e contatos, selecione a designação de guardião quando aplicável. Use a troca de perspectiva para acessar um novo participante; o botão de atualizar perfis recupera os novos cadastros. Envie uma mensagem neutra e abra a caixa do destinatário. Respostas e atendimento assistido devem gerar protocolo, sem revelar saldo.
5. Em **Jurisdições e regras**, leia a tabela A/B. Como analista, cadastre opcionalmente uma terceira jurisdição com parâmetros novos; teste sua disponibilidade no formulário de estrutura e residência. Volte ao titular. Uma regra publicada não é sobrescrita.
6. Como assessor, abra um caso para a estrutura ativa. Em evidências, use um modelo ou anexe um `.txt`; preencha com fatos fictícios. Como analista, abra o documento e revise a evidência. Confira seu SHA-256. Solicite complementos ou valide. Comunique os beneficiários.
7. Como beneficiário, abra a central de comunicação, a referência do evento e o próprio atendimento. Quando não souber a referência, use atendimento assistido; o assessor deve recebê-lo em sua caixa. Envie o documento fictício de identidade/vínculo; revise como analista. Menor exige revisão da representação.
8. Como duas pessoas distintas de confiança, confirme o evento. A mesma pessoa não satisfaz o quórum duas vezes. Confira as pendências e o prazo na regra congelada; como analista, use o relógio de teste, sem pular guardas. No caso B, a revisão humana é obrigatória. Teste uma contestação com anexo e a decisão fundamentada.
9. Como beneficiário autorizado, escolha portabilidade ou resgate; o executor só pode finalizar a opção elegível. Confira a penalidade e o comprovante simulado, depois a trilha. Repetir a execução não deve gerar uma nova saída.
10. Saia do espaço e faça login novamente; confirme persistência. Abra um segundo espaço/navegador; confira que seus registros não aparecem lá. Repita os cenários prontos A e B e as jornadas antigas de `como-testar.md`.

## Limites deliberados e pendências

- Não há KYC real, autenticação individual dos participantes, biometria real, assinatura legal, envio externo ou movimentação patrimonial. A credencial protege o espaço; a pessoa que controla esse espaço pode interpretar todos os papéis nele.
- Arquivos são textos de laboratório, não PDF/certidão/biometria. Integridade de conteúdo não comprova identidade, autenticidade jurídica ou autorização de operação.
- O nível difícil pede integração ao mercado secundário do desafio 9. O contrato/enunciado desse desafio não foi fornecido; portabilidade e resgate permanecem simulados no domínio D-6, sem inventar essa integração.
- Mudança após congelamento e substituições que afetem decisão já emitida requerem política humana explícita; não se reescreve histórico nem se reverte silenciosamente uma execução. Não declarar encerradas todas as exceções até executar os testes PostgreSQL.
- Há limite de capacidade e limpeza manual de demos; proteção de borda contra abuso, recuperação de senha, retenção de contas e revisão de segurança de produção continuam fora da garantia deste laboratório.
- Antes de promover para a URL pública, executar migrations em uma branch de teste, `npm ci`, `npm run check`, `npm test` com banco descartável e o roteiro de navegador acima. Esta preparação não teve acesso a dependências/PostgreSQL/browser. Não é certificação de produto de mercado.
