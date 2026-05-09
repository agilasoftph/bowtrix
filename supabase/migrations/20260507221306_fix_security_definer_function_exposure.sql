/*
  # Fix SECURITY DEFINER Function Exposure

  ## Summary
  Addresses security audit warnings about SECURITY DEFINER functions being
  callable via the PostgREST RPC endpoint by unauthorized roles.

  ## Changes

  ### 1. update_club_post_like_count (trigger function)
  - This is a trigger-only function — it should NEVER be callable via RPC.
  - Revoke EXECUTE from `anon`, `authenticated`, and `public`.
  - Recreate as SECURITY INVOKER since it runs under the triggering user's
    context and only needs to update club_posts (which trigger functions
    can do as the table owner regardless of INVOKER/DEFINER).

  ### 2. get_conversation_partners and get_conversations_for_user
  - These must remain SECURITY DEFINER to bypass self-referential RLS
    recursion on conversation_participants (documented Supabase pattern).
  - They already have internal auth.uid() ownership checks.
  - Re-declare with `SET search_path = public` to prevent search path injection.
  - Revoke from PUBLIC and anon, keep grant to authenticated only.
  - The RPC callable warning is expected for authenticated-only SECURITY DEFINER
    functions with internal auth checks — this is the safe pattern per Supabase docs.
*/

-- ── 1. update_club_post_like_count: switch to SECURITY INVOKER + revoke all ──

CREATE OR REPLACE FUNCTION public.update_club_post_like_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE club_posts SET like_count = like_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE club_posts SET like_count = GREATEST(like_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.update_club_post_like_count() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_club_post_like_count() FROM anon;
REVOKE EXECUTE ON FUNCTION public.update_club_post_like_count() FROM authenticated;

-- ── 2. get_conversation_partners: re-declare with hardened search_path ────────

CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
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

REVOKE ALL ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;

-- ── 3. get_conversations_for_user: re-declare with hardened search_path ───────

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

REVOKE ALL ON FUNCTION public.get_conversations_for_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_conversations_for_user() TO authenticated;
