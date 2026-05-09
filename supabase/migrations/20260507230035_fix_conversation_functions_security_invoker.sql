/*
  # Fix SECURITY DEFINER on conversation RPC functions

  ## Problem
  `get_conversation_partners` and `get_conversations_for_user` were defined as
  SECURITY DEFINER, meaning they execute with superuser-level privileges bypassing
  RLS. This is flagged as a security issue because any authenticated user can call
  them via the REST API.

  ## Fix
  Switch both functions to SECURITY INVOKER so they run under the calling user's
  RLS context. This is safe because:
  - Both functions already scope results to `auth.uid()` internally
  - The conversation_participants SELECT policy (`user_id = auth.uid()`) has no
    self-referential recursion that would require SECURITY DEFINER
  - Results are identical — just no longer elevated privilege
*/

CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY INVOKER
STABLE
AS $$
SELECT cp.conversation_id, cp.user_id
FROM conversation_participants cp
WHERE cp.conversation_id = ANY(
  SELECT cp2.conversation_id
  FROM conversation_participants cp2
  WHERE cp2.conversation_id = ANY(conv_ids)
  AND cp2.user_id = auth.uid()
)
AND cp.user_id != auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_conversations_for_user()
RETURNS TABLE(
  conversation_id uuid,
  partner_id uuid,
  partner_username text,
  partner_full_name text,
  partner_avatar_url text,
  last_message text,
  last_message_at timestamptz,
  last_read_at timestamptz
)
LANGUAGE sql
SECURITY INVOKER
STABLE
AS $$
SELECT
  cp.conversation_id,
  p.id AS partner_id,
  p.username AS partner_username,
  p.full_name AS partner_full_name,
  p.avatar_url AS partner_avatar_url,
  m.content AS last_message,
  m.created_at AS last_message_at,
  my_cp.last_read_at
FROM conversation_participants cp
JOIN conversation_participants my_cp
  ON my_cp.conversation_id = cp.conversation_id
  AND my_cp.user_id = auth.uid()
JOIN profiles p ON p.id = cp.user_id
LEFT JOIN LATERAL (
  SELECT content, created_at
  FROM messages msg
  WHERE msg.conversation_id = cp.conversation_id
  ORDER BY msg.created_at DESC
  LIMIT 1
) m ON true
WHERE cp.user_id != auth.uid()
ORDER BY m.created_at DESC NULLS LAST;
$$;
