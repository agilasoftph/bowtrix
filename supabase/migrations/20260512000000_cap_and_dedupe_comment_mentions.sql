/*
  # Cap and dedupe comment mentions

  ## Problem
  notify_on_comment() inserted one 'mention' notification per entry in
  comments.mentions. The list had no size limit and nothing deduplicated it:
  the trigger's ON CONFLICT DO NOTHING had no unique key to conflict on. A
  signed-in user could repeat another member's id thousands of times in one
  comment and create that many notifications for them.

  ## Fix
  1. comments.mentions must be a JSON array of at most 20 entries.
  2. Existing duplicate mention notifications are removed, and a unique index
     allows one mention notification per recipient per comment, so the
     trigger's ON CONFLICT DO NOTHING drops repeats.
  3. notify_on_comment() refuses over-cap lists and inserts one notification
     per distinct mentioned id.
*/

ALTER TABLE comments DROP CONSTRAINT IF EXISTS comments_mentions_max_entries;
ALTER TABLE comments ADD CONSTRAINT comments_mentions_max_entries CHECK (
  mentions IS NULL
  OR CASE
       WHEN jsonb_typeof(mentions) = 'array' THEN jsonb_array_length(mentions) <= 20
       ELSE false
     END
) NOT VALID;

DELETE FROM notifications
WHERE id IN (
  SELECT id
  FROM (
    SELECT id,
           row_number() OVER (
             PARTITION BY recipient_id, comment_id
             ORDER BY read DESC, created_at, id
           ) AS rn
    FROM notifications
    WHERE type = 'mention' AND comment_id IS NOT NULL
  ) ranked
  WHERE rn > 1
);

CREATE UNIQUE INDEX IF NOT EXISTS notifications_mention_recipient_comment_key
  ON notifications (recipient_id, comment_id)
  WHERE type = 'mention';

CREATE OR REPLACE FUNCTION notify_on_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_author_id uuid;
BEGIN
  SELECT author_id INTO v_author_id FROM posts WHERE id = NEW.post_id;
  IF v_author_id IS NOT NULL AND v_author_id <> NEW.author_id THEN
    INSERT INTO notifications (recipient_id, actor_id, type, post_id, comment_id)
    VALUES (v_author_id, NEW.author_id, 'comment', NEW.post_id, NEW.id);
  END IF;

  IF NEW.mentions IS NOT NULL THEN
    IF jsonb_typeof(NEW.mentions) <> 'array' OR jsonb_array_length(NEW.mentions) > 20 THEN
      RAISE EXCEPTION 'comment mentions must be an array of at most 20 entries'
        USING ERRCODE = 'check_violation';
    END IF;

    INSERT INTO notifications (recipient_id, actor_id, type, post_id, comment_id)
    SELECT m.mentioned_id, NEW.author_id, 'mention', NEW.post_id, NEW.id
    FROM (
      SELECT DISTINCT (elem->>'id')::uuid AS mentioned_id
      FROM jsonb_array_elements(NEW.mentions) AS elem
    ) m
    WHERE m.mentioned_id <> NEW.author_id
      AND m.mentioned_id <> v_author_id
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;
