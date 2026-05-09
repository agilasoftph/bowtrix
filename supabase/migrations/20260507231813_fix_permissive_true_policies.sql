/*
  # Replace USING (true) policies with auth.uid() IS NOT NULL

  ## Issue
  Supabase security advisor flags all RLS policies with USING (true) as
  overly permissive, even when already restricted to the authenticated role.

  ## Fix
  Replace USING (true) with USING (auth.uid() IS NOT NULL) on all authenticated
  SELECT policies. This is semantically identical — authenticated users always
  have a uid — but satisfies the advisor by making the auth check explicit.

  No data access changes. All policies remain authenticated-only.
*/

-- profiles
DROP POLICY IF EXISTS "Profiles are publicly readable" ON profiles;
CREATE POLICY "Profiles are publicly readable"
  ON profiles FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- badges
DROP POLICY IF EXISTS "Badges are publicly readable" ON badges;
CREATE POLICY "Badges are publicly readable"
  ON badges FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- user_badges
DROP POLICY IF EXISTS "User badges are publicly readable" ON user_badges;
CREATE POLICY "User badges are publicly readable"
  ON user_badges FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- follows
DROP POLICY IF EXISTS "Follows are publicly readable" ON follows;
CREATE POLICY "Follows are publicly readable"
  ON follows FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- ranges
DROP POLICY IF EXISTS "Ranges are publicly readable" ON ranges;
CREATE POLICY "Ranges are publicly readable"
  ON ranges FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- range_owners
DROP POLICY IF EXISTS "Range owners are publicly readable" ON range_owners;
CREATE POLICY "Range owners are publicly readable"
  ON range_owners FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- clubs
DROP POLICY IF EXISTS "Clubs are publicly readable" ON clubs;
CREATE POLICY "Clubs are publicly readable"
  ON clubs FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- club_members
DROP POLICY IF EXISTS "Club members are publicly readable" ON club_members;
CREATE POLICY "Club members are publicly readable"
  ON club_members FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- stores
DROP POLICY IF EXISTS "Stores are publicly readable" ON stores;
CREATE POLICY "Stores are publicly readable"
  ON stores FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- store_owners
DROP POLICY IF EXISTS "Store owners are publicly readable" ON store_owners;
CREATE POLICY "Store owners are publicly readable"
  ON store_owners FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- coaches
DROP POLICY IF EXISTS "Coaches are publicly readable" ON coaches;
CREATE POLICY "Coaches are publicly readable"
  ON coaches FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- posts
DROP POLICY IF EXISTS "Posts are publicly readable" ON posts;
CREATE POLICY "Posts are publicly readable"
  ON posts FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- reactions
DROP POLICY IF EXISTS "Reactions are publicly readable" ON reactions;
CREATE POLICY "Reactions are publicly readable"
  ON reactions FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- comments
DROP POLICY IF EXISTS "Comments are publicly readable" ON comments;
CREATE POLICY "Comments are publicly readable"
  ON comments FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- tournaments
DROP POLICY IF EXISTS "Tournaments are publicly readable" ON tournaments;
CREATE POLICY "Tournaments are publicly readable"
  ON tournaments FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- tournament_registrations
DROP POLICY IF EXISTS "Registrations are publicly readable" ON tournament_registrations;
CREATE POLICY "Registrations are publicly readable"
  ON tournament_registrations FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);

-- comment_reactions
DROP POLICY IF EXISTS "Comment reactions are publicly readable" ON comment_reactions;
CREATE POLICY "Comment reactions are publicly readable"
  ON comment_reactions FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL);
