# Balcão — guia do agente

Central de chamados: API (Express + Prisma + Postgres) + worker de triagem + front (React + Vite).
Este arquivo é o índice. O detalhe está no `README.md`.

## Subir, derrubar, gates

```bash
./scripts/up.sh      # sobe API + worker + front desta cópia, migra e semeia; idempotente
./scripts/down.sh    # derruba só o que esta cópia iniciou (não mexe no Postgres compartilhado)
npm run gates        # roda todas as verificações; sai != 0 com uma linha "Gx <arquivo>" por violação
```

`up.sh` imprime, daquela cópia: endereço da API, endereço do front, nome do banco e pasta de anexos.
Cada worktree tem portas, banco (`balcao_<hash>`), pasta de anexos (`.data/uploads`) e worker próprios.
O Postgres é um container compartilhado (projeto fixo `balcao-pg`, host `localhost:5544`).
`up.sh` ativa o hook de pre-commit (`git config core.hooksPath .githooks`) sem passo extra.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Regras de camada (gates)

- **G1** zero erro de tipo em `api/` e `web/` (tsc).
- **G2** lint sem erro nem warning; pega variável/import sem uso e `any` (eslint).
- **G3** testes unitários da API (`api/src/**/*.test.ts`) passam (vitest).
- **G4** `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/`.
- **G5** `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/`.
- **G6** `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (inclusive tipo).
- **G7** `openai` só é importado em `api/src/integrations/`.
- **G8** `web/` não importa arquivos de `api/` (inclusive tipo).
- **G9** sem import circular em `api/src/` nem `web/src/`.
- **G10** sem arquivo, export ou dependência sem uso em `api/` e `web/`.
- **G11** (própria) `api/src/domain/` não importa http/services/repositories/integrations/jobs.
- **G12** (própria) `PrismaClient` só é instanciado em `api/src/repositories/prisma.ts`.

## Onde está o detalhe

- Ferramenta de cada gate e como aplicar os exemplos de G11/G12: `README.md` (seção Gates).
- Como as cópias foram isoladas e como as violações foram corrigidas: `README.md` (seção Decisões).
- Registro de incidentes do harness: `docs/incidentes.md`.
- Orquestrador dos gates: `scripts/gates/run.mjs`. Hook: `.githooks/pre-commit`.
