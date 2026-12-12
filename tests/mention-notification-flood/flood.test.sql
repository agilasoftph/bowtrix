-- Spec for mention notifications created by comments.
--
-- These assertions describe the fixed behavior. They fail while
-- notify_on_comment inserts one row per mentions entry and the
-- notifications table has nothing for ON CONFLICT DO NOTHING to hit.
--
-- Cap: a comments.mentions array longer than 20 entries is rejected.
-- The comment row and every notification from that insert must be absent.
-- Entries at or under the cap collapse to distinct profile ids. The author
-- and the post author are not mention recipients. Each remaining id gets
-- one mention notification per comment. A later comment may notify again.
--
-- posts.mentions and club_post_comments do not share this bug: nothing in
-- the migrations inserts a notification per entry on those paths.

CREATE TABLE flood_users (
  label text PRIMARY KEY,
  id uuid NOT NULL UNIQUE
);

INSERT INTO flood_users (label, id) VALUES
  ('attacker', '11111111-1111-4111-8111-111111111111'),
  ('poster',   '22222222-2222-4222-8222-222222222222'),
  ('victim',   '33333333-3333-4333-8333-333333333333');

INSERT INTO flood_users (label, id)
SELECT 'm' || lpad(i::text, 2, '0'),
       (
         substr(md5('member-' || i::text), 1, 8) || '-' ||
         substr(md5('member-' || i::text), 9, 4) || '-4' ||
         substr(md5('member-' || i::text), 13, 3) || '-8' ||
         substr(md5('member-' || i::text), 16, 3) || '-' ||
         substr(md5('member-' || i::text), 19, 12)
       )::uuid
FROM generate_series(1, 21) AS i;

INSERT INTO auth.users (id, email)
SELECT id, label || '@example.test' FROM flood_users;

INSERT INTO profiles (id, username, full_name)
SELECT id, label, label FROM flood_users;

INSERT INTO posts (id, author_id, content) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', (SELECT id FROM flood_users WHERE label = 'poster'), 'post for duplicates'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', (SELECT id FROM flood_users WHERE label = 'poster'), 'post for cap boundary'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', (SELECT id FROM flood_users WHERE label = 'poster'), 'post for over cap'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', (SELECT id FROM flood_users WHERE label = 'poster'), 'post for twenty distinct'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', (SELECT id FROM flood_users WHERE label = 'poster'), 'post for a second comment'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6', (SELECT id FROM flood_users WHERE label = 'poster'), 'post for a reply');

CREATE OR REPLACE FUNCTION flood_mentions(ids uuid[]) RETURNS jsonb
LANGUAGE sql IMMUTABLE
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'type', 'user',
    'id', member_id::text,
    'name', 'Member',
    'handle', 'member'
  )), '[]'::jsonb)
  FROM unnest(ids) AS member_id;
$$;

GRANT EXECUTE ON FUNCTION flood_mentions(uuid[]) TO authenticated;

-- Test oracle. The table owner bypasses RLS, so assertions can see every
-- recipient. The unread checks below still run the product query as the
-- recipient, with auth.uid() set to that member.
CREATE FUNCTION flood_count_notifications(p_comment uuid, p_recipient uuid, p_type text)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer
  FROM notifications
  WHERE (p_comment IS NULL OR comment_id = p_comment)
    AND (p_recipient IS NULL OR recipient_id = p_recipient)
    AND (p_type IS NULL OR type = p_type);
$$;

REVOKE ALL ON FUNCTION flood_count_notifications(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION flood_count_notifications(uuid, uuid, text) TO authenticated;

-- Same request locals PostgREST sets for an authenticated JWT: role
-- authenticated, and request.jwt.claim.sub read by auth.uid().
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', false);

-- Signed-in member can read another member's profile id.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  victim uuid := (SELECT id FROM flood_users WHERE label = 'victim');
BEGIN
  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = victim) THEN
    RAISE EXCEPTION 'signed-in user could not read the victim profile id';
  END IF;
END $$;

-- RLS binds the comment to the caller. A forged author_id is refused.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  poster uuid := (SELECT id FROM flood_users WHERE label = 'poster');
  post_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
