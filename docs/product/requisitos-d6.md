# Especificação Funcional — Cartório Digital (Desafio D-6 | Hacklab Glina)

> **Status:** Rascunho para revisão e aprovação humana (Fase 1 — sem implementação de código).  
> **Fontes consultadas:** [00_CONTEXTO_GERAL.md](../../Prompts/00_CONTEXTO_GERAL.md) e relatório de auditoria do repositório ([01_AUDITORIA_REPOSITORIO.md](../../Prompts/01_AUDITORIA_REPOSITORIO.md)). Os arquivos externos citados no contexto (`Edital_Hacklab_Glina_2026.pdf`, `06-guia_1.md`, imagens do D-6 e `Lina_kit_Hacklab_Glina_1.zip`) não estão presentes no workspace atual; qualquer eventual divergência descoberta após inclusão desses arquivos deverá seguir a ordem de precedência definida no contexto, com prevalência do edital.

---

## Convenção de Origem dos Requisitos

Para manter rastreabilidade entre o enunciado do desafio e as definições de desenho da solução, todos os requisitos usam a seguinte marcação:

- **[Explícito D-6]**: requisito diretamente solicitado no texto do desafio D-6, no nível médio, no guia complementar ou nas regras obrigatórias descritas em `00_CONTEXTO_GERAL.md`.
- **[Proposta de Produto]**: decisão operacional ou de experiência de usuário proposta pela equipe para viabilizar o fluxo, a demonstrabilidade ou a testabilidade sem violar os limites do protótipo.

---

## 1. Objetivo e Limites do Protótipo

### 1.1 Objetivo
Construir um protótipo técnico e educacional de **Cartório Digital** (nível médio do desafio D-6) capaz de demonstrar ponta a ponta, com dados inteiramente sintéticos:
- o cadastro, versionamento e revogação de instruções e beneficiários;
- a comunicação de evento sucessório com congelamento da versão ativa do registro;
- o atendimento assistido para beneficiário que desconhecia a existência do investimento;
- a validação separada das três dimensões de confiança (integridade/autenticidade da evidência, aplicabilidade da regra fictícia e autorização da operação);
- a confirmação por 2 de 3 pessoas de confiança distintas;
- a aplicação determinística de regras fictícias por jurisdição da estrutura e jurisdição do beneficiário;
- a emissão de parecer justificável (`APPROVE`, `REJECT` ou `REQUEST_DOCUMENTS`), trilha de auditoria e tratamento de exceções (contestação, menor com guardião, impedimento de recebimento direto);
- a escolha simulada entre portabilidade e resgate com penalidade fictícia, acompanhada da explicação do que, no mundo real, dependeria de processo jurídico ou revisão humana.

### 1.2 Limites Fundamentais (`[Explícito D-6]`)
- Todos os personagens, famílias, documentos, códigos e valores financeiros são **100% sintéticos**.
- O protótipo **não** é um cartório real, escritório jurídico, custodiante, instituição financeira ou sistema de transferência de ativos reais.
- Regras de jurisdição são **fictícias** e **nunca** devem ser apresentadas como legislação vigente de qualquer país real.
- Hashes, registros ou assinaturas simuladas detectam alteração de evidência no protótipo, mas **não** conferem validade jurídica automática.
- **Nunca** executar sucessão automaticamente por inatividade do titular.
- Quando faltar regra, documento ou informação suficiente, o sistema **não aprova por padrão**: solicita documentos ou encaminha para revisão humana simulada.

---

## 2. Atores do Sistema

Todos os atores abaixo operam em ambiente de demonstração com perfis fictícios selecionáveis, sem necessidade de cadastro ou login real para o avaliador:

