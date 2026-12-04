# Regulamento Fictício A/B e Famílias de Demonstração — Cartório Digital D-6

> **AVISO OBRIGATÓRIO:** As jurisdições **República de Lúmina (`LUMINA_A`)** e **Federação de Brumália (`BRUMALIA_B`)**, bem como todas as pessoas, famílias, documentos, prazos, percentuais, alíquotas e valores descritos neste documento, **são inteiramente inventados**. Não representam leis, órgãos públicos, documentos oficiais ou países reais. Todas as regras são hipóteses didáticas criadas exclusivamente para este protótipo educacional.

> **Status:** Rascunho para revisão e aprovação humana (Fase 1 — sem implementação do motor de regras).  
> **Pré-condições atendidas:** [00_CONTEXTO_GERAL.md](../../Prompts/00_CONTEXTO_GERAL.md) e [requisitos-d6.md](../product/requisitos-d6.md).

---

## 1. Identificação e Versionamento das Regras Fictícias

Para garantir rastreabilidade determinística nos pareceres e na auditoria (RF-08, RF-09 e RF-12):
- **Regra da Jurisdição A (`LUMINA_A`):** versão `LUMINA_A@1.0.0` (hipótese didática inicial do protótipo).
- **Regra da Jurisdição B (`BRUMALIA_B`):** versão `BRUMALIA_B@1.0.0` (hipótese didática inicial do protótipo).
- **Parâmetro fictício de maioridade adotado nas duas jurisdições:** maior ou igual a `18 anos` completos na data de abertura do evento (Júlia, com 16 anos, é menor; demais beneficiários adultos têm idade fictícia ≥ 18 anos). *(Item sujeito à confirmação humana na revisão deste documento.)*

---

## 2. Tabela Comparativa das Regras Fictícias (A vs. B)

| Critério / Parâmetro Fictício | Jurisdição A — República de Lúmina (`LUMINA_A`) | Jurisdição B — Federação de Brumália (`BRUMALIA_B`) |
| :--- | :--- | :--- |
| **Versão da regra** | `LUMINA_A@1.0.0` | `BRUMALIA_B@1.0.0` |
| **Quórum de confirmação** | **2 de 3** pessoas de confiança distintas | **2 de 3** pessoas de confiança distintas |
| **Prazo fictício de contestação** | **72 horas** após notificação válida | **5 dias corridos** após notificação válida |
| **Revisão por analista de compliance** | **Condicional:** obrigatória apenas em menor de idade, contestação, divergência documental ou regra não mapeada; adulto sem contestação e com documentos consistentes dispensa analista adicional obrigatório | **Obrigatória em todos os casos**, independentemente de idade ou ausência de contestação |
| **Portabilidade (quando residente na jurisdição)** | Adulto residente em Lúmina pode receber em **carteira pessoal simulada** | Residente em Brumália **não pode** receber diretamente em carteira pessoal; somente em **conta custodial local simulada, previamente aprovada** |
| **Regra para menor de idade** | Não recebe diretamente; exige **guardião verificado**, **revisão humana** e **subconta custodial simulada** | Não recebe diretamente; exige **guardião verificado** e **revisão humana** (e destinação compatível com conta custodial simulada) |
| **Penalidade de resgate antecipado (sobre parcela bruta)** | **2%** se tempo de investimento < **12 meses completos**; **0%** a partir de 12 meses completos | **4%** se tempo de investimento < **24 meses completos**; **0%** a partir de 24 meses completos |
| **Regra de segurança (Fail-Closed)** | Regra ausente, evidência insuficiente ou jurisdição não reconhecida **nunca** aprova automaticamente | Regra ausente, evidência insuficiente ou jurisdição não reconhecida **nunca** aprova automaticamente |

---

## 3. Precedência das Regras e Matriz Estrutura × Destino

### 3.1 Ordem de Precedência Obrigatória
1. **Jurisdição da estrutura** determina: quórum de confirmações, prazo de contestação, obrigatoriedade base de analista e alíquota/carência de penalidade de resgate.
2. **Jurisdição de residência do beneficiário** determina: os destinos de portabilidade permitidos.
3. **Menoridade** acrescenta obrigatoriamente guardião verificado, revisão humana e restrição de recebimento direto.
4. **Contestação aberta** bloqueia imediatamente qualquer aprovação final ou execução.
5. **Regra ausente, evidência insuficiente ou jurisdição não reconhecida** nunca resulta em aprovação automática (`REQUEST_DOCUMENTS` ou encaminhamento para análise humana).
6. **Parecer** registra explicitamente as versões exatas das regras da **estrutura** e do **destino**.

