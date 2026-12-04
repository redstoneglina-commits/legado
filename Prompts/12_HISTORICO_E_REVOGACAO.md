# PROMPT 12 — Histórico de versões e revogação do registro

## Responsabilidade única
Implementar o versionamento do registro de beneficiários e a revogação/substituição de uma versão. Não implementar o fluxo de evento sucessório.

## Pré-condições
Leia o modelo de dados, requisitos, regras e serviço de transições aprovados.

## Regras
- Cada alteração confirmada gera nova versão.
- A versão anterior permanece consultável e não é sobrescrita.
- A nova versão torna-se ativa somente após validação de 100% dos percentuais.
- Revogação registra ator, instante, motivo sintético e versão afetada.
- A tela apresenta linha do tempo e diferencia versão ativa, substituída e revogada.
- Ao abrir um caso sucessório, o snapshot usado pelo caso não pode ser alterado por mudanças posteriores.
- Alteração ou revogação depois da abertura do evento deve ser bloqueada para aquele caso, registrada e explicada. O cadastro pode receber nova versão para eventos futuros, se a regra de domínio permitir.

## Restrições
Não apagar versões antigas. Não reescrever o snapshot de um caso. Não implementar contestação nem decisão jurídica.

## Testes
Nova versão, revogação, consulta de histórico, tentativa de apagar versão, alteração após abertura de caso e concorrência de duas alterações.

## Critério de aceite
O histórico é reproduzível e a versão usada por cada caso permanece estável. Pare.