| Código | Ator | Origem | Responsabilidades Principais | Limites de Atuação |
| :--- | :--- | :--- | :--- | :--- |
| **AT-01** | **Titular** | `[Explícito D-6]` | Cadastrar, alterar e revogar beneficiários, percentuais, pessoas de confiança e instruções enquanto o vínculo estiver ativo. | Não pode aprovar seu próprio evento sucessório, nem emitir parecer de compliance ou executar saída após o evento. |
| **AT-02** | **Beneficiário** | `[Explícito D-6]` | Consultar estado resumido após verificação, iniciar reivindicação, enviar documento sintético / prova simulada de identidade (incluindo fluxo de código de referência quando desconhecia o investimento) e escolher portabilidade ou resgate (se elegível e maior de idade sem bloqueio). | Não acessa detalhes privados antes de ser verificado; não pode confirmar por si mesmo na etapa 2-de-3; se menor de idade ou impedido por jurisdição, não executa saída direta sem representação/ajuste. |
| **AT-03** | **Pessoa de Confiança** | `[Explícito D-6]` | Confirmar ou recusar a ocorrência do evento sucessório e a pertinência do pedido dentro do quórum 2-de-3. | Máximo de 1 voto por pessoa por caso; não pode confirmar o próprio pedido nem votar duas vezes no mesmo caso. |
| **AT-04** | **Assessor / Operador** | `[Explícito D-6]` / `[Proposta de Produto]` | Auxiliar titular ou beneficiário (especialmente quem não sabia do investimento), registrar comunicação do evento sucessório e abrir canal de atendimento assistido. | Não substitui o parecer do analista nem as confirmações 2-de-3; não aprova nem executa pagamento/portabilidade sozinho. |
| **AT-05** | **Analista (Compliance / Revisão Humana)** | `[Explícito D-6]` | Revisar evidências, divergências documentais, casos de menor/guardião, conflitos de jurisdição, contestações e emitir/revisar o parecer (`APPROVE`, `REJECT`, `REQUEST_DOCUMENTS`). | Só atua dentro das transições permitidas; decisões exigem justificativa registrada; não pode aprovar caso com contestação aberta. |
| **AT-06** | **Guardião** | `[Explícito D-6]` | Representar beneficiário menor de idade (com vínculo documental sintético de guarda/tutela), enviar documentação de representação e acompanhar a parcela vinculada. | Não recebe recursos como titular pessoal livre; atuação restrita à representação do menor conforme regra fictícia aplicável e validação humana. |
| **AT-07** | **Executor** | `[Proposta de Produto]` / `[Explícito D-6]` | Executar de forma idempotente a saída simulada aprovada (portabilidade ou resgate com penalidade fictícia) após todas as pré-condições satisfeitas. | Bloqueado se não houver parecer `APPROVE`, se houver contestação aberta, falta de quórum 2-de-3, menor sem guardião validado ou parcela já executada. |
| **AT-08** | **Auditor** | `[Explícito D-6]` | Inspecionar a trilha completa de auditoria, versões de instruções, snapshots congelados, versões de regras aplicadas e justificativas dos pareceres. | Perfil estritamente **somente leitura**; não cria, altera, confirma, aprova nem executa registros. |

---

## 3. Cadastro de Beneficiários (`RF-01`)

- **[Explícito D-6]** Permitir ao **Titular (AT-01)** (ou **Assessor AT-04** em nome assistido, com registro de autoria) cadastrar lista de beneficiários vinculada a uma estrutura patrimonial fictícia e sua respectiva **jurisdição da estrutura**.
- **[Explícito D-6]** Cada beneficiário cadastrado deve conter apenas dados sintéticos:
  - identificador sintético único do beneficiário no sistema;
  - nome fictício e relação/papel descritivo;
  - **jurisdição de destino do beneficiário** (país/jurisdição fictícia);
  - **percentual de participação** (número positivo > 0 e ≤ 100);
  - indicação de maioridade ou condição de menor de idade (e eventual indicação prévia de guardião sintético);
  - canal de contato sintético e instrução de destinação/observação.
- **[Explícito D-6]** **Validação de soma = 100%:** uma versão ativa do cadastro só é válida se a soma dos percentuais de todos os beneficiários ativos nessa versão for **exatamente 100%**.
- **[Explícito D-6]** **Proibição de duplicidade:** o mesmo beneficiário (por identificador sintético ou documento sintético equivalente) não pode aparecer duas vezes na mesma versão do cadastro.
- **[Explícito D-6]** **Pessoas de confiança:** o cadastro da estrutura também registra exatamente 3 pessoas de confiança distintas (identificadas sinteticamente) aptas ao fluxo 2-de-3, não podendo haver duplicidade entre elas.
- **[Proposta de Produto]** Permitir rascunho de edição antes da publicação da versão, bloqueando a ativação da versão sempre que a soma for diferente de 100%, houver beneficiário duplicado, percentual ≤ 0 ou ausência das 3 pessoas de confiança distintas.

---

## 4. Histórico, Versionamento e Revogação (`RF-02`)

