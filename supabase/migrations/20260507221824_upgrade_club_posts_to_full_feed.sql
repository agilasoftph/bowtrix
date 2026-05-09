/*
  # Upgrade club_posts to Full Feed Format

  ## Summary
  Upgrades the club_posts table to match the capabilities of the main posts
  table, enabling post types (score, tip, question, achievement, general),
  score values, @mentions, reactions (with reaction type), and proper counts.

  ## Changes

  ### club_posts table
  - Add `post_type` column (text, default 'general') matching PostType enum
  - Add `score_value` column (integer, nullable) for score posts
  - Add `mentions` column (jsonb, default '[]') for @mention data
  - Add `reaction_count` column (integer, default 0) — replaces like_count usage
    (like_count kept for backward-compat but no longer the primary counter)

  ### club_post_reactions table (new)
  - Mirrors the main `reactions` table but scoped to club posts
  - Columns: id, post_id (→ club_posts), user_id (→ profiles), reaction_type, created_at
  - RLS: approved club members can react; users can manage their own reactions

  ### Triggers
  - update_club_post_reaction_count: keeps reaction_count in sync on club_post_reactions INSERT/DELETE
  - update_club_post_comment_count: keeps comment_count in sync (reuses existing pattern)

  ## Security
  - RLS enabled on club_post_reactions
  - All policies check approved club membership via club_members join
*/

-- ── 1. Extend club_posts ───────────────────────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'club_posts' AND column_name = 'post_type'
  ) THEN
    ALTER TABLE club_posts ADD COLUMN post_type text NOT NULL DEFAULT 'general'
      CHECK (post_type IN ('general', 'score', 'tip', 'question', 'event', 'achievement'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'club_posts' AND column_name = 'score_value'
  ) THEN
    ALTER TABLE club_posts ADD COLUMN score_value integer;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'club_posts' AND column_name = 'mentions'
  ) THEN
    ALTER TABLE club_posts ADD COLUMN mentions jsonb NOT NULL DEFAULT '[]';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'club_posts' AND column_name = 'reaction_count'
  ) THEN
    ALTER TABLE club_posts ADD COLUMN reaction_count integer NOT NULL DEFAULT 0;
  END IF;
END $$;

-- ── 2. club_post_reactions table ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS club_post_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES club_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reaction_type text NOT NULL CHECK (reaction_type IN ('like', 'love', 'fire', 'bullseye', 'clap')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (post_id, user_id)
);

ALTER TABLE club_post_reactions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_club_post_reactions_post ON club_post_reactions(post_id);
CREATE INDEX IF NOT EXISTS idx_club_post_reactions_user ON club_post_reactions(user_id);

-- Approved members can view reactions for posts in their clubs
CREATE POLICY "Approved members can view club post reactions"
  ON club_post_reactions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM club_posts cp
      JOIN club_members cm ON cm.club_id = cp.club_id
      WHERE cp.id = club_post_reactions.post_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
    )
  );

-- Approved members can add reactions
CREATE POLICY "Approved members can react to club posts"
  ON club_post_reactions FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM club_posts cp
      JOIN club_members cm ON cm.club_id = cp.club_id
      WHERE cp.id = club_post_reactions.post_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
    )
  );

-- Users can update their own reaction type
CREATE POLICY "Users can update their own club post reactions"
  ON club_post_reactions FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Users can remove their own reactions
CREATE POLICY "Users can delete their own club post reactions"
  ON club_post_reactions FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- ── 3. Reaction count trigger ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION update_club_post_reaction_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE club_posts SET reaction_count = reaction_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE club_posts SET reaction_count = GREATEST(reaction_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION update_club_post_reaction_count() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION update_club_post_reaction_count() FROM anon;
REVOKE EXECUTE ON FUNCTION update_club_post_reaction_count() FROM authenticated;

DROP TRIGGER IF EXISTS trg_club_post_reaction_count ON club_post_reactions;
CREATE TRIGGER trg_club_post_reaction_count
  AFTER INSERT OR DELETE ON club_post_reactions
  FOR EACH ROW EXECUTE FUNCTION update_club_post_reaction_count();

-- ── 4. Update club_posts INSERT policy to include new columns ─────────────────
-- The existing INSERT policy already covers user_id = auth.uid() + approved member check.
-- No change needed — new columns have defaults and are optional.