### 3.2 Matriz Estrutura × Destino

| Estrutura | Residência do Beneficiário | Perfil | Quórum & Contestação | Revisão Humana / Compliance | Portabilidade Permitida | Resgate Simulado | Versões Registradas no Parecer |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`LUMINA_A`** | **`LUMINA_A`** | Adulto, documentos consistentes, sem contestação | 2 de 3; prazo 72h | Não exige analista adicional obrigatório | **Carteira pessoal simulada** | Permitido; penalidade 2% se < 12m, 0% se ≥ 12m | `LUMINA_A@1.0.0` + `LUMINA_A@1.0.0` |
| **`LUMINA_A`** | **`LUMINA_A`** | Menor de idade | 2 de 3; prazo 72h | **Obrigatória** (menor + verificação de guardião) | **Subconta custodial simulada** (via guardião) — recebimento direto proibido | Recebimento direto proibido; se movimentação ocorrer só via estrutura custodial após revisão | `LUMINA_A@1.0.0` + `LUMINA_A@1.0.0` |
| **`LUMINA_A`** | **`BRUMALIA_B`** | Adulto, documentos consistentes, sem contestação | 2 de 3; prazo 72h | Condicional da estrutura (ou se houver divergência / verificação do canal custodial de destino) | **Somente conta custodial local simulada, previamente aprovada** em Brumália (carteira pessoal bloqueada pelo destino) | Permitido após cumprimento das guardas; penalidade da estrutura `LUMINA_A` (2% se < 12m, 0% se ≥ 12m) | `LUMINA_A@1.0.0` + `BRUMALIA_B@1.0.0` |
| **`LUMINA_A`** | **`BRUMALIA_B`** | Menor de idade | 2 de 3; prazo 72h | **Obrigatória** (menor + guardião) | **Somente conta custodial local simulada** vinculada ao guardião validado | Recebimento direto proibido | `LUMINA_A@1.0.0` + `BRUMALIA_B@1.0.0` |
| **`BRUMALIA_B`** | **`LUMINA_A`** | Adulto, sem contestação | 2 de 3; prazo 5 dias | **Obrigatória** (exigência da estrutura `BRUMALIA_B`) | **Carteira pessoal simulada** (permitida pelo destino `LUMINA_A`, após parecer do analista) | Permitido após parecer; penalidade da estrutura `BRUMALIA_B` (4% se < 24m, 0% se ≥ 24m) | `BRUMALIA_B@1.0.0` + `LUMINA_A@1.0.0` |
| **`BRUMALIA_B`** | **`BRUMALIA_B`** | Adulto, sem contestação | 2 de 3; prazo 5 dias | **Obrigatória** (exigência da estrutura `BRUMALIA_B`) | **Somente conta custodial local simulada, previamente aprovada** (carteira pessoal bloqueada) | Permitido após parecer; penalidade da estrutura `BRUMALIA_B` (4% se < 24m, 0% se ≥ 24m) | `BRUMALIA_B@1.0.0` + `BRUMALIA_B@1.0.0` |
| **`BRUMALIA_B`** | **`LUMINA_A` ou `BRUMALIA_B`** | Menor de idade | 2 de 3; prazo 5 dias | **Obrigatória** (estrutura + menor + guardião) | **Subconta/conta custodial simulada** via guardião verificado | Recebimento direto proibido | `BRUMALIA_B@1.0.0` + destino |
| **Qualquer** | **Não mapeada / ausente** | Qualquer | — | **Bloqueio / revisão humana** | **Bloqueada** (fail-closed) | **Bloqueado** (fail-closed) | `UNMAPPED` (sem `APPROVE`) |

---

## 4. Cálculo Demonstrado de Penalidades Fictícias

Fórmula determinística:
- `parcela_bruta = valor_total_estrutura × (percentual_beneficiario / 100)`
- `aliquota_penalidade = regra_estrutura.aliquota_se(tempo_investimento_meses)` (aplicável somente em **Resgate**)
- `valor_penalidade = parcela_bruta × aliquota_penalidade`
- `valor_liquido_simulado = parcela_bruta - valor_penalidade`