- **[Explícito D-6]** Qualquer alteração nos beneficiários, percentuais, jurisdição de destino, pessoas de confiança ou instruções **gera uma nova versão numerada** e **preserva integralmente todas as versões anteriores** em modo imutável.
- **[Explícito D-6]** O titular pode **revogar** uma instrução ou substituir integralmente uma versão ativa por nova versão (ou marcar a versão como revogada com motivo registrado), mantendo visível a linha do tempo de versões (quem alterou, quando, motivo e resumo da diferença).
- **[Explícito D-6]** **Congelamento (Snapshot) na abertura do caso:** no instante em que um evento sucessório é aberto, o sistema gera e congela um **snapshot imutável** da versão ativa do registro naquele momento. Alterações posteriores no cadastro (se bloqueadas ou em rascunho) não alteram o snapshot do caso aberto.
- **[Proposta de Produto]** Após a abertura de um evento sucessório ativo para a estrutura, novas alterações cadastrais ficam bloqueadas até eventual cancelamento/rejeição definitiva do caso, evitando divergência entre registro vivo e caso em curso.

---

## 5. Comunicação do Evento Sucessório (`RF-03`)

- **[Explícito D-6]** O fluxo sucessório **nunca** é iniciado por timer ou inatividade do titular; depende sempre de comunicação explícita.
- **[Explícito D-6]** A comunicação pode ser iniciada por **Pessoa de Confiança (AT-03)**, **Beneficiário (AT-02)**, **Guardião (AT-06)** ou **Assessor/Operador (AT-04)** mediante registro do comunicado e envio de **evidência sintética do evento** (ex.: arquivo ou registro sintético de óbito/evento simulado com metadados e resumo criptográfico/hash simulado para controle de integridade).
- **[Explícito D-6]** Ao registrar a comunicação válida inicialmente, a estrutura inicia o caso sucessório, congela o snapshot da versão ativa do cadastro (RF-02), fixa o estado inicial do caso e registra a ação na auditoria.
- **[Proposta de Produto]** O comunicante recebe um identificador público sintético do caso para acompanhamento, sem expor dados sensíveis de outros beneficiários ou valores financeiros a quem ainda não foi verificado.

---

## 6. Jornada do Beneficiário que Não Sabia do Investimento (`RF-04`)

- **[Explícito D-6]** O sistema deve contemplar explicitamente o cenário de um beneficiário que **desconhecia ser beneficiário** da estrutura:
  - **Contato e código de referência:** quando o caso é aberto, é gerado um **código de referência sintético** e um canal de contato simulado (notificação simulada registrada no histórico de comunicações do sistema, sem envio real de e-mail, SMS ou WhatsApp).
  - **Atendimento assistido:** o beneficiário pode acessar um fluxo guiado (ou ser atendido pelo **Assessor/Operador AT-04**) informando o código de referência para confirmar que foi contatado e iniciar sua verificação.
  - **Proteção de informações antes da verificação:** enquanto o beneficiário não concluir a verificação de identidade simulada, o sistema **não exibe** valores patrimoniais, lista de outros beneficiários, percentuais detalhados, documentos de terceiros nem instruções privadas; exibe apenas que existe uma possível indicação vinculada ao código de referência e os próximos passos para verificação.
- **[Proposta de Produto]** Exibir uma explicação clara e acessível (com apoio visual da mascote Lina quando aplicável) sobre por que as informações completas estão protegidas até a verificação, e quais documentos sintéticos são aceitos.

---

## 7. Verificação: Evidência do Evento, Identidade e Revisão Humana (`RF-05`)

- **[Explícito D-6]** Manter estritamente separadas as **três verificações distintas**:
  1. **Integridade/autenticidade da evidência:** verificar se a evidência sintética enviada (do evento e do beneficiário) está íntegra (hash/checagem de integridade simulada) e corresponde ao formato esperado no protótipo — deixando explícito que integridade de arquivo não prova veracidade jurídica real.
  2. **Aplicabilidade da regra:** avaliada pelo motor de jurisdições (RF-08).
  3. **Autorização da operação:** checada no servidor antes de qualquer transição (RNF-01).
- **[Explícito D-6]** Cada beneficiário (ou seu guardião, no caso de menor) deve submeter **reivindicação** com **documento sintético** e **prova de identidade simulada** (sem biometria real nem captura de imagem facial real).
- **[Explícito D-6]** **Revisão humana simulada:** caso haja divergência nos dados sintéticos, evidência incompleta, documento ausente, dúvida sobre o evento ou caso classificado como controverso, o sistema encaminha explicitamente para **revisão humana simulada** pelo **Analista (AT-05)** e impede avanço automático para aprovação/execução.
- **[Proposta de Produto]** Registrar separadamente o status de verificação da **evidência do evento** (nível do caso) e o status de verificação de **identidade de cada beneficiário** (nível da parcela), permitindo que um beneficiário já verificado avance até onde a regra permitir enquanto outro ainda tem pendência documental (sem liberar execução inconsistente).

---

## 8. Confirmações 2 de 3 Pessoas de Confiança (`RF-06`)

