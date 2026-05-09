import { useState, useEffect } from 'react';
import {
  Users, Globe, Mail, Plus, UserPlus, UserMinus, CreditCard as Edit3,
  MapPin, ChevronDown, ChevronUp, List, Map as MapIcon, Clock, Lock,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import FormModal from '../components/ui/FormModal';
import SearchInput from '../components/ui/SearchInput';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import VerifiedBadge from '../components/ui/VerifiedBadge';
import MapEmbed from '../components/ui/MapEmbed';
import MultiPinMap from '../components/ui/MultiPinMap';
import ClubDetailDrawer from '../components/clubs/ClubDetailDrawer';
import type { Club } from '../lib/database.types';

type MembershipStatus = 'none' | 'pending' | 'approved';

interface MembershipInfo {
  status: MembershipStatus;
  role: string;
}

interface ClubFormData {
  name: string; description: string; city: string; state: string; country: string;
  latitude: string; longitude: string; website: string; email: string;
  image_url: string; founded_year: string;
}

const EMPTY: ClubFormData = {
  name: '', description: '', city: '', state: '', country: 'PH',
  latitude: '', longitude: '', website: '', email: '', image_url: '', founded_year: '',
};

function ClubFormModal({ initial, onClose, onSaved }: { initial?: Club; onClose: () => void; onSaved: () => void }) {
  const { profile } = useAuth();
  const [form, setForm] = useState<ClubFormData>(
    initial
      ? { ...initial, founded_year: initial.founded_year?.toString() ?? '', latitude: initial.latitude?.toString() ?? '', longitude: initial.longitude?.toString() ?? '' }
      : EMPTY
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof ClubFormData, v: string) => setForm(f => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setLoading(true);
    setError('');
    const payload = {
      ...form,
      founded_year: form.founded_year ? Number(form.founded_year) : null,
      latitude: form.latitude ? Number(form.latitude) : null,
      longitude: form.longitude ? Number(form.longitude) : null,
    };
    if (initial) {
      const { error: err } = await supabase.from('clubs').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', initial.id);
      if (err) { setError(err.message); setLoading(false); return; }
    } else {
      const { data, error: err } = await supabase.from('clubs').insert({ ...payload, created_by: profile.id }).select().maybeSingle();
      if (err) { setError(err.message); setLoading(false); return; }
      if (data) {
        // Creator auto-approved as admin
        await supabase.from('club_members').insert({ club_id: (data as Club).id, user_id: profile.id, role: 'admin', status: 'approved' });
      }
    }
    onSaved();
    onClose();
  }

  return (
    <FormModal
      title={initial ? 'Edit Club' : 'Create a Club'}
      subtitle={initial ? 'Update club details' : 'Build your archery community'}
      onClose={onClose}
      onSubmit={handleSubmit}
      loading={loading}
      error={error}
      submitLabel={initial ? 'Save Changes' : 'Create Club'}
    >
      {([
        { k: 'name', label: 'Club Name', required: true },
        { k: 'city', label: 'City', required: true },
        { k: 'state', label: 'Province / State' },
        { k: 'country', label: 'Country' },
        { k: 'website', label: 'Website URL' },
        { k: 'email', label: 'Contact Email' },
        { k: 'image_url', label: 'Club Image URL' },
        { k: 'founded_year', label: 'Founded Year' },
      ] as { k: keyof ClubFormData; label: string; required?: boolean }[]).map(({ k, label, required }) => (
        <div key={k}>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">{label}{required && <span className="text-orange-500 ml-1">*</span>}</label>
          <input type="text" value={form[k]} onChange={e => set(k, e.target.value)} required={required}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
      ))}
      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Description</label>
        <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={3}
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors resize-none" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Latitude</label>
          <input type="number" step="any" value={form.latitude} onChange={e => set('latitude', e.target.value)} placeholder="e.g. 14.5995"
            className="w-full bg-stone-800 border border-stone-700 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors placeholder:text-gray-400 dark:placeholder:text-stone-500" />
        </div>
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Longitude</label>
          <input type="number" step="any" value={form.longitude} onChange={e => set('longitude', e.target.value)} placeholder="e.g. 120.9842"
            className="w-full bg-stone-800 border border-stone-700 text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors placeholder:text-gray-400 dark:placeholder:text-stone-500" />
        </div>
      </div>
    </FormModal>
  );
}

function MembershipBadge({ status }: { status: MembershipStatus }) {
  if (status === 'approved') return (
    <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
      <Users className="w-3 h-3" />Member
    </span>
  );
  if (status === 'pending') return (
    <span className="flex items-center gap-1 text-xs font-medium text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
      <Clock className="w-3 h-3" />Pending
    </span>
  );
  return null;
}

function ClubCard({
  club, membership, isOwnerOrAdmin, canEdit,
  onRequestJoin, onLeave, onOpenDrawer, onEdit,
}: {
  club: Club;
  membership: MembershipInfo;
  isOwnerOrAdmin: boolean;
  canEdit: boolean;
  onRequestJoin: (id: string) => void;
  onLeave: (id: string) => void;
  onOpenDrawer: (c: Club) => void;
  onEdit: (c: Club) => void;
}) {
  const [showMap, setShowMap] = useState(false);
  const hasCoords = club.latitude != null && club.longitude != null;
  const status = membership.status;

  return (
    <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden hover:border-gray-300 dark:hover:border-stone-700 transition-colors group flex flex-col">
      <div className="h-36 bg-gray-100 dark:bg-stone-800 overflow-hidden relative cursor-pointer" onClick={() => onOpenDrawer(club)}>
        {club.image_url ? (
          <img src={club.image_url} alt={club.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="w-full h-full flex items-center justify-center"><Users className="w-10 h-10 text-gray-300 dark:text-stone-600" /></div>
        )}
        {canEdit && (
          <button onClick={e => { e.stopPropagation(); onEdit(club); }} className="absolute top-3 left-3 bg-stone-950/80 backdrop-blur-sm text-orange-400 p-1.5 rounded-lg hover:bg-stone-950 transition-colors opacity-0 group-hover:opacity-100">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
        )}
        {status === 'approved' && (
          <div className="absolute top-3 right-3 bg-stone-950/80 backdrop-blur-sm text-xs text-emerald-400 px-2 py-1 rounded-lg flex items-center gap-1">
            <Lock className="w-3 h-3" />Members Only
          </div>
        )}
      </div>
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-start justify-between mb-1 gap-2">
          <h3
            className="text-gray-900 dark:text-white font-semibold leading-tight cursor-pointer hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
            onClick={() => onOpenDrawer(club)}
          >{club.name}</h3>
          <div className="flex items-center gap-1.5 shrink-0">
            {club.verified && <VerifiedBadge />}
            {status !== 'none' && <MembershipBadge status={status} />}
          </div>
        </div>
        <div className="flex items-center gap-1 text-gray-500 dark:text-stone-500 text-xs mb-2">
          <span>{club.city}{club.state ? `, ${club.state}` : ''}</span>
          {club.founded_year && <><span>·</span><span>Est. {club.founded_year}</span></>}
          {club.member_count > 0 && <><span>·</span><span>{club.member_count} member{club.member_count !== 1 ? 's' : ''}</span></>}
        </div>
        {club.description && <p className="text-gray-500 dark:text-stone-400 text-sm line-clamp-2 mb-3 flex-1">{club.description}</p>}
        <div className="flex items-center justify-between mt-auto pt-3 border-t border-gray-100 dark:border-stone-800">
          <div className="flex items-center gap-2">
            {club.website && (
              <a href={club.website} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} className="text-gray-500 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 transition-colors"><Globe className="w-4 h-4" /></a>
            )}
            {club.email && (
              <a href={`mailto:${club.email}`} onClick={e => e.stopPropagation()} className="text-gray-500 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 transition-colors"><Mail className="w-4 h-4" /></a>
            )}
            {hasCoords && (
              <button onClick={() => setShowMap(m => !m)} className="text-stone-500 hover:text-orange-400 transition-colors flex items-center gap-0.5">
                <MapPin className="w-4 h-4" />
                {showMap ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            )}
            {(status === 'approved' || isOwnerOrAdmin) && (
              <button onClick={() => onOpenDrawer(club)} className="text-orange-500 hover:text-orange-400 text-xs font-medium transition-colors">
                Open
              </button>
            )}
          </div>
          <div>
            {status === 'none' && (
              <button
                onClick={() => onRequestJoin(club.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-gray-100 dark:bg-stone-800 text-gray-700 dark:text-stone-300 hover:bg-orange-500/20 hover:text-orange-600 dark:hover:text-orange-400 transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />Request to Join
              </button>
            )}
            {status === 'pending' && (
              <button
                onClick={() => onLeave(club.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-amber-500/10 text-amber-500 hover:bg-red-500/20 hover:text-red-500 transition-colors"
              >
                <UserMinus className="w-3.5 h-3.5" />Cancel Request
              </button>
            )}
            {status === 'approved' && !isOwnerOrAdmin && (
              <button
                onClick={() => onLeave(club.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-orange-500/10 text-orange-600 dark:text-orange-400 hover:bg-red-500/20 hover:text-red-500 dark:hover:text-red-400 transition-colors"
              >
                <UserMinus className="w-3.5 h-3.5" />Leave
              </button>
            )}
          </div>
        </div>
        {showMap && club.latitude != null && club.longitude != null && (
          <div className="mt-3">
            <MapEmbed latitude={club.latitude} longitude={club.longitude} name={club.name} className="h-44" />
          </div>
        )}
      </div>
    </div>
  );
}

export default function ClubsPage() {
  const { profile, canManageClubs, isSystemAdmin } = useAuth();
  const [clubs, setClubs] = useState<Club[]>([]);
  const [memberships, setMemberships] = useState<Map<string, MembershipInfo>>(new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Club | null>(null);
  const [drawerClub, setDrawerClub] = useState<Club | null>(null);

  async function fetchClubs() {
    setLoading(true);
    const [clubsRes, memsRes] = await Promise.all([
      supabase.from('clubs').select('*').order('created_at', { ascending: false }),
      profile
        ? supabase.from('club_members').select('club_id, status, role').eq('user_id', profile.id)
        : Promise.resolve({ data: [] }),
    ]);
    setClubs((clubsRes.data as Club[]) || []);
    const memMap = new Map<string, MembershipInfo>();
    for (const m of (memsRes.data ?? []) as { club_id: string; status: string; role: string }[]) {
      memMap.set(m.club_id, { status: m.status as MembershipStatus, role: m.role });
    }
    setMemberships(memMap);
    setLoading(false);
  }

  useEffect(() => { fetchClubs(); }, []);

  async function requestJoin(clubId: string) {
    if (!profile) return;
    const { error } = await supabase.from('club_members').insert({ club_id: clubId, user_id: profile.id, role: 'member', status: 'pending' });
    if (!error) {
      setMemberships(m => new Map(m).set(clubId, { status: 'pending', role: 'member' }));
    }
  }

  async function leaveClub(clubId: string) {
    if (!profile) return;
    await supabase.from('club_members').delete().eq('club_id', clubId).eq('user_id', profile.id);
    setMemberships(m => { const n = new Map(m); n.delete(clubId); return n; });
  }

  function isOwnerOrAdmin(club: Club): boolean {
    if (isSystemAdmin) return true;
    if (club.created_by === profile?.id) return true;
    const mem = memberships.get(club.id);
    return mem?.status === 'approved' && mem?.role === 'admin';
  }

  const filtered = clubs.filter(c => {
    const q = search.toLowerCase();
    return !q || c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q);
  });

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-gray-900 dark:text-white text-2xl font-bold">Archery Clubs</h1>
          <p className="text-gray-500 dark:text-stone-400 text-sm">Find your community — membership is by approval</p>
        </div>
        {canManageClubs && (
          <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 bg-orange-500 hover:bg-orange-400 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors">
            <Plus className="w-4 h-4" />Create Club
          </button>
        )}
      </div>

      <div className="flex gap-3 mb-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search clubs..." className="flex-1" />
        <div className="flex bg-gray-100 dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl overflow-hidden">
          <button onClick={() => setViewMode('list')} className={`px-3 py-2.5 transition-colors ${viewMode === 'list' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}><List className="w-4 h-4" /></button>
          <button onClick={() => setViewMode('map')} className={`px-3 py-2.5 transition-colors ${viewMode === 'map' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}><MapIcon className="w-4 h-4" /></button>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : filtered.length === 0 ? (
        <EmptyState icon={Users} title="No clubs found" description="Create the first archery club in your area!" />
      ) : viewMode === 'map' ? (
        <MultiPinMap
          items={filtered.filter(c => c.latitude != null && c.longitude != null).map(c => ({ id: c.id, name: c.name, latitude: c.latitude!, longitude: c.longitude! }))}
          className="h-[60vh]"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(club => {
            const mem = memberships.get(club.id) ?? { status: 'none' as MembershipStatus, role: '' };
            return (
              <ClubCard
                key={club.id}
                club={club}
                membership={mem}
                isOwnerOrAdmin={isOwnerOrAdmin(club)}
                canEdit={club.created_by === profile?.id || isSystemAdmin}
                onRequestJoin={requestJoin}
                onLeave={leaveClub}
                onOpenDrawer={setDrawerClub}
                onEdit={setEditing}
              />
            );
          })}
        </div>
      )}

      {canManageClubs && showCreate && <ClubFormModal onClose={() => setShowCreate(false)} onSaved={fetchClubs} />}
      {editing && <ClubFormModal initial={editing} onClose={() => setEditing(null)} onSaved={fetchClubs} />}

      {drawerClub && (
        <ClubDetailDrawer
          club={drawerClub}
          memberStatus={(memberships.get(drawerClub.id)?.status ?? 'none') as 'none' | 'pending' | 'approved'}
          isOwnerOrAdmin={isOwnerOrAdmin(drawerClub)}
          onClose={() => setDrawerClub(null)}
          onMembershipChange={fetchClubs}
        />
      )}
    </div>
  );
}