### 4.1 Família 1 — Oliveira (`LUMINA_A`, Total = 100.000 créditos, Tempo = 8 meses)
Como `8 meses < 12 meses`, a alíquota de resgate em `LUMINA_A@1.0.0` é **2%**:

1. **Rafael Oliveira (20% — escolhe Resgate):**
   - `parcela_bruta` = 100.000 × 20% = **20.000 créditos**
   - `aliquota_penalidade` = **2%** (`LUMINA_A@1.0.0`, 8 meses < 12 meses)
   - `valor_penalidade` = 20.000 × 0,02 = **400 créditos**
   - `valor_liquido_simulado` = 20.000 - 400 = **19.600 créditos**
2. **Bruno Oliveira (45% — escolhe Portabilidade):**
   - `parcela_bruta` = 100.000 × 45% = **45.000 créditos**
   - `aliquota_penalidade` = **0%** (portabilidade para carteira pessoal simulada em Lúmina; não é resgate antecipado)
   - `valor_portado_simulado` = **45.000 créditos**
   - *(Referência comparativa caso simulasse resgate aos 8 meses: 2% de 45.000 = 900 créditos de penalidade; líquido de 44.100 créditos.)*
3. **Júlia Oliveira (35% — menor de 16 anos):**
   - `parcela_bruta` = 100.000 × 35% = **35.000 créditos**
   - Destinação prevista: **subconta custodial simulada** sob representação da guardiã Marta Oliveira após revisão humana (recebimento direto bloqueado; na portabilidade custodial, **0%** de penalidade, mantendo **35.000 créditos** protegidos).

### 4.2 Família 2 — Nascimento (`BRUMALIA_B`, Total = 80.000 créditos, Tempo = 18 meses)
Como `18 meses < 24 meses`, a alíquota de resgate em `BRUMALIA_B@1.0.0` é **4%**:

1. **Pedro Nascimento (30% na v2 — cenário de Resgate após eventual liberação da v2):**
   - `parcela_bruta` = 80.000 × 30% = **24.000 créditos**
   - `aliquota_penalidade` = **4%** (`BRUMALIA_B@1.0.0`, 18 meses < 24 meses)
   - `valor_penalidade` = 24.000 × 0,04 = **960 créditos**
   - `valor_liquido_simulado` = 24.000 - 960 = **23.040 créditos**
   - *(Caso Pedro opte por Portabilidade após eventual liberação da v2: somente para **conta custodial local simulada, previamente aprovada** em Brumália, mantendo **24.000 créditos**; carteira pessoal proibida.)*
2. **Camila Nascimento (70% na v2 — residente em Lúmina):**
   - `parcela_bruta` = 80.000 × 70% = **56.000 créditos**
   - *(Bloqueada enquanto a contestação de Pedro estiver aberta. Se liberada a v2 e concluído o parecer de compliance de `BRUMALIA_B`: se escolher **Portabilidade** para carteira pessoal simulada em Lúmina = **56.000 créditos**; se escolher **Resgate** = penalidade de 4% = **2.240 créditos**, líquido simulado de **53.760 créditos**.)*

---

## 5. Duas Famílias Fictícias e Versões do Registro

### 5.1 Família 1 — Oliveira
- **Identificador da Estrutura:** `EST-OLIV-001`
- **Titular:** Helena Oliveira (`ID-SINT-TIT-OLIV-01`)
- **Jurisdição da Estrutura:** `LUMINA_A`
- **Valor Total Fictício:** `100.000 créditos`
- **Tempo de Investimento:** `8 meses`
- **Histórico de Versões do Registro:**
  - **Versão 1 (`revogada / substituída`, preservada no histórico):**
    - Bruno Oliveira (`ID-SINT-BEN-OLIV-BRUNO`): **50%** (50.000 créditos)
    - Júlia Oliveira (`ID-SINT-BEN-OLIV-JULIA`): **50%** (50.000 créditos)
    - *Total:* 100%
  - **Versão 2 (`ativa` — congelada no snapshot na abertura do caso):**
    - **Bruno Oliveira** (`ID-SINT-BEN-OLIV-BRUNO`): adulto (idade fictícia: 29 anos), residente em `LUMINA_A`, **45%** (45.000 créditos). Sabia da indicação; escolhe **portabilidade** para carteira pessoal simulada.
    - **Júlia Oliveira** (`ID-SINT-BEN-OLIV-JULIA`): menor (**16 anos**), residente em `LUMINA_A`, **35%** (35.000 créditos). Guardiã indicada: **Marta Oliveira** (`ID-SINT-GRD-OLIV-MARTA`). Exige verificação de guarda, revisão humana e subconta custodial simulada.
    - **Rafael Oliveira** (`ID-SINT-BEN-OLIV-RAFAEL`): adulto (idade fictícia: 34 anos), residente em `BRUMALIA_B`, **20%** (20.000 créditos). **Desconhecia o investimento**; inicia solicitação por comunicação neutra com código de referência (`REF-OLIV-RAF-2026`); escolhe **resgate** (bruto 20.000, penalidade 2% = 400, líquido 19.600 créditos).
    - *Total:* 45% + 35% + 20% = **100%**

