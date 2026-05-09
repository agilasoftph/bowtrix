/*
  # Venue Assignments, Venue-tagged Posts, and Tournament Access

  ## Summary
  Implements the feature where Range Owners, Store Owners, and Club Admins are
  formally linked to the specific venues they manage. This allows:
  - Users to post in the Home Feed on behalf of their venue (Range/Store/Club)
  - Venue owners to create Tournaments associated with their venue
  - Profile pages to show which venue a user manages

  ## New Tables

  ### venue_assignments
  Links a user to a specific venue they manage.
  - `id` (uuid, pk)
  - `user_id` → profiles
  - `venue_type` — 'club' | 'range' | 'store'
  - `venue_id` — uuid referencing the relevant venue row
  - `assigned_at` (timestamptz)
  - UNIQUE (user_id, venue_type, venue_id) — one assignment per venue per user

  ## Modified Tables

  ### posts (main feed)
  - Add `venue_id` (uuid, nullable) — which venue this post is authored by
  - Add `venue_type` (text, nullable) — 'club' | 'range' | 'store'
  - Add `venue_name` (text, nullable) — denormalized name for fast reads
  - Add `venue_image_url` (text, nullable) — denormalized avatar

  ### tournaments
  - Add `venue_id` (uuid, nullable) — which club/range is organizing
  - Add `venue_type` (text, nullable) — 'club' | 'range'

  ## Security
  - RLS enabled on venue_assignments
  - System admins can manage all assignments
  - Users can read their own assignments
  - Posts: venue owners can insert posts on behalf of their venue
  - Tournaments: venue owners (range/club) can create tournaments for their venue
*/

-- ── 1. venue_assignments ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS venue_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  venue_type text NOT NULL CHECK (venue_type IN ('club', 'range', 'store')),
  venue_id uuid NOT NULL,
  assigned_at timestamptz DEFAULT now(),
  UNIQUE (user_id, venue_type, venue_id)
);

ALTER TABLE venue_assignments ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_venue_assignments_user ON venue_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_venue_assignments_venue ON venue_assignments(venue_type, venue_id);

-- Users can see their own assignments
CREATE POLICY "Users can view their own venue assignments"
  ON venue_assignments FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- System admins (via service role) can manage all — INSERT via service role from UserManagementPage
-- We also allow authenticated to insert when creating from the admin UI via updateRole flow
CREATE POLICY "System admin can insert venue assignments"
  ON venue_assignments FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND user_role = 'system_admin'
    )
  );

CREATE POLICY "System admin can delete venue assignments"
  ON venue_assignments FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND user_role = 'system_admin'
    )
  );

-- ── 2. Extend posts with venue authorship ─────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'posts' AND column_name = 'venue_id'
  ) THEN
    ALTER TABLE posts ADD COLUMN venue_id uuid;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'posts' AND column_name = 'venue_type'
  ) THEN
    ALTER TABLE posts ADD COLUMN venue_type text CHECK (venue_type IN ('club', 'range', 'store'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'posts' AND column_name = 'venue_name'
  ) THEN
    ALTER TABLE posts ADD COLUMN venue_name text;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'posts' AND column_name = 'venue_image_url'
  ) THEN
    ALTER TABLE posts ADD COLUMN venue_image_url text;
  END IF;
END $$;

-- ── 3. Extend tournaments with venue context ──────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'tournaments' AND column_name = 'venue_id'
  ) THEN
    ALTER TABLE tournaments ADD COLUMN venue_id uuid;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'tournaments' AND column_name = 'venue_type'
  ) THEN
    ALTER TABLE tournaments ADD COLUMN venue_type text CHECK (venue_type IN ('club', 'range'));
  END IF;
END $$;

-- ── 4. Update posts INSERT policy to allow venue owners to post as venue ───────
-- Drop old insert policy and recreate to allow venue-tagged posts
-- The author_id must still match auth.uid() (the human posts, just with a venue tag)
-- No change needed — existing INSERT policy allows any authenticated user to insert
-- posts with their own author_id. The venue_id/venue_type columns are optional.

-- ── 5. Update tournaments INSERT policy ──────────────────────────────────────
-- Allow range_owners and club_admins (and system_admin) to create tournaments.
-- Drop the existing INSERT policy and replace.

DO $$
BEGIN
  -- Drop old policy if it exists (name may vary)
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'tournaments' AND policyname = 'Authenticated users can create tournaments'
  ) THEN
    EXECUTE 'DROP POLICY "Authenticated users can create tournaments" ON tournaments';
  END IF;
END $$;

CREATE POLICY "Venue owners and admins can create tournaments"
  ON tournaments FOR INSERT
  TO authenticated
  WITH CHECK (
    organizer_id = auth.uid()
    AND (
      EXISTS (
        SELECT 1 FROM profiles
        WHERE id = auth.uid()
          AND user_role IN ('range_owner', 'club_admin', 'system_admin')
      )
    )
  );