- **[Explícito D-6]** O caso exige **pelo menos 2 confirmações válidas de pessoas diferentes** dentre as **3 pessoas de confiança** registradas no snapshot congelado do caso.
- **[Explícito D-6]** **Regras invioláveis da votação 2-de-3:**
  - uma pessoa de confiança **não pode confirmar duas vezes** no mesmo caso;
  - uma pessoa de confiança **não pode confirmar o próprio pedido** (ex.: se ela própria abriu o comunicado ou se acumula papel de beneficiário reivindicante no pedido em análise, não pode autoconfirmar);
  - a verificação de unicidade e impedimento de autoconfirmação deve ocorrer no servidor.
- **[Explícito D-6]** Cada confirmação ou recusa registra ator, data/hora simulada, decisão (`CONFIRM` / `REJECT`) e observação opcional na trilha de auditoria.
- **[Proposta de Produto]** Se 2 pessoas de confiança registrarem recusa (`REJECT`), impossibilitando atingir o quórum de 2 confirmações entre 3, o caso entra automaticamente em estado de revisão/bloqueio para análise humana (ou rejeição formal pelo analista), sem jamais aprovar.

---

## 9. Contestação (`RF-07`)

- **[Explícito D-6]** Deve existir uma janela/prazo explícito de contestação (definido como parâmetro fictício do regulamento na próxima etapa) durante a qual partes interessadas elegíveis (beneficiário, pessoa de confiança, guardião ou assessor mediante protocolo sintético) possam registrar uma **contestação formal** com motivo e evidência sintética.
- **[Explícito D-6]** **Efeito imediato de bloqueio:** qualquer contestação aberta **bloqueia imediatamente** o avanço para aprovação final ou execução de saída (portabilidade e resgate) em todo o caso (ou na parcela/caso conforme impacto definido na máquina de estados).
- **[Explícito D-6]** **Resolução humana:** uma contestação só pode ser encerrada após **resolução humana simulada** registrada pelo **Analista (AT-05)** com parecer fundamentado, mantendo todo o histórico da contestação preservado na auditoria.
- **[Proposta de Produto]** Diferenciar claramente na interface e nos dados quando uma contestação suspende o caso inteiro (ex.: questionamento da validade do evento ou da versão do registro) vs. parcela específica, adotando como padrão seguro o bloqueio de execução até resolução explícita.

---

## 10. Motor Determinístico de Jurisdições (`RF-08`)

- **[Explícito D-6]** O motor de regras de jurisdição deve ser **100% determinístico** (proibido o uso de IA generativa para tomar decisões ou calcular elegibilidade/penalidades).
- **[Explícito D-6]** A avaliação combina, no mínimo:
  - a **jurisdição da estrutura** (onde o registro patrimonial fictício está constituído);
  - a **jurisdição de destino do beneficiário**;
  - o perfil do beneficiário (maioridade, existência de guardião validado, status documental);
  - a opção pretendida (portabilidade ou resgate).
- **[Explícito D-6]** **Versionamento de regras:** o caso e cada parecer armazenam a **identificação e versão exata da regra fictícia** utilizada na decisão. Alterações futuras em regras não reescrevem decisões passadas já tomadas em casos anteriores.
- **[Explícito D-6]** **Comportamento conservador (Fail-Closed):** se não houver regra cadastrada para o par de jurisdições, ou se faltarem documentos/informações exigidas pela regra, o motor **nunca aprova por padrão** — retorna exigência de documentos (`REQUEST_DOCUMENTS`) ou encaminha para revisão humana.
- **[Explícito D-6]** **Restrição de recebimento direto:** quando a jurisdição do beneficiário impedir recebimento direto (ex.: exigência de veículo local, conversão/portabilidade obrigatória ou bloqueio de resgate direto), o motor deve bloquear a opção vedada e explicar objetivamente o motivo e o caminho permitido (ou necessidade de análise humana/jurídica simulada).

---

## 11. Parecer de Compliance (`RF-09`)

- **[Explícito D-6]** Para cada caso/parcela avaliada, o sistema (combinando resultado determinístico do motor + validação do **Analista AT-05**) gera um **parecer formal e explicável** com um dos três resultados:
  - `APPROVE`: todas as pré-condições de evidência, identidade, 2-de-3, ausência de contestação aberta e regra de jurisdição foram cumpridas.
  - `REJECT`: impedimento definitivo pela regra fictícia, fraude sintética constatada na revisão humana, recusa definitiva do quórum ou resolução desfavorável de contestação.
  - `REQUEST_DOCUMENTS`: documentação insuficiente, evidência divergente, pendência de guardião ou regra inconclusiva sem elementos mínimos.