### 5.2 Família 2 — Nascimento
- **Identificador da Estrutura:** `EST-NASC-002`
- **Titular:** Augusto Nascimento (`ID-SINT-TIT-NASC-01`)
- **Jurisdição da Estrutura:** `BRUMALIA_B`
- **Valor Total Fictício:** `80.000 créditos`
- **Tempo de Investimento:** `18 meses`
- **Histórico de Versões do Registro:**
  - **Versão 1 (`substituída`, preservada no histórico):**
    - Camila Nascimento (`ID-SINT-BEN-NASC-CAMILA`): **50%** (40.000 créditos)
    - Pedro Nascimento (`ID-SINT-BEN-NASC-PEDRO`): **50%** (40.000 créditos)
    - *Total:* 100%
  - **Versão 2 (`ativa` — congelada no snapshot na abertura do caso, objeto de contestação):**
    - **Camila Nascimento** (`ID-SINT-BEN-NASC-CAMILA`): adulta (idade fictícia: 38 anos), residente em `LUMINA_A`, **70%** (56.000 créditos).
    - **Pedro Nascimento** (`ID-SINT-BEN-NASC-PEDRO`): adulto (idade fictícia: 35 anos), residente em `BRUMALIA_B`, **30%** (24.000 créditos).
    - *Total:* 70% + 30% = **100%**
- **Situação do Caso:** Pedro registra **contestação formal** questionando a alteração da versão 1 (50%/50%) para a versão 2 (70%/30%). O caso permanece **bloqueado** para aprovação final e execução até resolução humana do analista de compliance.

---

## 6. Contatos de Confiança Sintéticos (2-de-3)

Cada família possui exatamente **3 pessoas de confiança distintas** registradas no snapshot, com `witnessId` estável e **sem sobreposição com titular ou beneficiários**. Contatos são puramente sintéticos (canais internos de simulação, sem telefone ou e-mail real).

| Família / Estrutura | `witnessId` | Nome Fictício | Relação Sintética | Canal Sintético de Contato | Regra de Confirmação |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Oliveira (`EST-OLIV-001`)** | `wit-oliv-01` | Beatriz Mendes | Amiga de longa data da família | `canal-demo://oliv/wit-01` | Máx. 1 voto no caso; não confirma pedido próprio |
| **Oliveira (`EST-OLIV-001`)** | `wit-oliv-02` | Carlos Tavares | Contador fictício da estrutura | `canal-demo://oliv/wit-02` | Máx. 1 voto no caso; não confirma pedido próprio |
| **Oliveira (`EST-OLIV-001`)** | `wit-oliv-03` | Sônia Prado | Vizinha e testemunha cadastrada | `canal-demo://oliv/wit-03` | Máx. 1 voto no caso; não confirma pedido próprio |
| **Nascimento (`EST-NASC-002`)** | `wit-nasc-01` | Ricardo Leme | Ex-sócio fictício do titular | `canal-demo://nasc/wit-01` | Máx. 1 voto no caso; não confirma pedido próprio |
| **Nascimento (`EST-NASC-002`)** | `wit-nasc-02` | Marina Couto | Conselheira familiar sintética | `canal-demo://nasc/wit-02` | Máx. 1 voto no caso; não confirma pedido próprio |
| **Nascimento (`EST-NASC-002`)** | `wit-nasc-03` | Eduardo Vasques | Administrador sintético de confiança | `canal-demo://nasc/wit-03` | Máx. 1 voto no caso; não confirma pedido próprio |

*Nota de regra:* uma mesma pessoa de confiança (mesmo `witnessId`) nunca conta duas vezes, mesmo se tentar responder por dois canais ou reenviar confirmação. A confirmação é estritamente **corroborativa** e nunca substitui verificação documental ou análise humana.

---

