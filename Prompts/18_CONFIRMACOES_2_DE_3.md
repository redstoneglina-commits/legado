# PROMPT 18 — Confirmações independentes 2 de 3

## Responsabilidade única
Implementar a coleta e validação das confirmações das três pessoas de confiança. Não implementar parecer de compliance.

## Pré-condições
Leia contexto, regulamento A/B, modelo de dados e estados.

## Regras
- Cada titular possui exatamente três contatos de confiança sintéticos cadastrados para o cenário.
- São necessárias duas confirmações positivas de pessoas diferentes.
- Identidade do contato é representada por `witnessId` estável.
- Restrição de unicidade por caso + `witnessId`.
- A mesma pessoa não conta duas vezes, mesmo por canais distintos.
- O beneficiário que reivindica o direito não pode confirmar o próprio pedido.
- Confirmações não substituem documento, verificação de identidade ou revisão humana.
- Uma resposta negativa ou divergente abre sinalização para análise humana.
- Exibir progresso sem expor dados desnecessários.

## Concorrência
Duas confirmações simultâneas devem gerar contagem consistente. Repetição deve ser idempotente. A contagem nunca pode ultrapassar três pessoas distintas.

## Restrições
Não enviar mensagens reais. Não aceitar confirmação de usuário sem papel autorizado. Não executar transferência quando chegar a segunda confirmação; apenas atualizar o requisito de confirmação.

## Testes
0/3, 1/3, 2/3, 3/3; duplicidade; duas chamadas simultâneas da mesma pessoa; beneficiário tentando confirmar; resposta negativa; contato não cadastrado.

## Critério de aceite
A regra 2-de-3 é aplicada no servidor/domínio e fica demonstrável e auditada. Pare.
