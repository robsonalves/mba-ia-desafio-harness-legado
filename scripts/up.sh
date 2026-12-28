#!/usr/bin/env bash
# Sobe o Balcão inteiro (API + worker + front) a partir de um clone limpo,
# com banco migrado e seed carregada, isolado por worktree. Idempotente.
set -euo pipefail

ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"

ID=$(printf '%s' "$ROOT" | shasum | cut -c1-8)
DATA="$ROOT/.data"
UPLOAD_DIR="$DATA/uploads"
STATE="$DATA/state.json"

PG_PROJECT="balcao-pg"       # nome de projeto FIXO: um Postgres para todas as cópias
PG_PORT=5544                 # porta de host fixa do Postgres compartilhado
PG_USER=balcao
PG_PASS=balcao
DB_NAME="balcao_${ID}"
DB_URL="postgresql://${PG_USER}:${PG_PASS}@localhost:${PG_PORT}/${DB_NAME}"

mkdir -p "$UPLOAD_DIR"

# Hook de pre-commit ativo sem passo extra.
git config core.hooksPath .githooks

alive() { [ -n "${1:-}" ] && kill -0 "$1" 2>/dev/null; }
json() { grep -o "\"$1\"[: ]*[^,}]*" "$STATE" 2>/dev/null | head -1 | sed 's/.*: *//; s/[" ]//g'; }

# --- se tudo já está no ar, é idempotente: não reinicia e não duplica a seed ---
if [ -f "$STATE" ]; then
  A=$(json apiPid); W=$(json workerPid); F=$(json frontPid)
  if alive "$A" && alive "$W" && alive "$F"; then
    API_PORT=$(json apiPort); FRONT_PORT=$(json frontPort)
    ensure_seed_only=1
  fi
fi

echo "== Balcão up (cópia ${ID}) =="

# Dependências (npm ci respeita o lockfile).
[ -d node_modules ] || npm ci --silent
[ -d api/node_modules ] || (cd api && npm ci --silent)
[ -d web/node_modules ] || (cd web && npm ci --silent)

# Postgres compartilhado, idempotente, com nome de projeto fixo.
docker compose -p "$PG_PROJECT" up -d >/dev/null
echo "aguardando Postgres..."
until docker compose -p "$PG_PROJECT" exec -T db pg_isready -U "$PG_USER" >/dev/null 2>&1; do sleep 1; done

# Banco desta cópia.
EXISTS=$(docker compose -p "$PG_PROJECT" exec -T db psql -U "$PG_USER" -tAc \
  "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" 2>/dev/null | tr -d '[:space:]' || true)
if [ "$EXISTS" != "1" ]; then
  docker compose -p "$PG_PROJECT" exec -T db psql -U "$PG_USER" -c "CREATE DATABASE ${DB_NAME}" >/dev/null
fi

# Client + migrations + seed (seed é idempotente).
(cd api && DATABASE_URL="$DB_URL" npx prisma generate >/dev/null 2>&1)
(cd api && DATABASE_URL="$DB_URL" npx prisma migrate deploy >/dev/null)
(cd api && DATABASE_URL="$DB_URL" npx tsx prisma/seed.ts >/dev/null)

if [ "${ensure_seed_only:-0}" = "1" ]; then
  echo ""
  echo "Balcão já estava no ar (cópia ${ID}):"
  echo "  API   : http://localhost:${API_PORT}"
  echo "  Front : http://localhost:${FRONT_PORT}"
  echo "  Banco : ${DB_NAME} (Postgres compartilhado em localhost:${PG_PORT})"
  echo "  Anexos: ${UPLOAD_DIR}"
  exit 0
fi

# Reinício limpo: derruba o que esta cópia tiver deixado vivo.
bash "$ROOT/scripts/down.sh" --quiet || true

# Portas desta cópia (livres a partir de 4000 / 5173).
API_PORT=$(node scripts/env/free-port.mjs 4000)
FRONT_PORT=$(node scripts/env/free-port.mjs 5173 --skip="$API_PORT")

# API
(cd api && DATABASE_URL="$DB_URL" PORT="$API_PORT" JWT_SECRET=dev-secret AI_MODE=fake \
  UPLOAD_DIR="$UPLOAD_DIR" CORS_ORIGIN="http://localhost:${FRONT_PORT}" \
  nohup node --import tsx src/main.ts > "$DATA/api.log" 2>&1 &
  echo $! > "$DATA/api.pid")
API_PID=$(cat "$DATA/api.pid")

# Worker (processo separado)
(cd api && DATABASE_URL="$DB_URL" AI_MODE=fake TRIAGE_INTERVAL_MS=2000 \
  nohup node --import tsx src/jobs/triage-worker.ts > "$DATA/worker.log" 2>&1 &
  echo $! > "$DATA/worker.pid")
WORKER_PID=$(cat "$DATA/worker.pid")

# Front (Vite) apontando para a API desta cópia
(cd web && VITE_API_URL="http://localhost:${API_PORT}" \
  nohup node node_modules/vite/bin/vite.js --port "$FRONT_PORT" --strictPort > "$DATA/web.log" 2>&1 &
  echo $! > "$DATA/web.pid")
FRONT_PID=$(cat "$DATA/web.pid")

cat > "$STATE" <<EOF
{
  "id": "${ID}",
  "db": "${DB_NAME}",
  "dbUrl": "${DB_URL}",
  "uploadDir": "${UPLOAD_DIR}",
  "pgProject": "${PG_PROJECT}",
  "apiPort": ${API_PORT},
  "frontPort": ${FRONT_PORT},
  "apiPid": ${API_PID},
  "workerPid": ${WORKER_PID},
  "frontPid": ${FRONT_PID}
}
EOF

# Espera a API responder.
echo "aguardando API..."
for _ in $(seq 1 30); do
  if curl -fsS "http://localhost:${API_PORT}/api/health" >/dev/null 2>&1; then break; fi
  sleep 1
done

echo ""
echo "Balcão no ar (cópia ${ID}):"
echo "  API   : http://localhost:${API_PORT}"
echo "  Front : http://localhost:${FRONT_PORT}"
echo "  Banco : ${DB_NAME} (Postgres compartilhado em localhost:${PG_PORT})"
echo "  Anexos: ${UPLOAD_DIR}"
