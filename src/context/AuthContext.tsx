import { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile, UserRole, VenueAssignment, VenueType } from '../lib/database.types';

export interface ManagedVenue {
  id: string;
  type: VenueType;
  name: string;
  image_url: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  isSystemAdmin: boolean;
  isStoreOwner: boolean;
  isClubAdmin: boolean;
  isRangeOwner: boolean;
  canManageStores: boolean;
  canManageClubs: boolean;
  canManageRanges: boolean;
  canCreateTournaments: boolean;
  managedVenues: ManagedVenue[];
  signUp: (email: string, password: string, username: string, fullName: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateRole: (userId: string, role: UserRole) => Promise<{ error: string | null }>;
  assignVenue: (userId: string, venueType: VenueType, venueId: string) => Promise<{ error: string | null }>;
  removeVenueAssignment: (assignmentId: string) => Promise<{ error: string | null }>;
  getUserVenues: (userId: string) => Promise<ManagedVenue[]>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [managedVenues, setManagedVenues] = useState<ManagedVenue[]>([]);

  const role = profile?.user_role ?? 'member';
  const isSystemAdmin = role === 'system_admin';
  const isStoreOwner = role === 'store_owner' || isSystemAdmin;
  const isClubAdmin = role === 'club_admin' || isSystemAdmin;
  const isRangeOwner = role === 'range_owner' || isSystemAdmin;
  const canManageStores = isStoreOwner;
  const canManageClubs = isClubAdmin;
  const canManageRanges = isRangeOwner;
  const canCreateTournaments = isRangeOwner || isClubAdmin || isSystemAdmin;

  async function fetchProfile(userId: string) {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    setProfile(data as Profile | null);
    if (data) await fetchManagedVenues(userId, data.user_role as UserRole);
  }

  async function fetchManagedVenues(userId: string, userRole: UserRole) {
    if (userRole === 'member') { setManagedVenues([]); return; }

    const { data: assignments } = await supabase
      .from('venue_assignments')
      .select('*')
      .eq('user_id', userId);

    if (!assignments || assignments.length === 0) { setManagedVenues([]); return; }

    const venues: ManagedVenue[] = [];
    for (const a of assignments as VenueAssignment[]) {
      const table = a.venue_type === 'club' ? 'clubs' : a.venue_type === 'range' ? 'ranges' : 'stores';
      const { data: venueData } = await supabase
        .from(table)
        .select('id, name, image_url')
        .eq('id', a.venue_id)
        .maybeSingle();
      if (venueData) {
        venues.push({ id: venueData.id, type: a.venue_type, name: venueData.name, image_url: venueData.image_url ?? '' });
      }
    }
    setManagedVenues(venues);
  }

  async function refreshProfile() {
    if (user) await fetchProfile(user.id);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        (async () => { await fetchProfile(session.user.id); })();
      } else {
        setProfile(null);
        setManagedVenues([]);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function signUp(email: string, password: string, username: string, fullName: string) {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message };
    if (data.user) {
      const { error: profileError } = await supabase.from('profiles').insert({
        id: data.user.id,
        username,
        full_name: fullName,
      });
      if (profileError) return { error: profileError.message };
      await fetchProfile(data.user.id);
    }
    return { error: null };
  }

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    return { error: null };
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  async function updateRole(userId: string, newRole: UserRole): Promise<{ error: string | null }> {
    const { error } = await supabase.from('profiles').update({ user_role: newRole }).eq('id', userId);
    if (error) return { error: error.message };
    if (userId === user?.id) await refreshProfile();
    return { error: null };
  }

  async function assignVenue(userId: string, venueType: VenueType, venueId: string): Promise<{ error: string | null }> {
    const { error } = await supabase.from('venue_assignments').insert({ user_id: userId, venue_type: venueType, venue_id: venueId });
    if (error) return { error: error.message };
    if (userId === user?.id) await refreshProfile();
    return { error: null };
  }

  async function removeVenueAssignment(assignmentId: string): Promise<{ error: string | null }> {
    const { error } = await supabase.from('venue_assignments').delete().eq('id', assignmentId);
    if (error) return { error: error.message };
    return { error: null };
  }

  async function getUserVenues(userId: string): Promise<ManagedVenue[]> {
    const { data: assignments } = await supabase
      .from('venue_assignments')
      .select('*')
      .eq('user_id', userId);

    if (!assignments || assignments.length === 0) return [];

    const venues: ManagedVenue[] = [];
    for (const a of assignments as VenueAssignment[]) {
      const table = a.venue_type === 'club' ? 'clubs' : a.venue_type === 'range' ? 'ranges' : 'stores';
      const { data: venueData } = await supabase
        .from(table)
        .select('id, name, image_url')
        .eq('id', a.venue_id)
        .maybeSingle();
      if (venueData) {
        venues.push({ id: venueData.id, type: a.venue_type, name: venueData.name, image_url: venueData.image_url ?? '' });
      }
    }
    return venues;
  }

  return (
    <AuthContext.Provider value={{
      user, session, profile, loading,
      isSystemAdmin, isStoreOwner, isClubAdmin, isRangeOwner,
      canManageStores, canManageClubs, canManageRanges, canCreateTournaments,
      managedVenues,
      signUp, signIn, signOut, refreshProfile, updateRole,
      assignVenue, removeVenueAssignment, getUserVenues,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
