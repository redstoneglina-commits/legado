# PROMPT 16 — Jornada de reivindicação para beneficiário desconhecido

## Responsabilidade única
Implementar a abertura de uma reivindicação pelo beneficiário, inclusive quando ele não sabia que o investimento existia. Não verificar identidade nesta tarefa.

## Pré-condições
Leia contexto, requisitos, estados e modelo de dados.

## Fluxo
- tela pública `Consultar possível benefício`;
- entrada de código de referência sintético recebido na notificação;
- opção de solicitar atendimento assistido se não possuir código;
- criação de solicitação vinculada ao caso sem revelar detalhes;
- confirmação de recebimento com protocolo;
- orientação clara sobre próximas etapas.

## Proteção
Antes da verificação, não confirmar saldo, valor, existência de investimento específico, nome do titular, outros beneficiários ou percentuais. A resposta pública deve ser neutra para evitar exposição de dados.

## Limites
Não implementar busca aberta por nome/CPF real. Não solicitar documentos reais. Não liberar dados patrimoniais. Não executar operações.

## Testes
Código válido, código inválido, código expirado, solicitação sem código, tentativas repetidas e não vazamento de dados antes da identidade.

## Critério de aceite
Uma pessoa fictícia que não sabia do investimento consegue iniciar o contato sem receber informação sensível. Pare.
