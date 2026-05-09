/*
  # Switch conversation functions to SECURITY INVOKER

  ## Problem
  get_conversations_for_user and get_conversation_partners are SECURITY DEFINER,
  which the Supabase advisor flags as a risk when callable by authenticated users.

  ## Root Cause
  The conversation_participants SELECT policy only allows users to see their own
  row (user_id = auth.uid()), so SECURITY INVOKER functions cannot read the
  partner's participant row to find who they're talking to.

  ## Fix
  1. Replace the restrictive conversation_participants SELECT policy with one that
     allows participants to see ALL rows in conversations they belong to (still
     safe — you can only see rows in convos you're part of).
  2. Rewrite both functions as SECURITY INVOKER — no elevated privileges needed.
  3. Rewrite is_conversation_participant as SECURITY INVOKER too, since the
     conversation_participants policy will now allow the read.
*/

-- Step 1: Replace the restrictive SELECT policy on conversation_participants
DROP POLICY IF EXISTS "Users can view their own participant rows" ON conversation_participants;

CREATE POLICY "Participants can view all rows in their conversations"
  ON conversation_participants FOR SELECT
  TO authenticated
  USING (
    conversation_id IN (
      SELECT cp.conversation_id
      FROM conversation_participants cp
      WHERE cp.user_id = auth.uid()
    )
  );

-- Step 2: Rewrite is_conversation_participant as SECURITY INVOKER
CREATE OR REPLACE FUNCTION public.is_conversation_participant(conv_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY INVOKER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM conversation_participants
    WHERE conversation_id = conv_id AND user_id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_conversation_participant(uuid) TO authenticated;

-- Step 3: Rewrite get_conversation_partner_id as SECURITY INVOKER
CREATE OR REPLACE FUNCTION public.get_conversation_partner_id(conv_id uuid)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
STABLE
SET search_path = public
AS $$
  SELECT user_id FROM conversation_participants
  WHERE conversation_id = conv_id AND user_id != auth.uid()
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_conversation_partner_id(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversation_partner_id(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_conversation_partner_id(uuid) TO authenticated;

-- Step 4: Rewrite get_conversations_for_user as SECURITY INVOKER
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

REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_conversations_for_user() TO authenticated;

-- Step 5: Rewrite get_conversation_partners as SECURITY INVOKER
CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY INVOKER
STABLE
SET search_path = public
AS $$
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(conv_ids)
    AND cp.user_id != auth.uid()
    AND cp.conversation_id IN (
      SELECT cp2.conversation_id FROM conversation_participants cp2
      WHERE cp2.user_id = auth.uid()
    );
$$;

REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
