/*
  # Add club_post_comments table

  ## Summary
  Adds a comments table for club posts, enabling the same comment UX
  as the main feed inside the club feed tab.

  ## New Tables
  - `club_post_comments`
    - `id` (uuid, pk)
    - `post_id` (uuid, → club_posts)
    - `user_id` (uuid, → profiles)
    - `content` (text, non-empty)
    - `created_at` (timestamptz)

  ## Security
  - RLS enabled
  - Approved club members can read and write comments on posts in their clubs
  - Authors can delete their own comments

  ## Triggers
  - Keeps comment_count on club_posts accurate
*/

CREATE TABLE IF NOT EXISTS club_post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES club_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) > 0),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE club_post_comments ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_club_post_comments_post ON club_post_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_club_post_comments_user ON club_post_comments(user_id);

-- Approved members can read comments
CREATE POLICY "Approved members can view club post comments"
  ON club_post_comments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM club_posts cp
      JOIN club_members cm ON cm.club_id = cp.club_id
      WHERE cp.id = club_post_comments.post_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
    )
  );

-- Approved members can post comments
CREATE POLICY "Approved members can comment on club posts"
  ON club_post_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM club_posts cp
      JOIN club_members cm ON cm.club_id = cp.club_id
      WHERE cp.id = club_post_comments.post_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
    )
  );

-- Authors can delete their own comments
CREATE POLICY "Authors can delete their own club post comments"
  ON club_post_comments FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- ── Comment count trigger ─────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION update_club_post_comment_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE club_posts SET comment_count = comment_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE club_posts SET comment_count = GREATEST(comment_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION update_club_post_comment_count() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION update_club_post_comment_count() FROM anon;
REVOKE EXECUTE ON FUNCTION update_club_post_comment_count() FROM authenticated;

DROP TRIGGER IF EXISTS trg_club_post_comment_count ON club_post_comments;
CREATE TRIGGER trg_club_post_comment_count
  AFTER INSERT OR DELETE ON club_post_comments
  FOR EACH ROW EXECUTE FUNCTION update_club_post_comment_count();
