#!/usr/bin/env bash
# Loads the product migrations, then runs the order price tests.
# Those tests fail while a signed-in buyer can store a line price or a
# quantity the catalog did not authorize.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DB="${BOWTRIX_TEST_DB:-bowtrix_order_price_test}"

if ! command -v psql >/dev/null 2>&1; then
  echo "psql is required" >&2
  exit 1
fi

sudo -u postgres psql -v ON_ERROR_STOP=1 -X -q -d postgres -c "DROP DATABASE IF EXISTS \"${DB}\";"
sudo -u postgres psql -v ON_ERROR_STOP=1 -X -q -d postgres -c "CREATE DATABASE \"${DB}\";"
sudo -u postgres psql -v ON_ERROR_STOP=1 -X -q -d "$DB" -f "$ROOT/tests/order-client-price/harness.sql"

for migration in "$ROOT"/supabase/migrations/*.sql; do
  echo "apply $(basename "$migration")"
  sudo -u postgres psql -v ON_ERROR_STOP=1 -X -q -d "$DB" -f "$migration"
done

echo "run order_client_price.test.sql"
sudo -u postgres psql -v ON_ERROR_STOP=1 -X -d "$DB" -f "$ROOT/tests/order-client-price/order_client_price.test.sql"
