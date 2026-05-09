/*
  # Fix infinite recursion in conversation_participants RLS policy

  ## Problem
  The "Participants can view all rows in their conversations" policy queries
  conversation_participants inside a policy for conversation_participants,
  causing infinite recursion (error code 42P17).

  ## Fix
  1. Create a SECURITY DEFINER helper function that returns the set of
     conversation_ids the current user belongs to — this runs outside RLS
     and breaks the recursion cycle.
  2. Rewrite the SELECT policy to use that helper.
  3. The helper is NOT exposed via RPC (no EXECUTE grant to authenticated),
     so it cannot be called directly by clients.
  4. Keep get_conversations_for_user and get_conversation_partners as
     SECURITY INVOKER — they rely on the fixed RLS policy, not the helper.
*/

-- Helper: returns conversation_ids the current user is a participant in.
-- SECURITY DEFINER so it bypasses RLS (no recursion). Not grantable to users.
CREATE OR REPLACE FUNCTION public.get_my_conversation_ids()
RETURNS SETOF uuid
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT conversation_id
  FROM conversation_participants
  WHERE user_id = auth.uid();
$$;

-- Revoke all public/anon/authenticated access — used only by RLS policies
REVOKE ALL ON FUNCTION public.get_my_conversation_ids() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_conversation_ids() FROM anon;
REVOKE ALL ON FUNCTION public.get_my_conversation_ids() FROM authenticated;

-- Replace the recursive policy with one that uses the helper
DROP POLICY IF EXISTS "Participants can view all rows in their conversations" ON conversation_participants;
DROP POLICY IF EXISTS "Users can view their own participant rows" ON conversation_participants;

CREATE POLICY "Participants can view rows in their conversations"
  ON conversation_participants FOR SELECT
  TO authenticated
  USING (
    conversation_id IN (SELECT public.get_my_conversation_ids())
  );

-- Also fix is_conversation_participant to avoid its own potential recursion
CREATE OR REPLACE FUNCTION public.is_conversation_participant(conv_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM conversation_participants
    WHERE conversation_id = conv_id AND user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_conversation_participant(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_conversation_participant(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.is_conversation_participant(uuid) FROM authenticated;
