/*
  # Fix SECURITY DEFINER exposure on get_conversation_partners

  ## Problem
  get_conversation_partners is SECURITY DEFINER and callable by authenticated users
  via /rest/v1/rpc/, which the security scanner flags.

  ## Solution
  1. Add a new RLS SELECT policy on conversation_participants that lets authenticated
     users read OTHER participants' rows in conversations they belong to.
     This is safe: you can only see co-participants of your own conversations.
  2. Recreate get_conversation_partners as SECURITY INVOKER — it no longer needs
     elevated privileges because the new RLS policy covers it.
  3. Revoke EXECUTE from authenticated so it cannot be called via RPC at all.
     The app will query conversation_participants directly instead.
*/

-- Step 1: add policy so users can see co-participants of their own conversations
CREATE POLICY "Users can view co-participants of their conversations"
  ON conversation_participants
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM conversation_participants me
      WHERE me.conversation_id = conversation_participants.conversation_id
        AND me.user_id = auth.uid()
    )
  );

-- Step 2: recreate function as SECURITY INVOKER (no elevated privileges needed)
CREATE OR REPLACE FUNCTION public.get_conversation_partners(conv_ids uuid[])
RETURNS TABLE(conversation_id uuid, user_id uuid)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(conv_ids)
    AND cp.user_id != auth.uid();
$$;

-- Step 3: revoke RPC access — the app will query the table directly
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) FROM PUBLIC;
