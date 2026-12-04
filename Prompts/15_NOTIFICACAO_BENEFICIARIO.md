# PROMPT 15 — Notificação simulada de beneficiários

## Responsabilidade única
Implementar o registro e a apresentação de notificações simuladas. Não implementar a reivindicação do benefício nem a verificação de identidade.

## Pré-condições
Leia contexto, regras, modelo de dados e estados.

## Jornada
- gerar uma notificação por beneficiário do snapshot;
- usar canal simulado (e-mail/SMS dentro da própria aplicação);
- mostrar o status: preparada, enviada em simulação, entregue em simulação ou falha simulada;
- permitir reenvio controlado sem duplicar evento;
- registrar horário, canal, destinatário mascarado/sintético e resultado;
- oferecer caminho para atendimento assistido por assessor.

## Privacidade
A mensagem inicial deve ser neutra: informar que existe uma comunicação que pode exigir atenção e fornecer referência fictícia. Não revelar saldo, tipo de ativo, instruções do titular ou outros beneficiários antes da verificação de identidade.

## Limites
Não conectar SMTP, WhatsApp, gateway SMS ou serviço externo. Não usar endereços reais. A notificação é apenas uma simulação visual/auditável.

## Restrições
Não validar evidências, não criar claim, não verificar identidade e não liberar informações sensíveis.

## Testes
Notificação sem revelar saldo, reenvio idempotente, falha simulada, canal indisponível e registro de auditoria.

## Critério de aceite
O avaliador consegue ver como o beneficiário seria avisado sem ocorrer envio real. Pare.