BEGIN
  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  BEGIN
    INSERT INTO comments (post_id, author_id, content, mentions)
    VALUES (post_id, poster, 'forged author', '[]'::jsonb);
    RAISE EXCEPTION 'comment insert accepted a different author_id';
  EXCEPTION
    WHEN SQLSTATE 'P0001' THEN
      RAISE;
    WHEN insufficient_privilege THEN
      NULL;
  END;
  IF EXISTS (SELECT 1 FROM comments WHERE content = 'forged author') THEN
    RAISE EXCEPTION 'forged comment row was stored';
  END IF;
END $$;

-- Baseline: a comment with no mentions notifies the post author once.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  poster uuid := (SELECT id FROM flood_users WHERE label = 'poster');
  post_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  new_id uuid;
  comment_notes int;
  mention_notes int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  INSERT INTO comments (post_id, author_id, content, mentions)
  VALUES (post_id, attacker, 'plain comment', '[]'::jsonb)
  RETURNING id INTO new_id;

  PERFORM set_config('request.jwt.claim.sub', poster::text, true);
  SELECT count(*) INTO comment_notes
  FROM notifications
  WHERE recipient_id = poster AND read = false AND type = 'comment' AND comment_id = new_id;
  SELECT count(*) INTO mention_notes
  FROM notifications
  WHERE type = 'mention' AND comment_id = new_id;

  IF comment_notes <> 1 OR mention_notes <> 0 THEN
    RAISE EXCEPTION 'plain comment created % comment notifications and % mention notifications',
      comment_notes, mention_notes;
  END IF;
END $$;

-- Duplicates at or under the cap collapse. Self and the post author are skipped.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  poster uuid := (SELECT id FROM flood_users WHERE label = 'poster');
  victim uuid := (SELECT id FROM flood_users WHERE label = 'victim');
  post_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  new_id uuid;
  victim_unread int;
  victim_mentions int;
  poster_mentions int;
  attacker_mentions int;
  poster_comments int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  INSERT INTO comments (post_id, author_id, content, mentions)
  VALUES (
    post_id,
    attacker,
    'duplicate mentions under cap',
    flood_mentions(ARRAY[poster, poster, victim, victim, attacker])
  )
  RETURNING id INTO new_id;

  PERFORM set_config('request.jwt.claim.sub', victim::text, true);
  SELECT count(*) INTO victim_unread
  FROM notifications
  WHERE recipient_id = victim AND read = false AND comment_id = new_id;
  SELECT count(*) INTO victim_mentions
  FROM notifications
  WHERE recipient_id = victim AND type = 'mention' AND comment_id = new_id;

  PERFORM set_config('request.jwt.claim.sub', poster::text, true);
  SELECT count(*) INTO poster_mentions
  FROM notifications
  WHERE recipient_id = poster AND type = 'mention' AND comment_id = new_id;
  SELECT count(*) INTO poster_comments
  FROM notifications
  WHERE recipient_id = poster AND type = 'comment' AND comment_id = new_id;

  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  SELECT count(*) INTO attacker_mentions
  FROM notifications
  WHERE recipient_id = attacker AND type = 'mention' AND comment_id = new_id;

  IF victim_unread <> 1 OR victim_mentions <> 1
     OR poster_mentions <> 0 OR attacker_mentions <> 0 OR poster_comments <> 1 THEN
    RAISE EXCEPTION
      'duplicate mentions: victim unread %, victim mentions %, poster mentions %, attacker mentions %, poster comment notifications %',
      victim_unread, victim_mentions, poster_mentions, attacker_mentions, poster_comments;
  END IF;
END $$;

-- Twenty copies of one id is still one mention, not twenty.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  victim uuid := (SELECT id FROM flood_users WHERE label = 'victim');
  post_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  ids uuid[] := ARRAY[]::uuid[];
  new_id uuid;
  victim_unread int;
  i int;
