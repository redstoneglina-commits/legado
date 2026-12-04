# PROMPT 21 — Registro e tratamento de contestação

## Responsabilidade única
Implementar a abertura, acompanhamento e resolução humana de contestação. Não implementar a escolha nem a execução de portabilidade/resgate.

## Pré-condições
Leia contexto, regras A/B, estados e permissões.

## Funcionalidades
- beneficiário ou ator autorizado registra contestação com categoria e justificativa sintética;
- registrar data/hora, ator e parte contestada;
- mudar o caso para estado contestado;
- bloquear imediatamente qualquer execução pendente;
- permitir anexar apenas referência a evidência fictícia;
- encaminhar a analista/revisor autorizado;
- registrar resolução humana, justificativa e resultado;
- preservar contestação e decisão no histórico.

## Regras
- Prazo de contestação vem da jurisdição da estrutura e da versão congelada no caso.
- Uma contestação aberta bloqueia todas as parcelas afetadas.
- Beneficiário ou executor não pode apagar ou resolver a própria contestação.
- Uma resolução humana não deve reescrever versões antigas do registro.
- Se a contestação ocorrer antes do commit de execução, a execução deve falhar.
- Se ocorrer depois de execução confirmada, não realizar reversão automática; registrar e encaminhar para revisão humana.

## Restrições
Não fazer julgamento jurídico automático. Não permitir que IA decida quem tem razão. Não executar transferência.

## Testes
Contestação dentro do prazo, fora do prazo, duplicada, contestação simultânea com execução, ator não autorizado e resolução humana auditada.

## Critério de aceite
Uma contestação aberta impede a execução de forma verificável no servidor/domínio. Pare.
