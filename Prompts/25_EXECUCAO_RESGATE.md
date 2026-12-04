# PROMPT 25 — Cálculo e execução simulada de resgate

## Responsabilidade única
Implementar o cálculo da penalidade fictícia e a emissão do recibo de resgate simulado. Não implementar portabilidade.

## Pré-condições
Leia regulamento A/B, motor de jurisdições, parecer, estados e serviço de transições.

## Fórmula
A penalidade é calculada sobre o valor bruto da parcela do beneficiário:
- estrutura em Lúmina: 2% se o investimento tiver menos de 12 meses completos; caso contrário, 0%;
- estrutura em Brumália: 4% se o investimento tiver menos de 24 meses completos; caso contrário, 0%.

`penalty = grossShare * penaltyRate`
`netRedemption = grossShare - penalty`

Use precisão decimal apropriada para valores financeiros. Não use ponto flutuante binário para cálculo monetário se a stack oferecer decimal/inteiro em unidades mínimas.

## Guardas obrigatórias
As mesmas pré-condições de execução da portabilidade, exceto a regra de destino da carteira. A escolha de resgate deve estar registrada e aprovada.

## Execução
- mostrar valor bruto, taxa, valor da penalidade e valor líquido;
- explicar a regra e sua versão;
- emitir recibo simulado;
- garantir idempotência e no máximo um resgate por parcela;
- registrar auditoria de cálculo e execução;
- se faltar informação de prazo ou valor, bloquear e solicitar revisão.

## Restrições
Não movimentar dinheiro real, não integrar banco/custodiante e não fazer cálculo com taxa de mercado real. Não conectar o desafio D-9.

## Testes
Lúmina antes/depois de 12 meses; Brumália antes/depois de 24 meses; valor zero; valor inválido; arredondamento; contestação concorrente; repetição idempotente.

## Critério de aceite
O recibo mostra cálculo reproduzível e nenhuma execução acontece sem todas as guardas. Pare.
