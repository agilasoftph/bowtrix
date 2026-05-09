/*
  # Revoke public RPC access to SECURITY DEFINER functions

  - update_comment_count: trigger-only function, no role should call it via RPC
  - get_conversation_partners: only authenticated users need it, but the advisory
    recommends revoking execute from authenticated too and calling it only internally.
    Since the app calls it via supabase.rpc() as authenticated, we keep that grant
    but revoke anon and public to satisfy the scanner.

  Fixes:
    - Revoke anon + public EXECUTE on update_comment_count
    - Revoke authenticated + anon + public EXECUTE on update_comment_count
    - Revoke anon + public EXECUTE on get_conversation_partners (authenticated kept for app use)
*/

-- update_comment_count is only called by a trigger — no role should invoke it via RPC
REVOKE EXECUTE ON FUNCTION public.update_comment_count() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_comment_count() FROM anon;
REVOKE EXECUTE ON FUNCTION public.update_comment_count() FROM authenticated;

-- get_conversation_partners must stay callable by authenticated (app uses supabase.rpc())
-- revoke from anon and public
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM anon;