- **[Explícito D-6]** Todo parecer deve conter obrigatoriamente:
  - resultado (`APPROVE` | `REJECT` | `REQUEST_DOCUMENTS`);
  - **justificativa textual estruturada** vinculada aos fatos do caso;
  - **lista explícita de pendências** (quando não for `APPROVE`);
  - referência à **versão exata das regras** aplicadas e ao **snapshot** do cadastro avaliado;
  - **nota de transparência**: explicação do que, em um cenário real fora do protótipo, dependeria de processo jurídico, cartório oficial ou decisão humana formal (ex.: inventário judicial, validação consular de certidão, homologação de tutela de menor).

---

## 12. Menor de Idade e Guardião (`RF-10`)

- **[Explícito D-6]** Quando um beneficiário é identificado como **menor de idade** (de acordo com a idade fictícia/parâmetro definido no regulamento):
  - o **recebimento direto** pelo próprio menor é **bloqueado**;
  - a reivindicação e movimentação exigem a vinculação e validação de um **Guardião (AT-06)** com documento sintético de representação/guarda e **revisão humana simulada** pelo Analista (AT-05);
  - a escolha de saída (portabilidade para veículo protegido/custodiado fictício ou bloqueio de resgate livre, conforme a regra fictícia da jurisdição) deve respeitar a proteção ao menor;
  - na ausência de guardião válido, o parecer nunca pode ser `APPROVE` para liberação direta — deve resultar em `REQUEST_DOCUMENTS` ou retenção até regularização.
- **[Proposta de Produto]** Destacar visualmente a parcela do menor como *"Protegida — Requer Guardião Validado e Revisão Humana"* para evidenciar o bloqueio durante a demonstração.

---

## 13. Escolhas e Saídas Simuladas: Portabilidade ou Resgate (`RF-11`)

- **[Explícito D-6]** Após parecer `APPROVE` (e satisfeitas todas as regras de elegibilidade da jurisdição e maioridade/guarda), o beneficiário elegível (ou guardião autorizado conforme regra) escolhe entre:
  - **Portabilidade da posição**: transferência simulada da parcela para outra estrutura/conta sintética elegível na jurisdição de destino, preservando a posição sem penalidade de resgate antecipado (ou conforme regra fictícia).
  - **Resgate com penalidade fictícia**: liquidação simulada da parcela com cálculo determinístico transparente exibindo **valor bruto simulado**, **alíquota/valor da penalidade fictícia**, **motivo da regra (e sua versão)** e **valor líquido simulado**.
- **[Explícito D-6]** **Restrição por jurisdição:** se a jurisdição do beneficiário ou da estrutura vedar uma das modalidades (ex.: impedir resgate direto ou impedir recebimento direto sem portabilidade), a opção bloqueada deve ficar indisponível com explicação clara.
- **[Explícito D-6]** **Idempotência e execução única:** a execução da saída ocorre **no máximo uma vez por parcela de beneficiário**. Tentativas repetidas (duplo clique, reenvio de requisição ou chamada concorrente) não podem duplicar execução, saldo ou registro de saída.
- **[Proposta de Produto]** Exibir comparativo lado a lado (Portabilidade vs. Resgate com Penalidade Fictícia) antes da confirmação final da escolha, reforçando o aviso de que toda movimentação é puramente simulada.

---

## 14. Auditoria (`RF-12`)

- **[Explícito D-6]** Toda ação relevante de negócio, mudança de estado, verificação, voto 2-de-3, contestação, emissão de parecer e execução gera um registro em **trilha de auditoria append-only** (somente inclusão, sem edição ou exclusão pela aplicação).
- **[Explícito D-6]** Campos mínimos obrigatórios por evento de auditoria:
  - **ator** (identificador sintético);
  - **papel** do ator no momento da ação (`AT-01` a `AT-08`);
  - **ação** executada (ex.: criação de versão, snapshot, confirmação, bloqueio por contestação, emissão de parecer, execução de saída);
  - **instante** (data e hora UTC);
  - **estado anterior** e **estado novo** (quando aplicável a entidade/caso/parcela);
  - **versão da regra** aplicada (quando a ação envolver avaliação normativa);
  - **identificador de correlação** (para rastrear uma operação ponta a ponta).
- **[Explícito D-6]** **Privacidade na auditoria:** dados pessoais (mesmo sintéticos identificadores completos, documentos anexados ou conteúdos sigilosos) **não** aparecem em registros públicos nem em texto aberto nos logs de auditoria — utilizar referências opacas/IDs sintéticos.
- **[Proposta de Produto]** Disponibilizar painel de leitura e filtro para o **Auditor (AT-08)** (e avaliador no modo demo) por caso, ator, ação e identificador de correlação, com opção de exportação estruturada em formato aberto para inspeção.

