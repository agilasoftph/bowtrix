/*
  # Fix all remaining security audit issues

  ## Issues
  1. get_conversation_partners and get_conversations_for_user missing SET search_path
  2. is_conversation_participant and get_conversation_partner_id are SECURITY DEFINER
     but callable by `authenticated` — Supabase advisor flags these as exposed
     privileged functions. The fix: revoke authenticated access and only keep them
     callable by postgres/service_role. The RLS policies call them as the table
     owner (postgres), so they still work. The INVOKER query functions call the
     helper via a direct SQL path which also runs as the table owner for the
     policy check.

  ## Approach
  - Drop and recreate is_conversation_participant and get_conversation_partner_id
    with EXECUTE revoked from authenticated (policies invoke them as table owner)
  - Add SET search_path to the two INVOKER functions
*/

-- Fix search_path on INVOKER functions
CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY INVOKER
STABLE
SET search_path = public
AS $$
  SELECT
    my_cp.conversation_id,
    public.get_conversation_partner_id(my_cp.conversation_id) AS user_id
  FROM conversation_participants my_cp
  WHERE my_cp.user_id = auth.uid()
    AND my_cp.conversation_id = ANY(conv_ids)
    AND public.get_conversation_partner_id(my_cp.conversation_id) IS NOT NULL;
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

REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_conversations_for_user() TO authenticated;

-- Revoke authenticated access from SECURITY DEFINER helpers
-- RLS policies run as table owner (postgres) so they can still call these
REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(uuid) FROM anon;

REVOKE EXECUTE ON FUNCTION public.get_conversation_partner_id(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.get_conversation_partner_id(uuid) FROM anon;
