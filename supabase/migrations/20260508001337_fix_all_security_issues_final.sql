/*
  # Fix all remaining security issues

  ## Problems
  1. my_conversation_ids view has security_invoker=false (bypasses RLS) and
     is accessible via /rest/v1/my_conversation_ids — flagged by advisor.
  2. The SELECT RLS policy on conversation_participants needs to work without
     any helper that itself queries conversation_participants (recursion risk).

  ## Fix
  - The root insight: a user should always be able to SELECT rows where
    user_id = auth.uid() (their own participant rows) without any subquery.
    That single condition is non-recursive and sufficient for the app.
  - For seeing the OTHER participant's row in a shared conversation, the
    app uses get_conversations_for_user() RPC which runs as SECURITY INVOKER
    but only filters by my_cp.user_id = auth.uid() — no cross-table recursion.
  - Drop the my_conversation_ids view entirely (no longer needed).
  - Rewrite the SELECT policy to use only user_id = auth.uid() — zero recursion.

  ## Security
  - Users can only read their own participant rows directly
  - The get_conversations_for_user() RPC handles fetching partner info safely
  - No SECURITY DEFINER functions exposed to authenticated users
  - No views with security_invoker=false accessible via REST
*/

-- Step 1: Drop policy that depends on the view
DROP POLICY IF EXISTS "Participants can view rows in their conversations" ON conversation_participants;

-- Step 2: Drop the security-definer view
DROP VIEW IF EXISTS public.my_conversation_ids;

-- Step 3: Simple, non-recursive SELECT policy — users see only their own rows
CREATE POLICY "Users can view their own participant rows"
  ON conversation_participants FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());
