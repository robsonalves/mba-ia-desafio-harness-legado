# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em
segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API (o contrato).
- `scripts/`, `kit-gates/`, `.githooks/`: o harness (ambiente, gates e hook).

A porta de entrada curta para agentes é o [`AGENTS.md`](./AGENTS.md).

## Como rodar

**Pré-requisitos:** Node.js 22+ (LTS), Docker com `docker compose`, Git. Nada mais precisa estar
instalado na máquina; o Postgres roda em container.

A partir de um clone limpo, um único comando sobe tudo:

```bash
./scripts/up.sh
```

Ele instala as dependências (`npm ci`, respeitando os lockfiles), sobe um Postgres compartilhado,
cria e migra o banco desta cópia, carrega a seed (idempotente), sobe API, worker e front, e ativa o
hook de pre-commit. Ao final imprime, **daquela cópia**:

- o endereço da **API** (ex.: `http://localhost:4000`);
- o endereço do **front** (ex.: `http://localhost:5173`);
- o **banco** (ex.: `balcao_589b768c`, no Postgres compartilhado em `localhost:5544`);
- a **pasta de anexos** (ex.: `<worktree>/.data/uploads`).

Rodar `./scripts/up.sh` de novo, sem derrubar, é idempotente: reaproveita o que está no ar e não
duplica a seed. Para derrubar só esta cópia (sem afetar outras nem o Postgres compartilhado):

```bash
./scripts/down.sh
```

Para rodar todas as verificações de uma vez:

```bash
npm run gates        # equivale a: node scripts/gates/run.mjs
```

O comando roda tudo sem parar na primeira falha e termina com **uma linha por violação** no formato
`Gx <arquivo>` (para dependência sem uso: `G10 <package.json> <dependência>`), saindo com código
diferente de zero se qualquer regra falhar.

### Duas cópias ao mesmo tempo (worktrees)

```bash
git worktree add ../balcao-b
cd ../balcao-b && ./scripts/up.sh
```

Cada cópia recebe **portas próprias** (API a partir de 4000, front a partir de 5173, procurando a
primeira livre), **banco próprio** (`balcao_<hash do caminho da worktree>` no mesmo Postgres),
**pasta de anexos própria** (`<worktree>/.data/uploads`) e **worker próprio**. O front de cada cópia
fala com a API da sua cópia (`VITE_API_URL`). Um chamado aberto numa cópia não aparece na outra.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

A IA roda em modo **fake** por padrão (classifica por palavras-chave, sem chave). Para usar a OpenAI,
suba com `AI_MODE=openai` e `OPENAI_API_KEY` no ambiente.

## Gates

Um orquestrador (`scripts/gates/run.mjs`) roda cada ferramenta, coleta as violações e normaliza a
saída. Escopo restrito a `api/src`, `web/src` e às pastas fixas — nunca lê `kit-gates/`.

| Regra | O que protege | Ferramenta |
|---|---|---|
| G1 | zero erro de tipo em `api/` e `web/` | `tsc --noEmit` |
| G2 | lint sem erro/warning; variável/import sem uso e `any` | `eslint` (flat + `@typescript-eslint`, `--max-warnings 0`) |
| G3 | testes unitários da API passam | `vitest run` |
| G4 | `http/` não importa `@prisma/client` nem `repositories/` | `dependency-cruiser` |
| G5 | `process.env` só em `config/`; `import.meta.env` só em `web/src/config/` | scanner próprio |
| G6 | `services/` não importa `express`/`multer`/`http/` (inclusive tipo) | `dependency-cruiser` (`tsPreCompilationDeps`) |
| G7 | `openai` só em `integrations/` | `dependency-cruiser` |
| G8 | `web/` não importa `api/` (inclusive tipo) | `dependency-cruiser` (`tsPreCompilationDeps`) |
| G9 | sem import circular | `dependency-cruiser` |
| G10 | sem arquivo/export/dependência sem uso | `knip` |
| **G11** | `domain/` não importa http/services/repositories/integrations/jobs | `dependency-cruiser` |
| **G12** | `PrismaClient` só instanciado em `repositories/prisma.ts` | scanner próprio |

Validação dos gates com o kit do repositório base (commit antes; o kit exige `git status` limpo):

```bash
bash kit-gates/verificar.sh . "npm run gates"        # todas as violações devem sair "barrada"
bash kit-gates/verificar.sh . "npm run gates" G4     # só as da regra G4
```

