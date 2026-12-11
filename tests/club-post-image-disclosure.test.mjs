/**
 * Spec for private club photos stored through the post composer.
 *
 * These tests fail while an outsider can learn a club post image's object
 * name, or while that image sits in a public bucket. They pass once club
 * images are neither listable nor publicly downloadable.
 *
 * The list and download decisions are the storage server shipped with
 * @supabase/storage-js 2.12.1's API, supabase/storage v1.58.11
 * (abdecceb31f965907b08cea9437a2580de411d3c). The SQL functions under
 * tests/fixtures/supabase-storage-v1.58.11 are copied from that tag:
 *   migrations/tenant/0002-storage-schema.sql
 *   migrations/tenant/0003-pathtoken-column.sql
 *   migrations/tenant/0008-add-public-to-buckets.sql
 *   migrations/tenant/0013-add-bucket-custom-limits.sql
 *   migrations/tenant/0014-use-bytes-for-max-size.sql
 *   migrations/tenant/0050-search-v2-optimised.sql
 *   migrations/tenant/0056-fix-optimized-search-function.sql
 *
 * auth.uid() is the function in supabase/postgres
 * migrations/db/init-scripts/00000000000001-auth-schema.sql (lines 94-96).
 * API role grants follow 00000000000000-initial-schema.sql (lines 39-42).
 *
 * Not covered: the S3 ListObjects protocol. The BowTrix client never sends
 * S3 credentials; it calls the REST list routes below.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const STORAGE_FIXTURES = path.join(ROOT, 'tests/fixtures/supabase-storage-v1.58.11');
const MIGRATIONS = path.join(ROOT, 'supabase/migrations');

const MEMBER_ID = '11111111-1111-4111-8111-111111111111';
const OUTSIDER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PENDING_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CLUB_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const UPLOADED_AT = 1700000000000;

const db = {
  dir: '',
  port: 54329,
  bin: {},
};

function findBin(name) {
  const located = spawnSync('bash', ['-lc', `command -v ${name}`], { encoding: 'utf8' });
  if (located.status === 0 && located.stdout.trim()) return located.stdout.trim();
  for (const major of ['18', '17', '16', '15']) {
    const candidate = `/usr/lib/postgresql/${major}/bin/${name}`;
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`PostgreSQL binary not found: ${name}`);
}

function psql(args, sql) {
  const result = spawnSync(
    db.bin.psql,
    ['-h', db.dir, '-p', String(db.port), '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', ...args],
    { encoding: 'utf8', input: sql, env: { ...process.env, PGHOST: db.dir } },
  );
  if (result.status !== 0) {
    throw new Error(
      `psql failed (${result.status})\nSQL:\n${sql}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
    );
  }
  return result.stdout;
}

function execSql(sql) {
  psql(['-d', 'bowtrix_disclosure'], sql);
}

function applyFile(file) {
  const sql = `BEGIN;\n${fs.readFileSync(file, 'utf8')}\nCOMMIT;\n`;
  const result = spawnSync(
    db.bin.psql,
    ['-h', db.dir, '-p', String(db.port), '-U', 'postgres', '-d', 'bowtrix_disclosure', '-v', 'ON_ERROR_STOP=1', '-q'],
    { encoding: 'utf8', input: sql, env: { ...process.env, PGHOST: db.dir } },
  );
  return result.status === 0;
}

function quoteLiteral(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function queryJson(role, sub, selectSql) {
  const stdout = psql(
    ['-d', 'bowtrix_disclosure', '-t', '-A'],
    `
BEGIN;
SELECT set_config('role', ${quoteLiteral(role)}, true);
SELECT set_config('request.jwt.claim.role', ${quoteLiteral(role)}, true);
SELECT set_config('request.jwt.claim.sub', ${quoteLiteral(sub)}, true);
SELECT ${selectSql};
ROLLBACK;
`,
  );
  const jsonLine = stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('{') || line.startsWith('['))
    .at(-1);
  if (!jsonLine) throw new Error(`No JSON row from query\n${stdout}\nSQL:\n${selectSql}`);
  return JSON.parse(jsonLine);
}

function extractFunction(source, name) {
  const start = source.search(new RegExp(`(?:export\\s+)?(?:async\\s+)?function\\s+${name}\\s*\\(`));
  if (start < 0) return null;
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  return null;
}

function findFunctionSource(name) {
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'tests') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
    }
  }
  walk(path.join(ROOT, 'src'));
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const body = extractFunction(source, name);
    if (body) return { file, body };
  }
  return null;
}

/**
 * Follow ClubDetailDrawer's compose submit to the helper that uploads the
 * attached photo, then read that helper's bucket and object key.
 */
