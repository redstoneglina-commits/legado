# Validação da revisão 0.3.0

Data: 4/12/2026. Fonte de partida: pacote 0.2.0 do projeto. A preparação não fez commit, push, deploy nem conexão ao Neon publicado.

| Verificação executada nesta sessão | Resultado |
|---|---|
| 2 testes originais do motor de jurisdições | 2 aprovados |
| 3 testes originais de proteção do banco de testes | 3 aprovados |
| 19 novos testes de regressão, credenciais, texto sintético, fixtures e regras | 19 aprovados |
| Total de testes puros | **24 aprovados; 0 reprovados** |
| Checagem auxiliar TypeScript | Backend e frontend sem diagnósticos, com declarações locais substitutas de dependências; frontend sem noImplicitAny |
| Instalação offline | Bloqueada: ENOTCACHED para xtend; rede indisponível |
| `npm run check` e build real | Não executados integralmente |
| PostgreSQL, migrations e testes de API/concorrência | Não executados: servidor local e dependências indisponíveis |
| Navegação, responsividade, acessibilidade e desempenho renderizados | Não executados nesta sessão |

Os testes puros foram transpilados com TypeScript global e executados com `node --test`, sem banco, mocks de dependências reais ou uso de produção. O teste de persistência usa um objeto de consulta simulado para conferir parâmetros, não PostgreSQL. Os logs atuais estão em `docs/evidencias-0.3/`. Os 78 testes históricos da versão 0.2 não são resultados novos.

## Reproduzir no ambiente correto

```sh
npm ci
npm run check
node --import tsx --test tests/workspace.pure.test.ts tests/jurisdictions.engine.test.ts tests/testDatabase.safety.test.ts
# Configure TEST_DATABASE_URL para um banco LOCAL descartável distinto de DATABASE_URL.
npm test
```

Foi incluído `tests/workspace.resources.test.ts` para criação de conta, senha incorreta, token, isolamento, cadastro de país, contatos, estrutura, distribuição, inbox, documentos e retorno ao espaço. É um teste de integração ainda não executado. A suíte preexistente permanece para regressão.

Faça backup/branch de teste do banco e execute `npm run migrate:up` ou, em banco 001–005 ou superior, `ATUALIZAR_BANCO.sql` em ambiente de teste. Siga `ALTERACOES_0.3.md` e `como-testar.md`. Só publique depois da aceitação real.
