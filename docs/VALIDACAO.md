> **Histórico da versão 0.2.0.** Estes resultados não certificam a versão 0.3. Consulte [VALIDACAO_0.3.md](VALIDACAO_0.3.md) para a execução atual.

# Validação da entrega — Legado 0.2.0

Verificação concluída em **4 de dezembro de 2026**, sobre a revisão preparada a partir do commit `1a7c9ecadd8b5c6ee5bc2f437e8143737420212d`.

## Resultado geral

| Verificação | Resultado |
| --- | --- |
| TypeScript da API, domínio e testes | Aprovado: `npm run typecheck` |
| TypeScript da interface | Aprovado: `npm run typecheck:web` |
| Build de produção | Aprovado: `npm run build:web` |
| Suíte completa em PostgreSQL descartável | **78 testes aprovados em 31 suítes; 0 falhas, 0 ignorados** |
| Atualização SQL da base anterior | Aprovada, incluindo reaplicação sem duplicação e preservação dos dados |
| Verificação de espaços/conflitos no diff | Aprovada: `git diff --check` |
| Inspeção de interface no navegador | Executada em desktop e viewport de 390 × 844 pixels |

Ambiente de execução dos testes: Node.js **24.22.3** e PostgreSQL **18.7**, em banco local temporário. Nenhum teste de integração foi executado contra o banco da aplicação publicada. A versão da entrega não foi publicada na Vercel nem enviada ao GitHub.

O build final gerou JavaScript de 319,54 kB (93,16 kB gzip) e CSS de 34,40 kB (7,90 kB gzip). Esses números descrevem os arquivos gerados, não uma medição de tempo de carregamento ou uma nota de desempenho.

## O que os testes demonstram

- Uma jornada iniciada pelo cadastro chega ao resgate pela API: abertura do evento, documento, conferência, notificação, resposta neutra, identidade, duas confirmações, prazo, parecer, escolha e execução. O teste não força estados por SQL para completar essa jornada.
- A parcela de Rafael, com 20.000 créditos, resulta em penalidade fictícia de 400 e líquido de 19.600; uma repetição idempotente recupera a mesma execução.
- O prazo ainda aberto, a ausência de quórum, a identidade não verificada, a contestação e a falta de representação são bloqueios efetivos.
- A solicitação humana de documentos é preservada. Documento complementar e nova decisão são necessários quando a contestação exige mais evidências.
- Confirmações repetidas da mesma pessoa não contam como pessoas distintas. Operações concorrentes respeitam unicidade, versão e transação.
- O titular de outra estrutura e o beneficiário de outra solicitação não obtêm autorização apenas por possuir o mesmo papel. O auditor permanece restrito à leitura.
- Alterações dos atributos de um beneficiário não reescrevem os snapshots já registrados.
- Os parâmetros de uma regra antiga não podem ser editados. Uma nova jurisdição com o mesmo formato de parâmetros pode ser carregada e avaliada; regra ausente continua bloqueada.
- Alterar ou reiniciar uma família não muda a outra sessão, a outra família ou os dados legados de `public`.
- O relógio de teste é restrito ao analista, isolado por sessão e auditado.
- A limpeza manual respeita inatividade e locks, preserva schemas não vinculados e não remove dependências externas por `CASCADE`.
- A suíte destrutiva não utiliza `DATABASE_URL` como alternativa e recusa o mesmo destino da aplicação.
- `ATUALIZAR_BANCO.sql` atualiza a base 001–005, registra 006–008, mantém os dados existentes e pode ser reaplicado.

## Inspeção visual e de interação

No navegador foram conferidos a entrada por família e perfil, o painel de caso contestado, a emissão e persistência de um parecer solicitando documentos, a confirmação de reinício, o cadastro ativo e o histórico. Foram verificados a atualização da navegação após mudança de perfil e o encaminhamento do titular para a revisão do cadastro.

A versão responsiva foi observada em um iframe com viewport de **390 × 844** na mesma aplicação. O formulário não apresentou transbordamento horizontal. O teste identificou e corrigiu o empilhamento do seletor de estrutura e de seu botão, além do nome acessível do menu móvel. O menu abriu, navegou e recolheu como esperado.

Nenhum erro originado na aplicação apareceu nos logs de navegador consultados durante esses percursos. Isso não substitui monitoramento contínuo.

## Limites da verificação

- A inspeção móvel usou um viewport estreito no navegador, não aparelhos físicos ou uma matriz de Safari/Firefox/Android/iOS.
- Não foi feita certificação formal de acessibilidade, auditoria de invasão, teste de carga ou medição Lighthouse.
- A publicação, as credenciais e as permissões do PostgreSQL do usuário precisam ser conferidas na atualização. O banco deve permitir criar os schemas da demonstração.
- O preenchimento inicial de snapshots protege os dados a partir da migração; não recupera atributos antigos já sobrescritos antes da correção.
- O protótipo continua sem autenticação real, documentos reais, biometria, mensageria, custódia ou movimentação financeira. Os limites jurídicos permanecem descritos em `limites-e-revisao-humana.md`.