---

## 15. Requisitos Não Funcionais

- **`RNF-01` Permissões e Validação no Servidor (`[Explícito D-6]`):** todas as regras de autorização por papel, transições de estado, validações de soma = 100%, unicidade de voto 2-de-3, bloqueio por contestação e restrição de menor devem ser **impostas no servidor** (camada de negócio/backend), nunca confiando apenas em ocultação de botões na interface.
- **`RNF-02` Idempotência (`[Explícito D-6]`):** operações críticas (abertura de caso, confirmação 2-de-3, emissão de parecer, execução de portabilidade/resgate) devem ser idempotentes por chave/estado, garantindo execução única por parcela.
- **`RNF-03` Concorrência (`[Explícito D-6]`):** atualizações simultâneas sobre o mesmo caso ou parcela (ex.: contestação concorrendo com tentativa de execução, ou dois votos simultâneos) devem ser serializadas/protegidas por controle de versão otimista ou trava transacional, impedindo estado inválido.
- **`RNF-04` Privacidade e Dados Sintéticos (`[Explícito D-6]`):** proibição de armazenar ou exibir dados pessoais reais; proteção de informações para beneficiário não verificado (RF-04); ausência de dados pessoais e documentos em logs/registros públicos (RF-12).
- **`RNF-05` Acessibilidade e Demonstração Pública Sem Login (`[Explícito D-6]`):** a demo pública deve abrir no navegador sem instalação, sem cadastro e sem login obrigatório, oferecendo seletor rápido de perfis fictícios (modo demonstração) e famílias pré-carregadas; a interface deve seguir boas práticas de contraste, foco de teclado, textos legíveis e rotulagem clara.
- **`RNF-06` Mensagens Claras, Explicabilidade e Separação de Verificações (`[Explícito D-6]`):** toda negativa, pendência ou bloqueio deve informar claramente o motivo, a regra/versão envolvida e o próximo passo esperado, distinguindo visualmente integridade de evidência, aplicabilidade de regra e autorização.

---

## 16. Explicitamente Fora do Escopo (MVP Nível Médio)

Conforme definido em `00_CONTEXTO_GERAL.md`, **não** fazem parte desta entrega:
- legislação sucessória, tributária ou de família real de qualquer país;
- certidões de óbito, documentos de identidade, procurações ou comprovantes reais;
- biometria real, prova de vida ou captura de imagem facial;
- envio real de e-mails, SMS, WhatsApp ou notificações externas;
- movimentação real de dinheiro, tokens, custódia financeira ou conexão com bancos/corretoras;
- execução automática por inatividade do titular (dead-man switch);
- cadastro autônomo de novos países/regras pela interface do usuário (nível difícil);
- guardiões substitutivos e cadeia complexa de substituição (nível difícil);
- integração com mercado secundário do desafio D-9 (nível difícil);
- implantação obrigatória de blockchain ou contrato inteligente em rede pública.

---

## 17. Critérios de Aceite Objetivos e Verificáveis

Cada requisito funcional e não funcional é considerado aceito somente quando **todos** os critérios vinculados abaixo forem verificados por teste automatizado e/ou evidência demonstrável na interface:

