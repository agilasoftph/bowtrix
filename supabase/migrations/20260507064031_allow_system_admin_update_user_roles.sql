/*
  # Allow system admins to update any user's role

  1. Changes
    - Adds a new UPDATE policy on `profiles` that allows users with
      `user_role = 'system_admin'` to update any profile row.
    - The existing "Users can update own profile" policy continues to
      let regular users update their own non-role fields.

  2. Security
    - Uses get_user_role() (SECURITY DEFINER, fixed search_path) so the
      check runs as the function owner — prevents privilege escalation via
      search_path tricks.
    - Only rows where the caller is a system_admin pass the USING check.
*/

CREATE POLICY "System admin can update any user role"
  ON profiles FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'system_admin')
  WITH CHECK (get_user_role() = 'system_admin');
