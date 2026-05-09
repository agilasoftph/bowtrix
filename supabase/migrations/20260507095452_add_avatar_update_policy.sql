/*
  # Add UPDATE policy for avatars bucket

  The avatar upload uses upsert:true which requires both INSERT and UPDATE
  permissions. The INSERT policy exists but UPDATE was missing, causing
  avatar re-uploads to fail silently.
*/

CREATE POLICY "Uploaders can update own avatars"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );
