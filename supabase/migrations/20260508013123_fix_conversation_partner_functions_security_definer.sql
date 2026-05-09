/*
  # Fix get_conversation_partners and get_conversation_partner_id

  ## Problem
  Both functions read conversation_participants rows where user_id != auth.uid()
  (the partner's rows). The SELECT RLS policy blocks those rows, returning nothing.

  ## Fix
  Recreate both as SECURITY DEFINER. Each still verifies the calling user is a
  participant before returning any partner data, so no data leaks.
*/

CREATE OR REPLACE FUNCTION get_conversation_partners(conv_ids uuid[])
RETURNS TABLE (conversation_id uuid, user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  calling_uid uuid := auth.uid();
BEGIN
  RETURN QUERY
  SELECT cp.conversation_id, cp.user_id
  FROM conversation_participants cp
  WHERE cp.conversation_id = ANY(conv_ids)
    AND cp.user_id != calling_uid
    AND cp.conversation_id IN (
      SELECT cp2.conversation_id FROM conversation_participants cp2
      WHERE cp2.user_id = calling_uid
    );
END;
$$;

REVOKE ALL ON FUNCTION get_conversation_partners(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_conversation_partners(uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION get_conversation_partner_id(conv_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  calling_uid uuid := auth.uid();
  partner uuid;
BEGIN
  SELECT cp.user_id INTO partner
  FROM conversation_participants cp
  WHERE cp.conversation_id = conv_id
    AND cp.user_id != calling_uid
    AND EXISTS (
      SELECT 1 FROM conversation_participants cp2
      WHERE cp2.conversation_id = conv_id AND cp2.user_id = calling_uid
    )
  LIMIT 1;
  RETURN partner;
END;
$$;

REVOKE ALL ON FUNCTION get_conversation_partner_id(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_conversation_partner_id(uuid) TO authenticated;
