/*
  # Keep club post photos private

  1. post-images: drop the "by direct path" SELECT policy. Every upload is
     stored as <uid>/<file>, so the two-segment check matched every object and
     let anyone (including anon) list the whole bucket. The bucket stays public
     for feed posts, and public object URLs do not need a SELECT policy. Owners
     keep SELECT on their own folder so they can manage their own files.

  2. club-post-images: new private bucket for photos attached to club posts.
     Objects are uploaded to <uid>/<file> by their author. Reading an object
     (which is required to list it or mint a signed URL) is allowed only to its
     uploader, or to an approved member of a club whose post by that same
     uploader references the object through club_posts.image_path.

  3. club_posts.image_path: the object name in club-post-images.
*/

-- ── 1. post-images: stop public listing ─────────────────────────────────────
DROP POLICY IF EXISTS "Post images are publicly readable by direct path" ON storage.objects;
DROP POLICY IF EXISTS "Post images are publicly readable" ON storage.objects;

DROP POLICY IF EXISTS "Users can read own post images" ON storage.objects;
CREATE POLICY "Users can read own post images"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'post-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ── 2. Private bucket for club post images ──────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'club-post-images',
  'club-post-images',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET public = false;

-- ── 3. club_posts.image_path ────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'club_posts' AND column_name = 'image_path'
  ) THEN
    ALTER TABLE club_posts ADD COLUMN image_path text NOT NULL DEFAULT '';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_club_posts_image_path
  ON club_posts(image_path) WHERE image_path <> '';

-- ── 4. club-post-images object policies ─────────────────────────────────────
DROP POLICY IF EXISTS "Users can upload own club post images" ON storage.objects;
CREATE POLICY "Users can upload own club post images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'club-post-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Uploaders and approved club members can read club post images" ON storage.objects;
CREATE POLICY "Uploaders and approved club members can read club post images"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'club-post-images'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1
        FROM club_posts cp
        JOIN club_members cm ON cm.club_id = cp.club_id
        WHERE cp.image_path = storage.objects.name
          AND cp.user_id::text = (storage.foldername(storage.objects.name))[1]
          AND cm.user_id = auth.uid()
          AND cm.status = 'approved'
      )
    )
  );

DROP POLICY IF EXISTS "Users can delete own club post images" ON storage.objects;
CREATE POLICY "Users can delete own club post images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'club-post-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
