# PROMPT 06 — Modelo de dados e persistência

## Responsabilidade única
Implementar somente o modelo de dados/persistência necessário ao domínio D-6. Não implementar telas nem fluxos de negócio completos.

## Pré-condições
Leia o contexto e os documentos aprovados de requisitos, regras, estados e arquitetura. Confirme a stack e o mecanismo de persistência reais.

## Escopo
Modelar as entidades necessárias, adaptando nomenclatura à stack:
- titular/investidor;
- beneficiário;
- versão do registro de beneficiários;
- parcela/percentual por beneficiário;
- pessoa de confiança;
- caso sucessório;
- solicitação individual do beneficiário;
- evidência sintética e status de validação;
- confirmação;
- contestação;
- guardião e vínculo;
- conjunto de regras/versionamento de jurisdição;
- parecer;
- escolha do beneficiário;
- execução simulada;
- evento de auditoria.

## Regras
- Não armazenar documentos pessoais reais ou biometria.
- Não armazenar conteúdo de evidência sensível em log público.
- Usar identificadores estáveis.
- Preservar versões históricas.
- Um caso deve apontar para snapshot do registro e versões de regra.
- Uma confirmação deve ter unicidade por caso + pessoa de confiança.
- Uma execução deve ter unicidade por caso + beneficiário + tipo/posição aplicável.
- Usar transações/constraints para proteger invariantes críticas, não apenas validação de interface.
- Respeitar os padrões e migrations já existentes.

## Processo
1. Antes de editar, liste os arquivos que pretende criar/alterar e explique por quê.
2. Implemente apenas schema/modelos/migrations e tipos diretamente necessários.
3. Não adicione serviços de negócio, telas ou endpoints nesta tarefa.
4. Execute apenas os testes de schema/migrations disponíveis.
5. Não instale dependências sem autorização.

## Critério de aceite
O modelo representa as entidades e restrições acima; migrations aplicam e revertem conforme o padrão do projeto; testes provam unicidade e integridade essenciais.

Ao terminar, informe arquivos, migrations e testes executados. Pare.
