/*
  # Fix function security issues

  1. Set fixed search_path on all trigger functions to prevent search_path hijacking
  2. Replace the always-true INSERT policy on notifications with a proper trigger-only approach
  3. Revoke public/authenticated EXECUTE on trigger functions (they are only called by triggers, never directly)
  4. Revoke anon/authenticated EXECUTE on get_conversation_partners (keep only authenticated via explicit grant if needed)
*/

-- Fix search_path on all three trigger functions
ALTER FUNCTION public.notify_on_reaction() SET search_path = public, pg_temp;
ALTER FUNCTION public.notify_on_comment() SET search_path = public, pg_temp;
ALTER FUNCTION public.notify_on_follow() SET search_path = public, pg_temp;

-- Revoke direct EXECUTE from anon and authenticated on trigger functions
-- (they are invoked only by triggers, never via RPC)
REVOKE EXECUTE ON FUNCTION public.notify_on_reaction() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.notify_on_comment() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.notify_on_follow() FROM anon, authenticated, public;

-- Drop the overly-permissive always-true INSERT policy
DROP POLICY IF EXISTS "System can insert notifications" ON public.notifications;

-- The trigger functions run as SECURITY DEFINER (as the function owner / superuser),
-- so they bypass RLS entirely when inserting — no INSERT policy needed for them.
-- We only need policies for legitimate user-facing access patterns, which is SELECT and UPDATE only.

-- Fix get_conversation_partners: revoke anon execute (authenticated may legitimately call it)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'get_conversation_partners'
  ) THEN
    REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM anon;
  END IF;
END $$;
