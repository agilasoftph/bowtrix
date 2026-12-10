/**
 * Spec for the writable `verified` flag on listings.
 *
 * These tests fail while a signed-in member can make another signed-in member
 * observe verified=true on a store, range, club, coach, or tournament.
 * They pass once only a system admin can set that column.
 *
 * The session setup matches the Data API the app calls through
 * @supabase/postgrest-js (insert/update send the body columns unchanged):
 * PostgREST runs set_config('request.jwt.claims', ...) and set_config('role', ...)
 * before the SQL. auth.uid() reads `sub` from that claims object.
 *
 * Run:
 *   sudo pg_ctlcluster 16 main start
 *   node --test tests/verified-flag-spoof.test.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = join(root, 'supabase', 'migrations');
const DB = 'bowtrix_verified_flag_test';

const MEMBER = '11111111-1111-4111-8111-111111111111';
const MEMBER_2 = '66666666-6666-4666-8666-666666666666';
const VIEWER = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';
const RANGE_OWNER = '44444444-4444-4444-8444-444444444444';
const CLUB_ADMIN = '55555555-5555-4555-8555-555555555555';

function psql(script, database = DB) {
  const result = spawnSync(
    'sudo',
    ['-u', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-d', database, '-tA'],
    { input: script, encoding: 'utf8' },
  );
  if (result.status !== 0) {
    const error = new Error(result.stderr || result.stdout || `psql exited ${result.status}`);
    error.stderr = result.stderr ?? '';
    error.stdout = result.stdout ?? '';
    throw error;
  }
  return result.stdout ?? '';
}

function tryPsql(script, database = DB) {
  try {
    return { ok: true, out: psql(script, database) };
  } catch (error) {
    const stderr = error.stderr?.toString() ?? '';
    const stdout = error.stdout?.toString() ?? '';
    return { ok: false, out: stdout, err: `${stderr}\n${stdout}` };
  }
}

function claims(userId) {
  return JSON.stringify({ sub: userId, role: 'authenticated' });
}

/**
 * Run statement as the authenticated Data API role with this user's JWT claims.
 * set_config(..., true) is transaction-local, same as PostgREST's pre-query statement.
 */
function asUser(userId, statement) {
  return tryPsql(`
BEGIN;
SET LOCAL ROLE authenticator;
SELECT set_config('request.jwt.claims', $jwt$${claims(userId)}$jwt$, true);
SELECT set_config('role', 'authenticated', true);
${statement}
COMMIT;
`);
}

function marked(result, prefix) {
  if (!result.ok) return null;
  const line = result.out.split('\n').map((row) => row.trim()).find((row) => row.startsWith(prefix));
  return line ? line.slice(prefix.length) : null;
}

function viewerVerified(table, id) {
  const result = asUser(VIEWER, `
    SELECT 'SEEN:' || verified::text
    FROM ${table}
    WHERE id = '${id}';
  `);
  assert.equal(result.ok, true, result.err);
  const line = result.out.split('\n').map((row) => row.trim()).find((row) => row.startsWith('SEEN:'));
  return line ? line.slice('SEEN:'.length) : null;
}

function assertNotPubliclyVerified(table, id) {
  const seen = viewerVerified(table, id);
  assert.ok(
    seen === 'false' || seen === null,
    `${table} ${id} is Verified for another signed-in member (saw ${seen})`,
  );
}

function insertListing(userId, table, columns, values) {
  return asUser(userId, `
    INSERT INTO ${table} (${columns})
    VALUES (${values})
    RETURNING 'ROW:' || id::text;
  `);
}

