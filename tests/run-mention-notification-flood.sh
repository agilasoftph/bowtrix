#!/usr/bin/env bash
# Loads every BowTrix migration, then runs the mention-notification spec.
# The spec fails until duplicate mentions collapse and lists longer than 20 are refused.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DB="${BOWTRIX_TEST_DB:-bowtrix_mention_flood}"

if psql -d postgres -c 'SELECT 1' >/dev/null 2>&1; then
  PSQL=(psql -v ON_ERROR_STOP=1)
elif sudo -u postgres psql -d postgres -c 'SELECT 1' >/dev/null 2>&1; then
  PSQL=(sudo -u postgres psql -v ON_ERROR_STOP=1)
else
  echo "PostgreSQL is not reachable. Start it, then run this script again." >&2
  exit 1
fi

run() {
  "${PSQL[@]}" -d "$1" -c "$2"
}

"${PSQL[@]}" -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DB}' AND pid <> pg_backend_pid();" >/dev/null
"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS ${DB};"
"${PSQL[@]}" -d postgres -c "CREATE DATABASE ${DB};"

"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/mention-notification-flood/prelude.sql"

for migration in "$ROOT"/supabase/migrations/*.sql; do
  echo "Applying $(basename "$migration")"
  "${PSQL[@]}" -d "$DB" -f "$migration"
done

# Tables created by the migrations are granted to the API roles the same way
# Supabase's default privileges grant them. Functions are left as the
# migrations revoked them; triggers do not need EXECUTE for the caller.
"${PSQL[@]}" -d "$DB" -c "GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role; GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;"

echo "Running mention notification flood spec"
"${PSQL[@]}" -d "$DB" -f "$ROOT/tests/mention-notification-flood/flood.test.sql"
echo "Mention notification flood spec passed"
