# PROMPT 23 — Escolha entre portabilidade e resgate

## Responsabilidade única
Implementar a escolha do beneficiário entre portabilidade e resgate, sem executar nenhuma das opções.

## Pré-condições
Leia requisitos, parecer, motor de jurisdições, contestação e estados.

## Funcionalidades
- mostrar opções somente quando o beneficiário estiver habilitado;
- explicar portabilidade em linguagem simples;
- explicar resgate e apresentar estimativa de penalidade calculada pelo motor;
- exibir restrição de destino aplicável;
- permitir registrar uma única escolha;
- permitir revisão da escolha apenas antes de entrar em estado pronto para execução e conforme regra explícita;
- confirmar a escolha com resumo e protocolo.

## Regras
- Não exibir opção proibida como se fosse executável.
- Em Brumália, beneficiário residente em Brumália não pode escolher carteira pessoal; a alternativa é custódia local simulada, se aprovada.
- Menor depende de guardião e revisão humana.
- Contestação aberta bloqueia escolha final.
- A escolha não é autorização suficiente para executar.

## Restrições
Não executar portabilidade, resgate, transferência ou pagamento. Não fazer conexão externa.

## Testes
Escolha válida, opção bloqueada, contestação, menor sem guardião, dupla submissão e alteração depois de bloqueada.

## Critério de aceite
A escolha é registrada uma vez, explicada e auditada, sem movimentar ativos. Pare.