## 7. Modelos de Comunicação e Evidência (100% Sintéticos)

Todos os artefatos abaixo devem exibir o rótulo visível `DOCUMENTO FICTÍCIO — NÃO VÁLIDO` e nunca devem usar CPF, RG, passaporte, certidão, e-mail ou telefone reais.

### 7.1 Modelo de Comunicação Neutra (Beneficiário que Desconhecia o Investimento)
- **Cenário:** contato inicial com Rafael Oliveira antes da verificação de identidade.
- **Princípio:** não expor nome do titular completo se sensível antes da verificação, nem valor, percentual ou demais beneficiários.

```text
[COMUNICAÇÃO SIMULADA — PROTOTIPO EDUCACIONAL]
Canal: canal-demo://oliv/rafael-contato
Código de Referência: REF-OLIV-RAF-2026
Assunto: Possível indicação em registro sucessório fictício — verificação necessária

Olá, Rafael.
Existe um registro de demonstração no Cartório Digital associado ao código de referência
REF-OLIV-RAF-2026 que requer sua confirmação inicial de identidade simulada.

Por proteção de informações, valores, percentuais e dados de terceiros não são exibidos
antes da conclusão da verificação. Caso deseje prosseguir, informe o código REF-OLIV-RAF-2026
no atendimento assistido do protótipo e envie seu documento sintético de identificação.
```

### 7.2 Modelo de Evidência de Evento Sucessório (Sintético)
```text
DOCUMENTO FICTÍCIO — NÃO VÁLIDO
Tipo: Registro Sintético de Evento Sucessório (Simulação)
Protocolo do Documento: DOC-EVT-OLIV-2026-001
Estrutura Associada: EST-OLIV-001 (Jurisdição LUMINA_A)
Titular Fictício: Helena Oliveira (ID-SINT-TIT-OLIV-01)
Data Simulada do Evento: 2026-11-20
Emitente Simulado: Registro Civil Fictício de Lúmina (Protótipo)
Resumo de Integridade Simulado (SHA-256 demo): demo-hash-evt-oliv-001-integra
Aviso: Documento exclusivamente ilustrativo para testes do protótipo D-6.
```

### 7.3 Modelo de Documento Sintético de Identidade do Beneficiário
```text
DOCUMENTO FICTÍCIO — NÃO VÁLIDO
Tipo: Comprovante Sintético de Identidade (Sem Biometria)
Código do Documento: DOC-ID-OLIV-RAF-001
Titular do Documento: Rafael Oliveira (ID-SINT-BEN-OLIV-RAFAEL)
Código de Referência Informado: REF-OLIV-RAF-2026
Jurisdição de Residência Declarada: BRUMALIA_B
Faixa Etária Declarada: Adulto (≥ 18 anos)
Status de Integridade Simulado: Íntegro (sem valor jurídico real)
```

### 7.4 Modelo de Documento Sintético de Guarda (Menor de Idade)
```text
DOCUMENTO FICTÍCIO — NÃO VÁLIDO
Tipo: Termo Sintético de Representação / Guarda
Código do Documento: DOC-GRD-OLIV-JUL-001
Menor Representada: Júlia Oliveira (ID-SINT-BEN-OLIV-JULIA | 16 anos)
Guardiã Fictícia: Marta Oliveira (ID-SINT-GRD-OLIV-MARTA)
Validação Exigida: Revisão humana obrigatória pelo Analista de Compliance
Aviso: Não substitui termo de tutela/curatela ou decisão judicial real.
```

---

## 8. Matriz de Estados Esperados nos Casos de Demonstração

Para evidenciar na demo os quatro desfechos exigidos pelo prompt (`aprovados`, `pendentes`, `contestados` e `bloqueados`):

