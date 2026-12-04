# Limites do Protótipo, Validade Jurídica e Revisão Humana

## Separação entre Tecnologia, Validade Jurídica e Revisão Humana
1. **Integridade técnica ≠ validade jurídica:** hashes SHA-256 simulados verificam apenas se um texto sintético foi alterado após recebimento; não provam autenticidade cartorial nem veracidade jurídica.
2. **Regras fictícias:** `LUMINA_A` e `BRUMALIA_B` são criações didáticas e não representam legislação sucessória, tributária ou regulatória de nenhum país real.
3. **Revisão humana obrigatória:** menor de idade (`Júlia`), contestação (`Pedro`), divergência documental, regra não mapeada (`fail-closed`) e todos os casos em `BRUMALIA_B` exigem decisão humana registrada por `ANALYST`.

## O que foi implementado (MVP Nível Médio + Exceções)
- Cadastro, histórico imutável, revogação e snapshot congelado.
- Abertura manual de evento sucessório, validação simulada de evidência e notificação neutra.
- Reivindicação por código de referência para beneficiário desconhecido, verificação simulada de identidade e quórum 2-de-3.
- Motor determinístico A/B, parecer explicável (`APPROVE`/`REJECT`/`REQUEST_DOCUMENTS`), contestação, menor/guardião, portabilidade, resgate com penalidade fictícia e painel de auditoria.

## O que ficou explicitamente fora do escopo
- Leis, certidões, CPF/RG/passaporte, biometria, e-mails/SMS e contas financeiras reais.
- Execução automática por inatividade do titular.
- Cadastro autônomo de novos países pela interface, guardiões substitutivos complexos, mercado secundário (D-9) e blockchain em rede pública.