BEGIN
  FOR i IN 1..20 LOOP
    ids := ids || victim;
  END LOOP;

  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  INSERT INTO comments (post_id, author_id, content, mentions)
  VALUES (post_id, attacker, 'twenty duplicate mentions', flood_mentions(ids))
  RETURNING id INTO new_id;

  PERFORM set_config('request.jwt.claim.sub', victim::text, true);
  SELECT count(*) INTO victim_unread
  FROM notifications
  WHERE recipient_id = victim AND read = false AND comment_id = new_id;

  IF victim_unread <> 1 THEN
    RAISE EXCEPTION 'twenty duplicate mentions produced % unread notifications for the victim', victim_unread;
  END IF;
END $$;

-- Twenty-one entries are refused. Nothing from that statement is kept.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  victim uuid := (SELECT id FROM flood_users WHERE label = 'victim');
  post_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
  ids uuid[] := ARRAY[]::uuid[];
  new_id uuid;
  notes_before int;
  notes_after int;
  i int;
BEGIN
  notes_before := flood_count_notifications(NULL, NULL, NULL);

  FOR i IN 1..21 LOOP
    ids := ids || victim;
  END LOOP;

  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  BEGIN
    INSERT INTO comments (post_id, author_id, content, mentions)
    VALUES (post_id, attacker, 'twenty-one duplicate mentions', flood_mentions(ids))
    RETURNING id INTO new_id;
    IF new_id IS NOT NULL THEN
      RAISE EXCEPTION 'over-cap mention list was stored';
    END IF;
  EXCEPTION
    WHEN SQLSTATE 'P0001' THEN
      RAISE;
    WHEN OTHERS THEN
      NULL;
  END;

  IF EXISTS (SELECT 1 FROM comments WHERE content = 'twenty-one duplicate mentions') THEN
    RAISE EXCEPTION 'over-cap comment row remained after refusal';
  END IF;

  notes_after := flood_count_notifications(NULL, NULL, NULL);
  IF notes_after <> notes_before THEN
    RAISE EXCEPTION 'over-cap comment left % notification rows behind', notes_after - notes_before;
  END IF;
END $$;

-- Twenty-one distinct members are refused the same way.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  post_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
  ids uuid[];
  new_id uuid;
  notes_before int;
  notes_after int;
BEGIN
  SELECT array_agg(id ORDER BY label) INTO ids FROM (
    SELECT id, label FROM flood_users WHERE label = 'victim'
    UNION ALL
    SELECT id, label FROM flood_users WHERE label LIKE 'm%' AND label <= 'm20'
  ) AS members;

  IF array_length(ids, 1) <> 21 THEN
    RAISE EXCEPTION 'fixture built % ids, expected 21', array_length(ids, 1);
  END IF;

  notes_before := flood_count_notifications(NULL, NULL, NULL);
  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  BEGIN
    INSERT INTO comments (post_id, author_id, content, mentions)
    VALUES (post_id, attacker, 'twenty-one distinct mentions', flood_mentions(ids))
    RETURNING id INTO new_id;
    IF new_id IS NOT NULL THEN
      RAISE EXCEPTION 'over-cap distinct mention list was stored';
    END IF;
  EXCEPTION
    WHEN SQLSTATE 'P0001' THEN
      RAISE;
    WHEN OTHERS THEN
      NULL;
  END;

  IF EXISTS (SELECT 1 FROM comments WHERE content = 'twenty-one distinct mentions') THEN
    RAISE EXCEPTION 'over-cap distinct comment row remained after refusal';
  END IF;
  notes_after := flood_count_notifications(NULL, NULL, NULL);
  IF notes_after <> notes_before THEN
    RAISE EXCEPTION 'over-cap distinct comment left % notification rows behind', notes_after - notes_before;
  END IF;
END $$;

-- Exactly twenty distinct members: one mention notification each.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  post_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';
  ids uuid[];
  new_id uuid;
  member record;
  unread int;
  seen int := 0;
