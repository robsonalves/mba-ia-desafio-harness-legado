#!/usr/bin/env bash
# Derruba tudo que a subida DESTA cópia iniciou (API, worker, front).
# Não encosta no Postgres compartilhado nem em outras cópias.
set -uo pipefail

ROOT=$(git rev-parse --show-toplevel)
STATE="$ROOT/.data/state.json"
QUIET=0; [ "${1:-}" = "--quiet" ] && QUIET=1
say() { [ "$QUIET" = "1" ] || echo "$@"; }
json() { grep -o "\"$1\"[: ]*[^,}]*" "$STATE" 2>/dev/null | head -1 | sed 's/.*: *//; s/[" ]//g'; }

[ -f "$STATE" ] || { say "nada para derrubar (sem state.json)"; exit 0; }

kill_tree() {
  local pid="$1"
  [ -n "$pid" ] || return 0
  pkill -P "$pid" 2>/dev/null || true
  kill "$pid" 2>/dev/null || true
}

for key in apiPid workerPid frontPid; do
  kill_tree "$(json "$key")"
done

# Fallback por porta (garante que nada ficou escutando).
for key in apiPort frontPort; do
  port=$(json "$key")
  [ -n "$port" ] || continue
  pids=$(lsof -ti tcp:"$port" 2>/dev/null || true)
  [ -n "$pids" ] && kill $pids 2>/dev/null || true
done

say "Cópia $(json id) derrubada (API/worker/front). Postgres compartilhado segue no ar."
rm -f "$STATE"
