# Legado — Registros sucessórios

**Versão 0.3.0 — candidata à validação de integração · Desafio D-6, Cartório digital · Hacklab Glina**

O Legado organiza indicações de beneficiários, documentos sintéticos, confirmações independentes e decisões de sucessão em um processo auditável. A demonstração usa duas famílias e duas jurisdições fictícias para mostrar o que a tecnologia controla e quais decisões dependem de pessoas.

**Para instalar ou atualizar o ZIP, comece por [COMECE_AQUI.md](COMECE_AQUI.md).**

## Experiência disponível

- Portal de entrada com famílias prontas, criação de espaço próprio e login persistente com usuário e senha de laboratório. As contas são privadas por espaço; a alternância de papéis continua uma simulação.
- Diretório de pessoas, canais fictícios, fichas, mensagens neutras e atendimento assistido com protocolo.
- Biblioteca de regras fictícias, tabela comparativa A/B, parâmetros da regra aplicada ao caso e cadastro de nova jurisdição pelo analista.
- Biblioteca de documentos, modelos textuais baixáveis, anexação `.txt`, consulta por vínculo e hash SHA-256.
- Sessão com dados privados por família, troca de perfil e reinício do próprio cenário. É possível explorar um estudo de caso ou começar pelo cadastro e percorrer a jornada inteira.
- Cadastro de percentuais que somam 100%, instruções, três pessoas de confiança, histórico de versões e revogação antes da abertura do evento.
- Comunicação manual do evento, documentos fictícios, conferência humana e notificações simuladas com consulta inicial neutra.
- Verificação de identidade simulada, duas confirmações de pessoas distintas, prazo de contestação e tratamento de divergências.
- Parecer por beneficiário, com regras versionadas e justificativa; representação humana validada para menores; escolha entre portabilidade e resgate quando permitida.
- Execução separada da aprovação, cálculo de penalidade em créditos fictícios, idempotência e histórico de auditoria.

O painel mostra o estado persistido, o próximo passo e os papéis que podem agir. O servidor verifica permissões e vínculos em cada operação sensível; esconder um botão não é a proteção de acesso.

## Executar localmente

Use Node.js **22.12 ou superior**; Node.js 24 é recomendado. É necessário um PostgreSQL com conexão direta (no Neon, sem `-pooler`) e um usuário com permissão de criar schemas, pois cada sessão recebe uma área própria no banco.

1. Extraia o ZIP e abra o terminal na pasta que contém `package.json`.
2. Copie `.env.example` para `.env` e configure `DATABASE_URL`, `DEMO_MODE=true` e `APP_MODE=demo`.
3. Execute:

```sh
npm ci
npm run migrate:up
npm run dev
```

Abra `http://127.0.0.1:5173`. O comando `dev` inicia a API e a interface. As fixtures privadas são preparadas ao entrar na demonstração; `seed:demo` permanece disponível para manutenção e testes, mas não é uma etapa necessária para o uso comum da versão 0.3.

## Verificar a entrega

```sh
npm run check
npm test
```

`check` executa os dois verificadores TypeScript e o build web. Para executar os testes de banco, configure `TEST_DATABASE_URL` para **outro banco descartável**, com nome `test_*` ou `*_test`. A suíte recria suas tabelas; sem essa variável, os testes de integração são ignorados. Não use a URL do banco da aplicação.

Resultados e limites da verificação desta entrega estão em [docs/VALIDACAO_0.3.md](docs/VALIDACAO_0.3.md).

## Regras da demonstração

| Regra fictícia | Lúmina A | Brumália B |
| --- | --- | --- |
| Confirmações | 2 de 3 pessoas distintas | 2 de 3 pessoas distintas |
| Contestação após comunicação válida | 72 horas | 120 horas |
| Parecer de compliance humano | Obrigatório nas exceções | Obrigatório |
| Penalidade de resgate | 2% antes de 12 meses | 4% antes de 24 meses |
| Portabilidade para adulto residente | Carteira pessoal ou custódia local | Custódia local |

A jurisdição da estrutura determina prazo e penalidade; a residência do beneficiário determina destinos permitidos. Menores exigem representação conferida e subconta custodial simulada. Essas regras não representam leis de países reais.

## Documentação

- [Atualização da versão 0.3 e roteiro de aceitação](docs/ALTERACOES_0.3.md)
- [Rastreabilidade do desafio D-6](docs/desafio/MATRIZ_D6.md)
- [Histórico da versão 0.2](docs/ALTERACOES_0.2.md)
- [Roteiro de demonstração e testes](docs/como-testar.md)
- [Arquitetura](docs/arquitetura.md)
- [Publicação na Vercel](docs/deploy-vercel.md)
- [Limites e revisão humana](docs/limites-e-revisao-humana.md)
- [Uso de IA no desenvolvimento](docs/uso-de-ia.md)
- [Licenças e componentes](docs/licencas-e-componentes.md)

A entrega foi preparada a partir do commit `1a7c9ecadd8b5c6ee5bc2f437e8143737420212d`. Este pacote não realiza push para o GitHub nem publica na Vercel. O produto é um protótipo educacional: autentica credenciais de laboratório, não identidades reais, não envia mensagens reais e não movimenta dinheiro.
