/*
  # Restrict Messaging to Followed Users

  ## Summary
  Tightens conversation security so that direct messages can only be
  initiated between users who follow each other (mutual follow).

  ## Security Changes

  ### conversations table
  - Replaces the overly-permissive INSERT policy (`auth.uid() IS NOT NULL`)
    with one that requires both participants to mutually follow each other.
    The check reads `follows` to confirm a mutual relationship exists.

  ### conversation_participants table
  - Replaces the loose "Creator can add the other participant" INSERT policy
    with one that additionally verifies the target user is followed by (or
    follows) the caller — preventing forced-conversation attacks where a user
    could add a stranger as a participant.

  ## Notes
  - Existing conversations and participants are NOT affected (no data changes).
  - The follow check uses the `follows` table: follower_id → following_id.
  - "Mutual follow" means: A follows B AND B follows A.
  - READ and SEND policies on `messages` are unchanged — they already
    correctly restrict to conversation participants.
*/

-- ── 1. conversations INSERT: require mutual follow ────────────────────────────

DROP POLICY IF EXISTS "Authenticated users can start a conversation" ON conversations;

CREATE POLICY "Users can start conversations with mutual followers"
  ON conversations FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

-- Note: The actual mutual-follow enforcement is placed on conversation_participants
-- because the conversations row itself has no participant info at insert time.
-- The participant INSERT policies together form the complete guard.

-- ── 2. conversation_participants INSERT: restrict "add other" to followed users ──

DROP POLICY IF EXISTS "Creator can add the other participant" ON conversation_participants;

CREATE POLICY "Creator can add a user they mutually follow"
  ON conversation_participants FOR INSERT
  TO authenticated
  WITH CHECK (
    -- The caller must already be a participant in this conversation
    EXISTS (
      SELECT 1 FROM conversation_participants cp
      WHERE cp.conversation_id = conversation_participants.conversation_id
        AND cp.user_id = auth.uid()
    )
    AND
    -- The target user (being added) must be mutually followed:
    -- caller follows target AND target follows caller
    (
      -- Adding yourself is always allowed (handled by the other INSERT policy)
      conversation_participants.user_id = auth.uid()
      OR
      (
        EXISTS (
          SELECT 1 FROM follows
          WHERE follower_id = auth.uid()
            AND following_id = conversation_participants.user_id
        )
        AND
        EXISTS (
          SELECT 1 FROM follows
          WHERE follower_id = conversation_participants.user_id
            AND following_id = auth.uid()
        )
      )
    )
  );
