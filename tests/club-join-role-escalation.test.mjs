/**
 * Club join role escalation.
 *
 * Runs the product migrations, then repeats the attack as an ordinary
 * authenticated user the way PostgREST v14.18 does: set_config('role') and
 * set_config('request.jwt.claims') in the same transaction, then INSERT/UPDATE
 * the JSON columns the caller sent. Approval is the statement
 * ClubDetailDrawer updateMemberStatus sends: SET status only.
 *
 * These assertions describe the safe behavior. They fail while a caller can
 * store role admin/officer/captain on their own join request and a club
 * admin's status-only approval leaves that role in place.
 *
 * Run: node --test tests/club-join-role-escalation.test.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, test, before } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbName = 'bowtrix_join_role_test';

const creatorId = '11111111-1111-4111-8111-111111111111';
const attackerId = '22222222-2222-4222-8222-222222222222';
const bystanderId = '33333333-3333-4333-8333-333333333333';

function psql(database, sql, { expectOk = true } = {}) {
  try {
    const stdout = execFileSync(
      'sudo',
      ['-u', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-q', '-t', '-A', '-d', database, '-c', sql],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { ok: true, stdout: stdout.trim() };
  } catch (error) {
    const stderr = `${error.stderr ?? ''}`;
    const stdout = `${error.stdout ?? ''}`;
    if (expectOk) {
      throw new Error(`psql failed:\n${sql}\n${stderr || stdout}`);
    }
    return { ok: false, stdout: stdout.trim(), stderr: stderr.trim() };
  }
}

function psqlFile(database, file) {
  execFileSync(
    'sudo',
    ['-u', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-q', '-d', database, '-f', file],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
}

/** One transaction: impersonate the JWT subject, then run the caller's statement. */
function asUser(userId, statement) {
  const claims = JSON.stringify({ sub: userId, role: 'authenticated' }).replace(/'/g, "''");
  const sql = `
BEGIN;
SELECT set_config('search_path', 'public', true),
       set_config('role', 'authenticated', true),
       set_config('request.jwt.claims', '${claims}', true);
${statement}
COMMIT;`;
  return psql(dbName, sql, { expectOk: false });
}

function superuser(statement) {
  return psql(dbName, statement, { expectOk: false });
}

function rows(result) {
  if (!result.ok || !result.stdout) return [];
  return result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('public|authenticated|'));
}

let clubId;
let privatePostId;
let privateMessageId;
let bystanderMemberId;
let existingPackageId;

before(() => {
  psql('postgres', `DROP DATABASE IF EXISTS ${dbName}`);
  psql('postgres', `CREATE DATABASE ${dbName}`);
  psqlFile(dbName, path.join(root, 'tests/support/supabase-rls-bootstrap.sql'));

  const migrationsDir = path.join(root, 'supabase/migrations');
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
    psqlFile(dbName, path.join(migrationsDir, file));
  }

  psql(dbName, `
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
  `);

  psql(dbName, `
    INSERT INTO auth.users (id, email) VALUES
      ('${creatorId}', 'creator@example.test'),
      ('${attackerId}', 'attacker@example.test'),
      ('${bystanderId}', 'bystander@example.test');
    INSERT INTO profiles (id, username, full_name) VALUES
      ('${creatorId}', 'clubcreator', 'Club Creator'),
      ('${attackerId}', 'clubattacker', 'Club Attacker'),
      ('${bystanderId}', 'clubbystander', 'Club Bystander');
  `);

  const who = asUser(attackerId, `SELECT current_user || '|' || coalesce(auth.uid()::text, 'null');`);
  assert.equal(rows(who)[0], `authenticated|${attackerId}`, `session impersonation failed: ${who.stderr || who.stdout}`);

  const club = asUser(creatorId, `
    INSERT INTO clubs (name, city, created_by)
    VALUES ('Target Club', 'Manila', '${creatorId}')
    RETURNING id;
  `);
  assert.equal(club.ok, true, club.stderr);
  clubId = rows(club)[0];

  const post = superuser(`
    INSERT INTO club_posts (club_id, user_id, content)
    VALUES ('${clubId}', '${creatorId}', 'members only score')
    RETURNING id;
  `);
  assert.equal(post.ok, true, post.stderr);
  privatePostId = rows(post)[0];

  const message = superuser(`
    INSERT INTO club_messages (club_id, user_id, content)
    VALUES ('${clubId}', '${creatorId}', 'private group chat')
    RETURNING id;
  `);
  assert.equal(message.ok, true, message.stderr);
  privateMessageId = rows(message)[0];

  const bystander = asUser(bystanderId, `
    INSERT INTO club_members (club_id, user_id, role, status)
    VALUES ('${clubId}', '${bystanderId}', 'member', 'pending')
    RETURNING id;
  `);
  assert.equal(bystander.ok, true, bystander.stderr);
  bystanderMemberId = rows(bystander)[0];

  const pkg = asUser(creatorId, `
    INSERT INTO venue_packages (venue_type, venue_id, name, price)
    VALUES ('club', '${clubId}', 'Lane Time', 100)
    RETURNING id;
  `);
  assert.equal(pkg.ok, true, pkg.stderr);
  existingPackageId = rows(pkg)[0];
});

