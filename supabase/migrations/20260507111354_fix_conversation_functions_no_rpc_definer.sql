/*
  # Fix SECURITY DEFINER RPC exposure for conversation functions

  ## Problem
  get_conversation_partners() and get_conversations_for_user() are SECURITY DEFINER
  and directly callable by authenticated users via RPC, which triggers a security warning.

  ## Solution
  - Create private SECURITY DEFINER helper functions with EXECUTE revoked from all roles
    (they are only callable from within other server-side SQL, not via RPC)
  - Rewrite get_conversation_partners() and get_conversations_for_user() as SECURITY INVOKER
    that delegate to the private helpers
  - Revoke RPC access from anon on the public functions; keep authenticated access

  The private helpers bypass the self-referential RLS recursion issue by running as
  the function owner (postgres), but they are never directly callable via the REST API.
*/

-- Private helper: returns all participant rows for given conversation IDs (bypasses RLS)
CREATE OR REPLACE FUNCTION _private_get_participants_for_convs(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(conv_ids);
$$;

-- Revoke all access — this function must NEVER be callable via RPC
REVOKE ALL ON FUNCTION _private_get_participants_for_convs(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION _private_get_participants_for_convs(uuid[]) FROM anon;
REVOKE EXECUTE ON FUNCTION _private_get_participants_for_convs(uuid[]) FROM authenticated;

-- Private helper: returns full conversation rows for the calling user (bypasses RLS)
CREATE OR REPLACE FUNCTION _private_get_conversations_for_user(calling_user_id uuid)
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
    AND my_cp.user_id = calling_user_id
  JOIN profiles p ON p.id = cp.user_id
  LEFT JOIN LATERAL (
    SELECT content, created_at
    FROM messages msg
    WHERE msg.conversation_id = cp.conversation_id
    ORDER BY msg.created_at DESC
    LIMIT 1
  ) m ON true
  WHERE cp.user_id != calling_user_id
  ORDER BY m.created_at DESC NULLS LAST;
$$;

REVOKE ALL ON FUNCTION _private_get_conversations_for_user(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION _private_get_conversations_for_user(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION _private_get_conversations_for_user(uuid) FROM authenticated;

-- Public SECURITY INVOKER wrapper — safe to expose via RPC
-- Returns only partner rows for conversations the caller participates in
CREATE OR REPLACE FUNCTION get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  -- Caller's own rows are visible under their RLS policy (user_id = auth.uid())
  -- Filter conv_ids to only those the caller actually participates in, then
  -- call private helper to read partner rows without RLS recursion.
  SELECT p.conversation_id, p.user_id
  FROM _private_get_participants_for_convs(
    ARRAY(
      SELECT cp.conversation_id
      FROM conversation_participants cp
      WHERE cp.conversation_id = ANY(conv_ids)
        AND cp.user_id = auth.uid()
    )
  ) p
  WHERE p.user_id != auth.uid();
$$;

REVOKE ALL ON FUNCTION get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_conversation_partners(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION get_conversation_partners(uuid[]) TO authenticated;

-- Public SECURITY INVOKER wrapper — safe to expose via RPC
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
  SELECT * FROM _private_get_conversations_for_user(auth.uid());
$$;

REVOKE ALL ON FUNCTION get_conversations_for_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_conversations_for_user() FROM anon;
GRANT EXECUTE ON FUNCTION get_conversations_for_user() TO authenticated;
