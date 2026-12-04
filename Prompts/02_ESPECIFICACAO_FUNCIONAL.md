# PROMPT 02 — Especificação funcional do D-6

## Responsabilidade única
Converter o desafio D-6 em requisitos funcionais e critérios de aceite. **Não programar.**

## Pré-condições
Leia `00_CONTEXTO_GERAL.md` e o relatório aprovado de `01_AUDITORIA_REPOSITORIO.md`.

## Arquivo permitido
Criar ou atualizar somente `docs/product/requisitos-d6.md`. Criar as pastas necessárias, sem alterar outros arquivos.

## Conteúdo obrigatório
1. Objetivo e limites do protótipo.
2. Atores: titular, beneficiário, pessoa de confiança, assessor/operador, analista, guardião, executor e auditor.
3. Cadastro de beneficiários: identificação sintética, percentuais, instruções, validações e duplicidade.
4. Histórico e revogação: novas versões, preservação das versões antigas e snapshot do registro na abertura do caso.
5. Comunicação do evento: quem informa, como a evidência é recebida e como a estrutura inicia o fluxo.
6. Jornada de beneficiário que não sabia do investimento: canal de contato, código de referência, atendimento assistido e proteção de informações antes da verificação.
7. Verificação: evidência do evento, documento sintético, prova de identidade simulada e revisão humana.
8. Confirmações: 2 de 3 pessoas de confiança distintas, sem duplicidade e sem autoconfirmação.
9. Contestação: prazo, registro, bloqueio e resolução humana.
10. Motor de jurisdições: jurisdição da estrutura, jurisdição do beneficiário, regra e versão aplicadas.
11. Parecer: `APPROVE`, `REJECT` ou `REQUEST_DOCUMENTS`, com justificativa e pendências.
12. Menor e guardião: restrição de recebimento direto e representação simulada.
13. Saídas: portabilidade ou resgate com penalidade fictícia.
14. Auditoria: ator, papel, ação, instante, estado anterior/novo, versão da regra e identificador de correlação.
15. Requisitos não funcionais: permissões no servidor, idempotência, concorrência, privacidade, acessibilidade e mensagens claras.
16. Fora do escopo: leis reais, certidões reais, biometria real, notificações reais, dinheiro/ativos reais, custódia real, execução por inatividade e mercado secundário D-9.
17. Critérios de aceite objetivos e verificáveis.
18. Matriz de rastreabilidade: requisito do D-6 → módulo → teste → evidência na demo.

## Regras
- Separe requisitos explícitos do enunciado de decisões de produto propostas pela equipe.
- Não invente regra jurídica real.
- Não defina ainda tecnologias, endpoints ou nomes de tabelas.
- Se houver conflito entre fontes, prevalece o edital.
- Não inclua funcionalidade sem critério de aceite.

## Conclusão
Entregue o documento e liste somente as ambiguidades que impedem a implementação. Aguarde aprovação.
