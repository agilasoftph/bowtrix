/*
  # Switch get_conversation_partners to SECURITY INVOKER

  The function only reads conversation_participants filtered by auth.uid(), so it
  does not need elevated privileges. Switching to SECURITY INVOKER means it runs
  as the calling user and RLS on conversation_participants applies naturally.
  This eliminates both the anon and authenticated SECURITY DEFINER warnings.
*/

CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth, pg_temp
AS $$
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(conv_ids)
    AND cp.user_id != auth.uid()
    AND EXISTS (
      SELECT 1 FROM conversation_participants me
      WHERE me.conversation_id = cp.conversation_id
        AND me.user_id = auth.uid()
    );
$$;

REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM anon;
