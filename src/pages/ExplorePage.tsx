import { useState, useEffect } from 'react';
import { UserPlus, UserMinus, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/ui/Avatar';
import SearchInput from '../components/ui/SearchInput';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EmptyState from '../components/ui/EmptyState';
import type { Profile, SkillLevel } from '../lib/database.types';

const SKILL_COLORS: Record<SkillLevel, string> = {
  beginner: 'text-green-600 dark:text-green-400 bg-green-500/10',
  intermediate: 'text-orange-600 dark:text-orange-400 bg-orange-500/10',
  advanced: 'text-orange-600 dark:text-orange-400 bg-orange-500/10',
  expert: 'text-orange-600 dark:text-orange-400 bg-orange-500/10',
  master: 'text-red-600 dark:text-red-400 bg-red-500/10',
};

interface ExplorePageProps {
  onViewProfile?: (userId: string) => void;
}

export default function ExplorePage({ onViewProfile }: ExplorePageProps) {
  const { profile } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [follows, setFollows] = useState<Set<string>>(new Set());

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data } = await supabase.from('profiles').select('*').neq('id', profile?.id ?? '').order('created_at', { ascending: false }).limit(100);
      setUsers((data as Profile[]) || []);
      if (profile) {
        const { data: followData } = await supabase.from('follows').select('following_id').eq('follower_id', profile.id);
        setFollows(new Set(followData?.map(f => f.following_id) ?? []));
      }
      setLoading(false);
    }
    load();
  }, [profile]);

  async function toggleFollow(userId: string) {
    if (!profile) return;
    if (follows.has(userId)) {
      await supabase.from('follows').delete().eq('follower_id', profile.id).eq('following_id', userId);
      setFollows(s => { const n = new Set(s); n.delete(userId); return n; });
    } else {
      await supabase.from('follows').insert({ follower_id: profile.id, following_id: userId });
      setFollows(s => new Set([...s, userId]));
    }
  }

  const filtered = users.filter(u => {
    const q = search.toLowerCase();
    return !q || u.username.toLowerCase().includes(q) || (u.full_name || '').toLowerCase().includes(q) || u.location.toLowerCase().includes(q);
  });

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-gray-900 dark:text-white text-2xl font-bold">Explore Archers</h1>
        <p className="text-gray-500 dark:text-stone-400 text-sm">Discover and connect with archers worldwide</p>
      </div>

      <SearchInput value={search} onChange={setSearch} placeholder="Search by username, name, or location..." className="mb-6" />

      {loading ? <LoadingSpinner /> : filtered.length === 0 ? (
        <EmptyState icon={Search} title="No archers found" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(user => {
            const isFollowing = follows.has(user.id);
            const skillClass = SKILL_COLORS[user.skill_level as SkillLevel] ?? 'text-gray-500 dark:text-stone-400 bg-gray-100 dark:bg-stone-800';
            return (
              <div key={user.id} className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-4 hover:border-gray-300 dark:hover:border-stone-700 transition-colors">
                <button
                  className="flex items-start gap-3 mb-3 w-full text-left"
                  onClick={() => onViewProfile?.(user.id)}
                >
                  <Avatar src={user.avatar_url} name={user.full_name || user.username} size="lg" />
                  <div className="flex-1 min-w-0">
                    <div className="text-gray-900 dark:text-white font-semibold text-sm truncate">{user.full_name || user.username}</div>
                    <div className="text-gray-500 dark:text-stone-500 text-xs">@{user.username}</div>
                    {user.location && (
                      <div className="text-gray-500 dark:text-stone-500 text-xs mt-0.5 truncate">{user.location}</div>
                    )}
                  </div>
                </button>
                {user.bio && <p className="text-gray-500 dark:text-stone-400 text-xs line-clamp-2 mb-3">{user.bio}</p>}
                <div className="flex items-center justify-between">
                  <div className="flex gap-1.5">
                    <span className={`text-xs px-2 py-1 rounded-lg font-medium capitalize ${skillClass}`}>{user.skill_level}</span>
                    <span className="text-xs px-2 py-1 rounded-lg bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-400 capitalize">{user.discipline}</span>
                  </div>
                  <button
                    onClick={() => toggleFollow(user.id)}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                      isFollowing
                        ? 'bg-orange-500/20 text-orange-600 dark:text-orange-400 hover:bg-red-500/20 hover:text-red-500 dark:hover:text-red-400'
                        : 'bg-gray-100 dark:bg-stone-800 text-gray-700 dark:text-stone-300 hover:bg-orange-500/20 hover:text-orange-600 dark:hover:text-orange-400'
                    }`}
                  >
                    {isFollowing ? <><UserMinus className="w-3.5 h-3.5" />Unfollow</> : <><UserPlus className="w-3.5 h-3.5" />Follow</>}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
