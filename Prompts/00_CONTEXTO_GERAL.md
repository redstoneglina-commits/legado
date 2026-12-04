# CONTEXTO GERAL — Cartório Digital | Hacklab Glina D-6

> Este arquivo deve ser fornecido como contexto ao Google Antigravity antes de qualquer prompt. Não é uma ordem para implementar o sistema inteiro.

## 1. Desafio escolhido

**D-6 — Cartório digital | Dificuldade média.**

O problema é registrar beneficiários, comprovar quem é o beneficiário e aplicar a regra correta em cada jurisdição. O entregável esperado no nível médio é um cartório digital funcional com:

- registro e alteração de beneficiários, percentuais e histórico;
- comunicação do evento sucessório;
- verificação do beneficiário;
- confirmação por 2 de 3 pessoas de confiança;
- regra da jurisdição aplicada automaticamente;
- parecer gerado e justificável;
- trilha de auditoria;
- sistema convencional ou rede de teste;
- testes das transições de estado.

O texto complementar do desafio também pede duas famílias fictícias em jurisdições diferentes, casos de exceção, pessoa que não sabia que era beneficiária, escolha entre portabilidade e resgate com penalidade fictícia e explicação do que depende de processo jurídico ou humano.

## 2. Fontes fornecidas pelo usuário

Leia e respeite estes materiais, nesta ordem de precedência:

1. `Edital_Hacklab_Glina_2026.pdf` — fonte oficial do evento. Em caso de divergência com divulgação ou guia, o edital prevalece.
2. `06-guia_1.md` — roteiro complementar do desafio D-6, com sugestões de dados, regras, testes e referências.
3. Duas imagens do desafio D-6:
   - cartão de apresentação do desafio, com perfis Blockchain, Backend, Produto e UX;
   - imagem “Níveis de solução”, que descreve os níveis fácil, médio e difícil.
4. `Lina_kit_Hacklab_Glina_1.zip` — kit da mascote Lina: dez PNGs transparentes e um `LEIA-ME.txt`.

O kit Lina autoriza seu uso no projeto do Hacklab e pede que as proporções e cores sejam preservadas. Os arquivos são `lina-bracos-cruzados.png`, `lina-ola.png`, `lina-explicando.png`, `lina-comemorando.png`, `lina-pensando.png`, `lina-alerta.png`, `lina-cofrinho.png`, `lina-comparando.png`, `lina-prancheta.png` e `lina-rosto.png`. Paleta indicada: azul-petróleo, laranja queimado, marrom e bege.

## 3. Escopo adotado

### Núcleo obrigatório: nível médio
Implementar o fluxo funcional de cadastro, histórico, comunicação, verificação, confirmação 2-de-3, regras de jurisdição, parecer, auditoria e testes.

### Exceções incluídas porque o enunciado completo as pede
- beneficiário que desconhecia o investimento;
- menor de idade com guardião;
- conflito/contestação entre partes;
- jurisdição do beneficiário que impede recebimento direto;
- portabilidade da posição;
- resgate com penalidade fictícia;
- revogação/versionamento do registro.

### Itens de nível difícil que não são necessários no MVP
- cadastro autônomo de novos países pela interface;
- guardiões substitutivos e cadeia complexa de substituição;
- integração com mercado secundário do desafio D-9;
- blockchain ou contrato inteligente em rede pública;
- execução automática por inatividade.

A arquitetura pode ser preparada para extensões, mas não implemente esses itens sem um prompt específico aprovado.

## 4. Limites do protótipo

Este é um protótipo técnico e educacional com dados inteiramente sintéticos. Não é um cartório, serviço jurídico, serviço de custódia, instituição financeira ou sistema de transferência de ativos real.

- Não use dados pessoais reais.
- Não use certidões, atestados, documentos de identidade ou comprovantes reais.
- Não implemente biometria real nem capture imagens faciais.
- Não envie e-mails, SMS ou WhatsApp reais.
- Não conecte bancos, carteiras, custodiante ou ativos reais.
- Não transfira dinheiro, tokens ou direitos reais.
- Não declare que as regras fictícias representam a lei de qualquer país real.
- Não trate assinatura digital, hash ou blockchain como prova automática de validade jurídica.
- Não execute sucessão automaticamente por inatividade do titular.
- Casos controversos, documentos divergentes, menores e conflitos de jurisdição devem ter revisão humana simulada.

## 5. Três verificações diferentes — nunca misturar

1. **Integridade/autenticidade da evidência:** o arquivo ou registro recebido foi preservado e passou pela verificação simulada definida no protótipo? Um hash detecta alteração do arquivo, mas não prova que o documento é verdadeiro.
2. **Aplicabilidade da regra:** qual versão da regra fictícia se aplica à jurisdição da estrutura e à jurisdição de destino do beneficiário?
3. **Autorização da operação:** o ator tem permissão e todas as condições do estado atual foram satisfeitas?

