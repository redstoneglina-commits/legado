# PROMPT 30 — Preparação da publicação pública da demo

## Responsabilidade única
Preparar a aplicação para publicação pública e acesso de demonstração. Não implementar novas funcionalidades de negócio.

## Pré-condições
Leia edital, auditoria, arquitetura, documentação e testes.

## Tarefas
1. Identifique o provedor de hospedagem compatível com a stack já existente.
2. Se não houver provedor definido, apresente no máximo duas opções com prós/contras e aguarde escolha.
3. Liste variáveis de ambiente necessárias apenas pelos nomes e finalidade.
4. Verifique que nenhum segredo está no repositório.
5. Configure build/start/deploy conforme o padrão real do projeto.
6. Garanta que a demo pública não exige login, cadastro, instalação ou download.
7. Garanta que todos os dados são sintéticos e isolados.
8. Verifique HTTPS, rotas, carregamento de assets, persistência e comportamento em janela anônima.
9. Não publique antes da autorização explícita do usuário.
10. Não solicite que o usuário cole segredos no chat; use o fluxo seguro do provedor.

## Restrições
Não alterar regras de negócio, não trocar stack, não expor credenciais, não publicar automaticamente e não afirmar que a URL está no ar sem teste real.

## Critério de aceite
Entregar checklist de deploy e, após autorização, instruções/resultados verificáveis. Pare.