- **CA-01 (Cadastro válido = 100%):** tentar salvar versão de beneficiários com soma de percentuais igual a 99% ou 101% é rejeitado no servidor com mensagem clara; soma exatamente 100% é aceita.
- **CA-02 (Sem duplicidade):** tentar cadastrar o mesmo beneficiário duas vezes na mesma versão (ou menos/mais que 3 pessoas de confiança distintas, ou pessoa repetida entre as 3) é rejeitado no servidor.
- **CA-03 (Versionamento imutável e revogação):** editar ou revogar um cadastro cria versão `v+1` preservando integralmente `v` acessível para consulta; nenhuma versão anterior é sobrescrita ou apagada.
- **CA-04 (Snapshot congelado na abertura do caso):** abrir evento sucessório congela uma cópia da versão ativa naquele instante; mesmo que haja referência a versões históricas no sistema, o caso avaliado permanece fiel ao snapshot congelado.
- **CA-05 (Abertura manual do evento com evidência):** o caso só é aberto mediante comunicação explícita acompanhada de evidência sintética; não há abertura automática por inatividade.
- **CA-06 (Jornada do beneficiário que desconhecia o investimento):** antes de concluir a verificação com o código de referência e prova simulada, o beneficiário não consegue visualizar valores, percentuais nem outros beneficiários (inclusive em respostas de consulta ao servidor); após verificado, passa a visualizar apenas sua parcela e opções pertinentes.
- **CA-07 (Separação das 3 verificações e revisão humana):** enviar evidência adulterada (hash divergente) falha na verificação de integridade; enviar documento divergente ou incompleto encaminha para revisão humana (`REQUEST_DOCUMENTS` / pendente de analista) e bloqueia aprovação automática.
- **CA-08 (Quórum 2-de-3 válido):** exatamente 2 confirmações de pessoas de confiança distintas entre as 3 registradas satisfazem o requisito de quórum.
- **CA-09 (Bloqueio de voto duplicado e autoconfirmação):** tentar enviar uma segunda confirmação pela mesma pessoa de confiança ou confirmar pedido em que a pessoa seja a própria solicitante/reivindicante falha no servidor e não altera a contagem.
- **CA-10 (Bloqueio imediato por contestação):** registrar uma contestação aberta em um caso com parecer ou em andamento bloqueia imediatamente qualquer tentativa de aprovação final ou execução (portabilidade/resgate) até que um Analista registre resolução humana encerrando a contestação.
- **CA-11 (Motor determinístico e versionado):** executar o motor duas vezes com os mesmos dados de entrada e mesma versão de regra produz exatamente o mesmo resultado, citando a versão exata da regra; alterar regra para nova versão não altera parecer já emitido em caso anterior.
- **CA-12 (Comportamento conservador — Fail-Closed):** ao simular par de jurisdições sem regra aplicável ou com documento exigido ausente, o sistema retorna `REQUEST_DOCUMENTS` (ou revisão humana), nunca `APPROVE`.
- **CA-13 (Jurisdição impeditiva):** quando a jurisdição do beneficiário impede recebimento direto, o sistema bloqueia a opção proibida no servidor e na UI, indicando justificativa no parecer.
- **CA-14 (Parecer completo e explicável):** todo parecer emitido possui status (`APPROVE` | `REJECT` | `REQUEST_DOCUMENTS`), justificativa, lista de pendências (quando aplicável), versão da regra e nota explicativa sobre o que dependeria de processo jurídico/humano real.
- **CA-15 (Menor de idade e guardião):** beneficiário menor tem recebimento/resgate direto bloqueado; sem guardião validado por revisão humana, não obtém `APPROVE`; com guardião validado, atua via representação do guardião dentro dos limites da regra fictícia.
- **CA-16 (Portabilidade vs. Resgate com penalidade fictícia):** beneficiário elegível e aprovado escolhe entre portabilidade e resgate; no resgate, o cálculo determinístico exibe bruto, penalidade fictícia, versão da regra e líquido; se a regra proibir uma das saídas, ela permanece bloqueada no servidor.
- **CA-17 (Idempotência na execução):** disparar execução duas vezes para a mesma parcela já executada não gera segunda transferência/resgate nem erro silencioso de duplicação; mantém o resultado original único.
- **CA-18 (Trilha de auditoria completa e sem vazamento de PII):** todas as transições relevantes gravam `ator`, `papel`, `acao`, `instante`, `estado_anterior`, `estado_novo`, `versao_regra` e `correlacao_id`, sem conter documentos ou dados pessoais expostos em texto aberto/público, e o Auditor (AT-08) consegue consultar tudo em modo somente leitura.
- **CA-19 (Permissões e concorrência no servidor):** tentativa de ator sem permissão (ex.: Auditor tentando aprovar, Beneficiário tentando emitir parecer, Titular tentando executar saída) é rejeitada no servidor; duas operações concorrentes conflitantes não deixam o caso em estado inválido.
- **CA-20 (Demo acessível sem login):** um avaliador acessando a aplicação consegue alternar entre perfis fictícios e percorrer os casos demonstrativos sem criar conta, sem login obrigatório e sem configuração manual.

---

## 18. Matriz de Rastreabilidade

