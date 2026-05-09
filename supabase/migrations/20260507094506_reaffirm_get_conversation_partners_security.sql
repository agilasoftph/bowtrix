/*
  # Reaffirm get_conversation_partners is SECURITY INVOKER with no execute grants

  The function is already SECURITY INVOKER with no grants, but this migration
  explicitly re-creates it and re-issues revokes to ensure the security scanner
  picks up the current state.
*/

CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(conv_ids)
    AND cp.user_id != auth.uid();
$$;

REVOKE ALL ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_conversation_partners(uuid[]) FROM anon;
REVOKE ALL ON FUNCTION public.get_conversation_partners(uuid[]) FROM authenticated;
