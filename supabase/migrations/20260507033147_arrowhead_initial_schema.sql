
/*
  # ArrowHead Social Platform - Initial Schema

  1. New Tables
    - `profiles` - User profiles with archer info, bio, skill level
    - `badges` - Badge definitions (types, descriptions, icons)
    - `user_badges` - Junction table for earned badges
    - `follows` - User follow relationships
    - `posts` - Social feed posts with content and media
    - `reactions` - Post reactions (like, love, fire, bullseye)
    - `comments` - Post comments with nested reply support
    - `ranges` - Archery ranges with location data
    - `clubs` - Archery clubs
    - `stores` - Archery equipment stores
    - `coaches` - Certified coaches
    - `club_members` - Club membership junction
    - `range_owners` - Range ownership/management
    - `store_owners` - Store ownership/management

  2. Security
    - RLS enabled on all tables
    - Authenticated users can read public data
    - Users can only modify their own data
    - Owners/managers have write access to their entities
*/

-- PROFILES
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  full_name text DEFAULT '',
  avatar_url text DEFAULT '',
  bio text DEFAULT '',
  location text DEFAULT '',
  skill_level text DEFAULT 'beginner' CHECK (skill_level IN ('beginner', 'intermediate', 'advanced', 'expert', 'master')),
  discipline text DEFAULT 'recurve' CHECK (discipline IN ('recurve', 'compound', 'barebow', 'traditional', 'crossbow', 'field', 'all')),
  website text DEFAULT '',
  instagram text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profiles are publicly readable"
  ON profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- BADGES
CREATE TABLE IF NOT EXISTS badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL,
  icon text NOT NULL,
  category text DEFAULT 'achievement' CHECK (category IN ('achievement', 'skill', 'social', 'event', 'special')),
  color text DEFAULT '#F59E0B',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Badges are publicly readable"
  ON badges FOR SELECT
  TO authenticated
  USING (true);

-- USER BADGES
CREATE TABLE IF NOT EXISTS user_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  badge_id uuid NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  awarded_at timestamptz DEFAULT now(),
  UNIQUE(user_id, badge_id)
);

ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User badges are publicly readable"
  ON user_badges FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "System can insert user badges"
  ON user_badges FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- FOLLOWS
CREATE TABLE IF NOT EXISTS follows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  UNIQUE(follower_id, following_id),
  CHECK (follower_id != following_id)
);

ALTER TABLE follows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Follows are publicly readable"
  ON follows FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can follow others"
  ON follows FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = follower_id);

CREATE POLICY "Users can unfollow"
  ON follows FOR DELETE
  TO authenticated
  USING (auth.uid() = follower_id);

-- RANGES
CREATE TABLE IF NOT EXISTS ranges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  address text NOT NULL,
  city text NOT NULL,
  state text DEFAULT '',
  country text DEFAULT 'US',
  latitude numeric,
  longitude numeric,
  phone text DEFAULT '',
  email text DEFAULT '',
  website text DEFAULT '',
  indoor boolean DEFAULT false,
  outdoor boolean DEFAULT true,
  disciplines text[] DEFAULT '{}',
  amenities text[] DEFAULT '{}',
  image_url text DEFAULT '',
  verified boolean DEFAULT false,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE ranges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ranges are publicly readable"
  ON ranges FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create ranges"
  ON ranges FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Range creators can update their ranges"
  ON ranges FOR UPDATE
  TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

-- RANGE OWNERS
CREATE TABLE IF NOT EXISTS range_owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  range_id uuid NOT NULL REFERENCES ranges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role text DEFAULT 'owner' CHECK (role IN ('owner', 'manager', 'staff')),
  created_at timestamptz DEFAULT now(),
  UNIQUE(range_id, user_id)
);

ALTER TABLE range_owners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Range owners are publicly readable"
  ON range_owners FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Range owners can add staff"
  ON range_owners FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id OR
    EXISTS (SELECT 1 FROM range_owners ro WHERE ro.range_id = range_id AND ro.user_id = auth.uid() AND ro.role IN ('owner', 'manager'))
  );

-- CLUBS
CREATE TABLE IF NOT EXISTS clubs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  city text NOT NULL,
  state text DEFAULT '',
  country text DEFAULT 'US',
  website text DEFAULT '',
  email text DEFAULT '',
  image_url text DEFAULT '',
  disciplines text[] DEFAULT '{}',
  founded_year integer,
  member_count integer DEFAULT 0,
  verified boolean DEFAULT false,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE clubs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clubs are publicly readable"
  ON clubs FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create clubs"
  ON clubs FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Club creators can update"
  ON clubs FOR UPDATE
  TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

-- CLUB MEMBERS
CREATE TABLE IF NOT EXISTS club_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role text DEFAULT 'member' CHECK (role IN ('member', 'officer', 'captain', 'admin')),
  joined_at timestamptz DEFAULT now(),
  UNIQUE(club_id, user_id)
);

