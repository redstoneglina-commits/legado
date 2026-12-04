# PROMPT 01 — Auditoria do repositório

## Responsabilidade única
Inspecionar o repositório e produzir um diagnóstico técnico. **Não alterar nenhum arquivo.**

## Contexto
Leia `00_CONTEXTO_GERAL.md`. O projeto é o protótipo D-6 Cartório Digital. Não presuma stack.

## Tarefas
1. Identifique se o repositório está vazio, inicializado ou contém aplicação.
2. Identifique linguagem, versão, framework, gerenciador de pacotes, frontend, backend, banco, ORM, roteamento, autenticação, biblioteca visual e ferramentas de teste.
3. Para cada conclusão, indique o arquivo que a comprova. Se não houver evidência, escreva `não identificado`.
4. Mapeie os pontos de entrada, estrutura de pastas, convenções e padrões de código.
5. Identifique funcionalidades que possam ser reaproveitadas.
6. Verifique scripts reais de desenvolvimento, build, lint, typecheck e testes.
7. Examine configurações de deploy e variáveis de ambiente apenas pelo nome. Nunca imprima valores de segredos, tokens, senhas ou chaves.
8. Identifique dependências e licenças declaradas. Não conclua que uma licença é permissiva sem evidência.
9. Identifique riscos para a demo: persistência, segurança no servidor, dependência de login, variáveis obrigatórias, CORS, build, deploy e testes.
10. Verifique se há arquivos de documentação e instruções locais para agentes/IA. Leia os que forem relevantes.

## Restrições
- Não criar, editar, renomear ou apagar arquivos.
- Não instalar dependências.
- Não executar migrações.
- Não formatar código.
- Não alterar dados.
- Não escolher uma stack nova.
- Não iniciar implementação.

## Relatório obrigatório
1. Estado do repositório.
2. Stack confirmada e evidência.
3. Arquitetura atual.
4. Estrutura de pastas relevante.
5. Comandos reais disponíveis.
6. Componentes e serviços reaproveitáveis.
7. Dependências e licenças identificadas.
8. Lacunas e riscos, priorizados.
9. Recomendação mínima para construir o D-6 na stack existente.
10. Decisões que dependem do usuário.

## Conclusão
Finalize após entregar o relatório. Aguarde revisão humana. Não execute o próximo prompt.
