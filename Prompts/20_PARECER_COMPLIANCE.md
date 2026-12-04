# PROMPT 20 — Parecer de compliance explicável

## Responsabilidade única
Implementar a geração e apresentação do parecer a partir dos resultados de verificação, confirmações, jurisdições e contestação. Não executar portabilidade ou resgate.

## Pré-condições
Leia o regulamento fictício, máquina de estados, serviço de transições e motor de jurisdições.

## Resultados possíveis
- `APPROVE`;
- `REJECT`;
- `REQUEST_DOCUMENTS`.

## O parecer deve apresentar
- identificação sintética do caso e beneficiário;
- jurisdição da estrutura e do beneficiário;
- versão de cada regra aplicada;
- fatos considerados;
- requisitos satisfeitos;
- pendências;
- necessidade de revisão humana;
- resultado e justificativa em linguagem clara;
- data e responsável, quando houver decisão humana.

## Regras
- Não aprovar se existir contestação aberta.
- Não aprovar se faltar identidade, confirmação 2-de-3 ou documento exigido.
- Não aprovar se a revisão humana obrigatória estiver pendente.
- Não aprovar se o destino de portabilidade for proibido.
- Não transformar uma regra desconhecida em aprovação.
- Decisão humana deve ter ator, motivo e auditoria.
- A IA generativa não participa da decisão.

## Restrições
Não executar operações. Não permitir que beneficiário altere parecer. Não apagar pareceres anteriores; nova análise gera nova versão.

## Testes
Aprovação válida, pedido de documentos, rejeição, regra B sem analista, contestação aberta, menor sem guardião e jurisdição desconhecida.

## Critério de aceite
Cada parecer é explicável e rastreável, e nenhum resultado isolado dispara execução. Pare.
