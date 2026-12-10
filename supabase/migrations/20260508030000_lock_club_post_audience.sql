/*
  # Lock the audience of club posts and reactions

  ## Problem
  The club_posts UPDATE policy only checked that the caller was the author,
  so an author could rewrite club_id and place their post in the members-only
  feed of any club, and could keep editing a post after leaving the club.

  ## Changes
  1. club_posts UPDATE policy now requires the author to be an approved member
     of the post's club, both for the existing row and for the new row.
  2. A BEFORE UPDATE trigger rejects any change to club_posts.club_id or
     club_posts.user_id. A post stays in the club and with the author it was
     created for.
  3. The same trigger guard is applied to club_post_reactions.post_id and
     club_post_reactions.user_id, so a reaction cannot be moved onto a post in
     another club.
*/

DROP POLICY IF EXISTS "Post authors can update their club posts" ON club_posts;

CREATE POLICY "Post authors can update their club posts"
  ON club_posts FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM club_members
      WHERE club_members.club_id = club_posts.club_id
        AND club_members.user_id = auth.uid()
        AND club_members.status = 'approved'
    )
  )
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM club_members
      WHERE club_members.club_id = club_posts.club_id
        AND club_members.user_id = auth.uid()
        AND club_members.status = 'approved'
    )
  );

CREATE OR REPLACE FUNCTION prevent_club_post_audience_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.club_id IS DISTINCT FROM OLD.club_id THEN
    RAISE EXCEPTION 'club posts cannot be moved to another club';
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'club post author cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION prevent_club_post_audience_change() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION prevent_club_post_audience_change() FROM anon;
REVOKE EXECUTE ON FUNCTION prevent_club_post_audience_change() FROM authenticated;

DROP TRIGGER IF EXISTS trg_prevent_club_post_audience_change ON club_posts;
CREATE TRIGGER trg_prevent_club_post_audience_change
  BEFORE UPDATE ON club_posts
  FOR EACH ROW EXECUTE FUNCTION prevent_club_post_audience_change();

CREATE OR REPLACE FUNCTION prevent_club_post_reaction_move()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.post_id IS DISTINCT FROM OLD.post_id THEN
    RAISE EXCEPTION 'club post reactions cannot be moved to another post';
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'club post reaction author cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION prevent_club_post_reaction_move() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION prevent_club_post_reaction_move() FROM anon;
REVOKE EXECUTE ON FUNCTION prevent_club_post_reaction_move() FROM authenticated;

DROP TRIGGER IF EXISTS trg_prevent_club_post_reaction_move ON club_post_reactions;
CREATE TRIGGER trg_prevent_club_post_reaction_move
  BEFORE UPDATE ON club_post_reactions
  FOR EACH ROW EXECUTE FUNCTION prevent_club_post_reaction_move();
