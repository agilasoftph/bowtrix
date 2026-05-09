import { useState, useEffect } from 'react';
import { Trophy, MapPin, Calendar, Users, DollarSign, Plus, CreditCard as Edit3, Trash2, UserPlus, UserMinus, ExternalLink, ChevronUp, List, Map as MapIcon, Target } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import FormModal from '../components/ui/FormModal';
import SearchInput from '../components/ui/SearchInput';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import VerifiedBadge from '../components/ui/VerifiedBadge';
import MapEmbed from '../components/ui/MapEmbed';
import MultiPinMap from '../components/ui/MultiPinMap';
import TagInput from '../components/ui/TagInput';
import { formatShortDate } from '../lib/utils';
import type { Tournament, TournamentStatus } from '../lib/database.types';

const STATUS_STYLES: Record<TournamentStatus, { label: string; bg: string; text: string }> = {
  upcoming:  { label: 'Upcoming',  bg: 'bg-orange-500/10',   text: 'text-orange-400'   },
  ongoing:   { label: 'Ongoing',   bg: 'bg-green-500/10',  text: 'text-green-400'  },
  completed: { label: 'Completed', bg: 'bg-gray-200 dark:bg-stone-700', text: 'text-gray-600 dark:text-stone-400' },
  cancelled: { label: 'Cancelled', bg: 'bg-red-500/10',    text: 'text-red-400'    },
};

const FILTER_OPTIONS: { value: 'all' | TournamentStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
];

interface TournamentFormData {
  name: string;
  description: string;
  address: string;
  city: string;
  state: string;
  country: string;
  latitude: string;
  longitude: string;
  start_date: string;
  end_date: string;
  registration_deadline: string;
  format: string;
  max_participants: string;
  entry_fee: string;
  prize_pool: string;
  image_url: string;
  website: string;
  contact_email: string;
  status: string;
}

const EMPTY_FORM: TournamentFormData = {
  name: '', description: '', address: '', city: '', state: '', country: 'PH',
  latitude: '', longitude: '', start_date: '', end_date: '', registration_deadline: '',
  format: 'individual', max_participants: '', entry_fee: '0', prize_pool: '',
  image_url: '', website: '', contact_email: '', status: 'upcoming',
};

