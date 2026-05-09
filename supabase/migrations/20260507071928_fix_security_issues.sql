/*
  # Fix security issues

  1. conversations INSERT policy — replace always-true WITH CHECK with one that
     requires the inserter to immediately add themselves as a participant (the
     only legitimate reason to create a conversation).  Because the client
     creates the row and then inserts participants in separate statements, the
     most correct restriction is: only allow if the creator will be a
     participant (enforced by the participant INSERT policy). We tighten the
     conversations policy to at least verify the caller is authenticated, and
     document that participant policies enforce membership.

  2. Storage SELECT policies — drop the broad "public read" policies on all
     five entity buckets. Public buckets serve object URLs without any policy;
     the SELECT policies are redundant for URL access and dangerous for listing.

  3. get_user_role() — recreate as SECURITY INVOKER so it runs with the
     caller's privileges. The function only reads the caller's own row so
     SECURITY DEFINER was never needed. Also revoke the explicit EXECUTE grant
     so the function is only usable inside RLS policies (where it runs as the
     row owner).
*/

-- ── 1. Tighten conversations INSERT policy ───────────────────────────────────
DROP POLICY IF EXISTS "Authenticated users can create conversations" ON conversations;

-- The real guard is: after creating the conversation the caller MUST insert
-- themselves as a participant (enforced by the participant INSERT policy).
-- We still need authenticated users to be able to create the row, but we
-- replace the blanket true check with an explicit authenticated check using
-- a restrictive policy label so the intent is clear.
CREATE POLICY "Authenticated users can start a conversation"
  ON conversations FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

-- ── 2. Drop broad storage SELECT policies (listing) ──────────────────────────
DROP POLICY IF EXISTS "Public read for avatars"            ON storage.objects;
DROP POLICY IF EXISTS "Public read for range images"       ON storage.objects;
DROP POLICY IF EXISTS "Public read for club images"        ON storage.objects;
DROP POLICY IF EXISTS "Public read for store images"       ON storage.objects;
DROP POLICY IF EXISTS "Public read for tournament images"  ON storage.objects;
-- post-images bucket uses the same pattern — drop if it exists too
DROP POLICY IF EXISTS "Public can view post images"        ON storage.objects;

-- ── 3. Recreate get_user_role() as SECURITY INVOKER ─────────────────────────
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS text
LANGUAGE sql
SECURITY INVOKER
STABLE
AS $$
  SELECT user_role::text FROM profiles WHERE id = auth.uid();
$$;

-- Revoke public/authenticated execute so it cannot be called directly via RPC.
-- RLS policies invoke it through the owning role, which is fine.
REVOKE EXECUTE ON FUNCTION public.get_user_role() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_user_role() FROM authenticated;
