/*
  # Fix messages and conversations SELECT policies

  ## Problem
  Both messages and conversations SELECT policies call is_conversation_participant(),
  a SECURITY DEFINER function that authenticated users have no EXECUTE on.
  This causes a 403 and the chat page fails to load.

  ## Fix
  Rewrite both policies to use a direct EXISTS subquery on conversation_participants
  filtered by auth.uid() — no function call needed, no recursion risk, works with
  the current RLS policy on conversation_participants (user_id = auth.uid()).
*/

-- Fix conversations SELECT policy
DROP POLICY IF EXISTS "Participants can view their conversations" ON conversations;
CREATE POLICY "Participants can view their conversations"
  ON conversations FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM conversation_participants cp
      WHERE cp.conversation_id = id
        AND cp.user_id = auth.uid()
    )
  );

-- Fix messages SELECT policy
DROP POLICY IF EXISTS "Participants can read messages" ON messages;
CREATE POLICY "Participants can read messages"
  ON messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM conversation_participants cp
      WHERE cp.conversation_id = messages.conversation_id
        AND cp.user_id = auth.uid()
    )
  );

-- Fix messages INSERT policy (check the with_check too)
DROP POLICY IF EXISTS "Participants can send messages" ON messages;
CREATE POLICY "Participants can send messages"
  ON messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM conversation_participants cp
      WHERE cp.conversation_id = messages.conversation_id
        AND cp.user_id = auth.uid()
    )
  );
