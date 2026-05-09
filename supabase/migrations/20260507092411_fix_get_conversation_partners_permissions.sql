/*
  # Fix get_conversation_partners permissions

  1. Revoke EXECUTE on get_conversation_partners from anon role
     - Anonymous users should never be able to call this function
     - The function uses auth.uid() and only returns data for the calling user,
       but anon access is still a security surface that should be removed
  2. authenticated access is kept intentional — the function enforces its own
     auth.uid() checks and is used by the chat feature
*/

REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM anon;
