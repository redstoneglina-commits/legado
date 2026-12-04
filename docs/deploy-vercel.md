# Atualizar ou publicar na Vercel

Este pacote contém a configuração para Vercel e PostgreSQL. Sua preparação não fez push para o GitHub e não alterou o deploy existente.

## 1. Prepare a raiz do projeto

Extraia o ZIP. Envie o conteúdo da pasta `legado` para a raiz do repositório que já está ligado à Vercel. `package.json`, `api`, `src`, `migrations` e `vercel.json` devem ficar no mesmo nível. Não envie apenas o arquivo ZIP, uma pasta `node_modules` ou uma pasta extra que esconda a raiz correta.

Preserve as variáveis de ambiente do projeto existente. `.env` é local e não deve ser enviado ao repositório.

## 2. Atualize o PostgreSQL

Aplique as migrations antes de usar a versão nova. Pelo terminal, com `DATABASE_URL` configurada:

```sh
npm ci
npm run migrate:up
```

Para um banco existente com 001–005, a alternativa é executar `ATUALIZAR_BANCO.sql` no editor SQL do provedor. O script aplica 006–012 e registra essas versões; para instalação vazia, use o migrador completo.

Antes da atualização, crie uma branch de teste no Neon ou faça backup. Use conexão direta (hostname sem `-pooler`), pois a arquitetura depende de locks e search_path de sessão. A aplicação precisa de um usuário PostgreSQL que possa criar schemas privados e seus objetos. A função web não depende de um banco de teste. Não configure `TEST_DATABASE_URL` no ambiente público para executar a suíte.

## 3. Confira o projeto Vercel

| Item | Configuração |
| --- | --- |
| Root Directory | Pasta que contém `package.json` |
| Node.js | 24 recomendado; requisito do pacote: 22.12+ |
| Install Command | `npm ci` |
| Build Command | `npm run build:web` |
| Output Directory | `dist/web` |
| `DATABASE_URL` | Conexão PostgreSQL direta da demonstração, sem `-pooler` |
| `DEMO_MODE` | `true` |
| `APP_MODE` | `demo` |

O `vercel.json` já encaminha `/api/*` para `api/index.ts` e as rotas web para `index.html`. Inclui `migrations/**` na função e declara `maxDuration: 60`. Confira a compatibilidade dessa duração com a configuração do seu projeto.

Use as variáveis no ambiente correto da Vercel — por exemplo, Production para o endereço público e Preview quando desejar uma prévia com sua própria conexão de demonstração.

## 4. Faça o deploy e confira

Após enviar o código e atualizar o banco, solicite um novo deploy no projeto existente. Abra a aplicação e confira a entrada, ambas as famílias, troca de perfil, início pelo cadastro e estudo de caso. Abra outro navegador ou sessão anônima e confirme que alterações de uma sessão não aparecem na outra.

Percorra o roteiro de [como-testar.md](como-testar.md). O build de frontend, por si só, não valida conexão PostgreSQL, privilégios de schema ou a função `/api` publicada.

## Manutenção das demonstrações

Sessões criam dados privados no banco. O utilitário de limpeza é manual e começa em modo de simulação:

```sh
npm run demo:cleanup
```

Após conferir a lista, um operador pode solicitar a exclusão das instâncias inativas:

```sh
npm run demo:cleanup -- --apply --older-than-hours 168
```

O limite mínimo é 24 horas; o padrão é 168. O script não está agendado automaticamente e não exclui espaços próprios com credenciais. Defina uma política explícita de retenção e manutenção desses espaços. O limite padrão de novas sessões prontas é 250 (`MAX_DEMO_SESSIONS`) e o de espaços próprios é 100 (`MAX_WORKSPACES`); chegar ao limite exige manutenção ou configuração responsável. Ele deve usar a conexão de demonstração correspondente ao ambiente a ser mantido.

## Problemas comuns

Erros de tabela ou coluna ausente normalmente indicam migrations pendentes na conexão usada pela função. Falha ao criar a sessão pode indicar ausência de permissão de schema. Uma tela estática carregando com falhas em `/api` exige verificar os logs da função e suas variáveis de ambiente, sem expor a conexão em prints ou no repositório.
