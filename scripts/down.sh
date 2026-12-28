#!/usr/bin/env bash
# Derruba tudo que a subida DESTA cópia iniciou (API, worker, front), matando
# apenas os PIDs guardados no state.json desta cópia e seus descendentes.
# Não encosta no Postgres compartilhado nem em outras cópias.
set -uo pipefail

ROOT=$(git rev-parse --show-toplevel)
STATE="$ROOT/.data/state.json"
QUIET=0; [ "${1:-}" = "--quiet" ] && QUIET=1
say() { [ "$QUIET" = "1" ] || echo "$@"; }
json() { grep -o "\"$1\"[: ]*[^,}]*" "$STATE" 2>/dev/null | head -1 | sed 's/.*: *//; s/[" ]//g'; }

[ -f "$STATE" ] || { say "nada para derrubar (sem state.json)"; exit 0; }

# Mata descendentes antes do processo pai (o listener real é filho do nohup).
kill_tree() {
  local pid="$1"
  [ -n "$pid" ] || return 0
  local child
  for child in $(pgrep -P "$pid" 2>/dev/null); do
    kill_tree "$child"
  done
  kill "$pid" 2>/dev/null || true
}

for key in apiPid workerPid frontPid; do
  kill_tree "$(json "$key")"
done

say "Cópia $(json id) derrubada (API/worker/front). Postgres compartilhado segue no ar."
rm -f "$STATE"