ALTER TABLE club_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Club members are publicly readable"
  ON club_members FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can join clubs"
  ON club_members FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can leave clubs"
  ON club_members FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- STORES
CREATE TABLE IF NOT EXISTS stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  address text NOT NULL,
  city text NOT NULL,
  state text DEFAULT '',
  country text DEFAULT 'US',
  latitude numeric,
  longitude numeric,
  phone text DEFAULT '',
  email text DEFAULT '',
  website text DEFAULT '',
  specialties text[] DEFAULT '{}',
  image_url text DEFAULT '',
  verified boolean DEFAULT false,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE stores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Stores are publicly readable"
  ON stores FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create stores"
  ON stores FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Store creators can update"
  ON stores FOR UPDATE
  TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

-- STORE OWNERS
CREATE TABLE IF NOT EXISTS store_owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role text DEFAULT 'owner' CHECK (role IN ('owner', 'manager', 'staff')),
  created_at timestamptz DEFAULT now(),
  UNIQUE(store_id, user_id)
);

ALTER TABLE store_owners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Store owners are publicly readable"
  ON store_owners FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Store owners can add staff"
  ON store_owners FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- COACHES
CREATE TABLE IF NOT EXISTS coaches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  bio text DEFAULT '',
  certifications text[] DEFAULT '{}',
  disciplines text[] DEFAULT '{}',
  experience_years integer DEFAULT 0,
  hourly_rate numeric,
  location text DEFAULT '',
  city text DEFAULT '',
  state text DEFAULT '',
  country text DEFAULT 'US',
  available_online boolean DEFAULT false,
  available_in_person boolean DEFAULT true,
  verified boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id)
);

ALTER TABLE coaches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Coaches are publicly readable"
  ON coaches FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can create their own coach profile"
  ON coaches FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Coaches can update their own profile"
  ON coaches FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- POSTS
CREATE TABLE IF NOT EXISTS posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  image_url text DEFAULT '',
  post_type text DEFAULT 'general' CHECK (post_type IN ('general', 'score', 'tip', 'question', 'event', 'achievement')),
  score_value numeric,
  range_id uuid REFERENCES ranges(id),
  club_id uuid REFERENCES clubs(id),
  reaction_count integer DEFAULT 0,
  comment_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Posts are publicly readable"
  ON posts FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can create posts"
  ON posts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id);

CREATE POLICY "Users can update own posts"
  ON posts FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id)
  WITH CHECK (auth.uid() = author_id);

CREATE POLICY "Users can delete own posts"
  ON posts FOR DELETE
  TO authenticated
  USING (auth.uid() = author_id);

-- REACTIONS
CREATE TABLE IF NOT EXISTS reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reaction_type text NOT NULL DEFAULT 'like' CHECK (reaction_type IN ('like', 'love', 'fire', 'bullseye', 'clap')),
  created_at timestamptz DEFAULT now(),
  UNIQUE(post_id, user_id)
);

ALTER TABLE reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Reactions are publicly readable"
  ON reactions FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can add reactions"
  ON reactions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can change their reactions"
  ON reactions FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can remove reactions"
  ON reactions FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- COMMENTS
CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Comments are publicly readable"
  ON comments FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can create comments"
  ON comments FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id);

CREATE POLICY "Users can update own comments"
  ON comments FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id)
  WITH CHECK (auth.uid() = author_id);

CREATE POLICY "Users can delete own comments"
  ON comments FOR DELETE
  TO authenticated
  USING (auth.uid() = author_id);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id);
CREATE INDEX IF NOT EXISTS idx_reactions_post ON reactions(post_id);
CREATE INDEX IF NOT EXISTS idx_follows_follower ON follows(follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_id);
CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_id);
CREATE INDEX IF NOT EXISTS idx_club_members_club ON club_members(club_id);
CREATE INDEX IF NOT EXISTS idx_club_members_user ON club_members(user_id);

-- SEED DEFAULT BADGES
INSERT INTO badges (name, description, icon, category, color) VALUES
  ('First Arrow', 'Created your first post on ArrowHead', 'target', 'achievement', '#10B981'),
  ('Sharpshooter', 'Posted 10 times on ArrowHead', 'crosshair', 'achievement', '#3B82F6'),
  ('Social Archer', 'Followed 10 other archers', 'users', 'social', '#EC4899'),
  ('Community Builder', 'Joined an archery club', 'shield', 'social', '#8B5CF6'),
  ('Range Scout', 'Added an archery range to the map', 'map-pin', 'achievement', '#F59E0B'),
  ('Coach Connect', 'Registered as a certified coach', 'award', 'special', '#EF4444'),
  ('Bull''s-Eye', 'Received 50 reactions on a single post', 'circle-dot', 'achievement', '#06B6D4'),
  ('Elite Archer', 'Reached Master skill level', 'crown', 'skill', '#F59E0B')
ON CONFLICT DO NOTHING;
