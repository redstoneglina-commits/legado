# PROMPT 14 — Validação simulada da evidência do evento

## Responsabilidade única
Implementar a conferência simulada da evidência que fundamenta a abertura do evento sucessório. Não implementar identidade do beneficiário.

## Pré-condições
Leia contexto, regras, máquina de estados e modelo de dados.

## Escopo
- apresentar checklist de evidências textuais fictícias, incluindo um atestado de óbito inteiramente simulado;
- marcar documento como recebido, incompleto, inconsistente ou pendente;
- simular uma conferência por operador autorizado;
- permitir resultado `VALIDATED`, `REQUEST_DOCUMENTS` ou `REJECTED`;
- exigir motivo para cada decisão;
- registrar ator, horário, referência e resultado na auditoria.

## Limites
- Evidências devem exibir `DOCUMENTO FICTÍCIO — NÃO VÁLIDO`.
- O atestado de óbito é um texto demonstrativo inventado, sem layout oficial e sem qualquer número de registro real.
- Não aceitar uploads de certidões reais na demo.
- Não afirmar autenticidade jurídica.
- Hash/checksum pode indicar integridade do arquivo após recebimento, nunca provar a verdade do conteúdo.
- Divergência ou dúvida vai para revisão humana.
- Nenhuma aprovação pode disparar execução automaticamente.

## Restrições
Não implementar notificação, identidade, confirmação 2-de-3, parecer ou transferência.

## Testes
Evidência ausente, documento incompleto, inconsistência, operador sem permissão, decisão sem motivo e tentativa de executar com evento não validado.

## Critério de aceite
O evento só avança após a conferência simulada autorizada e auditada. Pare.