Uma verificação não substitui as outras.

## 6. Regras de domínio fundamentais

- Os percentuais ativos de beneficiários devem totalizar exatamente 100%.
- Beneficiário duplicado não pode ser cadastrado duas vezes na mesma versão.
- Alterações geram nova versão; não apagam o histórico.
- Ao abrir o evento sucessório, o sistema congela uma cópia da versão ativa do registro.
- O caso guarda as versões exatas das regras usadas na decisão.
- São necessárias duas confirmações de pessoas diferentes entre três pessoas de confiança.
- Uma pessoa não pode confirmar duas vezes nem confirmar o próprio pedido.
- Contestação aberta bloqueia a execução.
- A execução deve ser idempotente e ocorrer no máximo uma vez por parcela de beneficiário.
- O motor de jurisdições é determinístico e não usa IA generativa para decidir.
- Se não houver regra, documento ou informação suficiente, o sistema pede documentos ou encaminha para análise humana. Nunca aprova por padrão.
- Dados pessoais e documentos não aparecem em registros públicos nem em logs de auditoria.

## 7. Demonstração e submissão

O edital exige, entre outros itens:

- repositório público;
- demo pública que abre e funciona no navegador;
- vídeo pitch de até 3 minutos ou slides públicos;
- documentação técnica com o que faz, como testar, tecnologias, testes, limitações, dados fictícios e licenças;
- declaração das ferramentas de IA usadas e para quais tarefas;
- links acessíveis sem permissão, cadastro ou login obrigatório;
- demo sem download, instalação ou configuração pelo avaliador;
- quando houver fluxo de acesso, botão de demonstração ou perfis fictícios prontos.

Teste os links em janela anônima.

O edital informa prazo de submissão em **4 de dezembro de 2026, às 23h59, horário de Brasília**, sujeito a eventual alteração oficial. Confirme a plataforma do evento.

## 8. Avaliação

O Anexo III distribui 20 pontos para cada critério:
- Impacto;
- Criatividade;
- Validação;
- Relevância;
- Apresentação.

A solução não é classificada se a média em Validação ou Relevância ficar abaixo de 12 pontos. Portanto, testes demonstráveis, aderência ao D-6 e facilidade de uso são prioritários.

## 9. Licenças e uso de IA

O edital permite componentes open source sob licença permissiva, desde que declarados, e veda licenças de reciprocidade obrigatória (copyleft). Verifique a licença de cada dependência, fonte, ícone, imagem e componente de terceiros. Não presuma que uma licença é permissiva.

Registre as ferramentas de IA utilizadas e as tarefas em que foram usadas. Não declare ausência de IA se o Antigravity ou outra ferramenta foi usada para gerar código, texto ou ativos.

O edital contém regras específicas de propriedade intelectual para equipes premiadas e não premiadas. Leia os itens 9.4, 9.5, 13 e o Anexo IV antes da submissão.

## 10. Referências técnicas indicadas no guia

O guia D-6 recomenda consultar estas referências (em inglês) e registrar a versão/data consultada quando forem usadas:
- OWASP Authorization Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- OWASP Logging Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html
- W3C Verifiable Credentials Data Model: https://www.w3.org/TR/vc-data-model/

Use-as como orientação técnica, não como fonte de regras sucessórias. Credenciais verificáveis não determinam, por si, a validade jurídica de uma sucessão.

## 11. Protocolo obrigatório do Antigravity

- Execute um único arquivo de prompt por vez, na ordem do `ORDEM_DE_EXECUCAO.md`.
- Não execute prompts de implementação antes de concluir e revisar os prompts de planejamento.
- Inspecione o repositório real antes de escolher tecnologia, nomes de arquivos, rotas ou bibliotecas.
- Reutilize a stack e os padrões existentes.
- Não invente arquivos, funções, tabelas, endpoints ou comandos.
- Não faça refatoração geral.
- Não instale dependências sem justificar e pedir autorização.
- Se houver ambiguidade que afete regra, segurança, dados ou arquitetura, pare e pergunte.
- Faça somente a responsabilidade descrita no prompt atual.
- Antes de editar, informe quais arquivos pretende criar/alterar.
- Ao terminar, liste arquivos alterados, testes realmente executados, resultado e pendências.
- Nunca diga que um teste passou sem executá-lo.
- Não avance automaticamente para o próximo prompt.

## 12. Critério geral de qualidade

Preferir uma solução pequena, funcional, auditável, explicável e demonstrável a uma arquitetura complexa incompleta. A interface pode ser visualmente refinada, mas a prioridade é que nenhuma transição ou execução ocorra fora das regras.