BEGIN
  SELECT array_agg(id ORDER BY label) INTO ids
  FROM flood_users
  WHERE label LIKE 'm%' AND label <= 'm20';

  IF array_length(ids, 1) <> 20 THEN
    RAISE EXCEPTION 'fixture built % ids, expected 20', array_length(ids, 1);
  END IF;

  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  INSERT INTO comments (post_id, author_id, content, mentions)
  VALUES (post_id, attacker, 'twenty distinct mentions', flood_mentions(ids))
  RETURNING id INTO new_id;

  FOR member IN
    SELECT id FROM flood_users WHERE label LIKE 'm%' AND label <= 'm20' ORDER BY label
  LOOP
    PERFORM set_config('request.jwt.claim.sub', member.id::text, true);
    SELECT count(*) INTO unread
    FROM notifications
    WHERE recipient_id = member.id AND read = false AND comment_id = new_id AND type = 'mention';
    IF unread <> 1 THEN
      RAISE EXCEPTION 'member % has % mention notifications, expected 1', member.id, unread;
    END IF;
    seen := seen + 1;
  END LOOP;

  IF seen <> 20 OR flood_count_notifications(new_id, NULL, 'mention') <> 20 THEN
    RAISE EXCEPTION 'twenty distinct mentions did not create one notification per member';
  END IF;
END $$;

-- A second comment about the same post notifies that recipient again.
-- Deduping is per comment, not for every future comment by this actor.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  victim uuid := (SELECT id FROM flood_users WHERE label = 'victim');
  post_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5';
  first_id uuid;
  second_id uuid;
  first_unread int;
  second_unread int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  INSERT INTO comments (post_id, author_id, content, mentions)
  VALUES (post_id, attacker, 'first legitimate mention', flood_mentions(ARRAY[victim]))
  RETURNING id INTO first_id;
  INSERT INTO comments (post_id, author_id, content, mentions)
  VALUES (post_id, attacker, 'second legitimate mention', flood_mentions(ARRAY[victim]))
  RETURNING id INTO second_id;

  PERFORM set_config('request.jwt.claim.sub', victim::text, true);
  SELECT count(*) INTO first_unread
  FROM notifications
  WHERE recipient_id = victim AND read = false AND comment_id = first_id AND type = 'mention';
  SELECT count(*) INTO second_unread
  FROM notifications
  WHERE recipient_id = victim AND read = false AND comment_id = second_id AND type = 'mention';

  IF first_unread <> 1 OR second_unread <> 1 THEN
    RAISE EXCEPTION 'separate comments produced % and % mention notifications', first_unread, second_unread;
  END IF;
END $$;

-- Replies are comments inserts and use the same trigger.
DO $$
DECLARE
  attacker uuid := (SELECT id FROM flood_users WHERE label = 'attacker');
  poster uuid := (SELECT id FROM flood_users WHERE label = 'poster');
  victim uuid := (SELECT id FROM flood_users WHERE label = 'victim');
  post_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6';
  parent_id uuid;
  reply_id uuid;
  victim_unread int;
  poster_comments int;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', attacker::text, true);
  INSERT INTO comments (post_id, author_id, content, mentions)
  VALUES (post_id, attacker, 'parent comment', '[]'::jsonb)
  RETURNING id INTO parent_id;

  INSERT INTO comments (post_id, author_id, parent_id, content, mentions)
  VALUES (
    post_id,
    attacker,
    parent_id,
    'reply with duplicate mentions',
    flood_mentions(ARRAY[victim, victim, victim, victim, victim])
  )
  RETURNING id INTO reply_id;

  PERFORM set_config('request.jwt.claim.sub', victim::text, true);
  SELECT count(*) INTO victim_unread
  FROM notifications
  WHERE recipient_id = victim AND read = false AND comment_id = reply_id AND type = 'mention';

  PERFORM set_config('request.jwt.claim.sub', poster::text, true);
  SELECT count(*) INTO poster_comments
  FROM notifications
  WHERE recipient_id = poster AND read = false AND comment_id = reply_id AND type = 'comment';

  IF victim_unread <> 1 OR poster_comments <> 1 THEN
    RAISE EXCEPTION 'reply duplicates: victim unread %, poster comment notifications %',
      victim_unread, poster_comments;
  END IF;
END $$;
