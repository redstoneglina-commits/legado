# PROMPT 28 — Carga dos dados sintéticos de demonstração

## Responsabilidade única
Criar os dados de demonstração das famílias Oliveira e Nascimento, conforme o regulamento aprovado. Não implementar novas regras nem fluxos.

## Pré-condições
Leia `docs/domain/regras-jurisdicoes-e-casos.md` e o modelo de dados aprovado.

## Dados
- criar titulares, beneficiários, versões de registro, pessoas de confiança, jurisdições e casos;
- incluir as duas versões de cada registro;
- incluir os estados de demonstração necessários: pendente, aprovado, contestado, menor com guardião, resgate e portabilidade;
- usar exclusivamente identificadores, nomes, e-mails e contatos sintéticos;
- marcar todos os dados com `DEMO`/`SYNTHETIC`.

## Segurança
- não usar CPF, RG, passaporte, telefone, endereço ou e-mail real;
- não copiar dados de clientes ou pessoas conhecidas;
- não incluir segredos em fixtures;
- não carregar dados fictícios em produção sem um mecanismo explícito de ambiente demo.

## Regras
- percentuais de cada versão devem somar 100%;
- cada titular tem três testemunhas distintas;
- casos devem apontar para versões corretas do registro e das regras;
- os estados de exemplo precisam ser alcançáveis por fluxo legítimo ou marcados como fixture de demonstração com explicação.

## Testes
Verificar integridade das fixtures, soma de percentuais, unicidade de IDs e ausência de dados não sintéticos.

## Critério de aceite
A demo abre com cenários prontos e reproduzíveis. Pare.
