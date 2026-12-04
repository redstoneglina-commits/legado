# PROMPT 05 — Plano de arquitetura técnica

## Responsabilidade única
Propor a arquitetura mínima de implementação com base no repositório real e nos documentos de domínio aprovados. **Não programar.**

## Pré-condições
Leia:
- `00_CONTEXTO_GERAL.md`;
- relatório de auditoria;
- requisitos D-6;
- regras A/B e famílias;
- máquina de estados e permissões.

Se algum item estiver ausente, pare.

## Arquivo permitido
Criar ou atualizar somente `docs/architecture/plano-tecnico.md`.

## Tarefas
1. Reafirme a stack confirmada pela auditoria. Não substitua tecnologia sem necessidade comprovada.
2. Desenhe componentes frontend, backend, persistência e serviços de domínio.
3. Defina limites entre:
   - registro de beneficiários;
   - versionamento;
   - eventos sucessórios;
   - evidências;
   - reivindicação e verificação;
   - confirmações 2-de-3;
   - motor de jurisdições;
   - parecer;
   - contestação;
   - escolha e execução simulada;
   - auditoria.
4. Defina como a máquina de estados será a única autoridade para transições.
5. Defina como garantir atomicidade/idempotência da execução.
6. Defina como congelar o snapshot de beneficiários e versões das regras no início do caso.
7. Defina política de dados sintéticos, privacidade e logs.
8. Defina o modo demonstração público sem conta obrigatória, isolado de qualquer modo real.
9. Defina estratégia de testes unitários, integração e fluxos concorrentes.
10. Registre dependências necessárias e licenças conhecidas. Não instale nada.
11. Identifique decisões que dependem do usuário.

## Formato
- diagrama de componentes;
- mapa de responsabilidades;
- fluxos de dados;
- estratégia de persistência;
- estratégia de segurança;
- estratégia de testes;
- ordem de implementação;
- riscos e trade-offs.

## Restrições
Não altere código, configuração, dependências ou banco. Não invente endpoints ou nomes de arquivos como fatos. Aguarde aprovação do plano.
