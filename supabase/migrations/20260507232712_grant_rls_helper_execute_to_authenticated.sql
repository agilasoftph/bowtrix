/*
  # Grant EXECUTE on RLS helper to authenticated role

  ## Problem
  The get_my_conversation_ids() function is called inside an RLS policy on
  conversation_participants. When Postgres evaluates the policy, it runs as
  the authenticated role — which was denied EXECUTE. This causes a 403
  "permission denied for function get_my_conversation_ids" error.

  ## Fix
  Grant EXECUTE on get_my_conversation_ids() to authenticated so the RLS
  policy can invoke it. The function is still SECURITY DEFINER (runs as
  the function owner, bypassing RLS on its internal query), so granting
  EXECUTE does not expose any privilege escalation — the function only
  returns conversation_ids belonging to auth.uid().
*/

GRANT EXECUTE ON FUNCTION public.get_my_conversation_ids() TO authenticated;
