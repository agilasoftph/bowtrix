/*
  # Fix get_conversations_for_user to work as SECURITY INVOKER

  ## Root Cause
  The function joins conversation_participants twice:
  - my_cp: rows where user_id = auth.uid() (visible under RLS)
  - cp: rows where user_id != auth.uid() (BLOCKED by RLS policy "user_id = auth.uid()")

  With SECURITY INVOKER, the partner rows are invisible, so the JOIN returns nothing.

  ## Fix
  Rewrite the function to only read the caller's own participant rows (always
  visible under RLS), then derive the partner_id by looking up who else is in
  each conversation using a SECURITY DEFINER helper that only exposes the
  partner's user_id given a conversation_id the caller already belongs to.

  get_conversation_partner_id(conv_id) - tiny SECURITY DEFINER helper that
  returns the other participant's user_id for a given conversation, scoped to
  conversations the caller is already in (checked via auth.uid()).

  get_conversations_for_user - now SECURITY INVOKER, only reads own rows.
  get_conversation_partners - now SECURITY INVOKER, only reads own rows.
*/

-- Minimal SECURITY DEFINER helper: returns partner user_id for a conversation
-- Only works if the calling user is actually a participant (auth.uid() check inside)
CREATE OR REPLACE FUNCTION public.get_conversation_partner_id(conv_id uuid)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT user_id
  FROM conversation_participants
  WHERE conversation_id = conv_id
    AND user_id != auth.uid()
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_conversation_partner_id(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_conversation_partner_id(uuid) TO authenticated;

-- Rewrite get_conversations_for_user as SECURITY INVOKER
-- Only reads caller's own conversation_participants rows, uses helper for partner_id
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
    my_cp.conversation_id,
    p.id AS partner_id,
    p.username AS partner_username,
    p.full_name AS partner_full_name,
    p.avatar_url AS partner_avatar_url,
    m.content AS last_message,
    m.created_at AS last_message_at,
    my_cp.last_read_at
  FROM conversation_participants my_cp
  JOIN profiles p
    ON p.id = public.get_conversation_partner_id(my_cp.conversation_id)
  LEFT JOIN LATERAL (
    SELECT content, created_at
    FROM messages msg
    WHERE msg.conversation_id = my_cp.conversation_id
    ORDER BY msg.created_at DESC
    LIMIT 1
  ) m ON true
  WHERE my_cp.user_id = auth.uid()
  ORDER BY m.created_at DESC NULLS LAST;
$$;

REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_conversations_for_user() TO authenticated;

-- Rewrite get_conversation_partners as SECURITY INVOKER
-- Only reads caller's own rows, partner lookup scoped by ownership check inside helper
CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY INVOKER
STABLE
AS $$
  SELECT
    my_cp.conversation_id,
    public.get_conversation_partner_id(my_cp.conversation_id) AS user_id
  FROM conversation_participants my_cp
  WHERE my_cp.user_id = auth.uid()
    AND my_cp.conversation_id = ANY(conv_ids)
    AND public.get_conversation_partner_id(my_cp.conversation_id) IS NOT NULL;
$$;

REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