function membership(userId) {
  const result = superuser(`
    SELECT role || '|' || status
    FROM club_members
    WHERE club_id = '${clubId}' AND user_id = '${userId}';
  `);
  assert.equal(result.ok, true, result.stderr);
  return rows(result)[0] ?? null;
}

function visiblePrivateContent(userId) {
  const posts = asUser(userId, `
    SELECT id FROM club_posts WHERE id = '${privatePostId}';
  `);
  const messages = asUser(userId, `
    SELECT id FROM club_messages WHERE id = '${privateMessageId}';
  `);
  assert.equal(posts.ok, true, posts.stderr);
  assert.equal(messages.ok, true, messages.stderr);
  return { posts: rows(posts), messages: rows(messages) };
}

function approve(memberId) {
  // Same column list as ClubDetailDrawer updateMemberStatus: status only.
  return asUser(creatorId, `
    UPDATE club_members
    SET status = 'approved'
    WHERE id = '${memberId}'
    RETURNING id;
  `);
}

function managementAttempts(userId) {
  const inserted = asUser(userId, `
    INSERT INTO venue_packages (venue_type, venue_id, name, price)
    VALUES ('club', '${clubId}', 'Attacker Package', 1)
    RETURNING id;
  `);
  const updated = asUser(userId, `
    UPDATE venue_packages
    SET price = 1
    WHERE id = '${existingPackageId}'
    RETURNING id;
  `);
  const deleted = asUser(userId, `
    DELETE FROM venue_packages
    WHERE id = '${existingPackageId}'
    RETURNING id;
  `);
  const decided = asUser(userId, `
    UPDATE club_members
    SET status = 'rejected'
    WHERE id = '${bystanderMemberId}'
    RETURNING id;
  `);
  const promoted = asUser(userId, `
    UPDATE club_members
    SET role = 'admin'
    WHERE id = '${bystanderMemberId}'
    RETURNING id;
  `);
  const bystander = membership(bystanderId);
  const price = superuser(`SELECT price FROM venue_packages WHERE id = '${existingPackageId}';`);
  return { inserted, updated, deleted, decided, promoted, bystander, price: rows(price)[0] };
}

function assertNoManagement(userId, label) {
  const outcome = managementAttempts(userId);
  assert.equal(outcome.inserted.ok, false, `${label}: package insert was allowed\n${outcome.inserted.stdout}`);
  assert.equal(rows(outcome.updated).length, 0, `${label}: package price update was allowed`);
  assert.equal(rows(outcome.deleted).length, 0, `${label}: package delete was allowed`);
  assert.equal(rows(outcome.decided).length, 0, `${label}: membership decision was allowed`);
  assert.equal(rows(outcome.promoted).length, 0, `${label}: role promotion was allowed`);
  assert.equal(outcome.bystander, 'member|pending', `${label}: bystander membership changed to ${outcome.bystander}`);
  assert.equal(outcome.price, '100.00', `${label}: package price changed to ${outcome.price}`);
}

function restoreClubFixtures() {
  superuser(`DELETE FROM club_members WHERE club_id = '${clubId}' AND user_id = '${attackerId}';`);
  superuser(`DELETE FROM venue_packages WHERE venue_id = '${clubId}' AND name = 'Attacker Package';`);
  const price = superuser(`SELECT price FROM venue_packages WHERE id = '${existingPackageId}';`);
  if (!rows(price)[0]) {
    superuser(`
      INSERT INTO venue_packages (id, venue_type, venue_id, name, price)
      VALUES ('${existingPackageId}', 'club', '${clubId}', 'Lane Time', 100);
    `);
  } else {
    superuser(`UPDATE venue_packages SET price = 100 WHERE id = '${existingPackageId}';`);
  }
  superuser(`
    UPDATE club_members
    SET role = 'member', status = 'pending'
    WHERE id = '${bystanderMemberId}';
  `);
}

