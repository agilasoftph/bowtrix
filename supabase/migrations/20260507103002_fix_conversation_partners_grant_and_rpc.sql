/*
  # Fix conversation partners lookup

  The get_conversation_partners SECURITY DEFINER function was revoked of its
  EXECUTE permission, making co-participant lookup impossible. This migration
  restores the grant so the frontend can use RPC to bypass the self-referential
  RLS recursion on conversation_participants.
*/

GRANT EXECUTE ON FUNCTION public.get_conversation_partners(uuid[]) TO authenticated;