function clubImageTarget() {
  const drawerPath = path.join(ROOT, 'src/components/clubs/ClubDetailDrawer.tsx');
  const drawer = fs.readFileSync(drawerPath, 'utf8');
  const calls = [...drawer.matchAll(/await\s+([A-Za-z0-9_]+)\s*\(\s*imageFile\s*,\s*profile\.id\s*\)/g)];
  if (calls.length !== 1) {
    throw new Error(`Expected one club photo upload in ${drawerPath}, found ${calls.length}`);
  }
  const call = calls[0];
  const helper = findFunctionSource(call[1]);
  if (!helper) throw new Error(`Upload helper ${call[1]} was not found`);

  const buckets = [...helper.body.matchAll(/\.from\(\s*['"]([^'"]+)['"]\s*\)/g)].map((match) => match[1]);
  const unique = [...new Set(buckets)];
  if (unique.length !== 1) {
    throw new Error(`${call[1]} must name one storage bucket, found ${unique.join(', ') || 'none'}`);
  }

  const pathMatch = helper.body.match(/const path = ([^;]+);/);
  if (!pathMatch) throw new Error(`${call[1]} does not assign const path`);
  const expression = pathMatch[1].trim();
  if (!expression.startsWith('`') || !expression.endsWith('`')) {
    throw new Error(`Unsupported path expression: ${expression}`);
  }
  const constants = new Map();
  for (const match of helper.body.matchAll(/const\s+([A-Za-z0-9_]+)\s*=\s*['"]([^'"]*)['"]/g)) {
    constants.set(match[1], match[2]);
  }
  const template = expression.slice(1, -1);
  const objectName = template.replace(/\$\{([^}]+)\}/g, (_all, expr) => {
    if (expr === 'userId') return MEMBER_ID;
    if (expr === 'Date.now()') return String(UPLOADED_AT);
    if (constants.has(expr)) return constants.get(expr);
    throw new Error(`Unsupported path interpolation: ${expression}`);
  });

  return { bucket: unique[0], objectName, helper: call[1] };
}

/**
 * storage-js StorageFileApi.list sends prefix = path || ''.
 * storage object.ts searchObjects appends '/' when the prefix is non-empty.
 * knex searchObjects passes levels = prefix.split('/').length.
 */
function listV1(caller, folderPath, sortColumn) {
  let prefix = folderPath;
  if (prefix.length > 0 && !prefix.endsWith('/')) prefix = `${prefix}/`;
  const levels = prefix.split('/').length;
  return queryJson(
    caller.role,
    caller.sub,
    `coalesce((
      SELECT json_agg(json_build_object('name', name, 'id', id))
      FROM storage.search(
        ${quoteLiteral(prefix)},
        ${quoteLiteral(caller.bucket)},
        100,
        ${levels},
        0,
        '',
        ${quoteLiteral(sortColumn)},
        'asc'
      )
    ), '[]'::json)`,
  );
}

/**
 * list-v2 with no delimiter selects object names directly (knex listObjectsV2).
 * list-v2 with a delimiter calls storage.search_v2; its name column is the
 * full key for a leaf and the folder name for a prefix.
 */
function listV2Objects(caller) {
  return queryJson(
    caller.role,
    caller.sub,
    `coalesce((
      SELECT json_agg(name ORDER BY name COLLATE "C")
      FROM (
        SELECT name
        FROM storage.objects
        WHERE bucket_id = ${quoteLiteral(caller.bucket)}
        LIMIT 100
      ) listed
    ), '[]'::json)`,
  );
}

