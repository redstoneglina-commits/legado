# PROMPT 07 — Serviço central de auditoria

## Responsabilidade única
Criar ou adaptar um serviço central para registrar eventos de auditoria. Não implementar o painel visual nem os fluxos de negócio.

## Pré-condições
Leia contexto, modelo de dados e arquitetura aprovados.

## Campos mínimos por evento
- `eventId`;
- `caseId` quando aplicável;
- `actorId` sintético;
- papel do ator;
- ação/código do evento;
- instante UTC;
- estado anterior e estado novo, quando houver;
- versão da regra aplicada, quando houver;
- `correlationId`/`idempotencyKey` quando aplicável;
- resultado e código de motivo;
- metadados não sensíveis estritamente necessários.

## Regras de segurança
- Nunca gravar documentos completos, imagens, biometria, senhas, tokens, segredos, dados bancários ou dados pessoais desnecessários.
- Não expor a trilha em endpoint público irrestrito.
- Não permitir edição ou exclusão de evento por usuário comum.
- A integridade do log não deve ser descrita como prova de validade jurídica.
- Se o projeto não suportar armazenamento append-only real, documente a limitação; não chame a tabela de blockchain ou ledger imutável.
- Evite que falha de auditoria permita uma execução sem registro. Operações críticas devem falhar com segurança se o evento obrigatório não puder ser persistido.

## Escopo de implementação
- serviço central reutilizável;
- tipos de evento;
- persistência;
- política de acesso;
- testes unitários do serviço.

Não criar interface de auditoria, nem alterar regras de negócio de outros módulos.

## Critério de aceite
Eventos podem ser registrados com metadados mínimos; dados proibidos são rejeitados/omitidos; eventos não podem ser alterados por fluxo comum; testes verificam acesso e conteúdo permitido.