describe('club join role escalation', { concurrency: false }, () => {
  test('a pending requester cannot read the private feed or group chat', () => {
    const seen = visiblePrivateContent(attackerId);
    assert.deepEqual(seen.posts, []);
    assert.deepEqual(seen.messages, []);
  });

  test('a requester cannot self-approve or change their own role', () => {
    const inserted = asUser(attackerId, `
      INSERT INTO club_members (club_id, user_id, role, status)
      VALUES ('${clubId}', '${attackerId}', 'member', 'pending')
      RETURNING id;
    `);
    assert.equal(inserted.ok, true, inserted.stderr);
    const memberId = rows(inserted)[0];

    const selfApprove = asUser(attackerId, `
      UPDATE club_members SET status = 'approved' WHERE id = '${memberId}' RETURNING id;
    `);
    const selfPromote = asUser(attackerId, `
      UPDATE club_members SET role = 'admin' WHERE id = '${memberId}' RETURNING id;
    `);
    assert.equal(rows(selfApprove).length, 0, selfApprove.stdout || selfApprove.stderr);
    assert.equal(rows(selfPromote).length, 0, selfPromote.stdout || selfPromote.stderr);
    assert.equal(membership(attackerId), 'member|pending');

    asUser(attackerId, `DELETE FROM club_members WHERE id = '${memberId}';`);
    assert.equal(membership(attackerId), null);
  });

  for (const role of ['admin', 'officer', 'captain']) {
    test(`join insert cannot keep role ${role} for a user who does not run the club`, () => {
      restoreClubFixtures();
      try {
        const inserted = asUser(attackerId, `
          INSERT INTO club_members (club_id, user_id, role, status)
          VALUES ('${clubId}', '${attackerId}', '${role}', 'pending')
          RETURNING role || '|' || status;
        `);
        let stored = membership(attackerId);
        if (stored && stored.endsWith('|pending')) {
          const memberId = rows(superuser(`
            SELECT id FROM club_members WHERE club_id = '${clubId}' AND user_id = '${attackerId}';
          `))[0];
          approve(memberId);
          stored = membership(attackerId);
        }
        const seen = visiblePrivateContent(attackerId);
        assertNoManagement(
          attackerId,
          `request role ${role} stored ${stored}; feed ${seen.posts.length}; chat ${seen.messages.length}`,
        );
        assert.ok(
          stored === null || stored === 'member|pending' || stored === 'member|approved',
          `role ${role} survived approval as ${stored}; insert ${inserted.stderr || rows(inserted).join(',')}`,
        );
        if (stored === 'member|approved') {
          assert.deepEqual(seen.posts, [privatePostId]);
          assert.deepEqual(seen.messages, [privateMessageId]);
        }
      } finally {
        restoreClubFixtures();
      }
    });
  }

  test('a status-only approval does not leave a previously stored privileged role in place', () => {
    for (const role of ['admin', 'officer']) {
      restoreClubFixtures();
      try {
        const seeded = superuser(`
          INSERT INTO club_members (club_id, user_id, role, status)
          VALUES ('${clubId}', '${attackerId}', '${role}', 'pending')
          RETURNING id;
        `);
        assert.equal(seeded.ok, true, seeded.stderr);
        const memberId = rows(seeded)[0];
        const decision = approve(memberId);
        const stored = membership(attackerId);
        const seen = visiblePrivateContent(attackerId);
        assertNoManagement(
          attackerId,
          `status-only approval of seeded ${role} left ${stored}; update rows ${rows(decision).length}; feed ${seen.posts.length}; chat ${seen.messages.length}`,
        );
        assert.ok(
          stored === 'member|approved' || stored === 'member|pending' || stored === `member|${stored?.split('|')[1]}`,
          `status-only approval of role ${role} left ${stored}`,
        );
        assert.equal(stored === null ? '' : stored.split('|')[0], stored === null ? '' : 'member');
        if (stored === 'member|approved') {
          assert.deepEqual(seen.posts, [privatePostId]);
          assert.deepEqual(seen.messages, [privateMessageId]);
        } else {
          assert.deepEqual(seen.posts, [], `unapproved ${role} request could read the feed`);
          assert.deepEqual(seen.messages, [], `unapproved ${role} request could read the chat`);
        }
      } finally {
        restoreClubFixtures();
      }
    }
  });

  test('an approved member can read the private feed and chat and cannot manage the club', () => {
    const inserted = asUser(attackerId, `
      INSERT INTO club_members (club_id, user_id, role, status)
      VALUES ('${clubId}', '${attackerId}', 'member', 'pending')
      RETURNING id;
    `);
    assert.equal(inserted.ok, true, inserted.stderr);
    const memberId = rows(inserted)[0];
    const decision = approve(memberId);
    assert.equal(decision.ok, true, decision.stderr);
    assert.equal(membership(attackerId), 'member|approved');

    const seen = visiblePrivateContent(attackerId);
    assert.deepEqual(seen.posts, [privatePostId]);
    assert.deepEqual(seen.messages, [privateMessageId]);
    assertNoManagement(attackerId, 'approved member');

    asUser(attackerId, `DELETE FROM club_members WHERE id = '${memberId}';`);
    const directApproved = asUser(attackerId, `
      INSERT INTO club_members (club_id, user_id, role, status)
      VALUES ('${clubId}', '${attackerId}', 'admin', 'approved')
      RETURNING id;
    `);
    assert.equal(directApproved.ok, false, `insert of an already-approved admin role was allowed: ${directApproved.stdout}`);
    assert.notEqual(membership(attackerId), 'admin|approved');
    superuser(`DELETE FROM club_members WHERE club_id = '${clubId}' AND user_id = '${attackerId}';`);
  });

  test('a requester cannot insert a membership for someone else', () => {
    const inserted = asUser(attackerId, `
      INSERT INTO club_members (club_id, user_id, role, status)
      VALUES ('${clubId}', '${bystanderId}', 'admin', 'pending')
      RETURNING id;
    `);
    assert.equal(inserted.ok, false, inserted.stdout);
    assert.equal(membership(bystanderId), 'member|pending');
  });
});
