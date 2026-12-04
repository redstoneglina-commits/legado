# Checklist de Publicação Pública — Vercel + Neon PostgreSQL

## 1. Provedor Definido
- **Frontend + API Serverless:** Vercel (`vercel.json` + `api/index.ts`)
- **Banco de Dados:** Neon PostgreSQL (`neondb` no branch `br-morning-shape-b675i06g`, já migrado e populado com `seed:demo`)

## 2. Variáveis de Ambiente Necessárias (apenas nomes e finalidade)
Configure no painel da Vercel (**Project Settings → Environment Variables**), sem nunca commitar valores no repositório:
- `DATABASE_URL`: string de conexão PostgreSQL (Neon) usada pelas rotas `/api/*`.
- `DEMO_MODE`: definir como `true` para habilitar o ambiente de demonstração sintético.

## 3. Verificação de Segurança Pré-Deploy
- `.env` está listado no `.gitignore` e não deve ser enviado ao repositório público.
- Nenhum segredo, senha, token ou dado pessoal real está presente no código-fonte ou nas fixtures.
- A demo pública abre sem login, sem cadastro, sem instalação e com sessões isoladas por navegador/aba.

## 4. Como Publicar (após autorização)
1. Subir o repositório para o GitHub (sem `.env` e sem `node_modules`).
2. Importar o repositório na Vercel, configurar `DATABASE_URL` e `DEMO_MODE=true`.
3. Publicar e testar em **janela anônima**:
   - Carregamento HTTPS da página inicial e assets da mascote Lina (`/assets/lina/*.png`);
   - Entrada via **`Entrar na demonstração`** nos cenários Oliveira e Nascimento;
   - Troca de perfis, reinício de cenário e consulta na aba `Auditoria`.

