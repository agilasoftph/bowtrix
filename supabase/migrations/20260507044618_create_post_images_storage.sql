/*
  # Create post-images storage bucket

  Creates a public storage bucket for post image uploads.
  Files are accessible publicly via URL after upload.
  Users can only upload/delete their own files (enforced by path prefix user_id/).
*/

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'post-images',
  'post-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload to their own folder
CREATE POLICY "Users can upload own post images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'post-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Allow public read
CREATE POLICY "Post images are publicly readable"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'post-images');

-- Allow users to delete own images
CREATE POLICY "Users can delete own post images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'post-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
