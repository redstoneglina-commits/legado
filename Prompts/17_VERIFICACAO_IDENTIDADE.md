# PROMPT 17 — Verificação simulada da identidade do beneficiário

## Responsabilidade única
Implementar a etapa de verificação de identidade do beneficiário usando somente evidências sintéticas. Não implementar confirmações de pessoas de confiança.

## Pré-condições
Leia contexto, regras, modelo de dados e estados.

## Fluxo
- exibir checklist de identidade fictícia;
- receber referências a documento sintético e prova de vínculo sintética;
- executar uma verificação facial apenas simulada por resultado pré-carregado (`SIMULATED_MATCH`, `SIMULATED_NO_MATCH` ou `SIMULATED_REVIEW`);
- permitir revisão por operador autorizado;
- produzir resultado `VERIFIED`, `REQUEST_DOCUMENTS` ou `REJECTED`;
- explicar os motivos e registrar auditoria.

## Restrições de privacidade
- Não capturar câmera, rosto, vídeo ou áudio.
- Não gerar nem armazenar template biométrico.
- Não usar documento verdadeiro, CPF, RG, passaporte ou certidão real.
- Não declarar que a simulação equivale a KYC real ou prova legal de identidade.
- Não revelar dados patrimoniais antes do resultado autorizado.

## Separações obrigatórias
A identidade verificada não significa que a regra de jurisdição foi aprovada. A autenticidade simulada do documento não autoriza a operação. A autorização depende também das permissões e estados do caso.

## Testes
Resultado positivo, negativo, revisão manual, documento ausente, pessoa não correspondente e acesso não autorizado.

## Critério de aceite
O protótipo demonstra a etapa sem biometria ou documentos reais. Pare.
