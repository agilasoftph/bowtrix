#!/usr/bin/env bash
# Apply every product migration, then run the role-escalation spec.
# Exits 0 only when a signed-in member cannot write themselves a privileged
# role or use one to manage another venue. Exits non-zero while the
# vulnerability is present.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${BOWTRIX_TEST_DB:-bowtrix_role_escalation}"

cd "$ROOT"

sudo -u postgres psql -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"${DB}\";"
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"${DB}\";"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB" -f tests/platform_supabase_bootstrap.sql

for migration in supabase/migrations/*.sql; do
  echo "Applying ${migration}"
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB" -f "$migration"
done

sudo -u postgres psql -v ON_ERROR_STOP=1 -d "$DB" -f tests/user_role_privilege_escalation.sql
echo "user_role privilege escalation checks passed"
