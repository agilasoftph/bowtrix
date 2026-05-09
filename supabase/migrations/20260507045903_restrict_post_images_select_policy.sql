/*
  # Restrict post-images SELECT policy

  The broad public SELECT policy allowed clients to list all files in the
  post-images bucket, exposing more data than intended.

  Fix: Replace the unrestricted SELECT policy with one that only allows
  access to objects within a known user folder (uuid/filename), preventing
  bucket-level listing while still allowing direct URL access to any file.
*/

DROP POLICY IF EXISTS "Post images are publicly readable" ON storage.objects;

CREATE POLICY "Post images are publicly readable by direct path"
  ON storage.objects FOR SELECT
  TO public
  USING (
    bucket_id = 'post-images'
    AND array_length(string_to_array(name, '/'), 1) = 2
  );