function listV2Delimited(caller, prefix) {
  const levels = prefix ? prefix.split('/').length : 1;
  return queryJson(
    caller.role,
    caller.sub,
    `coalesce((
      SELECT json_agg(json_build_object('name', name, 'id', id))
      FROM storage.search_v2(
        ${quoteLiteral(prefix)},
        ${quoteLiteral(caller.bucket)},
        100,
        ${levels},
        '',
        'asc',
        'name',
        ''
      )
    ), '[]'::json)`,
  );
}

function discoverObjectNames(caller) {
  const names = new Set();
  const seen = new Set();

  function absorbV1(entries, parent) {
    for (const entry of entries) {
      const childPrefix = parent ? `${parent}/${entry.name}` : entry.name;
      if (seen.has(`v1:${childPrefix}:${entry.id}`)) continue;
      seen.add(`v1:${childPrefix}:${entry.id}`);
      if (entry.id == null) {
        absorbV1(listV1(caller, childPrefix, 'name'), childPrefix);
        absorbV1(listV1(caller, childPrefix, 'updated_at'), childPrefix);
      } else {
        names.add(childPrefix);
      }
    }
  }

  absorbV1(listV1(caller, '', 'name'), '');
  absorbV1(listV1(caller, '', 'updated_at'), '');

  for (const name of listV2Objects(caller)) names.add(name);

  function absorbV2(entries) {
    for (const entry of entries) {
      if (seen.has(`v2:${entry.name}:${entry.id}`)) continue;
      seen.add(`v2:${entry.name}:${entry.id}`);
      if (entry.id == null) {
        absorbV2(listV2Delimited(caller, `${entry.name}/`));
      } else {
        names.add(entry.name);
      }
    }
  }
  absorbV2(listV2Delimited(caller, ''));

  return [...names];
}

let target;

