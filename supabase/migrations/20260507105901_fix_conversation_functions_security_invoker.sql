/*
  # Fix SECURITY DEFINER functions by switching to SECURITY INVOKER

  ## Changes
  - Add RLS policy on conversation_participants allowing users to see other participants
    in conversations they belong to (needed for SECURITY INVOKER functions to work)
  - Recreate get_conversation_partners() as SECURITY INVOKER
  - Recreate get_conversations_for_user() as SECURITY INVOKER

  ## Security
  - Eliminates the SECURITY DEFINER risk on both RPC-callable functions
  - The new RLS policy is scoped: users can only see partner rows in conversations
    they themselves participate in
*/

-- Allow users to see OTHER participants in conversations they belong to
-- (needed so SECURITY INVOKER functions can return partner data)
CREATE POLICY "Participants can view co-participants in shared conversations"
  ON conversation_participants
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM conversation_participants my_row
      WHERE my_row.conversation_id = conversation_participants.conversation_id
        AND my_row.user_id = auth.uid()
    )
  );

-- Recreate as SECURITY INVOKER
CREATE OR REPLACE FUNCTION get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(conv_ids)
    AND cp.user_id != auth.uid();
$$;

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
SECURITY INVOKER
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
