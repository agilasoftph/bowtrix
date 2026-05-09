import { useState, useEffect, useCallback } from 'react';
import { Search, Shield, ChevronDown, UserCheck, MapPin, Store, Users, Target, Plus, X, Loader } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth, type ManagedVenue } from '../context/AuthContext';
import Avatar from '../components/ui/Avatar';
import type { Profile, UserRole, VenueType } from '../lib/database.types';

const ROLE_LABELS: Record<UserRole, string> = {
  member: 'Member',
  store_owner: 'Store Owner',
  club_admin: 'Club Admin',
  range_owner: 'Range Owner',
  system_admin: 'System Admin',
};

const ROLE_COLORS: Record<UserRole, string> = {
  member: 'bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-300',
  store_owner: 'bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  club_admin: 'bg-orange-100 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400',
  range_owner: 'bg-amber-100 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400',
  system_admin: 'bg-red-100 dark:bg-red-500/10 text-red-700 dark:text-red-400',
};

// Which venue type maps to which role
const ROLE_VENUE_TYPE: Partial<Record<UserRole, VenueType>> = {
  store_owner: 'store',
  club_admin: 'club',
  range_owner: 'range',
};

const VENUE_ICON: Record<VenueType, React.ElementType> = {
  club: Users,
  range: Target,
  store: Store,
};

const VENUE_TABLE: Record<VenueType, string> = {
  club: 'clubs',
  range: 'ranges',
  store: 'stores',
};

const NON_MEMBER_ROLES: UserRole[] = ['store_owner', 'club_admin', 'range_owner', 'system_admin'];
const ALL_ROLES: UserRole[] = ['member', 'store_owner', 'club_admin', 'range_owner', 'system_admin'];

type FilterRole = 'all' | UserRole;

interface VenueOption { id: string; name: string; image_url: string }

// ── Venue Assignment Panel ────────────────────────────────────────────────────

