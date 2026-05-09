/*
  # Revoke anon execute on conversation helper functions

  Ensures unauthenticated users cannot call the SECURITY DEFINER helpers.
*/
REVOKE EXECUTE ON FUNCTION public.get_conversation_partner_id(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(uuid) FROM anon;
