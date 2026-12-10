#!/usr/bin/env bash
# Applies the repository migrations and runs the club-post injection tests.
# The tests fail while an author can move a club post onto a club they do not
# belong to. They pass once that move is rejected and the victim feed is unchanged.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DB_NAME="bowtrix_club_post_injection"
export PGHOST="${PGHOST:-/var/run/postgresql}"
export PGUSER="${PGUSER:-postgres}"

dropdb --if-exists "$DB_NAME"
createdb "$DB_NAME"

psql -v ON_ERROR_STOP=1 -d "$DB_NAME" -f "$ROOT/supabase/tests/club_post_injection/bootstrap.sql"

for migration in "$ROOT"/supabase/migrations/*.sql; do
  echo "Applying $(basename "$migration")"
  psql -v ON_ERROR_STOP=1 -d "$DB_NAME" -f "$migration"
done

psql -v ON_ERROR_STOP=1 -d "$DB_NAME" -f "$ROOT/supabase/tests/club_post_injection/club_post_injection.test.sql"
echo "club post injection tests passed"
