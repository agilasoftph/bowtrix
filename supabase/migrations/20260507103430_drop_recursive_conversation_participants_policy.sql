/*
  # Drop self-referential RLS policy on conversation_participants

  The "Users can view co-participants of their conversations" policy references
  the same table it's protecting, causing infinite recursion in Postgres RLS
  evaluation. This silently returns zero rows for any query on this table.

  The co-participant lookup is now handled safely via the SECURITY DEFINER
  function get_conversation_partners(), so this policy is no longer needed.

  We keep only the safe "own rows" policy for direct table access.
*/

DROP POLICY IF EXISTS "Users can view co-participants of their conversations" ON conversation_participants;
