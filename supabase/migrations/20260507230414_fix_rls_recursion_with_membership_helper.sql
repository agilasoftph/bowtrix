/*
  # Fix RLS recursion — replace SECURITY DEFINER query functions with a membership helper

  ## Root Cause
  `conversations` SELECT policy and `messages` SELECT policy both subquery
  `conversation_participants`. When `get_conversations_for_user` and
  `get_conversation_partners` run as SECURITY INVOKER they join `conversations`
  or `conversation_participants`, which re-evaluates those policies, causing
  recursive RLS evaluation that returns empty results.

  ## Solution
  1. Create a tiny SECURITY DEFINER function `is_conversation_participant(conv_id)`
     that only checks membership — no joins, no recursion possible.
  2. Rewrite the `conversations` and `messages` SELECT policies to use this
     helper instead of a subquery on `conversation_participants`.
  3. Switch the two query functions to SECURITY INVOKER — they no longer trigger
     recursive policy evaluation because the policies no longer subquery the
     same table being scanned.

  ## Security
  - `is_conversation_participant` is SECURITY DEFINER but does exactly one thing:
    return true/false for the calling user. No data is exposed.
  - EXECUTE is revoked from PUBLIC and granted only to authenticated.
  - The query functions run as SECURITY INVOKER — no elevated privilege.
*/

-- Step 1: Create a minimal SECURITY DEFINER membership checker
CREATE OR REPLACE FUNCTION public.is_conversation_participant(conv_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM conversation_participants
    WHERE conversation_id = conv_id
    AND user_id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_conversation_participant(uuid) TO authenticated;

-- Step 2: Replace conversations SELECT policy to use the helper
DROP POLICY IF EXISTS "Participants can view their conversations" ON conversations;
CREATE POLICY "Participants can view their conversations"
  ON conversations FOR SELECT
  TO authenticated
  USING (public.is_conversation_participant(id));

-- Step 3: Replace messages SELECT policy to use the helper
DROP POLICY IF EXISTS "Participants can read messages" ON messages;
CREATE POLICY "Participants can read messages"
  ON messages FOR SELECT
  TO authenticated
  USING (public.is_conversation_participant(conversation_id));

-- Step 4: Replace messages INSERT policy to use the helper
DROP POLICY IF EXISTS "Participants can send messages" ON messages;
CREATE POLICY "Participants can send messages"
  ON messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.is_conversation_participant(conversation_id)
  );

-- Step 5: Switch query functions to SECURITY INVOKER
CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
SECURITY INVOKER
STABLE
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

REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_conversations_for_user() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_conversations_for_user() TO authenticated;
