# PROMPT 08 — Serviço de transições da máquina de estados

## Responsabilidade única
Implementar o serviço central que autoriza e persiste transições de estado. Não implementar regras de negócio específicas de beneficiários, jurisdições ou execução.

## Pré-condições
Leia a máquina de estados aprovada, o modelo de dados, a arquitetura e o serviço de auditoria.

## Tarefa
- Criar uma única porta de entrada para solicitar transições.
- Validar estado atual, evento, ator, papel, permissões e pré-condições.
- Rejeitar transições não previstas.
- Registrar estado anterior/novo e auditoria na mesma transação lógica.
- Impedir alteração direta de estado por módulos consumidores.
- Suportar controle de concorrência/versão do registro.
- Retornar erro de domínio claro e estável quando bloquear.
- Nunca confiar apenas em botão desabilitado no frontend.

## Restrições
- Não criar telas.
- Não implementar regras A/B neste serviço.
- Não calcular penalidades.
- Não executar portabilidade ou resgate.
- Não permitir bypass por administrador de demonstração.
- Não instalar dependências sem aprovação.

## Testes obrigatórios
Transição permitida, transição proibida, ator sem permissão, estado obsoleto, duas transições concorrentes e falha de auditoria.

## Critério de aceite
Todos os módulos usam o serviço central para alterar estados; não há escrita direta de status fora dele. Liste os arquivos alterados e os testes realmente executados. Pare.
