/*
  # Grant execute on get_user_role to authenticated users

  The get_user_role() function is used inside RLS policies but was never
  granted EXECUTE to the authenticated role, causing "permission denied"
  errors when policies are evaluated.
*/

GRANT EXECUTE ON FUNCTION get_user_role() TO authenticated;
