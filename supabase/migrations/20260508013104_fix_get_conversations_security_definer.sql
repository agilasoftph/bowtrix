/*
  # Fix get_conversations_for_user to use SECURITY DEFINER

  ## Problem
  get_conversations_for_user JOINs conversation_participants twice — once for the
  calling user's rows and once for the partner's rows. The SELECT RLS policy on
  conversation_participants only allows reading rows where user_id = auth.uid(),
  so the partner JOIN returns nothing and conversations appear empty.

  ## Fix
  Recreate the function as SECURITY DEFINER so it can read all participant rows
  internally. It still scopes results to the calling user via
  WHERE my_cp.user_id = calling_uid, so no data leaks.
  REVOKE is kept so only authenticated users (via the explicit GRANT) can call it.
*/

CREATE OR REPLACE FUNCTION get_conversations_for_user()
RETURNS TABLE (
  conversation_id uuid,
  partner_id uuid,
  partner_username text,
  partner_full_name text,
  partner_avatar_url text,
  last_message text,
  last_message_at timestamptz,
  last_read_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  calling_uid uuid := auth.uid();
BEGIN
  RETURN QUERY
  SELECT
    my_cp.conversation_id,
    p.id AS partner_id,
    p.username AS partner_username,
    p.full_name AS partner_full_name,
    p.avatar_url AS partner_avatar_url,
    m.content AS last_message,
    m.created_at AS last_message_at,
    my_cp.last_read_at
  FROM conversation_participants my_cp
  JOIN conversation_participants partner_cp
    ON partner_cp.conversation_id = my_cp.conversation_id
    AND partner_cp.user_id != calling_uid
  JOIN profiles p ON p.id = partner_cp.user_id
  LEFT JOIN LATERAL (
    SELECT content, created_at
    FROM messages msg
    WHERE msg.conversation_id = my_cp.conversation_id
    ORDER BY msg.created_at DESC
    LIMIT 1
  ) m ON true
  WHERE my_cp.user_id = calling_uid
  ORDER BY m.created_at DESC NULLS LAST;
END;
$$;

-- Restrict to authenticated only
REVOKE ALL ON FUNCTION get_conversations_for_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_conversations_for_user() TO authenticated;
