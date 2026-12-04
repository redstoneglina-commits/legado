# PROMPT 26 — Painel de consulta da trilha de auditoria

## Responsabilidade única
Implementar a interface de consulta da trilha de auditoria. Não alterar o serviço de auditoria nem os eventos de negócio.

## Pré-condições
Leia contexto, modelo de dados, serviço de auditoria e matriz de permissões.

## Interface
- filtro por caso, ator, ação, período e estado;
- linha do tempo cronológica;
- exibição de ator/papel, ação, instante, estado anterior/novo e versão de regra;
- detalhe com justificativa e identificadores técnicos;
- indicação de evento bloqueado ou execução simulada;
- paginação ou carregamento eficiente.

## Segurança
- acesso somente para papel autorizado de auditor;
- consulta sem permissão deve ser negada no servidor;
- nunca exibir documentos, biometria, tokens, senhas ou dados pessoais completos;
- mascarar identificadores sintéticos quando necessário;
- não oferecer edição ou exclusão de eventos.

## Restrições
Não modificar eventos, regras, estados ou operações. Não adicionar dados que não estejam no registro de auditoria.

## Testes
Acesso permitido, acesso negado, filtros, ordenação, paginação e ausência de campos sensíveis.

## Critério de aceite
O avaliador consegue reconstruir a história do caso sem que a trilha exponha dados sensíveis. Pare.
