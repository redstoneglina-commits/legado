# PROMPT 11 — Cadastro e edição de beneficiários

## Responsabilidade única
Implementar o cadastro e a edição da lista de beneficiários do titular, incluindo validações de percentuais. Não implementar histórico avançado, comunicação ou evento sucessório.

## Pré-condições
Leia os requisitos, modelo de dados, estados, arquitetura e fundação visual aprovados.

## Funcionalidades
- adicionar beneficiário fictício;
- editar dados não sensíveis;
- selecionar jurisdição de residência;
- informar percentual;
- registrar instruções do titular;
- remover da versão em edição, sem apagar histórico já persistido;
- exibir resumo da distribuição.

## Validações obrigatórias
- percentuais numéricos e dentro do intervalo permitido;
- soma exatamente 100% antes de ativar/salvar a versão;
- impedir beneficiário duplicado na mesma lista;
- impedir percentuais negativos, nulos ou inválidos;
- apresentar erro claro e indicar o que falta;
- validar no servidor/domínio, não somente na interface.

## Segurança
Usar apenas dados sintéticos no modo demo. Não pedir CPF, passaporte, endereço ou documento real. Não exibir saldo para beneficiário não verificado.

## Restrições
Não implementar versionamento/revogação, notificação, verificação de identidade, parecer ou execução. Não alterar o motor de estados.

## Testes
Soma 100%, soma 99%, soma 101%, duplicidade, percentual negativo, lista vazia e tentativa de contornar validação pela API.

## Critério de aceite
O titular consegue cadastrar e editar uma distribuição válida; nenhuma distribuição inválida é persistida. Pare após relatar arquivos e testes.
