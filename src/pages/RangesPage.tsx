import { useState, useEffect } from 'react';
import { MapPin, Phone, Globe, Plus, Sun, CreditCard as Edit3, ChevronDown, ChevronUp, List, Map, Package, Clock, Users, Trash2, ShoppingCart, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import FormModal from '../components/ui/FormModal';
import SearchInput from '../components/ui/SearchInput';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import VerifiedBadge from '../components/ui/VerifiedBadge';
import MapEmbed from '../components/ui/MapEmbed';
import MultiPinMap from '../components/ui/MultiPinMap';
import type { Range } from '../lib/database.types';

interface RangeFormData {
  name: string; description: string; address: string; city: string;
  state: string; country: string; latitude: string; longitude: string;
  phone: string; email: string; website: string; image_url: string;
  indoor: boolean; outdoor: boolean;
}

interface VenuePackage {
  id: string;
  venue_type: string;
  venue_id: string;
  name: string;
  description: string;
  price: number;
  duration_minutes: number | null;
  max_participants: number | null;
  is_available: boolean;
}

interface PackageFormData {
  name: string;
  description: string;
  price: string;
  duration_minutes: string;
  max_participants: string;
  is_available: boolean;
}

const EMPTY: RangeFormData = {
  name: '', description: '', address: '', city: '', state: '', country: 'PH',
  latitude: '', longitude: '', phone: '', email: '', website: '', image_url: '',
  indoor: false, outdoor: true,
};

const EMPTY_PACKAGE: PackageFormData = {
  name: '', description: '', price: '', duration_minutes: '', max_participants: '', is_available: true,
};

function RangeFormModal({ initial, onClose, onSaved }: { initial?: Range; onClose: () => void; onSaved: () => void }) {
  const { profile } = useAuth();
  const [form, setForm] = useState<RangeFormData>(
    initial
      ? { ...initial, latitude: initial.latitude?.toString() ?? '', longitude: initial.longitude?.toString() ?? '' }
      : EMPTY
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof RangeFormData, v: string | boolean) => setForm(f => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setLoading(true);
    setError('');
    const payload = {
      ...form,
      latitude: form.latitude ? Number(form.latitude) : null,
      longitude: form.longitude ? Number(form.longitude) : null,
    };
    const { error: err } = initial
      ? await supabase.from('ranges').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', initial.id)
      : await supabase.from('ranges').insert({ ...payload, created_by: profile.id });
    if (err) { setError(err.message); setLoading(false); return; }
    onSaved();
    onClose();
  }

  return (
    <FormModal
      title={initial ? 'Edit Range' : 'Add a Range'}
      subtitle={initial ? 'Update range details' : 'Help the community find archery ranges'}
      onClose={onClose}
      onSubmit={handleSubmit}
      loading={loading}
      error={error}
      submitLabel={initial ? 'Save Changes' : 'Add Range'}
    >
      {([
        { k: 'name', label: 'Range Name', required: true },
        { k: 'address', label: 'Address', required: true },
        { k: 'city', label: 'City', required: true },
        { k: 'state', label: 'Province / State' },
        { k: 'country', label: 'Country' },
        { k: 'phone', label: 'Phone' },
        { k: 'website', label: 'Website URL' },
        { k: 'image_url', label: 'Image URL' },
      ] as { k: keyof RangeFormData; label: string; required?: boolean }[]).map(({ k, label, required }) => (
        <div key={k}>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">{label}{required && <span className="text-orange-500 ml-1">*</span>}</label>
          <input type="text" value={form[k] as string} onChange={e => set(k, e.target.value)} required={required}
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
      <div className="flex gap-4">
        {(['indoor', 'outdoor'] as const).map(k => (
          <label key={k} className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form[k]} onChange={e => set(k, e.target.checked)} className="w-4 h-4 accent-orange-500" />
            <span className="text-stone-300 text-sm capitalize">{k}</span>
          </label>
        ))}
      </div>
    </FormModal>
  );
}

function PackageFormModal({ venueId, venueType, initial, onClose, onSaved }: {
  venueId: string; venueType: 'range' | 'club'; initial?: VenuePackage; onClose: () => void; onSaved: () => void;
}) {
  const [form, setForm] = useState<PackageFormData>(
    initial
      ? { ...initial, price: initial.price.toString(), duration_minutes: initial.duration_minutes?.toString() ?? '', max_participants: initial.max_participants?.toString() ?? '' }
      : EMPTY_PACKAGE
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof PackageFormData, v: string | boolean) => setForm(f => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name || !form.price) { setError('Name and price are required.'); return; }
    setLoading(true);
    setError('');
    const payload = {
      venue_type: venueType,
      venue_id: venueId,
      name: form.name,
      description: form.description,
      price: Number(form.price),
      duration_minutes: form.duration_minutes ? Number(form.duration_minutes) : null,
      max_participants: form.max_participants ? Number(form.max_participants) : null,
      is_available: form.is_available,
    };
    const { error: err } = initial
      ? await supabase.from('venue_packages').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', initial.id)
      : await supabase.from('venue_packages').insert(payload);
    if (err) { setError(err.message); setLoading(false); return; }
    onSaved();
    onClose();
  }

  return (
    <FormModal
      title={initial ? 'Edit Package' : 'Add Package'}
      subtitle={initial ? 'Update package details' : 'Create a package members can book'}
      onClose={onClose}
      onSubmit={handleSubmit}
      loading={loading}
      error={error}
      submitLabel={initial ? 'Save Changes' : 'Add Package'}
    >
      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Package Name <span className="text-orange-500">*</span></label>
        <input type="text" value={form.name} onChange={e => set('name', e.target.value)} required
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
      </div>
      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Description</label>
        <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2}
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors resize-none" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Price (PHP) <span className="text-orange-500">*</span></label>
          <input type="number" min="0" step="0.01" value={form.price} onChange={e => set('price', e.target.value)} required
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Duration (min)</label>
          <input type="number" min="0" value={form.duration_minutes} onChange={e => set('duration_minutes', e.target.value)} placeholder="e.g. 60"
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
        <div>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Max People</label>
          <input type="number" min="0" value={form.max_participants} onChange={e => set('max_participants', e.target.value)} placeholder="e.g. 4"
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
      </div>
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={form.is_available} onChange={e => set('is_available', e.target.checked)} className="w-4 h-4 accent-orange-500" />
        <span className="text-gray-700 dark:text-stone-300 text-sm">Available for booking</span>
      </label>
    </FormModal>
  );
}

function PackageCard({ pkg, canManage, vendorName, onEdit, onDelete }: {
  pkg: VenuePackage; canManage: boolean; vendorName: string;
  onEdit: (p: VenuePackage) => void; onDelete: (p: VenuePackage) => void;
}) {
  const { addItem, items } = useCart();
  const inCart = items.some(i => i.id === pkg.id);

  return (
    <div className="bg-white dark:bg-stone-800 border border-gray-200 dark:border-stone-700 rounded-xl p-3 flex flex-col gap-2 group hover:border-orange-300 dark:hover:border-orange-600 transition-colors">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h4 className="text-gray-900 dark:text-white text-sm font-semibold leading-tight">{pkg.name}</h4>
          {pkg.description && <p className="text-gray-500 dark:text-stone-400 text-xs mt-0.5 line-clamp-2">{pkg.description}</p>}
        </div>
        {canManage && (
          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
            <button onClick={() => onEdit(pkg)} className="text-orange-400 hover:text-orange-300 p-1 transition-colors"><Edit3 className="w-3.5 h-3.5" /></button>
            <button onClick={() => onDelete(pkg)} className="text-red-400 hover:text-red-300 p-1 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        {pkg.duration_minutes && (
          <span className="flex items-center gap-1 text-gray-500 dark:text-stone-400 text-xs">
            <Clock className="w-3 h-3" />{pkg.duration_minutes >= 60 ? `${pkg.duration_minutes / 60}h` : `${pkg.duration_minutes}min`}
          </span>
        )}
        {pkg.max_participants && (
          <span className="flex items-center gap-1 text-gray-500 dark:text-stone-400 text-xs">
            <Users className="w-3 h-3" />Up to {pkg.max_participants}
          </span>
        )}
      </div>
      <div className="flex items-center justify-between mt-auto">
        <span className="text-gray-900 dark:text-white font-bold">₱{pkg.price.toLocaleString()}</span>
        {!canManage && pkg.is_available && (
          <button
            onClick={() => addItem({ id: pkg.id, type: 'package', name: pkg.name, price: pkg.price, vendorName })}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              inCart
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-orange-500 hover:bg-orange-400 text-white'
            }`}
          >
            {inCart ? <><Check className="w-3 h-3" />Added</> : <><ShoppingCart className="w-3 h-3" />Book</>}
          </button>
        )}
        {!pkg.is_available && !canManage && (
          <span className="text-gray-400 dark:text-stone-500 text-xs">Unavailable</span>
        )}
      </div>
    </div>
  );
}

function RangePackages({ range, canManage }: { range: Range; canManage: boolean }) {
  const [packages, setPackages] = useState<VenuePackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<VenuePackage | null>(null);

  async function fetchPackages() {
    setLoading(true);
    const { data } = await supabase
      .from('venue_packages')
      .select('*')
      .eq('venue_type', 'range')
      .eq('venue_id', range.id)
      .order('created_at', { ascending: false });
    setPackages((data as VenuePackage[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { fetchPackages(); }, [range.id]);

  async function deletePackage(pkg: VenuePackage) {
    if (!confirm(`Remove package "${pkg.name}"?`)) return;
    await supabase.from('venue_packages').delete().eq('id', pkg.id);
    fetchPackages();
  }

  const visible = canManage ? packages : packages.filter(p => p.is_available);

  return (
    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-stone-800">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-gray-700 dark:text-stone-300 text-sm font-semibold flex items-center gap-1.5">
          <Package className="w-4 h-4" />Packages
          {visible.length > 0 && <span className="text-gray-400 dark:text-stone-500 font-normal">({visible.length})</span>}
        </h4>
        {canManage && (
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-1 text-orange-500 hover:text-orange-400 text-xs font-medium transition-colors">
            <Plus className="w-3.5 h-3.5" />Add Package
          </button>
        )}
      </div>
      {loading ? (
        <div className="flex justify-center py-3"><div className="w-5 h-5 border-2 border-stone-700 border-t-orange-500 rounded-full animate-spin" /></div>
      ) : visible.length === 0 ? (
        <p className="text-gray-400 dark:text-stone-500 text-xs text-center py-3">
          {canManage ? 'No packages yet. Add your first package.' : 'No packages available.'}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {visible.map(p => (
            <PackageCard key={p.id} pkg={p} canManage={canManage} vendorName={range.name} onEdit={setEditing} onDelete={deletePackage} />
          ))}
        </div>
      )}
      {showAdd && <PackageFormModal venueId={range.id} venueType="range" onClose={() => setShowAdd(false)} onSaved={fetchPackages} />}
      {editing && <PackageFormModal venueId={range.id} venueType="range" initial={editing} onClose={() => setEditing(null)} onSaved={fetchPackages} />}
    </div>
  );
}

function RangeCard({ range, canEdit, canManagePackages, onEdit }: { range: Range; canEdit: boolean; canManagePackages: boolean; onEdit: (r: Range) => void }) {
  const [showMap, setShowMap] = useState(false);
  const [showPackages, setShowPackages] = useState(false);
  const hasCoords = range.latitude != null && range.longitude != null;

  return (
    <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden hover:border-gray-300 dark:hover:border-stone-700 transition-colors group">
      <div className="relative h-40 bg-gray-100 dark:bg-stone-800 overflow-hidden">
        {range.image_url ? (
          <img src={range.image_url} alt={range.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="w-full h-full flex items-center justify-center"><MapPin className="w-12 h-12 text-gray-300 dark:text-stone-600" /></div>
        )}
        <div className="absolute top-3 right-3 flex gap-1.5">
          {range.indoor && <span className="bg-stone-950/80 backdrop-blur-sm text-orange-400 text-xs px-2 py-1 rounded-lg">Indoor</span>}
          {range.outdoor && <span className="bg-stone-950/80 backdrop-blur-sm text-green-400 text-xs px-2 py-1 rounded-lg flex items-center gap-1"><Sun className="w-3 h-3" />Outdoor</span>}
        </div>
        {canEdit && (
          <button onClick={() => onEdit(range)} className="absolute top-3 left-3 bg-stone-950/80 backdrop-blur-sm text-orange-400 p-1.5 rounded-lg hover:bg-stone-950 transition-colors opacity-0 group-hover:opacity-100">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between mb-1">
          <h3 className="text-gray-900 dark:text-white font-semibold text-base leading-tight">{range.name}</h3>
          {range.verified && <VerifiedBadge />}
        </div>
        <div className="flex items-center gap-1 text-gray-500 dark:text-stone-500 text-sm mb-3">
          <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="truncate">{range.city}{range.state ? `, ${range.state}` : ''}</span>
        </div>
        {range.description && <p className="text-gray-500 dark:text-stone-400 text-sm line-clamp-2 mb-3">{range.description}</p>}
        <div className="flex items-center gap-3 flex-wrap">
          {range.phone && (
            <a href={`tel:${range.phone}`} className="flex items-center gap-1 text-gray-500 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-colors">
              <Phone className="w-3.5 h-3.5" />{range.phone}
            </a>
          )}
          {range.website && (
            <a href={range.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-gray-500 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-colors">
              <Globe className="w-3.5 h-3.5" />Website
            </a>
          )}
          {hasCoords && (
            <button onClick={() => setShowMap(m => !m)} className="flex items-center gap-1 text-stone-500 hover:text-orange-400 text-xs transition-colors">
              <MapPin className="w-3.5 h-3.5" />Map
              {showMap ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
          <button onClick={() => setShowPackages(p => !p)} className="flex items-center gap-1 text-gray-500 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-colors ml-auto">
            <Package className="w-3.5 h-3.5" />Packages
            {showPackages ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>
        {showMap && range.latitude != null && range.longitude != null && (
          <div className="mt-3">
            <MapEmbed latitude={range.latitude} longitude={range.longitude} name={range.name} className="h-48" />
          </div>
        )}
        {showPackages && <RangePackages range={range} canManage={canManagePackages} />}
      </div>
    </div>
  );
}

export default function RangesPage() {
  const { profile, canManageRanges, isSystemAdmin } = useAuth();
  const [ranges, setRanges] = useState<Range[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'indoor' | 'outdoor'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Range | null>(null);

  async function fetchRanges() {
    setLoading(true);
    const { data } = await supabase.from('ranges').select('*').order('created_at', { ascending: false });
    setRanges((data as Range[]) || []);
    setLoading(false);
  }

  useEffect(() => { fetchRanges(); }, []);

  const filtered = ranges.filter(r => {
    const q = search.toLowerCase();
    const matchesSearch = !q || r.name.toLowerCase().includes(q) || r.city.toLowerCase().includes(q) || r.state.toLowerCase().includes(q);
    const matchesFilter = filter === 'all' || (filter === 'indoor' && r.indoor) || (filter === 'outdoor' && r.outdoor);
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-gray-900 dark:text-white text-2xl font-bold">Archery Ranges</h1>
          <p className="text-gray-500 dark:text-stone-400 text-sm">Find ranges and book lane packages</p>
        </div>
        {canManageRanges && (
          <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 bg-orange-500 hover:bg-orange-400 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors">
            <Plus className="w-4 h-4" />Add Range
          </button>
        )}
      </div>

      <div className="flex gap-3 mb-6 flex-wrap">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by name or location..." className="flex-1 min-w-48" />
        <div className="flex bg-gray-100 dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl overflow-hidden">
          {(['all', 'indoor', 'outdoor'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} className={`px-4 py-2.5 text-sm font-medium transition-colors capitalize ${filter === f ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}>
              {f}
            </button>
          ))}
        </div>
        <div className="flex bg-gray-100 dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl overflow-hidden">
          <button onClick={() => setViewMode('list')} className={`px-3 py-2.5 transition-colors ${viewMode === 'list' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}><List className="w-4 h-4" /></button>
          <button onClick={() => setViewMode('map')} className={`px-3 py-2.5 transition-colors ${viewMode === 'map' ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'}`}><Map className="w-4 h-4" /></button>
        </div>
      </div>

      {loading ? <LoadingSpinner /> : filtered.length === 0 ? (
        <EmptyState icon={MapPin} title="No ranges found" description="Try adjusting your search or be the first to add one!" />
      ) : viewMode === 'map' ? (
        <MultiPinMap
          items={filtered.filter(r => r.latitude != null && r.longitude != null).map(r => ({ id: r.id, name: r.name, latitude: r.latitude!, longitude: r.longitude! }))}
          className="h-[60vh]"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map(r => (
            <RangeCard
              key={r.id}
              range={r}
              canEdit={r.created_by === profile?.id || isSystemAdmin}
              canManagePackages={r.created_by === profile?.id || isSystemAdmin}
              onEdit={setEditing}
            />
          ))}
        </div>
      )}

      {canManageRanges && showCreate && <RangeFormModal onClose={() => setShowCreate(false)} onSaved={fetchRanges} />}
      {editing && <RangeFormModal initial={editing} onClose={() => setEditing(null)} onSaved={fetchRanges} />}
    </div>
  );
}
