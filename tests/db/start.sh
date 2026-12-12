#!/usr/bin/env bash
# Starts a throwaway Postgres + PostgREST, applies the Supabase stub and the real migration.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PGBIN="$(ls -d /usr/lib/postgresql/*/bin | head -1)"
DATA="${PGTEST_DIR:-/tmp/sadhana-pg}"
PORT="${PGTEST_PORT:-54329}"
REST_PORT="${PGTEST_REST_PORT:-3399}"
JWKS="$HERE/test-jwks.json"   # Supabase verifies Logto tokens against its JWKS; PostgREST does the same here
POSTGREST="${POSTGREST_BIN:-/home/claude/pgtest/postgrest}"

if [ ! -d "$DATA" ]; then
  mkdir -p "$DATA" && chown postgres "$DATA"
  su postgres -c "$PGBIN/initdb -D $DATA -A trust >/dev/null"
fi
su postgres -c "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp' -l $DATA/log -w start" >/dev/null || true
PSQL="su postgres -c"
$PSQL "$PGBIN/psql -h /tmp -p $PORT -qAt -c \"drop database if exists sadhana\"" >/dev/null
$PSQL "$PGBIN/psql -h /tmp -p $PORT -qAt -c \"create database sadhana\"" >/dev/null
run() { su postgres -c "$PGBIN/psql -h /tmp -p $PORT -d sadhana -v ON_ERROR_STOP=1 -q -f $1"; }
run "$HERE/supabase_stub.sql"
run "$ROOT/supabase/migrations/20261211000000_init.sql"
run "$ROOT/supabase/migrations/20261211000000_init.sql"   # second run proves it is idempotent
cat > /tmp/postgrest.conf <<CONF
db-uri = "postgres://authenticator:pgtest@127.0.0.1:$PORT/sadhana"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "@$JWKS"
server-port = $REST_PORT
db-max-rows = 1000
CONF
pkill -f "postgrest /tmp/postgrest.conf" 2>/dev/null || true
setsid -f "$POSTGREST" /tmp/postgrest.conf >/tmp/postgrest.log 2>&1 </dev/null
for i in $(seq 1 30); do curl -sf "http://127.0.0.1:$REST_PORT/" >/dev/null && break; sleep 0.5; done
echo "ready: postgres :$PORT  postgrest :$REST_PORT"
