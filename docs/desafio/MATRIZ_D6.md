# Rastreabilidade — D-6 Cartório digital

Fonte primária: imagens do enunciado reenviado; guia de apoio [06-guia.md](06-guia.md), revisão 28/10/2026. Ferramentas do guia são sugestões. As regras e dados são fictícios. Estado “implementado” indica código identificado ou acrescentado, não aceitação ponta a ponta.

| Requisito do enunciado | Caminho na aplicação | Estado na 0.3 / aceite |
|---|---|---|
| Jornada titular, beneficiário, assessor, estrutura em dois países | Portal, registro, casos, atendimento | Implementado; percorrer ambos os cenários e um próprio |
| Protótipo das telas, comunicações e tabela de regras | Pessoas, comunicação, jurisdições | Implementado; renderizar e verificar todos os perfis |
| Cadastro de beneficiários, percentuais e instruções | Registro, histórico | Implementado; validações puras aprovadas; verificar transações |
| Alterações e histórico | Registro/versionamento, trilha | Implementado; teste de integração de snapshots e revogação |
| Localizar beneficiário que desconhecia investimento | Comunicação neutra, protocolo, atendimento assistido | Implementado; testar recebimento, busca e privacidade |
| Comunicação do evento e comprovação | Caso, evidências e documentos | Implementado; anexar e revisar textos; verificar integração |
| Identidade, vínculo, documentos e prova simulada | Atendimento, identidade, anexos | Implementado; testar identidade não verificada e dados bloqueados |
| Confirmações de mais de uma pessoa e quórum 2 de 3 | Registro de contatos e módulo de confirmações | Implementado; testar distintos, duplicados e simultâneos |
| Duas jurisdições e conflitos de residência | Regras, caso, parecer | Testes puros aprovados; testar A e B na jornada |
| Parecer que aprova, nega ou pede documentos, com motivo | Compliance e pendências | Implementado; conferir diferenciação A/B e revisão humana |
| Portabilidade ou resgate, penalidade calculada | Escolha do beneficiário e execução | Implementado como simulação; conferir guardas e cálculo |
| Trilha: quem, quando, regra e execução | Auditoria, versionamento | Implementado; conferir evento, estados, privacidade e reconstrução |
| Estados, transições, testes e documento de limites (níveis técnicos) | Serviços, testes, docs | Implementado; 24 testes puros executados, suíte DB pendente |
| Menor, conflito, recebimento local proibido (missão geral) | Guarda, contestação, motor | Implementado; validar casos e autorização no banco |
| Prazo de contestação e revogação (difícil) | Casos, relógio, registro | Implementado no escopo pré-execução; validar concorrência |
| Guardiões substituíveis (difícil) | Diretório e revisão de representação | Caminhos ampliados; validar revogação de acesso e exceções após decisão |
| Novo país sem reprogramar (difícil) | Cadastro de regras pelo analista e catálogo do registro | Motor e validador aprovados; integração e tela a validar |
| Saídas ligadas ao mercado secundário D-9 (difícil) | Saídas simuladas no D-6 | NÃO ENTREGUE integração D-9; contrato ausente |
| Nenhuma transferência fora das regras (difícil) | Guardas, transações, idempotência e testes | Implementado; reexecutar testes de concorrência em banco isolado |
| Limites tecnológicos/jurídicos e uso de sintéticos | Avisos e documentação | Documentado; não alegar validação legal |

**Critério de liberação:** nenhuma jornada interrompida ou acesso indevido, migration compatível e suíte integral aprovada em ambiente independente. O objetivo do projeto é nível médio com recursos avançados, não alegação de nível difícil completo.
