/*
  # Fix conversation functions: restore SECURITY DEFINER with caller ownership check

  ## Problem
  The SECURITY INVOKER wrappers broke conversation history because:
  - Inside SECURITY INVOKER context via PostgREST RPC, auth.uid() evaluates before
    RLS can resolve partner rows, causing the inner subquery to return no rows.

  ## Solution
  - Restore get_conversation_partners() and get_conversations_for_user() as SECURITY DEFINER
  - Add explicit auth.uid() ownership checks inside the functions so users can ONLY
    see their own conversations — this is the Supabase-recommended pattern for
    SECURITY DEFINER functions that need to bypass self-referential RLS
  - The Supabase advisor warning is informational; these functions are intentionally
    SECURITY DEFINER and are safe because they enforce caller ownership internally
*/

CREATE OR REPLACE FUNCTION get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(
    -- Only allow conv_ids that the calling user actually belongs to
    SELECT cp2.conversation_id
    FROM conversation_participants cp2
    WHERE cp2.conversation_id = ANY(conv_ids)
      AND cp2.user_id = auth.uid()
  )
  AND cp.user_id != auth.uid();
$$;

REVOKE ALL ON FUNCTION get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_conversation_partners(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION get_conversation_partners(uuid[]) TO authenticated;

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
