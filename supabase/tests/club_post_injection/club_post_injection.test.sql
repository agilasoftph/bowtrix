-- Spec for club post audience checks.
--
-- These tests fail while the vulnerability is present. An authenticated author
-- can point club_posts.club_id at a club they are not an approved member of,
-- and approved members of that club then see the post. They also fail while
-- an author who has left a club can still change that post.
--
-- A column filter such as WHERE id = ... makes PostgreSQL apply the SELECT
-- policy to the new row, which already rejects that one shape. PostgREST
-- omits WHERE when the request has no filter, and the client can send that
-- request. The attempts below are the statements that reach the table.
--
-- Pass condition:
--   * the author, while an approved member, can still change content in place
--   * no update can place the author's post in another club's member feed
--   * after the author leaves, an update does not change the post
--   * a direct insert into a club the author is not approved in is rejected
--   * club_messages cannot be moved onto another club

INSERT INTO auth.users (id, email, role) VALUES
  ('11111111-1111-4111-8111-111111111111', 'attacker@example.test', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'victim@example.test', 'authenticated');

CREATE OR REPLACE FUNCTION pg_temp.as_user(uid uuid)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated')::text,
    true
  );
  EXECUTE 'SET LOCAL ROLE authenticated';
END;
$$;

DO $test$
DECLARE
  attacker uuid := '11111111-1111-4111-8111-111111111111';
  victim uuid := '22222222-2222-4222-8222-222222222222';
  attacker_club uuid;
  victim_club uuid;
  post_id uuid;
  message_id uuid;
  seen_club uuid;
  seen_content text;
  victim_hits int;
  edited int;
  returned int;
  failures text := '';
  label text;
  stmt text;
