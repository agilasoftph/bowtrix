/*
  # Add reaction count trigger

  Keeps posts.reaction_count in sync automatically when rows are
  inserted into or deleted from the reactions table.

  - New function: update_reaction_count()
  - New trigger: on_reaction_count_change on reactions table
*/

CREATE OR REPLACE FUNCTION public.update_reaction_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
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

DROP TRIGGER IF EXISTS on_reaction_count_change ON reactions;

CREATE TRIGGER on_reaction_count_change
  AFTER INSERT OR DELETE ON reactions
  FOR EACH ROW EXECUTE FUNCTION public.update_reaction_count();

REVOKE ALL ON FUNCTION public.update_reaction_count() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_reaction_count() FROM anon;
REVOKE ALL ON FUNCTION public.update_reaction_count() FROM authenticated;
