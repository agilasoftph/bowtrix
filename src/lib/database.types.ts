export type UserRole = 'member' | 'store_owner' | 'club_admin' | 'range_owner' | 'system_admin';
export type NotificationType = 'reaction' | 'comment' | 'follow' | 'mention';

export interface Notification {
  id: string;
  recipient_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  comment_id: string | null;
  read: boolean;
  created_at: string;
  actor?: Profile;
  post?: Pick<Post, 'id' | 'content' | 'post_type'>;
}
export type SkillLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert' | 'master';
export type Discipline = 'recurve' | 'compound' | 'barebow' | 'traditional' | 'crossbow' | 'field' | 'all';
export type PostType = 'general' | 'score' | 'tip' | 'question' | 'event' | 'achievement';
export type ReactionType = 'like' | 'love' | 'fire' | 'bullseye' | 'clap';
export type BadgeCategory = 'achievement' | 'skill' | 'social' | 'event' | 'special';

export interface Profile {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string;
  bio: string;
  location: string;
  skill_level: SkillLevel;
  discipline: Discipline;
  website: string;
  instagram: string;
  user_role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: BadgeCategory;
  color: string;
  created_at: string;
}

export interface UserBadge {
  id: string;
  user_id: string;
  badge_id: string;
  awarded_at: string;
  badge?: Badge;
}

export interface Follow {
  id: string;
  follower_id: string;
  following_id: string;
  created_at: string;
}

export type VenueType = 'club' | 'range' | 'store';

export interface VenueAssignment {
  id: string;
  user_id: string;
  venue_type: VenueType;
  venue_id: string;
  assigned_at: string;
  venue_name?: string;
  venue_image_url?: string;
}

export interface Post {
  id: string;
  author_id: string;
  content: string;
  image_url: string;
  post_type: PostType;
  score_value: number | null;
  range_id: string | null;
  club_id: string | null;
  venue_id: string | null;
  venue_type: VenueType | null;
  venue_name: string | null;
  venue_image_url: string | null;
  reaction_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
  author?: Profile;
  user_reaction?: ReactionType | null;
}

export interface Reaction {
  id: string;
  post_id: string;
  user_id: string;
  reaction_type: ReactionType;
  created_at: string;
}

export interface CommentReaction {
  id: string;
  comment_id: string;
  user_id: string;
  reaction_type: ReactionType;
  created_at: string;
}

export interface Comment {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  content: string;
  reaction_count: number;
  created_at: string;
  updated_at: string;
  author?: Profile;
  replies?: Comment[];
  user_reaction?: ReactionType | null;
  mentions?: { type: string; id: string; name: string; handle: string }[];
}

export interface Range {
  id: string;
  name: string;
  description: string;
  address: string;
  city: string;
  state: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  email: string;
  website: string;
  indoor: boolean;
  outdoor: boolean;
  disciplines: string[];
  amenities: string[];
  image_url: string;
  verified: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Club {
  id: string;
  name: string;
  description: string;
  city: string;
  state: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  website: string;
  email: string;
  image_url: string;
  disciplines: string[];
  founded_year: number | null;
  member_count: number;
  verified: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  is_member?: boolean;
}

export type ClubMemberStatus = 'pending' | 'approved' | 'rejected';

export interface ClubMember {
  id: string;
  club_id: string;
  user_id: string;
  role: string;
  status: ClubMemberStatus;
  joined_at: string;
  profile?: Profile;
}

export interface ClubPost {
  id: string;
  club_id: string;
  user_id: string;
  content: string;
  image_url: string;
  image_path: string;
  post_type: PostType;
  score_value: number | null;
  mentions: { type: string; id: string; name: string; handle: string }[];
  like_count: number;
  reaction_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
  author?: Profile;
  user_reaction?: ReactionType | null;
}

export interface ClubPostReaction {
  id: string;
  post_id: string;
  user_id: string;
  reaction_type: ReactionType;
  created_at: string;
}

export interface ClubMessage {
  id: string;
  club_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author?: Profile;
}

export interface Store {
  id: string;
  name: string;
  description: string;
  address: string;
  city: string;
  state: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  email: string;
  website: string;
  specialties: string[];
  image_url: string;
  verified: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export type TournamentStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
export type TournamentFormat = 'individual' | 'team' | 'both';
export type RegistrationStatus = 'registered' | 'confirmed' | 'waitlisted' | 'cancelled';

export interface Tournament {
  id: string;
  name: string;
  description: string;
  address: string;
  city: string;
  state: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  start_date: string;
  end_date: string;
  registration_deadline: string | null;
  disciplines: string[];
  categories: string[];
  format: TournamentFormat;
  max_participants: number | null;
  entry_fee: number;
  prize_pool: string;
  image_url: string;
  website: string;
  contact_email: string;
  status: TournamentStatus;
  verified: boolean;
  organizer_id: string;
  venue_id: string | null;
  venue_type: 'club' | 'range' | null;
  created_at: string;
  updated_at: string;
  organizer?: Profile;
  registration_count?: number;
  user_registered?: boolean;
}

export interface TournamentRegistration {
  id: string;
  tournament_id: string;
  user_id: string;
  category: string;
  status: RegistrationStatus;
  registered_at: string;
  profile?: Profile;
}

export interface Coach {
  id: string;
  user_id: string;
  bio: string;
  certifications: string[];
  disciplines: string[];
  experience_years: number;
  hourly_rate: number | null;
  location: string;
  city: string;
  state: string;
  country: string;
  available_online: boolean;
  available_in_person: boolean;
  verified: boolean;
  created_at: string;
  updated_at: string;
  profile?: Profile;
}

type TableDef<T> = {
  Row: T;
  Insert: Partial<T>;
  Update: Partial<T>;
  Relationships: [];
};

export type Database = {
  // Required by supabase-js v2 for type inference
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
  public: {
    Tables: {
      profiles: TableDef<Profile>;
      badges: TableDef<Badge>;
      user_badges: TableDef<UserBadge>;
      follows: TableDef<Follow>;
      posts: TableDef<Post>;
      reactions: TableDef<Reaction>;
      comments: TableDef<Comment>;
      ranges: TableDef<Range>;
      clubs: TableDef<Club>;
      club_members: TableDef<ClubMember>;
      stores: TableDef<Store>;
      coaches: TableDef<Coach>;
      tournaments: TableDef<Tournament>;
      tournament_registrations: TableDef<TournamentRegistration>;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
