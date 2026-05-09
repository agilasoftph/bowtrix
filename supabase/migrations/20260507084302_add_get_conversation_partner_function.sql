/*
  # Add get_conversation_partner function

  Since RLS on conversation_participants only allows users to see their own rows,
  we need a SECURITY DEFINER function to look up the other participant in a
  conversation without violating RLS.

  This function returns the profile of the other participant in a given conversation,
  but only if the calling user is actually a participant (enforced inside the function).
*/

CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, auth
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

GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
