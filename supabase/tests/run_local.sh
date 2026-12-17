#!/usr/bin/env bash
# Sobe um Postgres temporário, aplica as migrations e roda os testes de RLS.
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)
DATA=$(mktemp -d); PORT=${PORT:-54329}
"$PGBIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp" -l "$DATA/log" start >/dev/null
trap '"$PGBIN/pg_ctl" -D "$DATA" stop >/dev/null; rm -rf "$DATA"' EXIT
PSQL="psql -h /tmp -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
$PSQL -f tests/00_local_auth_stub.sql
for f in migrations/*.sql; do echo "-> $f"; $PSQL -f "$f"; done
$PSQL -o /dev/null -f tests/10_rls_tests.sql -f tests/20_gestao_tests.sql 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE|ERROR): +//"
