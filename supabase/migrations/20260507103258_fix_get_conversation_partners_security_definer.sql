/*
  # Fix get_conversation_partners as true SECURITY DEFINER

  The function was missing the SECURITY DEFINER clause, so it still ran as the
  caller and hit the self-referential RLS policy, returning empty results.
  This recreates it with SECURITY DEFINER so it bypasses RLS entirely.
*/

CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(conv_ids)
    AND cp.user_id != auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM public;
