/*
  # Club Membership Approval, Exclusive Posts & Group Messaging

  ## Overview
  Extends the clubs feature with:
  1. Membership approval workflow — members must be approved by the club owner/admin
  2. Club-exclusive posts — posts visible only to approved club members
  3. Club group messaging — a shared message thread per club for members

  ## Changes

  ### Modified Tables
  - `club_members`: adds `status` column ('pending' | 'approved' | 'rejected'), defaults to 'pending'

  ### New Tables
  - `club_posts`: posts scoped to a specific club, visible only to approved members
  - `club_post_likes`: likes on club posts
  - `club_messages`: group chat messages within a club

  ## Security
  - All tables have RLS enabled
  - Club posts and messages are only accessible to approved members
  - Only club admins/owners can approve/reject membership requests
  - Only the post/message author can delete their own content
*/

-- ─── 1. Add status to club_members ───────────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'club_members' AND column_name = 'status'
  ) THEN
    ALTER TABLE club_members ADD COLUMN status text NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

-- Existing members (auto-joined before this migration) are grandfathered as approved
UPDATE club_members SET status = 'approved' WHERE status = 'pending';

-- ─── 2. Club posts ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS club_posts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id     uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content     text NOT NULL DEFAULT '',
  image_url   text NOT NULL DEFAULT '',
  like_count  integer NOT NULL DEFAULT 0,
  comment_count integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE club_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Approved club members can view club posts"
  ON club_posts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM club_members
      WHERE club_members.club_id = club_posts.club_id
        AND club_members.user_id = auth.uid()
        AND club_members.status = 'approved'
    )
  );

CREATE POLICY "Approved club members can create club posts"
  ON club_posts FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM club_members
      WHERE club_members.club_id = club_posts.club_id
        AND club_members.user_id = auth.uid()
        AND club_members.status = 'approved'
    )
  );

CREATE POLICY "Post authors can update their club posts"
  ON club_posts FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Post authors can delete their club posts"
  ON club_posts FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ─── 3. Club post likes ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS club_post_likes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    uuid NOT NULL REFERENCES club_posts(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, user_id)
);

ALTER TABLE club_post_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Approved members can view club post likes"
  ON club_post_likes FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM club_posts cp
      JOIN club_members cm ON cm.club_id = cp.club_id
      WHERE cp.id = club_post_likes.post_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
    )
  );

CREATE POLICY "Approved members can like club posts"
  ON club_post_likes FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM club_posts cp
      JOIN club_members cm ON cm.club_id = cp.club_id
      WHERE cp.id = club_post_likes.post_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
    )
  );

CREATE POLICY "Members can unlike (delete) their own likes"
  ON club_post_likes FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ─── 4. Club messages (group chat) ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS club_messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id    uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content    text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE club_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Approved members can view club messages"
  ON club_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM club_members
      WHERE club_members.club_id = club_messages.club_id
        AND club_members.user_id = auth.uid()
        AND club_members.status = 'approved'
    )
  );

CREATE POLICY "Approved members can send club messages"
  ON club_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM club_members
      WHERE club_members.club_id = club_messages.club_id
        AND club_members.user_id = auth.uid()
        AND club_members.status = 'approved'
    )
  );

CREATE POLICY "Message authors can delete their own messages"
  ON club_messages FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- ─── 5. Club member RLS: admins can approve/reject ───────────────────────────

-- Drop the old blanket delete policy if it exists and replace with scoped ones
DROP POLICY IF EXISTS "Users can leave clubs" ON club_members;
DROP POLICY IF EXISTS "Users can join clubs" ON club_members;

-- Members can request to join (INSERT their own pending record)
CREATE POLICY "Users can request club membership"
  ON club_members FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'pending');

-- Members can leave (delete their own membership)
CREATE POLICY "Members can leave clubs"
  ON club_members FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Club admins (and creators) can approve or reject pending requests
CREATE POLICY "Club admins can update membership status"
  ON club_members FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM club_members cm2
      WHERE cm2.club_id = club_members.club_id
        AND cm2.user_id = auth.uid()
        AND cm2.role = 'admin'
        AND cm2.status = 'approved'
    )
    OR
    EXISTS (
      SELECT 1 FROM clubs
      WHERE clubs.id = club_members.club_id
        AND clubs.created_by = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM club_members cm2
      WHERE cm2.club_id = club_members.club_id
        AND cm2.user_id = auth.uid()
        AND cm2.role = 'admin'
        AND cm2.status = 'approved'
    )
    OR
    EXISTS (
      SELECT 1 FROM clubs
      WHERE clubs.id = club_members.club_id
        AND clubs.created_by = auth.uid()
    )
  );

-- ─── 6. Indexes ───────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_club_members_status ON club_members(club_id, status);
CREATE INDEX IF NOT EXISTS idx_club_posts_club_id ON club_posts(club_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_club_messages_club_id ON club_messages(club_id, created_at ASC);

-- ─── 7. Like count trigger for club_posts ────────────────────────────────────

CREATE OR REPLACE FUNCTION update_club_post_like_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE club_posts SET like_count = like_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE club_posts SET like_count = GREATEST(like_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_club_post_like_count ON club_post_likes;
CREATE TRIGGER trg_club_post_like_count
  AFTER INSERT OR DELETE ON club_post_likes
  FOR EACH ROW EXECUTE FUNCTION update_club_post_like_count();