function VenueAssignmentPanel({ user, venueType }: { user: Profile; venueType: VenueType }) {
  const { assignVenue, removeVenueAssignment } = useAuth();
  const [assignments, setAssignments] = useState<(ManagedVenue & { assignmentId: string })[]>([]);
  const [options, setOptions] = useState<VenueOption[]>([]);
  const [selectedVenueId, setSelectedVenueId] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const VenueIcon = VENUE_ICON[venueType];
  const label = venueType === 'club' ? 'Club' : venueType === 'range' ? 'Range' : 'Store';

  async function load() {
    setLoading(true);
    const [assignRes, venueRes] = await Promise.all([
      supabase.from('venue_assignments').select('id, venue_id').eq('user_id', user.id).eq('venue_type', venueType),
      supabase.from(VENUE_TABLE[venueType]).select('id, name, image_url').order('name'),
    ]);

    const allVenues: VenueOption[] = (venueRes.data ?? []) as VenueOption[];
    setOptions(allVenues);

    const assigned = ((assignRes.data ?? []) as { id: string; venue_id: string }[]).map(a => {
      const v = allVenues.find(o => o.id === a.venue_id);
      return v ? { id: v.id, type: venueType, name: v.name, image_url: v.image_url ?? '', assignmentId: a.id } : null;
    }).filter(Boolean) as (ManagedVenue & { assignmentId: string })[];

    setAssignments(assigned);
    setLoading(false);
  }

  useEffect(() => { load(); }, [user.id, venueType]);

  async function handleAdd() {
    if (!selectedVenueId) return;
    setSaving(true);
    const { error } = await assignVenue(user.id, venueType, selectedVenueId);
    if (!error) { setSelectedVenueId(''); await load(); }
    setSaving(false);
  }

  async function handleRemove(assignmentId: string) {
    await removeVenueAssignment(assignmentId);
    setAssignments(prev => prev.filter(a => a.assignmentId !== assignmentId));
  }

  const unassignedOptions = options.filter(o => !assignments.find(a => a.id === o.id));

  return (
    <div className="mt-3 p-3 bg-gray-50 dark:bg-stone-800/50 rounded-xl border border-gray-200 dark:border-stone-700">
      <div className="flex items-center gap-1.5 mb-2">
        <VenueIcon className="w-3.5 h-3.5 text-gray-500 dark:text-stone-400" />
        <span className="text-xs font-semibold text-gray-600 dark:text-stone-300">Assigned {label}s</span>
      </div>

      {loading ? (
        <div className="flex justify-center py-2"><Loader className="w-4 h-4 animate-spin text-gray-400" /></div>
      ) : (
        <>
          {assignments.length === 0 && (
            <p className="text-xs text-gray-400 dark:text-stone-500 mb-2">No {label.toLowerCase()}s assigned yet.</p>
          )}
          <div className="flex flex-col gap-1.5 mb-2">
            {assignments.map(a => (
              <div key={a.assignmentId} className="flex items-center gap-2 bg-white dark:bg-stone-800 rounded-lg px-2.5 py-1.5 border border-gray-200 dark:border-stone-700">
                {a.image_url ? (
                  <img src={a.image_url} alt={a.name} className="w-5 h-5 rounded object-cover flex-shrink-0" />
                ) : (
                  <VenueIcon className="w-4 h-4 text-gray-400 flex-shrink-0" />
                )}
                <span className="text-xs text-gray-700 dark:text-stone-200 flex-1 truncate">{a.name}</span>
                <button onClick={() => handleRemove(a.assignmentId)}
                  className="text-gray-400 hover:text-red-500 transition-colors flex-shrink-0 p-0.5">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          {unassignedOptions.length > 0 && (
            <div className="flex gap-1.5">
              <select value={selectedVenueId} onChange={e => setSelectedVenueId(e.target.value)}
                className="flex-1 bg-white dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-orange-500 transition-colors">
                <option value="">Select a {label.toLowerCase()}...</option>
                {unassignedOptions.map(o => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </select>
              <button onClick={handleAdd} disabled={!selectedVenueId || saving}
                className="flex items-center gap-1 bg-orange-500 hover:bg-orange-400 disabled:opacity-40 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors flex-shrink-0">
                {saving ? <Loader className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                Assign
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function UserManagementPage() {
  const { updateRole } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<FilterRole>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (filterRole !== 'all') {
      query = query.eq('user_role', filterRole);
    } else {
      query = query.in('user_role', NON_MEMBER_ROLES);
    }

    const { data } = await query;
    setUsers((data as Profile[]) || []);
    setLoading(false);
  }, [filterRole]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const filtered = users.filter(u => {
    if (!search) return true;
    const q = search.toLowerCase();
    return u.username.toLowerCase().includes(q) || (u.full_name ?? '').toLowerCase().includes(q);
  });

  async function handleRoleChange(userId: string, newRole: UserRole) {
    setUpdatingId(userId);
    setErrorId(null);
    const { error } = await updateRole(userId, newRole);
    if (!error) {
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, user_role: newRole } : u));
      setSuccessId(userId);
      setTimeout(() => setSuccessId(null), 2000);
      if (newRole === 'member' && filterRole !== 'all') {
        setUsers(prev => prev.filter(u => u.id !== userId));
      }
    } else {
      setErrorId(userId);
      setTimeout(() => setErrorId(null), 3000);
    }
    setUpdatingId(null);
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-9 h-9 bg-red-500/10 rounded-xl flex items-center justify-center">
            <Shield className="w-5 h-5 text-red-500" />
          </div>
          <h1 className="text-gray-900 dark:text-white text-2xl font-bold">User Management</h1>
        </div>
        <p className="text-gray-500 dark:text-stone-400 text-sm ml-12">
          Manage roles and venue assignments for store owners, club admins, and range owners.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-stone-500" />
          <input type="text" placeholder="Search by name or username..." value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-stone-500 focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
        <div className="relative">
          <select value={filterRole} onChange={e => setFilterRole(e.target.value as FilterRole)}
            className="appearance-none pl-3 pr-8 py-2.5 bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:border-orange-500 transition-colors cursor-pointer">
            <option value="all">All Non-Members</option>
            {NON_MEMBER_ROLES.map(r => (
              <option key={r} value={r}>{ROLE_LABELS[r]}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-stone-500 pointer-events-none" />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {NON_MEMBER_ROLES.map(role => {
          const count = users.filter(u => u.user_role === role).length;
          return (
            <div key={role} className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl p-4">
              <div className="text-2xl font-bold text-gray-900 dark:text-white">{count}</div>
              <div className={`text-xs font-medium mt-1 inline-flex px-2 py-0.5 rounded-full ${ROLE_COLORS[role]}`}>
                {ROLE_LABELS[role]}
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <UserCheck className="w-10 h-10 text-gray-300 dark:text-stone-600 mb-3" />
            <p className="text-gray-500 dark:text-stone-400 text-sm">
              {search ? 'No users match your search.' : 'No users with elevated roles yet.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-stone-800">
            {filtered.map(u => {
              const venueType = ROLE_VENUE_TYPE[u.user_role as UserRole];
              const isExpanded = expandedId === u.id;
              return (
                <div key={u.id} className="px-5 py-4 hover:bg-gray-50 dark:hover:bg-stone-800/50 transition-colors">
                  <div className="flex items-center gap-4">
                    <Avatar src={u.avatar_url} name={u.full_name || u.username} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="text-gray-900 dark:text-white text-sm font-medium truncate">{u.full_name || u.username}</div>
                      <div className="text-gray-500 dark:text-stone-500 text-xs truncate">@{u.username}</div>
                    </div>

                    <div className="hidden sm:flex items-center gap-2">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${ROLE_COLORS[u.user_role as UserRole ?? 'member']}`}>
                        {ROLE_LABELS[u.user_role as UserRole ?? 'member']}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {updatingId === u.id ? (
                        <div className="w-4 h-4 border-2 border-gray-300 dark:border-stone-600 border-t-orange-500 rounded-full animate-spin" />
                      ) : successId === u.id ? (
                        <span className="text-emerald-500 text-xs font-medium">Saved</span>
                      ) : errorId === u.id ? (
                        <span className="text-red-500 text-xs font-medium">Failed</span>
                      ) : null}
                      <div className="relative">
                        <select value={u.user_role ?? 'member'} disabled={updatingId === u.id}
                          onChange={e => handleRoleChange(u.id, e.target.value as UserRole)}
                          className="appearance-none pl-3 pr-7 py-1.5 bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-lg text-xs focus:outline-none focus:border-orange-500 transition-colors cursor-pointer disabled:opacity-50">
                          {ALL_ROLES.map(r => (
                            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400 dark:text-stone-500 pointer-events-none" />
                      </div>

                      {venueType && (
                        <button onClick={() => setExpandedId(isExpanded ? null : u.id)}
                          title="Manage venue assignments"
                          className={`p-1.5 rounded-lg transition-colors ${isExpanded ? 'bg-orange-500/10 text-orange-500' : 'text-gray-400 hover:text-orange-500 hover:bg-gray-100 dark:hover:bg-stone-700'}`}>
                          <MapPin className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && venueType && (
                    <VenueAssignmentPanel user={u} venueType={venueType} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