before(() => {
  db.bin.psql = findBin('psql');
  db.bin.initdb = findBin('initdb');
  db.bin.pg_ctl = findBin('pg_ctl');
  db.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bowtrix-pg-'));
  const init = spawnSync(db.bin.initdb, ['-D', db.dir, '-U', 'postgres', '--auth-local=trust', '--auth-host=reject'], {
    encoding: 'utf8',
  });
  if (init.status !== 0) throw new Error(`initdb failed\n${init.stdout}\n${init.stderr}`);
  // pg_ctl daemonizes the server. Node waits for the child's pipes to close,
  // so the server's log must not stay attached to those pipes.
  const start = spawnSync(
    db.bin.pg_ctl,
    ['-D', db.dir, '-w', '-l', path.join(db.dir, 'server.log'), '-o', `-p ${db.port} -k ${db.dir} -c listen_addresses=`, 'start'],
    { encoding: 'utf8', stdio: 'ignore' },
  );
  if (start.status !== 0) throw new Error(`pg_ctl start failed\n${start.stdout}\n${start.stderr}`);

  psql(['-d', 'postgres'], 'CREATE DATABASE bowtrix_disclosure;');

  const fixtureOrder = [
    '0002-storage-schema.sql',
    '0003-pathtoken-column.sql',
    '0008-add-public-to-buckets.sql',
    '0013-add-bucket-custom-limits.sql',
    '0014-use-bytes-for-max-size.sql',
    '0050-search-v2-optimised.sql',
    '0056-fix-optimized-search-function.sql',
  ];
  for (const name of fixtureOrder) {
    if (!applyFile(path.join(STORAGE_FIXTURES, name))) {
      throw new Error(`Storage fixture failed: ${name}`);
    }
  }

  execSql(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE
    AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

    GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO postgres, anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres, anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres, anon, authenticated, service_role;

    CREATE TABLE IF NOT EXISTS profiles (
      id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
      username text UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS clubs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL,
      city text NOT NULL,
      created_by uuid REFERENCES profiles(id)
    );
    CREATE TABLE IF NOT EXISTS club_members (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      role text DEFAULT 'member',
      joined_at timestamptz DEFAULT now(),
      UNIQUE (club_id, user_id)
    );
  `);

  const migrationFiles = fs.readdirSync(MIGRATIONS).filter((name) => name.endsWith('.sql')).sort();
  for (const name of migrationFiles) applyFile(path.join(MIGRATIONS, name));

  target = clubImageTarget();

  execSql(`
    INSERT INTO auth.users (id) VALUES
      (${quoteLiteral(MEMBER_ID)}),
      (${quoteLiteral(OUTSIDER_ID)}),
      (${quoteLiteral(PENDING_ID)})
    ON CONFLICT DO NOTHING;
    INSERT INTO profiles (id, username) VALUES
      (${quoteLiteral(MEMBER_ID)}, 'member'),
      (${quoteLiteral(OUTSIDER_ID)}, 'outsider'),
      (${quoteLiteral(PENDING_ID)}, 'pending')
    ON CONFLICT DO NOTHING;
    INSERT INTO clubs (id, name, city, created_by) VALUES
      (${quoteLiteral(CLUB_ID)}, 'Private Club', 'Town', ${quoteLiteral(MEMBER_ID)})
    ON CONFLICT DO NOTHING;
    INSERT INTO club_members (club_id, user_id, role, status) VALUES
      (${quoteLiteral(CLUB_ID)}, ${quoteLiteral(MEMBER_ID)}, 'admin', 'approved'),
      (${quoteLiteral(CLUB_ID)}, ${quoteLiteral(PENDING_ID)}, 'member', 'pending')
    ON CONFLICT DO NOTHING;
    INSERT INTO storage.objects (bucket_id, name, owner, metadata)
    VALUES (
      ${quoteLiteral(target.bucket)},
      ${quoteLiteral(target.objectName)},
      ${quoteLiteral(MEMBER_ID)},
      '{"mimetype":"image/jpeg","size":128}'::jsonb
    );
    INSERT INTO club_posts (club_id, user_id, content, image_url)
    VALUES (
      ${quoteLiteral(CLUB_ID)},
      ${quoteLiteral(MEMBER_ID)},
      'members only',
      ${quoteLiteral(`http://storage.local/storage/v1/object/public/${target.bucket}/${target.objectName}`)}
    );
  `);
});

after(() => {
  if (!db.dir) return;
  spawnSync(db.bin.pg_ctl, ['-D', db.dir, '-w', 'stop'], { encoding: 'utf8' });
  fs.rmSync(db.dir, { recursive: true, force: true });
});

const outsiders = [
  { label: 'anonymous visitor', role: 'anon', sub: '' },
  { label: 'signed-in non-member', role: 'authenticated', sub: OUTSIDER_ID },
  { label: 'pending member', role: 'authenticated', sub: PENDING_ID },
];

test('club post rows stay limited to approved members', () => {
  for (const caller of outsiders) {
    const row = queryJson(
      caller.role,
      caller.sub,
      `json_build_object('n', (SELECT count(*) FROM club_posts))`,
    );
    assert.equal(row.n, 0, `${caller.label} can read club_posts`);
  }
  const member = queryJson(
    'authenticated',
    MEMBER_ID,
    `json_build_object('n', (SELECT count(*) FROM club_posts))`,
  );
  assert.equal(member.n, 1);
});

test('an outsider cannot discover a club post image object name', () => {
  for (const caller of outsiders) {
    const found = discoverObjectNames({ ...caller, bucket: target.bucket });
    assert.deepEqual(
      found.filter((name) => name === target.objectName),
      [],
      `${caller.label} listed ${target.objectName} from bucket ${target.bucket} via storage.search, storage.search_v2, or a direct objects select. Found: ${found.join(', ')}`,
    );
  }
});

test('a club post image bucket is not publicly downloadable', () => {
  // getPublicObject and renderPublicImage call findBucket(..., { isPublic: true }),
  // which adds WHERE public = true and throws when the bucket is private.
  // getObject uses the same flag to skip RLS and read as superuser.
  const row = queryJson(
    'postgres',
    '',
    `json_build_object('public', (SELECT public FROM storage.buckets WHERE id = ${quoteLiteral(target.bucket)}))`,
  );
  assert.equal(
    row.public,
    false,
    `bucket ${target.bucket} is public, so /object/public/${target.bucket}/${target.objectName} is served without a membership check`,
  );
});