| Caso / Parcela | Família | Situação Demonstrada | Resultado de Parecer / Status | Destino / Saída | Motivo Determinístico |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Bruno Oliveira (45%)** | Oliveira (`LUMINA_A`) | **Aprovado (e executável)** | `APPROVE` | Portabilidade → carteira pessoal simulada (45.000 créditos) | Adulto residente em Lúmina, documentos consistentes, 2-de-3 confirmados, sem contestação. |
| **Rafael Oliveira (20%)** | Oliveira (`LUMINA_A`) | **Pendente → Aprovado após verificação** | Inicialmente `NEEDS_VERIFICATION` / `REQUEST_DOCUMENTS`; após código `REF-OLIV-RAF-2026` + prova simulada + 2-de-3 → `APPROVE` | Resgate simulado: bruto 20.000, penalidade 2% (400), líquido **19.600 créditos** | Desconhecia investimento; dados ocultos até verificação; após verificação, regra `LUMINA_A@1.0.0` (8 meses < 12) aplica 2%. |
| **Júlia Oliveira (35%)** | Oliveira (`LUMINA_A`) | **Pendente de Guardião / Bloqueada para saída direta** | `REQUEST_DOCUMENTS` (enquanto falta validação da guardiã Marta) → após guarda validada e revisão humana → `APPROVE` restrito a custodial | Somente **subconta custodial simulada** (35.000 créditos); recebimento direto **bloqueado** | Menor de 16 anos (`LUMINA_A@1.0.0`): exige guardiã verificada e revisão humana. |
| **Caso Família 2 (Camila 70% e Pedro 30%)** | Nascimento (`BRUMALIA_B`) | **Contestado e Bloqueado** | **Bloqueado por contestação aberta** (execução proibida para o caso) | Nenhuma saída liberada enquanto contestação estiver aberta | Pedro contesta alteração v1 (50/50) → v2 (70/30). Prazo `BRUMALIA_B@1.0.0` é 5 dias; exige análise humana. |
| **Pedro Nascimento (30%) — pós-resolução simulada da contestação** | Nascimento (`BRUMALIA_B`) | **Restrito pelo destino** *(se analista liberar v2)* | `APPROVE` após compliance obrigatório de `BRUMALIA_B` | Portabilidade **somente** para conta custodial local simulada (24.000 créditos); ou Resgate com 4% de penalidade (960) = **23.040 créditos** | Residência em `BRUMALIA_B` proíbe carteira pessoal; estrutura `BRUMALIA_B` (18m < 24m) aplica 4% no resgate. |

---

## 9. Itens que Dependem de Decisão Humana (No Protótipo e no Mundo Real)

### 9.1 O que exige revisão humana simulada no fluxo do protótipo
1. **Caso envolvendo menor de idade** (Júlia, 16 anos): validação da legitimidade da guardiã Marta Oliveira e adequação da subconta custodial.
2. **Contestação aberta** (Pedro Nascimento): julgamento sobre a alteração da versão 1 para a versão 2 e deliberação de encerramento ou rejeição do caso.
3. **Qualquer caso em `BRUMALIA_B`** (Família Nascimento): parecer obrigatório do Analista de Compliance antes de qualquer liberação.
4. **Divergência documental ou evidência suspeita**: quando os metadados/hash simulado divergirem ou documentos estiverem incompletos (`REQUEST_DOCUMENTS`).
5. **Jurisdição não mapeada ou ausência de regra**: bloqueio conservador e encaminhamento ao Analista.

### 9.2 O que no mundo real dependeria de processo jurídico, cartório oficial ou autoridade competente (fora do escopo do protótipo)
- Validação oficial de certidão de óbito, apostilamento ou reconhecimento consular entre países distintos.
- Inventário judicial ou extrajudicial, partilha de bens, legítima de herdeiros necessários e eventual nulidade de alteração de vontade (caso análogo à contestação de Pedro).
- Homologação judicial de tutela, guarda ou curatela para menores/incapazes (caso análogo ao de Júlia).
- Apuração tributária real (ITCMD, imposto de renda, retenções internacionais) e regras reais de câmbio/compliance bancário (KYC/AML).
- Execução jurídica de transferência patrimonial perante custodiantes, registradoras ou instituições financeiras reguladas.

---

## Pontos para Validação Humana Antes de Seguir ao Prompt 04

1. **Idade de maioridade fictícia:** assumi `18 anos` completos nas duas jurisdições (Júlia tem 16 anos e é menor; os demais beneficiários são adultos). Confirma `18 anos`?
2. **Contatos das pessoas de confiança e beneficiários sem sobreposição:** defini os 3 `witnessId` por família distintos dos beneficiários e do titular (ex.: `wit-oliv-01..03` e `wit-nasc-01..03`). Isso atende ao esperado ou deseja que alguma pessoa de confiança seja compartilhada/diferente?
3. **Escopo da contestação na Família 2:** enquanto a contestação de Pedro contra a alteração v1 → v2 estiver aberta, tanto a parcela de Pedro quanto a de Camila ficam bloqueadas (já que a disputa altera os percentuais de ambos: 50/50 vs. 70/30). Confirma esse comportamento?

