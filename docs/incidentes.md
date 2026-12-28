# Registro de incidentes do harness

Cada entrada: o que aconteceu, a mudança no harness que impede a repetição e o hash do commit.

## 1. Gates não viam violações em pacotes externos (G4/G6/G7)

**O que aconteceu.** Na primeira rodada do `kit-gates/`, as regras G4 (prisma), G6 (express/multer)
e G7 (openai) saíram como `fora do formato`: só o knip (G10) e o scanner de PrismaClient (G12)
acusavam os arquivos plantados. O `dependency-cruiser` estava com `exclude: { path: 'node_modules' }`,
o que removia do grafo os nós de `@prisma/client`, `express` e `openai` — então as arestas até eles
nunca casavam com as regras. As regras entre arquivos internos (G8, G9, G4-b) funcionavam; só as que
apontam para pacotes do `node_modules` ficavam mudas.

**Mudança no harness.** Removi o `exclude` de node_modules de `.dependency-cruiser.cjs`, mantendo só
`doNotFollow` (registra a aresta até o pacote externo sem percorrer suas dependências). As três regras
passaram a barrar. É o tipo de furo que o enunciado alerta: uma opção errada desliga uma regra sem aviso.

**Commit.** `64cd340`

## 2. Segunda worktree subia nas mesmas portas e o `down` matava a primeira cópia

**O que aconteceu.** A `copia-b` subiu com as portas 4000/5173 — idênticas às da `copia-a`. O
`free-port` testava só `127.0.0.1` (IPv4), mas a API e o Vite escutam em IPv6 (`::`/`::1`), então ele
achava a porta livre. Pior: como a `copia-b` gravou no `state.json` as portas 4000/5173, o `down.sh`
dela — que tinha um fallback `lsof -ti tcp:<porta> | kill` — matou os processos da `copia-a`. Uma cópia
derrubando a outra, exatamente o que o isolamento deveria impedir.

**Mudança no harness.** `free-port` passou a sondar por conexão em IPv4 **e** IPv6 (detecta servidor em
qualquer stack), e o `down.sh` deixou de matar por porta: agora mata só o PID guardado no `state.json`
daquela cópia e seus descendentes (o listener real é filho do `nohup`). Com portas distintas por cópia,
não há mais sobreposição nem morte cruzada.

**Commit.** `e1aeadf`

## 3. Os gates escreviam no worktree e sujavam a árvore para o kit

**O que aconteceu.** O orquestrador roda `vitest` com `--reporter=json --outputFile=.data/vitest-report.json`.
O `kit-gates/verificar.sh` exige `git status` limpo antes de rodar e confere que a árvore volta limpa
depois de cada violação. Um artefato de gate versionável (ou não ignorado) deixaria a árvore suja e faria
o kit se recusar a rodar, além de poluir os commits dos agentes.

**Mudança no harness.** Toda a saída de execução das cópias e dos gates foi concentrada em `.data/`
(estado, logs, relatório do vitest, uploads) e `.data` entrou no `.gitignore` junto com a criação dos
scripts de ambiente e do hook. A árvore fica limpa entre as rodadas do kit.

**Commit.** `9505897`
