/*
  # Add Comment Reactions

  1. New Tables
    - `comment_reactions`
      - `id` (uuid, primary key)
      - `comment_id` (uuid, FK to comments)
      - `user_id` (uuid, FK to profiles)
      - `reaction_type` (text, one of the reaction types)
      - `created_at` (timestamptz)
      - Unique constraint on (comment_id, user_id) — one reaction per user per comment

  2. Changes to `comments`
    - Add `reaction_count` column (int, default 0)

  3. Triggers
    - `update_comment_reaction_count` — increments/decrements reaction_count on insert/delete

  4. Security
    - RLS enabled on comment_reactions
    - Authenticated users can read all comment reactions
    - Authenticated users can insert/delete their own reactions
*/

-- Add reaction_count to comments
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'comments' AND column_name = 'reaction_count'
  ) THEN
    ALTER TABLE comments ADD COLUMN reaction_count integer NOT NULL DEFAULT 0;
  END IF;
END $$;

-- Create comment_reactions table
CREATE TABLE IF NOT EXISTS comment_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reaction_type text NOT NULL CHECK (reaction_type IN ('like','love','fire','bullseye','clap')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (comment_id, user_id)
);

ALTER TABLE comment_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Comment reactions are publicly readable"
  ON comment_reactions FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can insert own comment reactions"
  ON comment_reactions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own comment reactions"
  ON comment_reactions FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own comment reactions"
  ON comment_reactions FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Trigger to maintain reaction_count on comments
CREATE OR REPLACE FUNCTION update_comment_reaction_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE comments SET reaction_count = reaction_count + 1 WHERE id = NEW.comment_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE comments SET reaction_count = GREATEST(reaction_count - 1, 0) WHERE id = OLD.comment_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS on_comment_reaction_change ON comment_reactions;
CREATE TRIGGER on_comment_reaction_change
  AFTER INSERT OR DELETE ON comment_reactions
  FOR EACH ROW EXECUTE FUNCTION update_comment_reaction_count();
