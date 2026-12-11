/*
  # Restrict badge awards to the server

  ## Security
  - Drop the "System can insert user badges" policy, which let any signed-in
    user attach any badge to their own profile. With no INSERT, UPDATE or
    DELETE policy left on user_badges, RLS refuses those writes from anon and
    authenticated. Badges are awarded only by the table owner or service_role,
    which must verify the badge's condition before inserting.
  - RLS does not apply to TRUNCATE, so revoke it on badges and user_badges.
*/

DROP POLICY IF EXISTS "System can insert user badges" ON user_badges;

REVOKE TRUNCATE ON user_badges FROM anon, authenticated;
REVOKE TRUNCATE ON badges FROM anon, authenticated;
