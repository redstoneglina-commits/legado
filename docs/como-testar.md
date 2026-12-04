# Como Testar o Protótipo

## 1. Testando na Demo Pública (Sem Login)
1. Abra a URL pública da demo no navegador (recomendado testar também em **janela anônima**).
2. Na tela inicial, escolha um dos dois cenários fictícios pré-carregados:
   - **Família 1 — Oliveira (`LUMINA_A`)**: 100.000 créditos, 8 meses, versão 2 ativa (Bruno 45% em portabilidade, Júlia 35% menor com guardiã Marta, Rafael 20% que desconhecia o investimento com resgate de 2%).
   - **Família 2 — Nascimento (`BRUMALIA_B`)**: 80.000 créditos, 18 meses, versão 2 contestada por Pedro (Camila 70%, Pedro 30%; regra B exige analista, custodial local para residente em Brumália e penalidade de 4% no resgate).
3. Clique em **`Entrar na demonstração`** — nenhum cadastro, senha ou dado pessoal é solicitado.
4. Use a barra superior **`SIMULAÇÃO FICTÍCIA`** para alternar entre perfis (`Titular`, `Beneficiário`, `Guardião`, `Pessoa de Confiança`, `Assessor`, `Analista`, `Executor`, `Auditor`) ou clicar em **`Reiniciar cenário`**.

## 2. Executando Localmente
1. Copie `.env.example` para `.env` e configure `DATABASE_URL` e `TEST_DATABASE_URL` (PostgreSQL).
2. Instale dependências: `npm.cmd install`
3. Aplique migrations e carregue dados demo:
   - `npm.cmd run migrate:up`
   - `npm.cmd run seed:demo`
4. Inicie API e Frontend:
   - Terminal 1: `npm.cmd run dev:api`
   - Terminal 2: `npm.cmd run dev:web`

## 3. Testes Automatizados Executados
Última execução completa verificada:
- `npm.cmd run typecheck` — **aprovado (0 erros)**
- `npm.cmd run typecheck:web` — **aprovado (0 erros)**
- `npm.cmd run build:web` — **aprovado (`vite build` em 225ms)**
- `npm.cmd test` — **57 testes em 23 suítes: 57 aprovados, 0 falhos, 0 ignorados**

