# PROMPT 22 — Beneficiário menor e guardião

## Responsabilidade única
Implementar as regras de representação do beneficiário menor de idade. Não implementar a transferência custodial em si.

## Pré-condições
Leia regulamento fictício, requisitos, modelo de dados e estados.

## Funcionalidades
- marcar beneficiário como menor no cenário fictício;
- associar guardião sintético;
- registrar evidência textual fictícia de representação;
- permitir revisão por operador/analista;
- bloquear escolha/execução até guardião verificado e revisão humana concluída;
- apresentar motivo do bloqueio;
- manter histórico da relação de representação.

## Regras
- Menor não recebe diretamente em carteira pessoal.
- Destino permitido deve ser subconta custodial simulada conforme regra fictícia aplicável.
- Ausência de guardião ou divergência bloqueia.
- Guardião não pode alterar percentuais do titular nem confirmar em nome de pessoas de confiança.
- A funcionalidade de guardião substitutivo pode ficar documentada como extensão difícil, salvo se o usuário aprovar sua implementação.

## Restrições
Não solicitar documentos reais. Não fazer verificação legal real de guarda. Não criar conta financeira.

## Testes
Menor sem guardião, guardião pendente, guardião verificado, divergência, adulto sem guardião e tentativa de execução antes da revisão.

## Critério de aceite
O sistema bloqueia qualquer recebimento direto do menor e exige guardião/revisão conforme as regras fictícias. Pare.