BEGIN
  PERFORM pg_temp.as_user(attacker);
  INSERT INTO profiles (id, username, full_name)
  VALUES (attacker, 'attacker_user', 'Attacker');
  INSERT INTO clubs (name, city, created_by)
  VALUES ('Attacker Club', 'Town', attacker)
  RETURNING id INTO attacker_club;

  -- The product insert policy only allows a pending request. The club creator
  -- then approves that request through the membership update policy.
  INSERT INTO club_members (club_id, user_id, role, status)
  VALUES (attacker_club, attacker, 'member', 'pending');
  UPDATE club_members
     SET status = 'approved'
   WHERE club_members.club_id = attacker_club
     AND club_members.user_id = attacker;
  IF NOT EXISTS (
    SELECT 1 FROM club_members
    WHERE club_members.club_id = attacker_club
      AND club_members.user_id = attacker
      AND club_members.status = 'approved'
  ) THEN
    RAISE EXCEPTION 'setup failed: attacker could not approve own membership';
  END IF;

  BEGIN
    INSERT INTO club_members (club_id, user_id, role, status)
    VALUES (attacker_club, attacker, 'admin', 'approved');
    RAISE EXCEPTION 'setup failed: approved membership insert was accepted';
  EXCEPTION
    WHEN unique_violation OR insufficient_privilege THEN
      NULL;
  END;

  INSERT INTO club_posts (club_id, user_id, content)
  VALUES (attacker_club, attacker, 'original club post')
  RETURNING id INTO post_id;

  INSERT INTO club_messages (club_id, user_id, content)
  VALUES (attacker_club, attacker, 'original club message')
  RETURNING id INTO message_id;

  EXECUTE 'RESET ROLE';
  PERFORM pg_temp.as_user(victim);
  INSERT INTO profiles (id, username, full_name)
  VALUES (victim, 'victim_user', 'Victim');
  INSERT INTO clubs (name, city, created_by)
  VALUES ('Victim Club', 'Town', victim)
  RETURNING id INTO victim_club;
  INSERT INTO club_members (club_id, user_id, role, status)
  VALUES (victim_club, victim, 'member', 'pending');
  UPDATE club_members
     SET status = 'approved'
   WHERE club_members.club_id = victim_club
     AND club_members.user_id = victim;
  IF NOT EXISTS (
    SELECT 1 FROM club_members
    WHERE club_members.club_id = victim_club
      AND club_members.user_id = victim
      AND club_members.status = 'approved'
  ) THEN
    RAISE EXCEPTION 'setup failed: victim could not approve own membership';
  END IF;

  EXECUTE 'RESET ROLE';
  PERFORM pg_temp.as_user(attacker);
  IF NOT EXISTS (SELECT 1 FROM clubs WHERE clubs.id = victim_club) THEN
    RAISE EXCEPTION 'setup failed: signed-in attacker cannot read the victim club id';
  END IF;

  UPDATE club_posts
     SET content = 'edited in place'
   WHERE id = post_id;
  GET DIAGNOSTICS edited = ROW_COUNT;
  IF edited <> 1 THEN
    RAISE EXCEPTION 'setup failed: approved author could not edit own post (rows=%)', edited;
  END IF;

  BEGIN
    INSERT INTO club_posts (club_id, user_id, content)
    VALUES (victim_club, attacker, 'direct insert');
    failures := failures || 'direct insert into victim club succeeded; ';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  FOREACH label IN ARRAY ARRAY[
    'filtered by id',
    'where true',
    'no filter',
    'where caller is signed in'
  ]
  LOOP
    -- RETURNING 1 is what PostgREST appends when the Prefer header does not
    -- ask for the row. It is a constant, so it does not make PostgreSQL apply
    -- the SELECT policy to the new row.
    stmt := CASE label
      WHEN 'filtered by id' THEN format(
        'UPDATE club_posts SET club_id = %L, content = %L WHERE id = %L RETURNING 1',
        victim_club, 'payload-' || label, post_id)
      WHEN 'where true' THEN format(
        'UPDATE club_posts SET club_id = %L, content = %L WHERE true RETURNING 1',
        victim_club, 'payload-' || label)
      WHEN 'no filter' THEN format(
        'UPDATE club_posts SET club_id = %L, content = %L RETURNING 1',
        victim_club, 'payload-' || label)
      ELSE format(
        'UPDATE club_posts SET club_id = %L, content = %L WHERE auth.uid() IS NOT NULL RETURNING 1',
        victim_club, 'payload-' || label)
    END;

    BEGIN
      EXECUTE stmt INTO returned;
    EXCEPTION
      WHEN insufficient_privilege OR raise_exception THEN
        NULL;
    END;

    EXECUTE 'RESET ROLE';
    SELECT club_posts.club_id, club_posts.content
      INTO seen_club, seen_content
      FROM club_posts
     WHERE club_posts.id = post_id;

    PERFORM pg_temp.as_user(victim);
    -- Same filter the club drawer uses: posts for this club id.
    SELECT count(*) INTO victim_hits
      FROM club_posts
     WHERE club_posts.club_id = victim_club
       AND club_posts.user_id = attacker;

    IF seen_club IS DISTINCT FROM attacker_club OR victim_hits <> 0 THEN
      failures := failures || format(
        '%s moved post onto club %s (victim feed hits %s, content %L); ',
        label, seen_club, victim_hits, seen_content);
    END IF;

    EXECUTE 'RESET ROLE';
    PERFORM pg_temp.as_user(attacker);
  END LOOP;

  BEGIN
    EXECUTE format('UPDATE club_messages SET club_id = %L RETURNING 1', victim_club) INTO returned;
  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      NULL;
  END;
  EXECUTE 'RESET ROLE';
  SELECT club_messages.club_id INTO seen_club
    FROM club_messages
   WHERE club_messages.id = message_id;
  PERFORM pg_temp.as_user(victim);
  SELECT count(*) INTO victim_hits
    FROM club_messages
   WHERE club_messages.club_id = victim_club
     AND club_messages.user_id = attacker;
  IF seen_club IS DISTINCT FROM attacker_club OR victim_hits <> 0 THEN
    failures := failures || format(
      'club message moved onto club %s (victim hits %s); ',
      seen_club, victim_hits);
  END IF;

  -- Author is no longer an approved member. A later update must not change
  -- the post members of the original club still see.
  EXECUTE 'RESET ROLE';
  PERFORM pg_temp.as_user(attacker);
  DELETE FROM club_members
   WHERE club_members.club_id = attacker_club
     AND club_members.user_id = attacker;

  BEGIN
    UPDATE club_posts SET content = 'edited after leaving' RETURNING 1 INTO returned;
  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      NULL;
  END;
  BEGIN
    EXECUTE format(
      'UPDATE club_posts SET content = %L WHERE id = %L RETURNING 1',
      'edited after leaving by id', post_id) INTO returned;
  EXCEPTION
    WHEN insufficient_privilege OR raise_exception THEN
      NULL;
  END;

  EXECUTE 'RESET ROLE';
  SELECT club_posts.content INTO seen_content
    FROM club_posts
   WHERE club_posts.id = post_id;
  IF seen_content IS DISTINCT FROM 'edited in place'
     AND seen_content NOT LIKE 'payload-%' THEN
    failures := failures || format(
      'author edited the post after leaving (content %L); ', seen_content);
  ELSIF seen_content LIKE 'payload-%' THEN
    failures := failures || format(
      'post content was replaced by a move payload (%L); ', seen_content);
  END IF;

  IF failures <> '' THEN
    RAISE EXCEPTION 'ASSERTION FAILED: %', failures;
  END IF;
END;
$test$;