### Regras próprias (G11 e G12) e seus exemplos de violação

- **G11 — domain é a camada mais baixa.** Motivação: tipos de domínio têm que ficar livres de
  framework e infraestrutura; se o domain pudesse importar service/repositório/http, qualquer camada
  que dependesse dele arrastaria junto a infra e abriria caminho para ciclos. Exemplo de violação:

  ```bash
  cp harness/exemplos-violacao/G11-domain-importa-service/api/src/domain/exemplo-g11.ts.modelo \
     api/src/domain/exemplo-g11.ts
  npm run gates            # acusa: G11 api/src/domain/exemplo-g11.ts
  rm api/src/domain/exemplo-g11.ts
  ```

- **G12 — um único PrismaClient.** Motivação: uma conexão/configuração por processo; o worker de
  triagem instanciava um `PrismaClient` próprio, furando a configuração central do `env`. Exemplo de
  violação:

  ```bash
  cp harness/exemplos-violacao/G12-novo-prisma-client/api/src/services/exemplo-g12.ts.modelo \
     api/src/services/exemplo-g12.ts
  npm run gates            # acusa: G12 api/src/services/exemplo-g12.ts
  rm api/src/services/exemplo-g12.ts
  ```

### Hook de pre-commit

`.githooks/pre-commit` roda os gates de **tipo (G1)** e **lint (G2)** e bloqueia o commit quando
falham. É ativado por `./scripts/up.sh` (`git config core.hooksPath .githooks`), sem passo extra.

## Decisões

**Isolamento entre cópias.** Um Postgres compartilhado sobe com nome de projeto fixo
(`docker compose -p balcao-pg`, host `localhost:5544`) para não conflitar entre worktrees; cada cópia
cria e migra o seu database `balcao_<hash>` (hash curto de `git rev-parse --show-toplevel`). Portas são
escolhidas livres a partir de 4000/5173, sondando IPv4 e IPv6. Anexos vão para `<worktree>/.data/uploads`
(gitignorado). O front recebe `VITE_API_URL` apontando para a API da cópia, e a API recebe `CORS_ORIGIN`
apontando para o front da cópia (endereço fixo que antes travava a segunda cópia). PIDs, portas, banco e
pasta ficam em `<worktree>/.data/state.json`, que o `down.sh` usa para derrubar só a própria cópia.

**Correção das violações que já existiam.** As rotas deixaram de falar com o Prisma/repositórios e
passaram a usar serviços, ligados aos repositórios num único ponto (`services/container.ts`) — assim o
`http/` nunca importa `repositories/` (G4). O `HttpError` saiu do `http/` para `domain/errors.ts`, e o
`attachment-service` deixou de receber o `Request` do Express, recebendo dados simples (G6). O uso do
`openai` na rota foi para `integrations/ai-client.ts` (G7). Todo `process.env`/`import.meta.env` foi
centralizado em `config/env.ts` e `web/src/config/env.ts` (G5). O front ganhou `web/src/domain/ticket.ts`
e parou de importar tipos de `api/` (G8). O ciclo `ticket-service ↔ notification-service` foi quebrado
(G9). Código morto (lodash, `axios`, `utils/legacy-sla.ts`, exports sem uso) foi removido (G10). O worker
passou a usar o `PrismaClient` único (G12). Nada foi suprimido: não há `eslint-disable`/`@ts-ignore` em
`api/src`/`web/src`, e nenhuma pasta fixa ficou fora das verificações.

**Documentação para agentes.** O `CLAUDE.md` antigo mandava rodar comandos que não existiam e fixava
portas; foi reduzido a um ponteiro para o `AGENTS.md`, que virou o índice enxuto (subir/derrubar/gates,
contas, regras de camada e onde está o detalhe).

## Registro de incidentes

Os erros cometidos durante a construção do harness e as mudanças que impedem a repetição estão em
[`docs/incidentes.md`](./docs/incidentes.md).

## Testes

- **Unitários da API** (sem banco): dentro de `api/`, `npm test`.
- **Caixa-preta** (contrato da API, com a cópia no ar): `cd blackbox && npm ci && API_URL=<API da cópia> npm test`.
- **Integração** (exigem banco): continuam em `api/test/integration/`; nenhum critério os cobra.
