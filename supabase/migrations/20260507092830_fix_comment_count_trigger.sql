/*
  # Fix comment_count on posts

  1. Add trigger function to increment/decrement comment_count on posts
     when comments are inserted or deleted
  2. Backfill existing comment_count values from actual comment rows
*/

CREATE OR REPLACE FUNCTION public.update_comment_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

DROP TRIGGER IF EXISTS on_comment_count_change ON public.comments;

CREATE TRIGGER on_comment_count_change
  AFTER INSERT OR DELETE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.update_comment_count();

-- Backfill existing counts
UPDATE public.posts p
SET comment_count = (
  SELECT COUNT(*) FROM public.comments c WHERE c.post_id = p.id
);
