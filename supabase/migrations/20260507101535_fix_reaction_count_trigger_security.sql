/*
  # Fix reaction count trigger security

  The update_reaction_count() trigger function was SECURITY INVOKER, meaning
  it ran as the authenticated user. RLS on the posts table blocked that user
  from updating other users' post counts, so reaction_count stayed at 0.

  Fix: switch to SECURITY DEFINER so the trigger always has permission to
  update posts.reaction_count regardless of who fired the trigger.

  Also backfills all existing posts with the correct reaction count.
*/

CREATE OR REPLACE FUNCTION public.update_reaction_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

-- Revoke direct execution — this is only called by the trigger
REVOKE ALL ON FUNCTION public.update_reaction_count() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_reaction_count() FROM anon;
REVOKE ALL ON FUNCTION public.update_reaction_count() FROM authenticated;

-- Backfill all posts with accurate reaction counts
UPDATE posts p
SET reaction_count = (
  SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id
);