| Requisito do D-6 | Req. Funcional / RNF | Critérios de Aceite | Módulo Conceitual | Tipo de Teste | Evidência na Demo |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Cadastro, percentuais = 100% e sem duplicidade | `RF-01`, `RNF-01` | `CA-01`, `CA-02`, `CA-19` | Gestão de Cadastro e Beneficiários | Unitário + Integração | Formulário de edição validando 100% e bloqueando duplicado |
| Histórico, revogação e snapshot no evento | `RF-02`, `RNF-03` | `CA-03`, `CA-04` | Versionamento e Snapshot | Unitário + Integração | Linha do tempo de versões + bloco "Snapshot Congelado" no caso |
| Comunicação do evento (sem autoexecução por inatividade) | `RF-03`, `RNF-01` | `CA-05`, `CA-19` | Fluxo de Evento Sucessório | Integração | Abertura do caso com evidência sintética e ausência de disparo automático |
| Beneficiário que não sabia do investimento | `RF-04`, `RNF-04`, `RNF-06` | `CA-06` | Atendimento Assistido e Privacidade | Integração + Segurança | Tela restrita por código de referência antes da verificação e liberada depois |
| Validação de evidência, identidade simulada e revisão humana | `RF-05`, `RNF-06` | `CA-07` | Verificação e Triagem Humana | Unitário + Integração | Status separados das 3 verificações e fila de revisão do Analista |
| Confirmação 2 de 3 pessoas de confiança distintas | `RF-06`, `RNF-01`, `RNF-02` | `CA-08`, `CA-09`, `CA-19` | Quórum 2-de-3 | Unitário + Integração | Painel de votos 2/3 bloqueando voto duplo e autoconfirmação |
| Contestação, bloqueio e resolução humana | `RF-07`, `RNF-03` | `CA-10`, `CA-19` | Contestações e Bloqueios | Integração + Estado | Tarja de caso bloqueado por contestação e desbloqueio após parecer do Analista |
| Motor determinístico de jurisdições e versionamento | `RF-08`, `RNF-06` | `CA-11`, `CA-12`, `CA-13` | Motor de Jurisdições | Unitário (tabela de decisão) | Simulação das 2 famílias em jurisdições distintas exibindo versão da regra |
| Parecer justificável (`APPROVE`/`REJECT`/`REQUEST_DOCUMENTS`) | `RF-09`, `RNF-06` | `CA-14` | Parecer de Compliance | Unitário + Integração | Documento de parecer com resultado, pendências, regra e nota jurídica/humana |
| Menor de idade com guardião | `RF-10`, `RNF-01` | `CA-15`, `CA-19` | Proteção de Menor e Guardião | Unitário + Integração | Bloqueio de recebimento direto pelo menor e fluxo via perfil Guardião |
| Escolha portabilidade vs. resgate com penalidade fictícia | `RF-11`, `RNF-02` | `CA-16`, `CA-17` | Execução Simulada de Saída | Unitário + Integração (idempotência) | Tela comparativa, recibo simulado de penalidade e prova de execução única |
| Trilha de auditoria sem exposição de dados pessoais | `RF-12`, `RNF-04` | `CA-18` | Serviço de Auditoria | Integração + Segurança | Visão do Auditor com filtros por correlação e verificação de ausência de PII |
| Acesso direto sem login (modo demonstração) | `RNF-05` | `CA-20` | Modo Demonstração | E2E / Smoke no navegador | Seletor de papéis fictícios e cenários pré-carregados prontos para clique |

---

## Ambiguidades que Impedem a Implementação (Pendentes de Aprovação)

As definições abaixo **não devem ser inventadas na implementação** e precisam de confirmação nos próximos prompts da Fase 1 (especialmente `03_REGULAMENTO_FICTICIO_E_CASOS.md` e `04_MAQUINA_ESTADOS_E_PERMISSOES.md`) ou de decisão explícita sua:

1. **Parâmetros concretos do regulamento fictício e das 2 famílias:** como os arquivos `Edital_Hacklab_Glina_2026.pdf` e `06-guia_1.md` não estão no workspace, precisamos confirmar no próximo prompt (`03_REGULAMENTO_FICTICIO_E_CASOS.md`) quais são os nomes das jurisdições fictícias, idades de maioridade, alíquotas exatas de penalidade de resgate, prazo exato da janela de contestação e composição exata das duas famílias demonstrativas.
2. **Escopo do bloqueio na contestação por parcela vs. caso inteiro:** quando uma contestação questiona apenas a parcela ou a identidade de um único beneficiário (e não a validade do evento sucessório ou do snapshot), o bloqueio deve travar **o caso inteiro** (opção mais conservadora) ou apenas **a parcela contestada** (permitindo que outros beneficiários não contestados prossigam)?
3. **Relação entre pessoas de confiança e beneficiários/titular:** no cadastro (RF-01), uma pessoa de confiança pode coincidir com algum beneficiário (caso em que ficará impedida de votar no pedido daquele beneficiário por autoconfirmação) ou as 3 pessoas de confiança devem ser estritamente terceiros não beneficiários?
4. **Uso dos ativos visuais da mascote Lina (`Lina_kit_Hacklab_Glina_1.zip`):** o kit não está presente no workspace atual. Você fornecerá o arquivo `.zip` ou os PNGs antes da fase de interface, ou devemos prever o layout sem depender desses arquivos por enquanto?

