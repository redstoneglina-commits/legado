# Cartório Digital — Protótipo D-6 | Hacklab Glina

Protótipo técnico e educacional para o desafio **D-6 (Cartório Digital — Nível Médio)** do Hacklab Glina 2026. Demonstra, com dados **100% sintéticos**, o ciclo completo de registro de beneficiários, versionamento imutável, abertura de evento sucessório com congelamento de snapshot, atendimento neutro a beneficiário que desconhecia o investimento, verificação simulada de identidade, quórum 2-de-3, motor determinístico de jurisdições fictícias (`LUMINA_A` e `BRUMALIA_B`), parecer explicável, contestação, proteção de menor com guardião, portabilidade/resgate simulados e trilha de auditoria.

> **Aviso:** Este protótipo **não** é um cartório real, serviço jurídico, custodiante ou instituição financeira. Todas as regras, jurisdições, documentos e créditos são fictícios.

---

## O que o protótipo faz
1. **Modo Demonstração sem login obrigatório:** entrada direta com sessões isoladas por navegador/aba (`demo_sessions`), troca de perfil fictício (`Titular`, `Beneficiário`, `Guardião`, `Pessoa de Confiança`, `Assessor`, `Analista`, `Executor`, `Auditor`) e reinício controlado.
2. **Cadastro, Versionamento e Revogação:** validação server-side de soma exata = 100%, bloqueio de duplicidade, preservação histórica (`ACTIVE`, `SUPERSEDED`, `REVOKED`, `FROZEN_FOR_CASE`) e bloqueio pós-abertura de caso.
3. **Evento Sucessório, Evidência e Notificação Neutra:** abertura manual (nunca por inatividade) congelando snapshot e versão da regra, conferência simulada de evidência (`DOCUMENTO FICTÍCIO — NÃO VÁLIDO`) e notificação neutra sem expor saldo ou terceiros.
4. **Reivindicação, Identidade e Quórum 2-de-3:** consulta neutra por código de referência, verificação simulada sem biometria real e votação 2-de-3 por `witnessId` distinto com unicidade no banco.
5. **Motor Determinístico de Jurisdições e Parecer:** avaliação 100% determinística (sem IA generativa) das regras `LUMINA_A@1.0.0` e `BRUMALIA_B@1.0.0` e emissão de parecer (`APPROVE`, `REJECT`, `REQUEST_DOCUMENTS`).
6. **Contestação, Menor/Guardião, Portabilidade/Resgate e Auditoria:** bloqueio imediato por contestação, proteção custodial de menor, cálculo exato de penalidade em centavos (`BigInt`) e trilha append-only sem exposição de dados pessoais.

## Tecnologias e Versões
- **Runtime:** Node.js `v24.21.0`, TypeScript `5.8.3`
- **Frontend:** React `19.3.1`, Vite `8.4.1`, CSS próprio com tokens acessíveis
- **Persistência:** PostgreSQL 18 (Neon) via `pg` `8.16.0`
- **Testes:** `node:test` + `tsx` `4.23.15` (57 testes aprovados em 23 suítes)

## Documentação Complementar
- [Como testar a demo e rodar os testes](docs/como-testar.md)
- [Arquitetura e módulos](docs/arquitetura.md)
- [Limites do protótipo, validade jurídica e revisão humana](docs/limites-e-revisao-humana.md)
- [Inventário de licenças e componentes](docs/licencas-e-componentes.md)
- [Declaração de uso de ferramentas de IA](docs/uso-de-ia.md)

