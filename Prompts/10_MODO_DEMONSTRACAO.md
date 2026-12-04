# PROMPT 10 — Modo de demonstração sem login obrigatório

## Responsabilidade única
Criar o acesso de demonstração pronto para o avaliador. Não implementar os fluxos de sucessão em si.

## Pré-condições
Leia o edital, contexto e plano técnico. Confirme a arquitetura de autenticação existente.

## Objetivo
O avaliador deve abrir a demo pública e iniciar um cenário fictício sem criar conta, fornecer dados pessoais, baixar arquivos ou instalar programas.

## Escopo
- botão visível `Entrar na demonstração`;
- seleção de um dos dois cenários fictícios;
- escolha de perfil/ator de demonstração, com indicação visual clara de que é uma simulação;
- dados sintéticos previamente carregados;
- reinício controlado do cenário para repetir a demonstração;
- isolamento entre sessões, se suportado pela arquitetura.

## Segurança
- Não criar bypass de autenticação em ambiente de produção.
- Se houver autenticação real, o modo demo deve ser uma rota/ambiente separado e explicitamente limitado a dados sintéticos.
- Nenhuma ação da demo pode movimentar dinheiro, ativos ou enviar mensagens reais.
- Não permitir que o avaliador acesse dados de outros usuários.
- Não armazenar informações pessoais inseridas pelo avaliador.

## Restrições
Não implementar cadastro de beneficiários, motor de jurisdição, identidade ou execução. Não integrar serviços externos.

## Critério de aceite
Em janela anônima, a pessoa abre a demo, entra num cenário pronto e navega sem login obrigatório. A demo identifica-se como fictícia. Teste isolamento e reinicialização. Pare.
