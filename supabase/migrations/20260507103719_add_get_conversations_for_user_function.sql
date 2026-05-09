/*
  # Add get_conversations_for_user function

  A SECURITY DEFINER function that returns all conversation data for the
  current user in a single query, bypassing RLS recursion entirely.
*/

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
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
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

GRANT EXECUTE ON FUNCTION public.get_conversations_for_user() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM public;
