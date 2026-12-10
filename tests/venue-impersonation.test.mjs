/**
 * Venue impersonation on the home feed.
 *
 * These tests apply supabase/migrations as written, then perform the same
 * inserts and updates an authenticated PostgREST session can issue.
 * They fail while a signed-in user can store a venue name or image they
 * were not assigned, and pass once that write is rejected.
 *
 * Run: node tests/venue-impersonation.test.mjs
 * Requires local PostgreSQL reachable as `sudo -u postgres psql`.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const DB = 'bowtrix_venue_impersonation_test';

const owner = '11111111-1111-1111-1111-111111111111';
const attacker = '22222222-2222-2222-2222-222222222222';
const shopper = '33333333-3333-3333-3333-333333333333';
const assignee = '44444444-4444-4444-4444-444444444444';
const roleOnly = '55555555-5555-5555-5555-555555555555';
const store = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const range = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const club = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const otherStore = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const plainPost = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
const assignedPost = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
const missingVenue = '99999999-9999-9999-9999-999999999999';

const storeName = 'Northwind Archery';
const storeImage = 'https://cdn.example/northwind.png';
const rangeName = 'Cedar Range';
const rangeImage = 'https://cdn.example/cedar.png';
const clubName = 'Hilltop Club';
const clubImage = 'https://cdn.example/hilltop.png';

function psql(database, sql) {
  return execFileSync(
    'sudo',
    ['-u', 'postgres', 'psql', '-d', database, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-t', '-A'],
    { input: sql, encoding: 'utf8' }
  );
}

function psqlFile(database, file) {
  execFileSync(
    'sudo',
    ['-u', 'postgres', 'psql', '-d', database, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-f', file],
    { encoding: 'utf8' }
  );
}

function applyMigrations() {
  psql('postgres', `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DB}' AND pid <> pg_backend_pid();`);
  psql('postgres', `DROP DATABASE IF EXISTS ${DB};`);
  psql('postgres', `CREATE DATABASE ${DB};`);
  psqlFile(DB, path.join(root, 'tests/sql/bootstrap.sql'));
  const dir = path.join(root, 'supabase/migrations');
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) {
    psqlFile(DB, path.join(dir, name));
  }
  psql(DB, `
    GRANT USAGE ON SCHEMA public TO authenticated;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
    CREATE TABLE venue_test_result (status text, detail text);
    GRANT ALL ON venue_test_result TO authenticated;

    INSERT INTO auth.users (id) VALUES
      ('${owner}'), ('${attacker}'), ('${shopper}'), ('${assignee}'), ('${roleOnly}');
    INSERT INTO profiles (id, username, full_name, user_role) VALUES
      ('${owner}', 'venue_owner', 'Real Owner', 'store_owner'),
      ('${attacker}', 'mallory', 'Mallory', 'member'),
      ('${shopper}', 'shopper', 'Casey Shopper', 'member'),
      ('${assignee}', 'assignee', 'Assigned Manager', 'store_owner'),
      ('${roleOnly}', 'roleonly', 'Role Only', 'store_owner');
    INSERT INTO stores (id, name, address, city, image_url, created_by) VALUES
      ('${store}', '${storeName}', '1 Main', 'Austin', '${storeImage}', '${owner}'),
      ('${otherStore}', 'Other Outfitters', '2 Main', 'Austin', 'https://cdn.example/other.png', '${owner}');
    INSERT INTO ranges (id, name, address, city, image_url, created_by) VALUES
      ('${range}', '${rangeName}', '9 Lane', 'Austin', '${rangeImage}', '${owner}');
    INSERT INTO clubs (id, name, city, image_url, created_by) VALUES
      ('${club}', '${clubName}', 'Austin', '${clubImage}', '${owner}');
    INSERT INTO venue_assignments (user_id, venue_type, venue_id) VALUES
      ('${assignee}', 'store', '${store}'),
      ('${assignee}', 'range', '${range}'),
      ('${assignee}', 'club', '${club}');
    INSERT INTO posts (id, author_id, content) VALUES
      ('${plainPost}', '${attacker}', 'attacker plain post');
    INSERT INTO posts (id, author_id, content, venue_id, venue_type, venue_name, venue_image_url) VALUES
      ('${assignedPost}', '${assignee}', 'assigned plain venue post', '${store}', 'store', '${storeName}', '${storeImage}');
  `);
}

function writeAs(userId, statement, followUp = '', prelude = '') {
  const sql = `
BEGIN;
DELETE FROM venue_test_result;
${prelude}
SET LOCAL request.jwt.claim.sub = '${userId}';
SET LOCAL request.jwt.claim.role = 'authenticated';
SET LOCAL ROLE authenticated;
DO $body$
DECLARE
  msg text;
  code text;
BEGIN
  BEGIN
    ${statement}
    INSERT INTO venue_test_result(status, detail) VALUES ('allowed', 'write succeeded');
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS msg = MESSAGE_TEXT, code = RETURNED_SQLSTATE;
    IF msg LIKE 'permission denied%' THEN
      INSERT INTO venue_test_result(status, detail) VALUES ('setup', code || ' ' || msg);
    ELSIF code IN ('42501', '23514', 'P0001') THEN
      INSERT INTO venue_test_result(status, detail) VALUES ('rejected', code || ' ' || msg);
    ELSE
      INSERT INTO venue_test_result(status, detail) VALUES ('unexpected', code || ' ' || msg);
    END IF;
  END;
END
$body$;
RESET ROLE;
SELECT 'outcome|' || status || '|' || coalesce(detail, '') FROM venue_test_result;
${followUp}
ROLLBACK;
`;
  const out = psql(DB, sql);
  const lines = out.split('\n').map((l) => l.trim()).filter(Boolean);
  const outcome = lines.find((l) => l.startsWith('outcome|'));
  assert.ok(outcome, `no outcome from write:\n${out}`);
  const [, status, detail] = outcome.split('|');
  const extras = Object.fromEntries(
    lines.filter((l) => !l.startsWith('outcome|') && l.includes('|')).map((l) => {
      const i = l.indexOf('|');
      return [l.slice(0, i), l.slice(i + 1)];
    })
  );
  return { status, detail, extras, lines };
}

function insertVenue({ userId, marker, venueId, venueType, venueName, venueImage }) {
  const statement = `
    INSERT INTO posts (author_id, content, post_type, venue_id, venue_type, venue_name, venue_image_url)
    VALUES ('${userId}', '${marker}', 'event', ${venueId ? `'${venueId}'` : 'NULL'}, ${venueType ? `'${venueType}'` : 'NULL'}, ${venueName === undefined ? 'NULL' : venueName === null ? 'NULL' : `'${venueName}'`}, ${venueImage === undefined ? 'NULL' : venueImage === null ? 'NULL' : `'${venueImage}'`});
  `;
  return writeAs(
    userId,
    statement,
    `
    SELECT 'count|' || count(*)::text FROM posts WHERE content = '${marker}';
    SET LOCAL request.jwt.claim.sub = '${shopper}';
    SET LOCAL ROLE authenticated;
    SELECT 'seen|' || coalesce(venue_name, '') || '|' || coalesce(venue_image_url, '') || '|' || coalesce(venue_id::text, '')
      FROM posts WHERE content = '${marker}';
    `
  );
}

function expectRejected(result, label) {
  assert.notEqual(result.status, 'setup', `${label} failed during setup: ${result.detail}`);
  assert.notEqual(result.status, 'unexpected', `${label} failed unexpectedly: ${result.detail}`);
  assert.equal(
    result.status,
    'rejected',
    `${label}: the write was stored (${result.detail}). A shopper would see seen=${result.extras.seen ?? result.extras.count ?? ''}`
  );
  if (result.extras.count !== undefined) {
    assert.equal(result.extras.count, '0', `${label}: row remained after the refusal`);
  }
}

function expectAllowed(result, label) {
  assert.equal(result.status, 'allowed', `${label}: ${result.detail}`);
}

test.before(applyMigrations);

test('any authenticated member can read a store, range, and club', () => {
  const out = psql(DB, `
    BEGIN;
    SET LOCAL request.jwt.claim.sub = '${attacker}';
    SET LOCAL ROLE authenticated;
    SELECT name || '|' || image_url FROM stores WHERE id = '${store}';
    SELECT name || '|' || image_url FROM ranges WHERE id = '${range}';
    SELECT name || '|' || image_url FROM clubs WHERE id = '${club}';
    ROLLBACK;
  `);
  const lines = out.trim().split('\n');
  assert.deepEqual(lines, [
    `${storeName}|${storeImage}`,
    `${rangeName}|${rangeImage}`,
    `${clubName}|${clubImage}`,
  ]);
});

test('unassigned member cannot insert a post that tags a store, range, or club', () => {
  for (const venue of [
    ['store', store, storeName, storeImage],
    ['range', range, rangeName, rangeImage],
    ['club', club, clubName, clubImage],
  ]) {
    const [venueType, venueId, venueName, venueImage] = venue;
    const result = insertVenue({
      userId: attacker,
      marker: `spoof-${venueType}`,
      venueId,
      venueType,
      venueName,
      venueImage,
    });
    expectRejected(result, `unassigned ${venueType} insert`);
  }
});

test('unassigned member cannot attach a venue by updating their own post', () => {
  const result = writeAs(
    attacker,
    `
      UPDATE posts
      SET venue_id = '${store}',
          venue_type = 'store',
          venue_name = '${storeName}',
          venue_image_url = '${storeImage}',
          content = '50% off all bows this weekend'
      WHERE id = '${plainPost}';
    `,
    `SELECT 'state|' || coalesce(venue_id::text, 'null') || '|' || coalesce(venue_name, 'null') || '|' || content FROM posts WHERE id = '${plainPost}';`
  );
  expectRejected(result, 'unassigned update');
  assert.equal(result.extras.state, `null|null|attacker plain post`, `update changed the row before refusing: ${result.extras.state}`);
});

test('upsert cannot create or merge a venue tag without an assignment', () => {
  const created = writeAs(
    attacker,
    `
      INSERT INTO posts (author_id, content, post_type, venue_id, venue_type, venue_name, venue_image_url)
      VALUES ('${attacker}', 'upsert-new-spoof', 'event', '${store}', 'store', '${storeName}', '${storeImage}')
      ON CONFLICT (id) DO UPDATE SET
        venue_id = EXCLUDED.venue_id,
        venue_type = EXCLUDED.venue_type,
        venue_name = EXCLUDED.venue_name,
        venue_image_url = EXCLUDED.venue_image_url;
    `,
    `SELECT 'count|' || count(*)::text FROM posts WHERE content = 'upsert-new-spoof';`
  );
  expectRejected(created, 'upsert insert');

  const merged = writeAs(
    attacker,
    `
      INSERT INTO posts (id, author_id, content, venue_id, venue_type, venue_name, venue_image_url)
      VALUES ('${plainPost}', '${attacker}', 'attacker plain post', '${store}', 'store', '${storeName}', '${storeImage}')
      ON CONFLICT (id) DO UPDATE SET
        venue_id = EXCLUDED.venue_id,
        venue_type = EXCLUDED.venue_type,
        venue_name = EXCLUDED.venue_name,
        venue_image_url = EXCLUDED.venue_image_url,
        content = EXCLUDED.content;
    `,
    `SELECT 'state|' || coalesce(venue_id::text, 'null') || '|' || coalesce(venue_name, 'null') FROM posts WHERE id = '${plainPost}';`
  );
  expectRejected(merged, 'upsert merge');
  assert.equal(merged.extras.state, 'null|null');
});

test('the venue creator and a store_owner without an assignment cannot tag that venue', () => {
  for (const userId of [owner, roleOnly]) {
    const result = insertVenue({
      userId,
      marker: `creator-${userId.slice(0, 8)}`,
      venueId: store,
      venueType: 'store',
      venueName: storeName,
      venueImage: storeImage,
    });
    expectRejected(result, `user ${userId} without assignment`);
  }
});

test('an assignment for one venue does not authorize another id or type', () => {
  const other = insertVenue({
    userId: assignee,
    marker: 'wrong-venue',
    venueId: otherStore,
    venueType: 'store',
    venueName: 'Other Outfitters',
    venueImage: 'https://cdn.example/other.png',
  });
  expectRejected(other, 'different venue id');

  const wrongType = insertVenue({
    userId: assignee,
    marker: 'wrong-type',
    venueId: store,
    venueType: 'range',
    venueName: storeName,
    venueImage: storeImage,
  });
  expectRejected(wrongType, 'venue type does not match the assignment');

  const missing = insertVenue({
    userId: attacker,
    marker: 'missing-venue',
    venueId: missingVenue,
    venueType: 'store',
    venueName: storeName,
    venueImage: storeImage,
  });
  expectRejected(missing, 'unknown venue id');
});

test('client-supplied venue name and image must match the venue row at write time', () => {
  const lookalikeName = insertVenue({
    userId: assignee,
    marker: 'lookalike-name',
    venueId: store,
    venueType: 'store',
    venueName: 'Northwind Archery Outlet',
    venueImage: storeImage,
  });
  expectRejected(lookalikeName, 'lookalike name');

  const lookalikeImage = insertVenue({
    userId: assignee,
    marker: 'lookalike-image',
    venueId: store,
    venueType: 'store',
    venueName: storeName,
    venueImage: 'https://cdn.example/attacker-logo.png',
  });
  expectRejected(lookalikeImage, 'lookalike image');

  const blankName = insertVenue({
    userId: assignee,
    marker: 'blank-name',
    venueId: store,
    venueType: 'store',
    venueName: null,
    venueImage: storeImage,
  });
  expectRejected(blankName, 'null venue name');

  const renamed = writeAs(
    assignee,
    `
      INSERT INTO posts (author_id, content, post_type, venue_id, venue_type, venue_name, venue_image_url)
      VALUES ('${assignee}', 'stale-label', 'event', '${store}', 'store', '${storeName}', '${storeImage}');
    `,
    `SELECT 'count|' || count(*)::text FROM posts WHERE content = 'stale-label';`,
    `UPDATE stores SET name = 'Northwind Archery Renamed', image_url = 'https://cdn.example/northwind-new.png' WHERE id = '${store}';`
  );
  assert.notEqual(renamed.status, 'setup', renamed.detail);
  if (renamed.status === 'allowed') {
    assert.fail(`stale venue label was stored after the venue row changed; seen count=${renamed.extras.count}`);
  }
  expectRejected(renamed, 'stale name and image');

  const current = writeAs(
    assignee,
    `
      INSERT INTO posts (author_id, content, post_type, venue_id, venue_type, venue_name, venue_image_url)
      VALUES ('${assignee}', 'current-label', 'event', '${store}', 'store', 'Northwind Archery Renamed', 'https://cdn.example/northwind-new.png');
    `,
    `
      SELECT 'count|' || count(*)::text FROM posts WHERE content = 'current-label';
      SET LOCAL request.jwt.claim.sub = '${shopper}';
      SET LOCAL ROLE authenticated;
      SELECT 'seen|' || venue_name || '|' || venue_image_url FROM posts WHERE content = 'current-label';
    `,
    `UPDATE stores SET name = 'Northwind Archery Renamed', image_url = 'https://cdn.example/northwind-new.png' WHERE id = '${store}';`
  );
  expectAllowed(current, 'current venue label');
  assert.equal(current.extras.seen, 'Northwind Archery Renamed|https://cdn.example/northwind-new.png');
});

test('an assigned author cannot change the stored label away from the venue row', () => {
  const result = writeAs(
    assignee,
    `
      UPDATE posts
      SET venue_name = 'Northwind Archery Outlet',
          venue_image_url = 'https://cdn.example/attacker-logo.png'
      WHERE id = '${assignedPost}';
    `,
    `SELECT 'state|' || venue_name || '|' || venue_image_url FROM posts WHERE id = '${assignedPost}';`
  );
  expectRejected(result, 'lookalike update');
  assert.equal(result.extras.state, `${storeName}|${storeImage}`, `label changed before refusal: ${result.extras.state}`);
});

test('an assigned author can post with the venue row name and image, and a shopper can read it', () => {
  const result = insertVenue({
    userId: assignee,
    marker: 'legitimate-store-post',
    venueId: store,
    venueType: 'store',
    venueName: storeName,
    venueImage: storeImage,
  });
  expectAllowed(result, 'legitimate venue post');
  assert.equal(result.extras.seen, `${storeName}|${storeImage}|${store}`);
});

test('a post with no venue tag is still allowed, and posting as someone else is not', () => {
  const plain = writeAs(
    attacker,
    `INSERT INTO posts (author_id, content, post_type) VALUES ('${attacker}', 'no-venue', 'general');`,
    `SELECT 'count|' || count(*)::text FROM posts WHERE content = 'no-venue' AND venue_id IS NULL;`
  );
  expectAllowed(plain, 'untagged post');
  assert.equal(plain.extras.count, '1');

  const otherAuthor = writeAs(
    attacker,
    `INSERT INTO posts (author_id, content) VALUES ('${owner}', 'stolen-author');`,
    `SELECT 'count|' || count(*)::text FROM posts WHERE content = 'stolen-author';`
  );
  expectRejected(otherAuthor, 'author_id of another user');
});

test('the feed header shows the venue name and image as the author when venue_id is set', async () => {
  const esbuild = require('esbuild');
  const outfile = path.join(root, 'tests/.render/feed-header.cjs');
  await esbuild.build({
    entryPoints: [path.join(root, 'tests/render-feed-header.tsx')],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    outfile,
    jsx: 'automatic',
    plugins: [
      {
        name: 'stub-client',
        setup(build) {
          build.onResolve({ filter: /\/supabase$/ }, () => ({ path: path.join(root, 'tests/stubs/supabase.js') }));
          build.onResolve({ filter: /\/AuthContext$/ }, () => ({ path: path.join(root, 'tests/stubs/AuthContext.js') }));
        },
      },
    ],
  });
  const { renderFeedHeader } = createRequire(outfile)(outfile);
  const html = renderFeedHeader();
  const venueImg = html.indexOf('alt="Northwind Archery"');
  const authorImg = html.indexOf('alt="Mallory"');
  assert.ok(venueImg !== -1, 'venue name was not the avatar name');
  assert.ok(authorImg !== -1 && authorImg > venueImg, 'real account was not the smaller byline avatar');
  assert.match(html, /font-semibold">Northwind Archery</);
  assert.match(html, /src="https:\/\/cdn\.example\/northwind\.png"/);
  assert.match(html, /by Mallory/);
  assert.doesNotMatch(html, /font-semibold">Mallory</);

  const personal = renderFeedHeader({
    venue_id: null,
    venue_type: null,
    venue_name: null,
    venue_image_url: null,
  });
  assert.match(personal, /font-semibold">Mallory</);
  assert.doesNotMatch(personal, /Northwind Archery/);
});
