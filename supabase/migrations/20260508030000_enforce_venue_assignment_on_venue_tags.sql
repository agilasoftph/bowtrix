/*
  # Enforce venue assignment on venue-tagged posts and tournaments

  ## Problem
  Home-feed posts carry `venue_id`, `venue_type`, `venue_name` and
  `venue_image_url`, and the feed renders that venue as the post author. The
  posts INSERT/UPDATE policies only require `author_id = auth.uid()`, so any
  signed-in user could tag any store, range or club, with any label.
  Tournaments likewise accepted any `venue_id`/`venue_type` from the organizer.

  ## Fix
  BEFORE INSERT/UPDATE triggers that, whenever a venue tag is written:
  - require a `venue_assignments` row for the post author (or tournament
    organizer) with the same `venue_type` and `venue_id`;
  - require the venue row to exist, locking it and the assignment FOR SHARE so
    a concurrent rename or revocation cannot interleave with the write;
  - for posts, require `venue_name` and `venue_image_url` to equal the venue
    row's current `name` and `image_url`, so the label cannot be a lookalike.
  Editing a venue-tagged post's content also requires a current assignment.
  Counter-only updates (reaction_count, comment_count, updated_at) are not
  affected.
*/

CREATE OR REPLACE FUNCTION enforce_post_venue_tag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
  v_image text;
  v_venue_changed boolean;
BEGIN
  v_venue_changed := TG_OP = 'INSERT'
    OR NEW.venue_id IS DISTINCT FROM OLD.venue_id
    OR NEW.venue_type IS DISTINCT FROM OLD.venue_type
    OR NEW.venue_name IS DISTINCT FROM OLD.venue_name
    OR NEW.venue_image_url IS DISTINCT FROM OLD.venue_image_url
    OR NEW.author_id IS DISTINCT FROM OLD.author_id;

  IF NOT v_venue_changed THEN
    IF NEW.venue_id IS NULL
       OR (to_jsonb(NEW) - 'reaction_count' - 'comment_count' - 'updated_at')
          = (to_jsonb(OLD) - 'reaction_count' - 'comment_count' - 'updated_at') THEN
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.venue_id IS NULL THEN
    IF NEW.venue_type IS NOT NULL OR NEW.venue_name IS NOT NULL OR NEW.venue_image_url IS NOT NULL THEN
      RAISE EXCEPTION 'venue_type, venue_name and venue_image_url require venue_id'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  PERFORM 1 FROM venue_assignments
  WHERE user_id = NEW.author_id
    AND venue_type = NEW.venue_type
    AND venue_id = NEW.venue_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not assigned to this venue' USING ERRCODE = '42501';
  END IF;

  IF NOT v_venue_changed THEN
    RETURN NEW;
  END IF;

  IF NEW.venue_type = 'store' THEN
    SELECT name, image_url INTO v_name, v_image FROM stores WHERE id = NEW.venue_id FOR SHARE;
  ELSIF NEW.venue_type = 'range' THEN
    SELECT name, image_url INTO v_name, v_image FROM ranges WHERE id = NEW.venue_id FOR SHARE;
  ELSIF NEW.venue_type = 'club' THEN
    SELECT name, image_url INTO v_name, v_image FROM clubs WHERE id = NEW.venue_id FOR SHARE;
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'venue does not exist' USING ERRCODE = '42501';
  END IF;

  -- The client sends image_url ?? '' for venues without an image.
  IF NEW.venue_name IS DISTINCT FROM v_name
     OR coalesce(NEW.venue_image_url, '') <> coalesce(v_image, '') THEN
    RAISE EXCEPTION 'venue_name and venue_image_url must match the venue'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION enforce_post_venue_tag() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enforce_post_venue_tag ON posts;
CREATE TRIGGER enforce_post_venue_tag
  BEFORE INSERT OR UPDATE ON posts
  FOR EACH ROW EXECUTE FUNCTION enforce_post_venue_tag();

CREATE OR REPLACE FUNCTION enforce_tournament_venue_tag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.venue_id IS NOT DISTINCT FROM OLD.venue_id
     AND NEW.venue_type IS NOT DISTINCT FROM OLD.venue_type
     AND NEW.organizer_id IS NOT DISTINCT FROM OLD.organizer_id THEN
    RETURN NEW;
  END IF;

  IF NEW.venue_id IS NULL THEN
    IF NEW.venue_type IS NOT NULL THEN
      RAISE EXCEPTION 'venue_type requires venue_id' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  PERFORM 1 FROM venue_assignments
  WHERE user_id = NEW.organizer_id
    AND venue_type = NEW.venue_type
    AND venue_id = NEW.venue_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not assigned to this venue' USING ERRCODE = '42501';
  END IF;

  IF NEW.venue_type = 'range' THEN
    PERFORM 1 FROM ranges WHERE id = NEW.venue_id FOR SHARE;
  ELSIF NEW.venue_type = 'club' THEN
    PERFORM 1 FROM clubs WHERE id = NEW.venue_id FOR SHARE;
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'venue does not exist' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION enforce_tournament_venue_tag() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enforce_tournament_venue_tag ON tournaments;
CREATE TRIGGER enforce_tournament_venue_tag
  BEFORE INSERT OR UPDATE ON tournaments
  FOR EACH ROW EXECUTE FUNCTION enforce_tournament_venue_tag();
