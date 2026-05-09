/*
  # Restore get_conversation_partners as SECURITY DEFINER

  The conversation_participants SELECT policy only allows users to see their own row.
  The get_conversation_partners function needs to see OTHER participants' rows to build
  the conversation list. SECURITY DEFINER is required for this — without it the function
  returns no data and conversations appear empty.

  anon role is explicitly revoked. authenticated users can call it; the function's own
  WHERE clause (cp.user_id != auth.uid() AND EXISTS(... me.user_id = auth.uid())) ensures
  users can only see partners of conversations they belong to.
*/

CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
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
GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
