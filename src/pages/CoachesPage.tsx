import { useState, useEffect } from 'react';
import { GraduationCap, MapPin, DollarSign, Monitor, Users, Plus, Award, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/ui/Avatar';
import VerifiedBadge from '../components/ui/VerifiedBadge';
import FormModal from '../components/ui/FormModal';
import SearchInput from '../components/ui/SearchInput';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import TagInput from '../components/ui/TagInput';
import type { Coach } from '../lib/database.types';

function RegisterCoachModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { profile } = useAuth();
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [bio, setBio] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [hourlyRate, setHourlyRate] = useState('');
  const [availableOnline, setAvailableOnline] = useState(true);
  const [availableInPerson, setAvailableInPerson] = useState(true);
  const [certs, setCerts] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setLoading(true);
    const { error: err } = await supabase.from('coaches').insert({
      user_id: profile.id,
      bio,
      city,
      state,
      country: 'PH',
      experience_years: experienceYears ? Number(experienceYears) : 0,
      hourly_rate: hourlyRate ? Number(hourlyRate) : null,
      available_online: availableOnline,
      available_in_person: availableInPerson,
      certifications: certs,
    });
    if (err) { setError(err.message); setLoading(false); return; }
    onCreated();
    onClose();
  }

  return (
    <FormModal
      title="Register as a Coach"
      subtitle="Share your expertise with the community"
      onClose={onClose}
      onSubmit={handleSubmit}
      loading={loading}
      error={error}
      submitLabel="Register"
    >
      <div>
        <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">Bio</label>
        <textarea value={bio} onChange={e => setBio(e.target.value)} rows={3} placeholder="Describe your coaching style and experience..."
          className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors resize-none placeholder:text-gray-400 dark:placeholder:text-stone-500" />
      </div>
      {[
        { label: 'City', value: city, onChange: setCity },
        { label: 'Province / State', value: state, onChange: setState },
        { label: 'Years of Experience', value: experienceYears, onChange: setExperienceYears },
        { label: 'Hourly Rate (PHP, optional)', value: hourlyRate, onChange: setHourlyRate },
      ].map(({ label, value, onChange }) => (
        <div key={label}>
          <label className="text-gray-700 dark:text-stone-300 text-sm font-medium block mb-1.5">{label}</label>
          <input type="text" value={value} onChange={e => onChange(e.target.value)}
            className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors" />
        </div>
      ))}
      <TagInput tags={certs} onChange={setCerts} label="Certifications" placeholder="e.g. PSA Level 2, World Archery Coach" />
      <div className="flex gap-6">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={availableOnline} onChange={e => setAvailableOnline(e.target.checked)} className="w-4 h-4 accent-orange-500" />
          <span className="text-gray-700 dark:text-stone-300 text-sm">Available Online</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={availableInPerson} onChange={e => setAvailableInPerson(e.target.checked)} className="w-4 h-4 accent-orange-500" />
          <span className="text-gray-700 dark:text-stone-300 text-sm">In-Person</span>
        </label>
      </div>
    </FormModal>
  );
}

export default function CoachesPage() {
  const { profile, isSystemAdmin } = useAuth();
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [isCoach, setIsCoach] = useState(false);

  async function fetchCoaches() {
    setLoading(true);
    const { data } = await supabase.from('coaches').select('*, profile:profiles(*)').order('created_at', { ascending: false });
    setCoaches((data as Coach[]) || []);
    if (profile) {
      const { data: myCoach } = await supabase.from('coaches').select('id').eq('user_id', profile.id).maybeSingle();
      setIsCoach(!!myCoach);
    }
    setLoading(false);
  }

  async function deleteCoach(coachId: string) {
    await supabase.from('coaches').delete().eq('id', coachId);
    setCoaches(cs => cs.filter(c => c.id !== coachId));
  }

  useEffect(() => { fetchCoaches(); }, [profile]);

  const filtered = coaches.filter(c => {
    const q = search.toLowerCase();
    return !q || c.profile?.full_name?.toLowerCase().includes(q) || c.city.toLowerCase().includes(q) || c.certifications.some(cert => cert.toLowerCase().includes(q));
  });

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-gray-900 dark:text-white text-2xl font-bold">Archery Coaches</h1>
          <p className="text-gray-500 dark:text-stone-400 text-sm">Find certified coaches to elevate your game</p>
        </div>
        {!isCoach && (
          <button onClick={() => setShowModal(true)} className="flex items-center gap-2 bg-orange-500 hover:bg-orange-400 text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors">
            <Plus className="w-4 h-4" />
            Register as Coach
          </button>
        )}
      </div>

      <SearchInput value={search} onChange={setSearch} placeholder="Search coaches by name, city, or certification..." className="mb-6" />

      {loading ? <LoadingSpinner /> : filtered.length === 0 ? (
        <EmptyState icon={GraduationCap} title="No coaches found" description="Be the first to register as an archery coach!" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map(coach => (
            <div key={coach.id} className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-5 hover:border-gray-300 dark:hover:border-stone-700 transition-colors">
              <div className="flex items-start gap-4">
                <Avatar src={coach.profile?.avatar_url} name={coach.profile?.full_name || coach.profile?.username || '?'} size="lg" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-gray-900 dark:text-white font-semibold">{coach.profile?.full_name || coach.profile?.username}</span>
                    {coach.verified && <VerifiedBadge />}
                  </div>
                  <div className="flex items-center gap-1 text-gray-500 dark:text-stone-500 text-xs mb-2">
                    <MapPin className="w-3 h-3" />
                    <span>{coach.city}{coach.state ? `, ${coach.state}` : ''}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {coach.available_online && (
                      <span className="flex items-center gap-1 bg-orange-500/10 text-orange-400 text-xs px-2 py-1 rounded-lg">
                        <Monitor className="w-3 h-3" />Online
                      </span>
                    )}
                    {coach.available_in_person && (
                      <span className="flex items-center gap-1 bg-green-500/10 text-green-400 text-xs px-2 py-1 rounded-lg">
                        <Users className="w-3 h-3" />In-Person
                      </span>
                    )}
                    {coach.hourly_rate && (
                      <span className="flex items-center gap-1 bg-orange-500/10 text-orange-400 text-xs px-2 py-1 rounded-lg">
                        <DollarSign className="w-3 h-3" />${coach.hourly_rate}/hr
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {coach.bio && <p className="text-gray-500 dark:text-stone-400 text-sm line-clamp-3 mb-3 mt-2">{coach.bio}</p>}
              {coach.certifications.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {coach.certifications.map(cert => (
                    <span key={cert} className="flex items-center gap-1 bg-gray-100 dark:bg-stone-800 text-gray-700 dark:text-stone-300 text-xs px-2.5 py-1.5 rounded-lg">
                      <Award className="w-3 h-3 text-orange-500" />
                      {cert}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-4 pt-3 border-t border-gray-100 dark:border-stone-800 flex items-center justify-between">
                <span className="text-gray-500 dark:text-stone-500 text-xs">{coach.experience_years} yr{coach.experience_years !== 1 ? 's' : ''} experience</span>
                <div className="flex items-center gap-2">
                  <button className="bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 text-xs px-3 py-1.5 rounded-lg font-medium transition-colors">
                    Contact
                  </button>
                  {isSystemAdmin && (
                    <button onClick={() => deleteCoach(coach.id)} className="p-1.5 text-gray-400 dark:text-stone-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && <RegisterCoachModal onClose={() => setShowModal(false)} onCreated={fetchCoaches} />}
    </div>
  );
}
