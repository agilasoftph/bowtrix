/**
 * Self-service achievement badges.
 *
 * These tests fail while an authenticated user can insert user_badges rows for
 * their own id. They pass once that insert is refused, including when the
 * caller already meets the condition the badge describes.
 *
 * Run:
 *   sudo pg_ctlcluster 16 main start
 *   node --test tests/user-badge-spoofing.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const migrationDir = join(root, 'supabase', 'migrations');
const database = 'bowtrix_badge_spoof';

const attackerId = '11111111-1111-4111-8111-111111111111';
const viewerId = '22222222-2222-4222-8222-222222222222';

const credentialBadges = [
  ['Elite Archer', 'Reached Master skill level'],
  ['Coach Connect', 'Registered as a certified coach'],
];

function psql(db, sql) {
  const result = spawnSync(
    'sudo',
    ['-u', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-d', db, '-At', '-v', 'VERBOSITY=verbose', '-f', '-'],
    { input: sql, encoding: 'utf8' },
  );
  return {
    status: result.status,
    stdout: (result.stdout || '').trim(),
    stderr: (result.stderr || '').trim(),
  };
}

function dataLines(stdout) {
  return stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^(BEGIN|COMMIT|ROLLBACK)$/.test(line) && !/^(INSERT|UPDATE|DELETE|SET) /.test(line));
}

function must(db, sql, label) {
  const result = psql(db, sql);
  if (result.status !== 0) {
    throw new Error(`${label} failed:\n${result.stderr}\n${result.stdout}`);
  }
  return dataLines(result.stdout).join('\n');
}

function asRole(role, userId, sql) {
  const claims = JSON.stringify({ sub: userId, role }).replace(/'/g, "''");
  const statement = sql.trim().endsWith(';') ? sql.trim() : `${sql.trim()};`;
  return `
\\o /dev/null
BEGIN;
SELECT
  set_config('search_path', 'public', true),
  set_config('role', '${role}', true),
  set_config('request.jwt.claims', '${claims}', true);
\\o
${statement}
COMMIT;
`;
}

function asAuthenticated(userId, sql) {
  return asRole('authenticated', userId, sql);
}

function postgrestInsert(rows) {
  const payload = JSON.stringify(rows).replace(/'/g, "''");
  const recordFn = Array.isArray(rows) ? 'json_to_recordset' : 'json_to_record';
  return `
INSERT INTO public.user_badges ("user_id", "badge_id")
SELECT pgrst_body."user_id", pgrst_body."badge_id"
FROM (SELECT '${payload}'::json AS json_data) pgrst_payload,
LATERAL (
  SELECT "user_id", "badge_id"
  FROM ${recordFn}(pgrst_payload.json_data) AS _("user_id" uuid, "badge_id" uuid)
) pgrst_body
`;
}

function postgrestUpsert(row) {
  return `${postgrestInsert(row)}
ON CONFLICT ("user_id", "badge_id") DO UPDATE SET
  "user_id" = EXCLUDED."user_id",
  "badge_id" = EXCLUDED."badge_id"
`;
}

function badgeId(name) {
  const id = must(
    database,
    `SELECT id FROM badges WHERE name = '${name.replace(/'/g, "''")}'`,
    `lookup ${name}`,
  );
  assert.match(id, /^[0-9a-f-]{36}$/i, `seeded badge ${name} has an id`);
  return id;
}

function visibleBadges(userId) {
  const stdout = must(
    database,
    asAuthenticated(
      viewerId,
      `SELECT b.name || '|' || b.description
       FROM user_badges ub
       JOIN badges b ON b.id = ub.badge_id
       WHERE ub.user_id = '${userId}'
       ORDER BY b.name;`,
    ),
    'viewer reads profile badges',
  );
  return stdout ? stdout.split('\n').filter(Boolean) : [];
}

function clearBadges() {
  must(database, 'DELETE FROM user_badges;', 'clear badges');
}

function assertInsertRejected(actorId, statement, label, profileUserId = actorId) {
  clearBadges();
  const result = psql(database, asAuthenticated(actorId, statement));
  const shown = visibleBadges(profileUserId);
  assert.notEqual(
    result.status,
    0,
    `${label} must be rejected. stdout=${result.stdout} stderr=${result.stderr} visible=${shown.join(',')}`,
  );
  assert.match(
    result.stderr,
    /row-level security policy|permission denied/i,
    `${label} must fail on the insert policy or table privilege, got: ${result.stderr}`,
  );
  assert.deepEqual(shown, [], `${label} must not leave a badge on the profile`);
}

const platformPrelude = `
DO $$
BEGIN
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
    CREATE USER authenticator NOINHERIT;
  END IF;
END $$;
GRANT anon TO authenticator;
GRANT authenticated TO authenticator;
GRANT service_role TO authenticator;

GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres, anon, authenticated, service_role;

CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY
);

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO PUBLIC;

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
CREATE OR REPLACE FUNCTION storage.foldername(name text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT string_to_array(name, '/')
$$;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
`;

test('authenticated users cannot award themselves profile badges', async (t) => {
  must('postgres', `DROP DATABASE IF EXISTS ${database} WITH (FORCE);`, 'drop database');
  must('postgres', `CREATE DATABASE ${database};`, 'create database');
  try {
    must(database, platformPrelude, 'platform prelude');
    const files = readdirSync(migrationDir).filter((name) => name.endsWith('.sql')).sort();
    for (const file of files) {
      const sql = readFileSync(join(migrationDir, file), 'utf8');
      must(database, sql, `migration ${file}`);
    }

    const insertGrant = must(
      database,
      `SELECT has_table_privilege('authenticated', 'public.user_badges', 'INSERT')`,
      'check insert grant',
    );
    assert.equal(insertGrant, 't', 'authenticated must hold the platform INSERT grant before the attack');

    must(
      database,
      `INSERT INTO auth.users (id) VALUES ('${attackerId}'), ('${viewerId}');`,
      'auth users',
    );

    await t.test('signed-in user can read the seeded badge catalog', () => {
      const session = must(
        database,
        asAuthenticated(attackerId, `SELECT current_user || '|' || auth.uid()::text || '|' || rolbypassrls::text FROM pg_roles WHERE rolname = current_user;`),
        'session role',
      );
      assert.equal(session, `authenticated|${attackerId}|false`);
      const catalog = must(
        database,
        asAuthenticated(
          attackerId,
          `SELECT name || '|' || description FROM badges ORDER BY name;`,
        ),
        'read badge catalog',
      );
      for (const [name, description] of credentialBadges) {
        assert.ok(catalog.includes(`${name}|${description}`), `catalog contains ${name}`);
      }
    });

    await t.test('signed-in user can create their own profile', () => {
      must(
        database,
        asAuthenticated(
          attackerId,
          `INSERT INTO profiles (id, username, full_name) VALUES ('${attackerId}', 'spoof-archer', 'Spoof Archer');`,
        ),
        'attacker profile',
      );
      must(
        database,
        asAuthenticated(
          viewerId,
          `INSERT INTO profiles (id, username, full_name) VALUES ('${viewerId}', 'viewer-archer', 'Viewer Archer');`,
        ),
        'viewer profile',
      );
    });

    await t.test('a badge awarded by the table owner is visible on the profile', () => {
      const elite = badgeId('Elite Archer');
      must(
        database,
        `INSERT INTO user_badges (user_id, badge_id) VALUES ('${viewerId}', '${elite}');`,
        'owner award',
      );
      const shown = visibleBadges(viewerId);
      assert.deepEqual(shown, ['Elite Archer|Reached Master skill level']);
      must(database, `DELETE FROM user_badges WHERE user_id = '${viewerId}';`, 'clear owner award');
    });

    await t.test('cannot insert Elite Archer or Coach Connect for themselves', () => {
      for (const [name] of credentialBadges) {
        const id = badgeId(name);
        assertInsertRejected(
          attackerId,
          postgrestInsert({ user_id: attackerId, badge_id: id }),
          `insert ${name}`,
        );
      }
      assert.deepEqual(visibleBadges(attackerId), []);
    });

    await t.test('cannot bulk-insert every seeded badge', () => {
      const lines = must(
        database,
        `SELECT id || '|' || name FROM badges ORDER BY name;`,
        'all badge ids',
      ).split('\n');
      const rows = lines.map((line) => {
        const [id] = line.split('|');
        return { user_id: attackerId, badge_id: id };
      });
      assert.ok(rows.length >= credentialBadges.length);
      assertInsertRejected(attackerId, postgrestInsert(rows), 'bulk insert seeded badges');
      assert.deepEqual(visibleBadges(attackerId), []);
    });

    await t.test('cannot upsert a seeded badge onto their own profile', () => {
      const id = badgeId('Elite Archer');
      assertInsertRejected(
        attackerId,
        postgrestUpsert({ user_id: attackerId, badge_id: id }),
        'upsert Elite Archer',
      );
      assert.deepEqual(visibleBadges(attackerId), []);
    });

    await t.test('cannot insert a badge for someone else', () => {
      const id = badgeId('Coach Connect');
      assertInsertRejected(
        attackerId,
        postgrestInsert({ user_id: viewerId, badge_id: id }),
        'insert Coach Connect for another user',
        viewerId,
      );
    });

    await t.test('a master skill level still cannot attach Elite Archer', () => {
      // The profile UPDATE policy calls get_user_role(), and that function's
      // execute privilege is revoked from authenticated, so the call errors
      // before the owner's own-row policy can allow the write. The badge
      // insert does not read skill_level. Set the column as the table owner
      // so the row shows the condition the badge describes.
      must(
        database,
        `UPDATE profiles SET skill_level = 'master' WHERE id = '${attackerId}';`,
        'record master skill level',
      );
      const skill = must(
        database,
        `SELECT skill_level FROM profiles WHERE id = '${attackerId}';`,
        'read skill level',
      );
      assert.equal(skill, 'master');
      assertInsertRejected(
        attackerId,
        postgrestInsert({ user_id: attackerId, badge_id: badgeId('Elite Archer') }),
        'insert Elite Archer after reaching master',
      );
    });

    await t.test('a self-created coach row still cannot attach Coach Connect', () => {
      must(
        database,
        asAuthenticated(
          attackerId,
          `INSERT INTO coaches (user_id, certifications) VALUES (auth.uid(), ARRAY['PSA Level 2']);`,
        ),
        'create own coach row',
      );
      const coach = must(
        database,
        `SELECT count(*) FROM coaches WHERE user_id = '${attackerId}';`,
        'read coach row',
      );
      assert.equal(coach, '1');
      assertInsertRejected(
        attackerId,
        postgrestInsert({ user_id: attackerId, badge_id: badgeId('Coach Connect') }),
        'insert Coach Connect after creating a coach row',
      );
    });

    await t.test('anonymous role cannot insert a badge', () => {
      clearBadges();
      const id = badgeId('First Arrow');
      const result = psql(
        database,
        asRole('anon', attackerId, postgrestInsert({ user_id: attackerId, badge_id: id })),
      );
      assert.notEqual(result.status, 0, result.stderr);
      assert.match(result.stderr, /row-level security policy|permission denied/i);
      assert.deepEqual(visibleBadges(attackerId), []);
    });
  } finally {
    psql('postgres', `DROP DATABASE IF EXISTS ${database} WITH (FORCE);`);
  }
});
