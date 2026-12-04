# PROMPT 24 — Execução simulada de portabilidade

## Responsabilidade única
Implementar a execução simulada da portabilidade após todas as guardas. Não implementar resgate.

## Pré-condições
Leia estados, permissões, parecer, motor de jurisdições, contestação e serviço de transições.

## Guardas obrigatórias
- evento validado;
- identidade verificada;
- confirmações 2-de-3 completas;
- prazo de contestação encerrado;
- nenhuma contestação aberta;
- documentos completos;
- revisão humana concluída quando exigida;
- parecer `APPROVE`;
- escolha de portabilidade registrada;
- destino permitido pela jurisdição;
- guardião e subconta custodial verificados quando menor;
- parcela ainda não executada.

## Execução
- gerar recibo de portabilidade inteiramente simulado;
- registrar origem/destino fictícios mascarados;
- registrar valor/percentual ilustrativo;
- garantir uma única execução por parcela;
- usar transação e chave de idempotência;
- se qualquer guarda falhar, não executar e apresentar código de motivo;
- registrar auditoria antes/de forma atômica com o resultado.

## Restrições
Não chamar blockchain, banco, carteira real ou custodiante real. Não usar `setTimeout` ou simular sucesso antes da persistência.

## Testes
Todas as guardas, destino proibido, contestação concorrente, duas chamadas simultâneas, retry idempotente e tentativa duplicada.

## Critério de aceite
Nenhuma portabilidade ocorre fora das regras e no máximo um recibo simulado é criado por parcela. Pare.
