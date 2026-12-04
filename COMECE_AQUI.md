# Comece aqui — Legado 0.3

Este ZIP contém o projeto completo revisado: interface, API, migrations, scripts e documentação. A aplicação continua utilizando PostgreSQL e a configuração de publicação da Vercel.

## 1. Extraia o projeto

Extraia o ZIP e abra a pasta `legado`. A raiz correta é a que contém `package.json`, `package-lock.json`, `src`, `api`, `migrations` e `vercel.json`.

Para atualizar o repositório existente, copie **o conteúdo dessa pasta para a raiz do projeto**. Não envie apenas o ZIP e não crie uma segunda pasta `legado` dentro da raiz existente. Substitua os arquivos da versão anterior e remova arquivos antigos que já não fazem parte da nova versão, preservando sua configuração Git local e seus arquivos de ambiente.

Arquivos antigos removidos nesta revisão: `src/web/components/DemoAccessGate.tsx`, `src/web/components/LinaHelperSlot.tsx` e `src/web/components/SuccessionCasesPanel.tsx`. Se fizer a atualização copiando sobre a pasta antiga, remova esses três arquivos também.

As credenciais não acompanham o pacote. Preserve as variáveis já cadastradas na Vercel. Nunca envie `.env`, senhas, tokens ou `node_modules` para o GitHub.

## 2. Atualize o banco

A versão 0.3 acrescenta as migrations **009 a 012**. O script consolidado também inclui 006–012 para bancos mais antigos. A atualização é necessária para que a nova aplicação funcione.

### Opção A — Terminal

Use Node.js 22.12 ou superior, preferencialmente 24. Na raiz do projeto:

```sh
npm ci
```

Copie `.env.example` para `.env` e informe a conexão PostgreSQL de demonstração em `DATABASE_URL`. Depois execute:

```sh
npm run migrate:up
```

O migrador registra as versões aplicadas e executa somente as pendentes. Esse caminho serve tanto para instalação nova quanto para atualização.

### Opção B — Editor SQL do banco existente

Se o banco atual já tem as migrations 001 a 005, abra `ATUALIZAR_BANCO.sql` e execute seu conteúdo no editor SQL do provedor PostgreSQL. O script consolida a atualização 006–012 e registra as migrations; pode ser reaplicado sem duplicar uma migration já registrada.

Escolha um dos caminhos para a atualização. Para um banco vazio, use a opção A. Não execute `migrate:down`: esse comando reverte estrutura e não faz parte da atualização.

**Antes de publicar, crie uma branch de teste ou faça backup do Neon. Use conexão direta, sem `-pooler` no hostname.** O usuário PostgreSQL precisa de permissão para **criar schemas e suas tabelas**. O aplicativo usa essa permissão para isolar cada sessão da demonstração.

## 3. Confira localmente

```sh
npm run dev
```

Abra `http://127.0.0.1:5173`. Na entrada, explore uma família, crie um cenário próprio ou entre com as credenciais de laboratório. No cenário próprio, cadastre estruturas e beneficiários pelo registro; use Pessoas e contatos para cadastrar e selecionar os participantes. Use “Começar pelo cadastro” para demonstrar o processo desde o início ou “Restaurar estudo de caso” para explorar as exceções preparadas.

Para verificar tipos e gerar o build:

```sh
npm run check
```

O resultado da verificação desta entrega está em `docs/VALIDACAO_0.3.md`.

## 4. Atualize a Vercel

Envie os arquivos extraídos ao repositório ligado ao projeto Vercel e mantenha a raiz do projeto na pasta que contém `package.json`. Confira:

| Variável | Valor/finalidade |
| --- | --- |
| `DATABASE_URL` | Conexão PostgreSQL direta de demonstração (sem `-pooler`) |
| `DEMO_MODE` | `true` |
| `APP_MODE` | `demo` |

A configuração `vercel.json` já define build, diretório de saída, rotas da API e inclusão das migrations na função. Após conferir a versão em um ambiente de teste com banco separado e validar a matriz de aceite, solicite um novo deploy no projeto Vercel. Veja o roteiro detalhado em `docs/deploy-vercel.md`.

**Nada foi publicado automaticamente por este pacote.** O endereço público continuará na versão anterior até você atualizar os arquivos, o banco e o deploy.

## Se algo não abrir

- Falha de conexão: confira `DATABASE_URL` no ambiente em uso, sem compartilhar a senha.
- Erro mencionando tabela/coluna ausente: aplique as migrations pendentes no mesmo banco usado pela API.
- Erro de permissão ao entrar na demo: confira a permissão de criar schemas do usuário PostgreSQL.
- Interface aberta, API indisponível localmente: use `npm run dev`, que inicia os dois processos.
- Uma aba antiga ficou inconsistente depois da atualização: saia da demonstração e entre novamente; as sessões antigas não são mescladas às novas áreas privadas.
