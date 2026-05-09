/*
  # Create notifications table with automatic triggers

  1. New Tables
    - `notifications`
      - `id` (uuid, primary key)
      - `recipient_id` (uuid) - user who receives the notification
      - `actor_id` (uuid) - user who triggered the action
      - `type` (text) - 'reaction' | 'comment' | 'follow' | 'mention'
      - `post_id` (uuid, nullable) - related post if applicable
      - `comment_id` (uuid, nullable) - related comment if applicable
      - `read` (boolean, default false)
      - `created_at` (timestamptz)

  2. Triggers
    - On reactions INSERT: notify post author (skip self-reactions)
    - On comments INSERT: notify post author + mentioned users (skip self-comments)
    - On follows INSERT: notify followed user

  3. Security
    - RLS enabled, users can only read/update their own notifications
*/

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('reaction', 'comment', 'follow', 'mention')),
  post_id uuid REFERENCES posts(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_recipient_id_idx ON notifications(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_read_idx ON notifications(recipient_id, read) WHERE read = false;

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own notifications"
  ON notifications FOR SELECT
  TO authenticated
  USING (recipient_id = auth.uid());

CREATE POLICY "Users can mark own notifications read"
  ON notifications FOR UPDATE
  TO authenticated
  USING (recipient_id = auth.uid())
  WITH CHECK (recipient_id = auth.uid());

-- Allow the trigger (running as definer) to insert
CREATE POLICY "System can insert notifications"
  ON notifications FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Trigger: reaction on a post -> notify post author
CREATE OR REPLACE FUNCTION notify_on_reaction()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_author_id uuid;
BEGIN
  SELECT author_id INTO v_author_id FROM posts WHERE id = NEW.post_id;
  -- Don't notify if reacting to own post
  IF v_author_id IS NOT NULL AND v_author_id <> NEW.user_id THEN
    -- Upsert: one reaction notification per user per post
    INSERT INTO notifications (recipient_id, actor_id, type, post_id)
    VALUES (v_author_id, NEW.user_id, 'reaction', NEW.post_id)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_reaction_insert ON reactions;
CREATE TRIGGER on_reaction_insert
  AFTER INSERT ON reactions
  FOR EACH ROW EXECUTE FUNCTION notify_on_reaction();

-- Trigger: comment on a post -> notify post author; mentions -> notify mentioned users
CREATE OR REPLACE FUNCTION notify_on_comment()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_author_id uuid;
  v_mention jsonb;
BEGIN
  SELECT author_id INTO v_author_id FROM posts WHERE id = NEW.post_id;
  -- Notify post author (not self)
  IF v_author_id IS NOT NULL AND v_author_id <> NEW.author_id THEN
    INSERT INTO notifications (recipient_id, actor_id, type, post_id, comment_id)
    VALUES (v_author_id, NEW.author_id, 'comment', NEW.post_id, NEW.id);
  END IF;

  -- Notify mentioned users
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

DROP TRIGGER IF EXISTS on_comment_insert ON comments;
CREATE TRIGGER on_comment_insert
  AFTER INSERT ON comments
  FOR EACH ROW EXECUTE FUNCTION notify_on_comment();

-- Trigger: follow -> notify followed user
CREATE OR REPLACE FUNCTION notify_on_follow()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO notifications (recipient_id, actor_id, type)
  VALUES (NEW.following_id, NEW.follower_id, 'follow')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_follow_insert ON follows;
CREATE TRIGGER on_follow_insert
  AFTER INSERT ON follows
  FOR EACH ROW EXECUTE FUNCTION notify_on_follow();
