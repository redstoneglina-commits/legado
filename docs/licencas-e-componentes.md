# Inventário de Licenças e Componentes de Terceiros

## Dependências Diretas (`package.json`)
| Pacote | Versão | Uso | Licença Verificada (`package-lock.json`) |
| :--- | :--- | :--- | :--- |
| `pg` | `^8.16.0` | Driver PostgreSQL | `MIT` |
| `react` | `^19.3.1` | Interface web | `MIT` |
| `react-dom` | `^19.3.1` | Renderização DOM React | `MIT` |
| `typescript` | `^5.8.3` | Compilador/typecheck (dev) | `Apache-2.0` |
| `tsx` | `^4.19.4` | Executor TS/testes (dev) | `MIT` |
| `vite` | `^8.4.1` | Bundler frontend (dev) | `MIT` |
| `@vitejs/plugin-react` | `^6.3.1` | Plugin React Vite (dev) | `MIT` |
| `@types/node` | `^22.0.0` | Tipagens Node.js (dev) | `MIT` |
| `@types/pg` | `^8.11.0` | Tipagens `pg` (dev) | `MIT` |
| `@types/react` / `@types/react-dom` | `^19.3.x` | Tipagens React (dev) | `MIT` |

## Observação sobre Dependências Transitivas (`package-lock.json`)
- Das 95 entradas resolvidas no `package-lock.json`, 83 possuem licenças estritamente permissivas (`MIT`, `ISC`, `Apache-2.0`, `BSD-*`, `0BSD`).
- **Ponto para revisão humana:** 12 entradas opcionais de `lightningcss` (dependência opcional de build do `vite@8.4.1`, não incluída no bundle de runtime da aplicação) estão sob **`MPL-2.0`** (copyleft fraco por arquivo).

## Ativos de Terceiros
- **Kit Mascote Lina (`Lina/*.png`, `public/assets/lina/*.png`):** fornecido oficialmente pelo kit do Hacklab Glina 2026 (`Lina_kit_Hacklab_Glina_1.zip` / `LEIA-ME.txt`), com uso autorizado para o projeto do Hacklab preservando proporções e cores originais.

