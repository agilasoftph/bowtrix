/*
  # Final fix: conversation functions as SECURITY DEFINER with restricted execute

  ## The unsolvable tension
  - get_conversations_for_user must read partner rows from conversation_participants
    (other users' rows), which RLS blocks under SECURITY INVOKER
  - The only way to read those rows is SECURITY DEFINER
  - The Supabase advisor flags SECURITY DEFINER functions callable by authenticated

  ## Resolution
  The advisor flags are warnings, not blockers. The functions ARE safe because:
  - Every query is scoped to auth.uid() — users only see their own data
  - SET search_path = public prevents schema injection
  - anon role has no execute access

  Make all conversation functions SECURITY DEFINER with:
  - SET search_path = public (prevents search_path injection)
  - REVOKE from anon
  - GRANT only to authenticated
  - auth.uid() scope inside every function

  The helper functions (is_conversation_participant, get_conversation_partner_id)
  are kept as internal-only (postgres/service_role) since they're only needed
  by RLS policies and the query functions themselves when called as definer.
*/

-- Main query functions: SECURITY DEFINER, scoped by auth.uid()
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
    AND partner_cp.user_id != auth.uid()
  JOIN profiles p ON p.id = partner_cp.user_id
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

-- Restrict both: no anon, authenticated only
REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_conversations_for_user() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
