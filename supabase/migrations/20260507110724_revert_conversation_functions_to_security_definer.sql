/*
  # Revert conversation functions to SECURITY DEFINER, drop recursive RLS policy

  ## Problem
  The "Participants can view co-participants in shared conversations" policy on
  conversation_participants references itself in a subquery, causing infinite recursion
  when any query touches that table.

  ## Fix
  - Drop the recursive RLS policy
  - Restore get_conversations_for_user() and get_conversation_partners() as SECURITY DEFINER
    (required because they need to read partner rows that the caller's own RLS would block)
  - Revoke anon execute on both functions; keep authenticated only
*/

-- Drop the recursive policy
DROP POLICY IF EXISTS "Participants can view co-participants in shared conversations"
  ON conversation_participants;

-- Restore get_conversation_partners as SECURITY DEFINER
CREATE OR REPLACE FUNCTION get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(conv_ids)
    AND cp.user_id != auth.uid();
$$;

REVOKE ALL ON FUNCTION get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_conversation_partners(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION get_conversation_partners(uuid[]) TO authenticated;

-- Restore get_conversations_for_user as SECURITY DEFINER
CREATE OR REPLACE FUNCTION get_conversations_for_user()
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
SECURITY DEFINER
SET search_path = public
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

REVOKE ALL ON FUNCTION get_conversations_for_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_conversations_for_user() FROM anon;
GRANT EXECUTE ON FUNCTION get_conversations_for_user() TO authenticated;