function TournamentFormModal({
  initial,
  disciplines: initDisciplines,
  categories: initCategories,
  onClose,
  onSaved,
}: {
  initial?: Tournament;
  disciplines?: string[];
  categories?: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { profile, managedVenues, isSystemAdmin } = useAuth();
  // Venues eligible to organize tournaments (clubs and ranges only, stores excluded)
  const tournamentVenues = managedVenues.filter(v => v.type === 'club' || v.type === 'range');
  const [selectedVenueId, setSelectedVenueId] = useState<string>(
    initial?.venue_id ?? (tournamentVenues.length === 1 ? tournamentVenues[0].id : '')
  );
  const [form, setForm] = useState<TournamentFormData>(
    initial
      ? {
          name: initial.name, description: initial.description, address: initial.address,
          city: initial.city, state: initial.state, country: initial.country,
          latitude: initial.latitude?.toString() ?? '', longitude: initial.longitude?.toString() ?? '',
          start_date: initial.start_date, end_date: initial.end_date,
          registration_deadline: initial.registration_deadline ?? '',
          format: initial.format, max_participants: initial.max_participants?.toString() ?? '',
          entry_fee: initial.entry_fee?.toString() ?? '0', prize_pool: initial.prize_pool,
          image_url: initial.image_url, website: initial.website, contact_email: initial.contact_email,
          status: initial.status,
        }
      : EMPTY_FORM
  );
  const [disciplines, setDisciplines] = useState<string[]>(initDisciplines ?? []);
  const [categories, setCategories] = useState<string[]>(initCategories ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof TournamentFormData, v: string) => setForm(f => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setLoading(true);
    setError('');

    const payload = {
      name: form.name,
      description: form.description,
      address: form.address,
      city: form.city,
      state: form.state,
      country: form.country,
      latitude: form.latitude ? Number(form.latitude) : null,
      longitude: form.longitude ? Number(form.longitude) : null,
      start_date: form.start_date,
      end_date: form.end_date,
      registration_deadline: form.registration_deadline || null,
      format: form.format,
      max_participants: form.max_participants ? Number(form.max_participants) : null,
      entry_fee: Number(form.entry_fee),
      prize_pool: form.prize_pool,
      image_url: form.image_url,
      website: form.website,
      contact_email: form.contact_email,
      status: form.status,
      disciplines,
      categories,
    };

    const selectedVenue = managedVenues.find(v => v.id === selectedVenueId) ?? null;
    const venuePayload = selectedVenue
      ? { venue_id: selectedVenue.id, venue_type: selectedVenue.type as 'club' | 'range' }
      : { venue_id: null, venue_type: null };

    const { error: err } = initial
      ? await supabase.from('tournaments').update({ ...payload, ...venuePayload, updated_at: new Date().toISOString() }).eq('id', initial.id)
      : await supabase.from('tournaments').insert({ ...payload, ...venuePayload, organizer_id: profile.id });

    if (err) { setError(err.message); setLoading(false); return; }
    onSaved();
    onClose();
  }

  return (
    <FormModal
      title={initial ? 'Edit Tournament' : 'Create Tournament'}
      subtitle={initial ? 'Update tournament details' : 'Organize an archery competition'}
      onClose={onClose}
      onSubmit={handleSubmit}
      loading={loading}
      error={error}
      submitLabel={initial ? 'Save Changes' : 'Create Tournament'}
    >
      {[
        { k: 'name' as const, label: 'Tournament Name', required: true },
        { k: 'city' as const, label: 'City', required: true },
        { k: 'address' as const, label: 'Venue / Address' },
        { k: 'state' as const, label: 'Province / State' },
        { k: 'country' as const, label: 'Country' },
        { k: 'image_url' as const, label: 'Banner Image URL' },
        { k: 'website' as const, label: 'Website URL' },
        { k: 'contact_email' as const, label: 'Contact Email' },
        { k: 'prize_pool' as const, label: 'Prize Pool' },
      ].map(({ k, label, required }) => (
        <div key={k}>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">
            {label}{required && <span className="text-orange-500 ml-1">*</span>}
          </label>
          <input
            type="text"
            value={form[k]}
            onChange={e => set(k, e.target.value)}
            required={required}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors"
          />
        </div>
      ))}

      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Description</label>
        <textarea
          value={form.description}
          onChange={e => set('description', e.target.value)}
          rows={3}
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors resize-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Start Date <span className="text-orange-500">*</span></label>
          <input type="date" value={form.start_date} onChange={e => set('start_date', e.target.value)} required
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">End Date <span className="text-orange-500">*</span></label>
          <input type="date" value={form.end_date} onChange={e => set('end_date', e.target.value)} required
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
      </div>

      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Registration Deadline</label>
        <input type="date" value={form.registration_deadline} onChange={e => set('registration_deadline', e.target.value)}
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Latitude</label>
          <input type="number" step="any" value={form.latitude} onChange={e => set('latitude', e.target.value)} placeholder="e.g. 14.5995"
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors placeholder:text-gray-400 dark:placeholder:text-stone-500" />
        </div>
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Longitude</label>
          <input type="number" step="any" value={form.longitude} onChange={e => set('longitude', e.target.value)} placeholder="e.g. 120.9842"
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors placeholder:text-gray-400 dark:placeholder:text-stone-500" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Format</label>
          <select value={form.format} onChange={e => set('format', e.target.value)}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors">
            <option value="individual">Individual</option>
            <option value="team">Team</option>
            <option value="both">Both</option>
          </select>
        </div>
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Status</label>
          <select value={form.status} onChange={e => set('status', e.target.value)}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors">
            <option value="upcoming">Upcoming</option>
            <option value="ongoing">Ongoing</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Entry Fee (PHP)</label>
          <input type="number" min="0" value={form.entry_fee} onChange={e => set('entry_fee', e.target.value)}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Max Participants</label>
          <input type="number" min="1" value={form.max_participants} onChange={e => set('max_participants', e.target.value)}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
      </div>

      <TagInput tags={disciplines} onChange={setDisciplines} label="Disciplines" placeholder="e.g. Recurve, Compound" />
      <TagInput tags={categories} onChange={setCategories} label="Categories" placeholder="e.g. Men Open, Women U18" />

      {(tournamentVenues.length > 0 || isSystemAdmin) && (
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">
            Organizing Venue
          </label>
          <select
            value={selectedVenueId}
            onChange={e => setSelectedVenueId(e.target.value)}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors"
          >
            <option value="">No venue (personal)</option>
            {tournamentVenues.map(v => (
              <option key={v.id} value={v.id}>{v.name} ({v.type})</option>
            ))}
          </select>
          <p className="text-xs text-gray-400 dark:text-stone-500 mt-1">
            Tag this tournament to a club or range you manage.
          </p>
        </div>
      )}
    </FormModal>
  );
}

function TournamentCard({
  tournament,
  isRegistered,
  onRegister,
  onEdit,
  onDelete,
  isOrganizer,
}: {
  tournament: Tournament;
  isRegistered: boolean;
  onRegister: (id: string) => void;
  onEdit: (t: Tournament) => void;
  onDelete: (id: string) => void;
  isOrganizer: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const status = STATUS_STYLES[tournament.status];

  return (
    <article className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden hover:border-gray-300 dark:hover:border-stone-700 transition-colors">
      {tournament.image_url && (
        <div className="h-44 overflow-hidden relative">
          <img src={tournament.image_url} alt={tournament.name} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <span className={`absolute top-3 left-3 text-xs px-2.5 py-1 rounded-lg font-medium ${status.bg} ${status.text}`}>
            {status.label}
          </span>
        </div>
      )}

      <div className="p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              {!tournament.image_url && (
                <span className={`text-xs px-2.5 py-1 rounded-lg font-medium ${status.bg} ${status.text}`}>
                  {status.label}
                </span>
              )}
              {tournament.verified && <VerifiedBadge />}
              {tournament.venue_type === 'club' && (
                <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-md font-medium bg-orange-500/10 text-orange-600 dark:text-orange-400">
                  <Users className="w-3 h-3" />Club
                </span>
              )}
              {tournament.venue_type === 'range' && (
                <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-md font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Target className="w-3 h-3" />Range
                </span>
              )}
            </div>
            <h3 className="text-gray-900 dark:text-white font-bold text-lg leading-tight mt-1">{tournament.name}</h3>
          </div>
          {isOrganizer && (
            <div className="flex gap-1.5 flex-shrink-0">
              <button onClick={() => onEdit(tournament)} className="p-2 text-gray-400 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 hover:bg-gray-100 dark:hover:bg-stone-800 rounded-lg transition-colors">
                <Edit3 className="w-4 h-4" />
              </button>
              <button onClick={() => onDelete(tournament.id)} className="p-2 text-gray-400 dark:text-stone-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-gray-100 dark:hover:bg-stone-800 rounded-lg transition-colors">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="space-y-1.5 mb-4">
          <div className="flex items-center gap-2 text-gray-500 dark:text-stone-400 text-sm">
            <MapPin className="w-4 h-4 text-gray-400 dark:text-stone-500 flex-shrink-0" />
            <span>{tournament.city}{tournament.state ? `, ${tournament.state}` : ''}{tournament.address ? ` · ${tournament.address}` : ''}</span>
          </div>
          <div className="flex items-center gap-2 text-gray-500 dark:text-stone-400 text-sm">
            <Calendar className="w-4 h-4 text-gray-400 dark:text-stone-500 flex-shrink-0" />
            <span>{formatShortDate(tournament.start_date)} — {formatShortDate(tournament.end_date)}</span>
          </div>
          {tournament.registration_deadline && (
            <div className="flex items-center gap-2 text-gray-500 dark:text-stone-400 text-sm">
              <Calendar className="w-4 h-4 text-orange-500 flex-shrink-0" />
              <span>Register by {formatShortDate(tournament.registration_deadline)}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          {tournament.entry_fee > 0 ? (
            <span className="flex items-center gap-1 bg-orange-500/10 text-orange-400 text-xs px-2.5 py-1.5 rounded-lg">
              <DollarSign className="w-3 h-3" />₱{tournament.entry_fee.toLocaleString()}
            </span>
          ) : (
            <span className="bg-green-500/10 text-green-400 text-xs px-2.5 py-1.5 rounded-lg">Free Entry</span>
          )}
          {tournament.max_participants && (
            <span className="flex items-center gap-1 bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-400 text-xs px-2.5 py-1.5 rounded-lg">
              <Users className="w-3 h-3" />{tournament.max_participants} slots
            </span>
          )}
          <span className="bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-400 text-xs px-2.5 py-1.5 rounded-lg capitalize">{tournament.format}</span>
          {tournament.disciplines.map(d => (
            <span key={d} className="bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-400 text-xs px-2.5 py-1.5 rounded-lg">{d}</span>
          ))}
        </div>

        {tournament.categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {tournament.categories.map(c => (
              <span key={c} className="bg-orange-500/10 text-orange-400 text-xs px-2 py-1 rounded-lg">{c}</span>
            ))}
          </div>
        )}

        {tournament.prize_pool && (
          <div className="bg-orange-500/10 border border-orange-500/20 rounded-xl p-3 mb-4">
            <div className="text-orange-400 text-xs font-medium mb-0.5">Prize Pool</div>
            <div className="text-gray-900 dark:text-white text-sm">{tournament.prize_pool}</div>
          </div>
        )}

        <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-stone-800">
          {tournament.status === 'upcoming' || tournament.status === 'ongoing' ? (
            <button
              onClick={() => onRegister(tournament.id)}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                isRegistered
                  ? 'bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-300 hover:bg-red-50 dark:hover:bg-red-500/20 hover:text-red-600 dark:hover:text-red-400'
                  : 'bg-orange-500 hover:bg-orange-400 text-white'
              }`}
            >
              {isRegistered ? <><UserMinus className="w-4 h-4" />Withdraw</> : <><UserPlus className="w-4 h-4" />Register</>}
            </button>
          ) : null}
          {tournament.website && (
            <a
              href={tournament.website}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2.5 text-gray-400 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 hover:bg-gray-100 dark:hover:bg-stone-800 rounded-xl transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
          {(tournament.latitude && tournament.longitude) && (
            <button
              onClick={() => setExpanded(e => !e)}
              className="p-2.5 text-gray-400 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 hover:bg-gray-100 dark:hover:bg-stone-800 rounded-xl transition-colors"
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
            </button>
          )}
        </div>

        {expanded && tournament.latitude && tournament.longitude && (
          <div className="mt-3">
            <MapEmbed
              latitude={tournament.latitude}
              longitude={tournament.longitude}
              name={tournament.name}
              className="h-48"
            />
          </div>
        )}
      </div>
    </article>
  );
}

export default function TournamentsPage() {
  const { profile, isSystemAdmin, canCreateTournaments } = useAuth();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registrations, setRegistrations] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TournamentStatus>('all');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Tournament | null>(null);

  async function fetchData() {
    setLoading(true);
    const [tourneysRes, regsRes] = await Promise.all([
      supabase.from('tournaments').select('*, organizer:profiles(*)').order('start_date', { ascending: true }),
      profile ? supabase.from('tournament_registrations').select('tournament_id').eq('user_id', profile.id) : Promise.resolve({ data: [] }),
    ]);
    setTournaments((tourneysRes.data as Tournament[]) ?? []);
    setRegistrations(new Set((regsRes.data ?? []).map((r: { tournament_id: string }) => r.tournament_id)));
    setLoading(false);
  }

  useEffect(() => { fetchData(); }, [profile]);

  async function handleRegister(tournamentId: string) {
    if (!profile) return;
    if (registrations.has(tournamentId)) {
      await supabase.from('tournament_registrations').delete().eq('tournament_id', tournamentId).eq('user_id', profile.id);
      setRegistrations(s => { const n = new Set(s); n.delete(tournamentId); return n; });
    } else {
      await supabase.from('tournament_registrations').insert({ tournament_id: tournamentId, user_id: profile.id });
      setRegistrations(s => new Set([...s, tournamentId]));
    }
  }

  async function handleDelete(id: string) {
    await supabase.from('tournaments').delete().eq('id', id);
    setTournaments(ts => ts.filter(t => t.id !== id));
  }

  const filtered = tournaments.filter(t => {
    const q = search.toLowerCase();
    const matchesSearch = !q || t.name.toLowerCase().includes(q) || t.city.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-gray-900 dark:text-white text-2xl font-bold">Tournaments</h1>
          <p className="text-gray-500 dark:text-stone-400 text-sm">Philippine archery competitions</p>
        </div>
        {canCreateTournaments && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 bg-orange-500 hover:bg-orange-400 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create
          </button>
        )}
      </div>

      <div className="flex gap-3 mb-6 flex-wrap">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search tournaments..."
          className="flex-1 min-w-48"
        />
        <div className="flex bg-gray-100 dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl overflow-hidden">
          {FILTER_OPTIONS.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setStatusFilter(value)}
              className={`px-3 py-2.5 text-sm font-medium transition-colors ${statusFilter === value ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex bg-gray-100 dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl overflow-hidden">
          <button onClick={() => setViewMode('list')} className={`px-3 py-2.5 transition-colors ${viewMode === 'list' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}><List className="w-4 h-4" /></button>
          <button onClick={() => setViewMode('map')} className={`px-3 py-2.5 transition-colors ${viewMode === 'map' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}><MapIcon className="w-4 h-4" /></button>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No tournaments found"
          description="Create the first archery tournament in the Philippines!"
        />
      ) : viewMode === 'map' ? (
        <MultiPinMap
          items={filtered.filter(t => t.latitude != null && t.longitude != null).map(t => ({ id: t.id, name: t.name, latitude: t.latitude!, longitude: t.longitude! }))}
          className="h-[60vh]"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map(t => (
            <TournamentCard
              key={t.id}
              tournament={t}
              isRegistered={registrations.has(t.id)}
              onRegister={handleRegister}
              onEdit={setEditing}
              onDelete={handleDelete}
              isOrganizer={t.organizer_id === profile?.id || isSystemAdmin}
            />
          ))}
        </div>
      )}

      {showCreate && (
        <TournamentFormModal
          onClose={() => setShowCreate(false)}
          onSaved={fetchData}
        />
      )}
      {editing && (
        <TournamentFormModal
          initial={editing}
          disciplines={editing.disciplines}
          categories={editing.categories}
          onClose={() => setEditing(null)}
          onSaved={fetchData}
        />
      )}
    </div>
  );
}
