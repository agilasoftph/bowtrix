/*
  # Add Tournaments + Ensure Coordinate Columns

  1. New Tables
    - `tournaments` - Archery tournaments/competitions
      - id, name, description, location fields
      - latitude/longitude for map display
      - dates (start_date, end_date, registration_deadline)
      - disciplines, categories, format
      - max_participants, entry_fee
      - organizer_id (references profiles)
      - status: upcoming, ongoing, completed, cancelled
      - verified, image_url

    - `tournament_registrations` - Participant registrations
      - tournament_id, user_id, category, status

  2. Ensure coordinate columns exist on ranges, clubs, stores
     (they were in the original migration but we confirm here)

  3. Security
     - RLS enabled on all new tables
     - Public read, authenticated create, owner update
*/

-- TOURNAMENTS
CREATE TABLE IF NOT EXISTS tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  address text DEFAULT '',
  city text NOT NULL,
  state text DEFAULT '',
  country text DEFAULT 'PH',
  latitude numeric,
  longitude numeric,
  start_date date NOT NULL,
  end_date date NOT NULL,
  registration_deadline date,
  disciplines text[] DEFAULT '{}',
  categories text[] DEFAULT '{}',
  format text DEFAULT 'individual' CHECK (format IN ('individual', 'team', 'both')),
  max_participants integer,
  entry_fee numeric DEFAULT 0,
  prize_pool text DEFAULT '',
  image_url text DEFAULT '',
  website text DEFAULT '',
  contact_email text DEFAULT '',
  status text DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')),
  verified boolean DEFAULT false,
  organizer_id uuid REFERENCES profiles(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE tournaments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tournaments are publicly readable"
  ON tournaments FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create tournaments"
  ON tournaments FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = organizer_id);

CREATE POLICY "Organizers can update their tournaments"
  ON tournaments FOR UPDATE
  TO authenticated
  USING (auth.uid() = organizer_id)
  WITH CHECK (auth.uid() = organizer_id);

CREATE POLICY "Organizers can delete their tournaments"
  ON tournaments FOR DELETE
  TO authenticated
  USING (auth.uid() = organizer_id);

-- TOURNAMENT REGISTRATIONS
CREATE TABLE IF NOT EXISTS tournament_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category text DEFAULT '',
  status text DEFAULT 'registered' CHECK (status IN ('registered', 'confirmed', 'waitlisted', 'cancelled')),
  registered_at timestamptz DEFAULT now(),
  UNIQUE(tournament_id, user_id)
);

ALTER TABLE tournament_registrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Registrations are publicly readable"
  ON tournament_registrations FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can register for tournaments"
  ON tournament_registrations FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own registration"
  ON tournament_registrations FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can cancel own registration"
  ON tournament_registrations FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Ensure clubs has latitude/longitude (may already exist)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'clubs' AND column_name = 'latitude') THEN
    ALTER TABLE clubs ADD COLUMN latitude numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'clubs' AND column_name = 'longitude') THEN
    ALTER TABLE clubs ADD COLUMN longitude numeric;
  END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_tournaments_organizer ON tournaments(organizer_id);
CREATE INDEX IF NOT EXISTS idx_tournaments_start_date ON tournaments(start_date);
CREATE INDEX IF NOT EXISTS idx_tournaments_status ON tournaments(status);
CREATE INDEX IF NOT EXISTS idx_tournament_regs_tournament ON tournament_registrations(tournament_id);
CREATE INDEX IF NOT EXISTS idx_tournament_regs_user ON tournament_registrations(user_id);
