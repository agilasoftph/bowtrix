/*
  # Fix get_user_role function security

  1. Sets a fixed search_path to prevent search path injection attacks
  2. Revokes EXECUTE from anon and authenticated roles — this function is
     only used internally by RLS policies (which run as the session user),
     not as a public RPC endpoint
*/

CREATE OR REPLACE FUNCTION get_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT user_role FROM profiles WHERE id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION get_user_role() FROM anon;
REVOKE EXECUTE ON FUNCTION get_user_role() FROM authenticated;
REVOKE EXECUTE ON FUNCTION get_user_role() FROM public;
