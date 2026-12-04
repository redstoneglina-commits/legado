# PROMPT 19 — Motor determinístico de jurisdições

## Responsabilidade única
Implementar a avaliação determinística das regras fictícias A/B. Não criar o parecer final nem executar operações.

## Pré-condições
Leia o regulamento fictício aprovado, arquitetura, modelo de dados e máquina de estados.

## Entradas
- jurisdição da estrutura;
- jurisdição de residência do beneficiário;
- idade/faixa etária fictícia;
- tempo de investimento em meses completos;
- tipo de saída pretendida, quando aplicável;
- versão do registro e versão das regras congeladas no caso.

## Regras
- Jurisdição da estrutura determina confirmações, prazo de contestação, revisão de analista e penalidade.
- Jurisdição do beneficiário determina destinos permitidos para portabilidade.
- Menor acrescenta exigência de guardião e revisão humana.
- O motor usa somente regras versionadas cadastradas.
- Resultado deve ser reproduzível para as mesmas entradas e versões.
- Regra ausente ou jurisdição desconhecida gera pendência/revisão; nunca usar regra padrão permissiva.
- Registrar código da regra, versão, parâmetros e razões.
- O motor não usa LLM nem chamada externa para decidir.

## Arquitetura
Preferir regras declarativas/configuráveis para que novas jurisdições possam ser adicionadas no futuro por dados e testes, mas implemente somente Lúmina e Brumália neste MVP. Não criar editor visual de jurisdições.

## Restrições
Não emitir parecer final, não alterar dados do beneficiário, não calcular uma execução real e não declarar aconselhamento jurídico.

## Testes
A→A, A→B, B→A, B→B; adulto/menor; investimento antes e depois dos limiares; regra ausente; versão antiga vs nova; determinismo.

## Critério de aceite
O motor retorna avaliação explicável e repetível, com versões fixadas e sem decisões generativas. Pare.
