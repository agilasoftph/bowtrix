/*
  # Fix SECURITY DEFINER functions: remove pg_temp from search_path

  ## Problem
  Supabase flags SECURITY DEFINER functions that include pg_temp in their
  search_path as a security risk. An attacker could create objects in pg_temp
  that shadow real objects, hijacking the function's execution.

  ## Fix
  Recreate all five flagged trigger functions with SET search_path = public only.
  No logic changes.
*/

CREATE OR REPLACE FUNCTION notify_on_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_author_id uuid;
  v_mention jsonb;
BEGIN
  SELECT author_id INTO v_author_id FROM posts WHERE id = NEW.post_id;
  IF v_author_id IS NOT NULL AND v_author_id <> NEW.author_id THEN
    INSERT INTO notifications (recipient_id, actor_id, type, post_id, comment_id)
    VALUES (v_author_id, NEW.author_id, 'comment', NEW.post_id, NEW.id);
  END IF;

  IF NEW.mentions IS NOT NULL THEN
    FOR v_mention IN SELECT * FROM jsonb_array_elements(NEW.mentions)
    LOOP
      DECLARE
        v_mentioned_id uuid;
      BEGIN
        v_mentioned_id := (v_mention->>'id')::uuid;
        IF v_mentioned_id <> NEW.author_id AND v_mentioned_id <> v_author_id THEN
          INSERT INTO notifications (recipient_id, actor_id, type, post_id, comment_id)
          VALUES (v_mentioned_id, NEW.author_id, 'mention', NEW.post_id, NEW.id)
          ON CONFLICT DO NOTHING;
        END IF;
      END;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION notify_on_follow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO notifications (recipient_id, actor_id, type)
  VALUES (NEW.following_id, NEW.follower_id, 'follow')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION notify_on_reaction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_author_id uuid;
BEGIN
  SELECT author_id INTO v_author_id FROM posts WHERE id = NEW.post_id;
  IF v_author_id IS NOT NULL AND v_author_id <> NEW.user_id THEN
    INSERT INTO notifications (recipient_id, actor_id, type, post_id)
    VALUES (v_author_id, NEW.user_id, 'reaction', NEW.post_id)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION update_comment_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE posts SET comment_count = comment_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE posts SET comment_count = GREATEST(comment_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION update_reaction_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE posts SET reaction_count = reaction_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE posts SET reaction_count = GREATEST(reaction_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;
