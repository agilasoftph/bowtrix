/*
  # Fix conversation_participants SELECT policy infinite recursion

  The existing SELECT policy contained a self-referential subquery
  (querying conversation_participants from within a conversation_participants
  policy), causing infinite recursion that silently returned zero rows.
  This broke message history loading because the messages SELECT policy
  depends on participant membership.

  Fix: replace the recursive policy with a simple ownership check.
  Each user only needs to read their own participant rows; the JOIN in
  the application code handles fetching the other participant's profile.
*/

DROP POLICY IF EXISTS "Participants can view conversation membership" ON conversation_participants;

CREATE POLICY "Users can view their own participant rows"
  ON conversation_participants FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());
