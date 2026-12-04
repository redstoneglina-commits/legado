# PROMPT 13 — Registro do evento sucessório

## Responsabilidade única
Implementar a abertura de um caso sucessório e o registro inicial da comunicação do evento. Não validar documentos nem notificar beneficiários nesta tarefa.

## Pré-condições
Leia requisitos, modelo de dados, estados e arquitetura aprovados.

## Funcionalidades
- operador autorizado inicia um novo caso;
- vincula o titular fictício;
- registra data declarada do evento;
- registra quem comunicou e seu papel;
- cria referência única do caso;
- captura snapshot da versão ativa dos beneficiários;
- captura as versões das regras de jurisdição vigentes;
- inicia o caso em estado pendente de validação da evidência;
- registra evento de auditoria.

## Guardas
- impedir caso duplicado para o mesmo evento/titular sem revisão humana;
- não aceitar abertura por beneficiário sem permissão;
- não permitir edição do snapshot depois de criado;
- não inferir falecimento por inatividade;
- não executar nenhuma operação financeira.

## Restrições
Não validar autenticidade da evidência, não enviar comunicação, não verificar beneficiários e não emitir parecer.

## Testes
Abertura válida, ator não autorizado, titular inexistente, duplicidade, snapshot congelado e falha de auditoria.

## Critério de aceite
O caso é criado com referência, snapshot e estado corretos, sem qualquer execução. Pare.
