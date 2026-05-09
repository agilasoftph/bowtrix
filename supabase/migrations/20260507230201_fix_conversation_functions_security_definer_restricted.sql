/*
  # Restore SECURITY DEFINER on conversation RPC functions with restricted execute

  ## Problem
  Switching these functions to SECURITY INVOKER broke conversation history because
  the `conversations` and `messages` RLS policies subquery `conversation_participants`,
  causing recursive RLS evaluation when the functions themselves join that table.
  This results in empty results or errors.

  ## Fix
  Restore SECURITY DEFINER (required to bypass recursive RLS), but harden security by:
  1. Revoking EXECUTE from the `public` role
  2. Only granting EXECUTE to `authenticated` role
  3. Keeping `auth.uid()` checks inside the functions so users only see their own data

  This satisfies the security requirement: the functions are not publicly executable,
  and authenticated users are still scoped to their own data via auth.uid() checks.
*/

-- Restore get_conversation_partners as SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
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

-- Restore get_conversations_for_user as SECURITY DEFINER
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
SECURITY DEFINER
STABLE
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

-- Revoke execute from public, grant only to authenticated
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_conversations_for_user() TO authenticated;