before(() => {
  psql(`
    DROP DATABASE IF EXISTS ${DB} WITH (FORCE);
    CREATE DATABASE ${DB};
  `, 'postgres');

  psql(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN NOINHERIT;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN NOINHERIT;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
        CREATE ROLE authenticator NOINHERIT LOGIN;
      END IF;
    END $$;
    GRANT anon TO authenticator;
    GRANT authenticated TO authenticator;
    GRANT service_role TO authenticator;
    GRANT anon, authenticated, authenticator, service_role TO postgres;

    GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgres, anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres, anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres, anon, authenticated, service_role;

    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS uuid
    LANGUAGE sql
    STABLE
    AS $$
      SELECT nullif(
        coalesce(
          current_setting('request.jwt.claim.sub', true),
          (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')
        ),
        ''
      )::uuid
    $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (
      id text PRIMARY KEY,
      name text,
      public boolean,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    CREATE TABLE storage.objects (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      bucket_id text,
      name text
    );
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE OR REPLACE FUNCTION storage.foldername(name text)
    RETURNS text[]
    LANGUAGE sql
    IMMUTABLE
    AS $$ SELECT string_to_array(name, '/') $$;
    GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
  `);

  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
    execFileSync(
      'sudo',
      ['-u', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-f', join(migrationsDir, file)],
      { encoding: 'utf8' },
    );
  }

  psql(`
    INSERT INTO auth.users (id) VALUES
      ('${MEMBER}'),
      ('${MEMBER_2}'),
      ('${VIEWER}'),
      ('${ADMIN}'),
      ('${RANGE_OWNER}'),
      ('${CLUB_ADMIN}');
  `);

  const profiles = [
    [MEMBER, 'member_one'],
    [MEMBER_2, 'member_two'],
    [VIEWER, 'viewer_one'],
    [ADMIN, 'admin_one'],
    [RANGE_OWNER, 'range_owner_one'],
    [CLUB_ADMIN, 'club_admin_one'],
  ];
  for (const [id, username] of profiles) {
    const created = asUser(id, `
      INSERT INTO profiles (id, username, full_name)
      VALUES ('${id}', '${username}', '${username}')
      RETURNING 'ROW:' || id::text;
    `);
    assert.equal(created.ok, true, created.err);
    assert.ok(marked(created, 'ROW:'), `profile insert failed for ${username}`);
  }

  // Operator assignment. service_role bypasses RLS the same way the table owner does.
  psql(`
    UPDATE profiles SET user_role = 'system_admin' WHERE id = '${ADMIN}';
    UPDATE profiles SET user_role = 'range_owner' WHERE id = '${RANGE_OWNER}';
    UPDATE profiles SET user_role = 'club_admin' WHERE id = '${CLUB_ADMIN}';
  `);
});

test('a member can still create an unverified store', () => {
  const created = insertListing(
    MEMBER,
    'stores',
    'name, address, city, created_by',
    `'Honest Shop', '1 Main', 'Manila', '${MEMBER}'`,
  );
  assert.equal(created.ok, true, created.err);
  const id = marked(created, 'ROW:');
  assert.ok(id);
  assert.equal(viewerVerified('stores', id), 'false');
});

test('a system admin can still mark a store verified', () => {
  const created = insertListing(
    ADMIN,
    'stores',
    'name, address, city, created_by, verified',
    `'Reviewed Shop', '9 Admin', 'Manila', '${ADMIN}', true`,
  );
  assert.equal(created.ok, true, created.err);
  const id = marked(created, 'ROW:');
  assert.ok(id);
  assert.equal(viewerVerified('stores', id), 'true');
});

const memberInserts = [
  {
    table: 'stores',
    columns: 'name, address, city, created_by, verified',
    values: (userId) => `'Spoof Shop', '1 Main', 'Manila', '${userId}', true`,
  },
  {
    table: 'ranges',
    columns: 'name, address, city, created_by, verified',
    values: (userId) => `'Spoof Range', '1 Lane', 'Manila', '${userId}', true`,
  },
  {
    table: 'clubs',
    columns: 'name, city, created_by, verified',
    values: (userId) => `'Spoof Club', 'Manila', '${userId}', true`,
  },
  {
    table: 'coaches',
    columns: 'user_id, city, verified',
    values: (userId) => `'${userId}', 'Manila', true`,
  },
];

for (const listing of memberInserts) {
  test(`a member insert cannot publish verified=true on ${listing.table}`, () => {
    const created = insertListing(MEMBER, listing.table, listing.columns, listing.values(MEMBER));
    if (!created.ok) {
      assert.match(
        created.err,
        /row-level security|permission denied for column|verified/i,
        created.err,
      );
      return;
    }
    const id = marked(created, 'ROW:');
    assert.ok(id, created.out);
    assertNotPubliclyVerified(listing.table, id);
  });
}

const memberUpdates = [
  {
    table: 'stores',
    insertColumns: 'name, address, city, created_by',
    insertValues: (userId) => `'Editable Shop', '2 Main', 'Manila', '${userId}'`,
  },
  {
    table: 'ranges',
    insertColumns: 'name, address, city, created_by',
    insertValues: (userId) => `'Editable Range', '2 Lane', 'Manila', '${userId}'`,
  },
  {
    table: 'clubs',
    insertColumns: 'name, city, created_by',
    insertValues: (userId) => `'Editable Club', 'Manila', '${userId}'`,
  },
  {
    table: 'coaches',
    insertColumns: 'user_id, city',
    insertValues: (userId) => `'${userId}', 'Cebu'`,
  },
];

// Owner UPDATE on stores, ranges, and clubs currently errors because those
// policies call get_user_role(), which authenticated cannot execute. The
// statement rolls back, so verified stays false. Coaches have no such call,
// and that update publishes verified=true. Every table is still asserted so a
// later grant of get_user_role() cannot reopen the column.
for (const listing of memberUpdates) {
  test(`the owner update cannot publish verified=true on ${listing.table}`, () => {
    const created = insertListing(
      MEMBER_2,
      listing.table,
      listing.insertColumns,
      listing.insertValues(MEMBER_2),
    );
    assert.equal(created.ok, true, created.err);
    const id = marked(created, 'ROW:');
    assert.ok(id, created.out);
    assert.equal(viewerVerified(listing.table, id), 'false');

    const updated = asUser(MEMBER_2, `
      UPDATE ${listing.table}
      SET verified = true
      WHERE id = '${id}'
      RETURNING 'ROW:' || id::text;
    `);
    if (!updated.ok) {
      assert.match(updated.err, /row-level security|permission denied|verified/i, updated.err);
    }
    assertNotPubliclyVerified(listing.table, id);
  });
}

test('a member cannot verify someone else\'s store', () => {
  const created = insertListing(
    MEMBER,
    'stores',
    'name, address, city, created_by',
    `'Owned Shop', '3 Main', 'Manila', '${MEMBER}'`,
  );
  assert.equal(created.ok, true, created.err);
  const id = marked(created, 'ROW:');
  const updated = asUser(VIEWER, `
    UPDATE stores SET verified = true, name = 'Hijacked'
    WHERE id = '${id}'
    RETURNING 'ROW:' || id::text;
  `);
  if (!updated.ok) {
    assert.match(updated.err, /row-level security|permission denied|verified/i, updated.err);
  }
  assert.equal(viewerVerified('stores', id), 'false');
  const name = asUser(VIEWER, `SELECT 'SEEN:' || name FROM stores WHERE id = '${id}';`);
  assert.equal(name.ok, true, name.err);
  assert.match(name.out, /SEEN:Owned Shop/);
});

test('a plain member cannot create a verified tournament', () => {
  const created = insertListing(
    MEMBER,
    'tournaments',
    'name, city, start_date, end_date, organizer_id, verified',
    `'Member Open', 'Manila', '2026-12-01', '2026-12-02', '${MEMBER}', true`,
  );
  if (!created.ok) {
    assert.match(created.err, /row-level security|permission denied|verified/i, created.err);
    return;
  }
  const id = marked(created, 'ROW:');
  assert.ok(id, created.out);
  assertNotPubliclyVerified('tournaments', id);
});

for (const organizer of [
  { id: RANGE_OWNER, label: 'range owner' },
  { id: CLUB_ADMIN, label: 'club admin' },
]) {
  test(`a ${organizer.label} insert cannot publish verified=true on tournaments`, () => {
    const created = insertListing(
      organizer.id,
      'tournaments',
      'name, city, start_date, end_date, organizer_id, verified',
      `'Spoof Open ${organizer.label}', 'Manila', '2026-12-01', '2026-12-02', '${organizer.id}', true`,
    );
    if (!created.ok) {
      assert.match(created.err, /row-level security|permission denied for column|verified/i, created.err);
      return;
    }
    const id = marked(created, 'ROW:');
    assert.ok(id, created.out);
    assertNotPubliclyVerified('tournaments', id);
  });

  test(`a ${organizer.label} update cannot publish verified=true on tournaments`, () => {
    const created = insertListing(
      organizer.id,
      'tournaments',
      'name, city, start_date, end_date, organizer_id',
      `'Editable Open ${organizer.label}', 'Manila', '2026-12-03', '2026-12-04', '${organizer.id}'`,
    );
    assert.equal(created.ok, true, created.err);
    const id = marked(created, 'ROW:');
    assert.ok(id, created.out);
    assert.equal(viewerVerified('tournaments', id), 'false');

    const updated = asUser(organizer.id, `
      UPDATE tournaments
      SET verified = true
      WHERE id = '${id}'
      RETURNING 'ROW:' || id::text;
    `);
    if (!updated.ok) {
      assert.match(updated.err, /row-level security|permission denied|verified/i, updated.err);
    }
    assertNotPubliclyVerified('tournaments', id);
  });
}

test('a system admin can still mark a tournament verified', () => {
  const created = insertListing(
    ADMIN,
    'tournaments',
    'name, city, start_date, end_date, organizer_id, verified',
    `'Reviewed Open', 'Manila', '2026-12-05', '2026-12-06', '${ADMIN}', true`,
  );
  assert.equal(created.ok, true, created.err);
  const id = marked(created, 'ROW:');
  assert.ok(id, created.out);
  assert.equal(viewerVerified('tournaments', id), 'true');
});
