import { useState, useEffect, useRef } from 'react';
import { MapPin, Globe, Instagram, CreditCard as Edit3, Check, X, Target, Users, UserCheck, Camera } from 'lucide-react';

import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { uploadAvatarImage } from '../lib/imageUpload';
import Avatar from '../components/ui/Avatar';
import BadgeIcon from '../components/ui/Badge';
import PostCard from '../components/feed/PostCard';
import type { Post, UserBadge, Profile, UserRole } from '../lib/database.types';
import type { SkillLevel, Discipline } from '../lib/database.types';

const SKILL_LEVELS: SkillLevel[] = ['beginner', 'intermediate', 'advanced', 'expert', 'master'];
const DISCIPLINES: Discipline[] = ['recurve', 'compound', 'barebow', 'traditional', 'crossbow', 'field', 'all'];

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

interface ProfilePageProps {
  onViewProfile: (userId: string) => void;
}

export default function ProfilePage({ onViewProfile }: ProfilePageProps) {
  const { profile, refreshProfile, isSystemAdmin } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [badges, setBadges] = useState<UserBadge[]>([]);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState<Partial<Profile>>({});
  const [activeTab, setActiveTab] = useState<'posts' | 'badges'>('posts');
  const [showFollowers, setShowFollowers] = useState(false);
  const [showFollowing, setShowFollowing] = useState(false);
  const [followersList, setFollowersList] = useState<Profile[]>([]);
  const [followingList, setFollowingList] = useState<Profile[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profile) return;
    setEditForm({
      full_name: profile.full_name,
      bio: profile.bio,
      location: profile.location,
      skill_level: profile.skill_level,
      discipline: profile.discipline,
      website: profile.website,
      instagram: profile.instagram,
      avatar_url: profile.avatar_url,
    });
    loadData();
  }, [profile]);

  async function loadData() {
    if (!profile) return;
    setLoading(true);
    const [postsRes, badgesRes, followersRes, followingRes] = await Promise.all([
      supabase.from('posts').select('*, author:profiles(*)').eq('author_id', profile.id).order('created_at', { ascending: false }),
      supabase.from('user_badges').select('*, badge:badges(*)').eq('user_id', profile.id),
      supabase.from('follows').select('id', { count: 'exact' }).eq('following_id', profile.id),
      supabase.from('follows').select('id', { count: 'exact' }).eq('follower_id', profile.id),
    ]);
    setPosts((postsRes.data as Post[]) || []);
    setBadges((badgesRes.data as UserBadge[]) || []);
    setFollowerCount(followersRes.count ?? 0);
    setFollowingCount(followingRes.count ?? 0);
    setLoading(false);
  }

  async function handleSave() {
    if (!profile) return;
    setSaving(true);
    await supabase.from('profiles').update({ ...editForm, updated_at: new Date().toISOString() }).eq('id', profile.id);
    await refreshProfile();
    setSaving(false);
    setEditing(false);
  }

  async function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setAvatarUploading(true);
    try {
      const url = await uploadAvatarImage(file, profile.id);
      setEditForm(f => ({ ...f, avatar_url: url }));
      await supabase.from('profiles').update({ avatar_url: url }).eq('id', profile.id);
      await refreshProfile();
    } catch (err) {
      console.error('Avatar upload failed', err);
    } finally {
      setAvatarUploading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  }

  async function openFollowers() {
    setListLoading(true);
    setShowFollowers(true);
    const { data } = await supabase
      .from('follows')
      .select('follower:profiles!follower_id(*)')
      .eq('following_id', profile!.id);
    setFollowersList((data?.map((r: { follower: Profile }) => r.follower).filter(Boolean)) || []);
    setListLoading(false);
  }

  async function openFollowing() {
    setListLoading(true);
    setShowFollowing(true);
    const { data } = await supabase
      .from('follows')
      .select('following:profiles!following_id(*)')
      .eq('follower_id', profile!.id);
    setFollowingList((data?.map((r: { following: Profile }) => r.following).filter(Boolean)) || []);
    setListLoading(false);
  }

  function handleProfileClick(uid: string) {
    setShowFollowers(false);
    setShowFollowing(false);
    onViewProfile(uid);
  }

  if (!profile) return null;

  const set = (k: string, v: string) => setEditForm(f => ({ ...f, [k]: v }));

  const inputClass = "w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-orange-500 transition-colors";
  const labelClass = "text-gray-500 dark:text-stone-400 text-xs block mb-1";

  return (
    <div className="max-w-2xl mx-auto">
      {/* Profile Card */}
      <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden mb-6">
        {/* Cover */}
        <div className="h-32 bg-gradient-to-br from-orange-100 dark:from-orange-900/40 to-gray-100 dark:to-stone-800 relative">
          <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 20% 80%, #f97316 0%, transparent 50%)' }} />
        </div>

        <div className="px-5 pb-5">
          <div className="flex items-end justify-between -mt-10 mb-4">
            <div className="relative">
              <Avatar
                src={editForm.avatar_url || profile.avatar_url}
                name={profile.full_name || profile.username}
                size="xl"
                className="ring-4 ring-white dark:ring-stone-900"
              />
              {editing && (
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarUploading}
                  className="absolute bottom-0 right-0 w-8 h-8 bg-orange-500 hover:bg-orange-400 text-white rounded-full flex items-center justify-center shadow-lg transition-colors disabled:opacity-60"
                >
                  {avatarUploading
                    ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <Camera className="w-4 h-4" />
                  }
                </button>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarFile}
              />
            </div>
            <button
              onClick={() => editing ? handleSave() : setEditing(true)}
              disabled={saving}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                editing
                  ? 'bg-orange-500 hover:bg-orange-400 text-white'
                  : 'bg-gray-100 dark:bg-stone-800 hover:bg-gray-200 dark:hover:bg-stone-700 text-gray-900 dark:text-white'
              }`}
            >
              {saving ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : editing ? (
                <><Check className="w-4 h-4" />Save</>
              ) : (
                <><Edit3 className="w-4 h-4" />Edit Profile</>
              )}
            </button>
          </div>

          {editing ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Full Name</label>
                  <input value={editForm.full_name || ''} onChange={e => set('full_name', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Location</label>
                  <input value={editForm.location || ''} onChange={e => set('location', e.target.value)} className={inputClass} />
                </div>
              </div>
              <div>
                <label className={labelClass}>Bio</label>
                <textarea value={editForm.bio || ''} onChange={e => set('bio', e.target.value)} rows={3}
                  className={`${inputClass} resize-none`} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Skill Level</label>
                  <select value={editForm.skill_level || 'beginner'} onChange={e => set('skill_level', e.target.value)} className={inputClass}>
                    {SKILL_LEVELS.map(s => <option key={s} value={s} className="capitalize">{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Discipline</label>
                  <select value={editForm.discipline || 'recurve'} onChange={e => set('discipline', e.target.value)} className={inputClass}>
                    {DISCIPLINES.map(d => <option key={d} value={d} className="capitalize">{d}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Website</label>
                  <input value={editForm.website || ''} onChange={e => set('website', e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Instagram</label>
                  <input value={editForm.instagram || ''} onChange={e => set('instagram', e.target.value)} className={inputClass} />
                </div>
              </div>
              <button onClick={() => setEditing(false)} className="flex items-center gap-1.5 text-gray-500 dark:text-stone-500 hover:text-gray-900 dark:hover:text-stone-300 text-sm transition-colors">
                <X className="w-4 h-4" />Cancel
              </button>
            </div>
          ) : (
            <>
              <div className="mb-3">
                <h1 className="text-gray-900 dark:text-white text-xl font-bold">{profile.full_name || profile.username}</h1>
                <div className="text-gray-500 dark:text-stone-400 text-sm">@{profile.username}</div>
              </div>
              {profile.bio && <p className="text-gray-700 dark:text-stone-300 text-sm leading-relaxed mb-3">{profile.bio}</p>}
              <div className="flex flex-wrap gap-3 mb-4">
                {profile.location && (
                  <span className="flex items-center gap-1 text-gray-500 dark:text-stone-500 text-sm">
                    <MapPin className="w-3.5 h-3.5" />{profile.location}
                  </span>
                )}
                {profile.website && (
                  <a href={profile.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-orange-500 dark:text-orange-400 hover:text-orange-600 dark:hover:text-orange-300 text-sm transition-colors">
                    <Globe className="w-3.5 h-3.5" />{profile.website.replace(/^https?:\/\//, '')}
                  </a>
                )}
                {profile.instagram && (
                  <a href={`https://instagram.com/${profile.instagram}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-orange-500 dark:text-orange-400 hover:text-orange-600 dark:hover:text-orange-300 text-sm transition-colors">
                    <Instagram className="w-3.5 h-3.5" />@{profile.instagram}
                  </a>
                )}
              </div>
              <div className="flex flex-wrap gap-2 mb-4">
                <span className="bg-orange-500/10 text-orange-600 dark:text-orange-400 text-xs px-3 py-1.5 rounded-xl font-medium capitalize flex items-center gap-1.5">
                  <Target className="w-3 h-3" />{profile.skill_level}
                </span>
                <span className="bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-300 text-xs px-3 py-1.5 rounded-xl capitalize">{profile.discipline}</span>
                <span className={`text-xs px-3 py-1.5 rounded-xl font-medium ${ROLE_COLORS[profile.user_role ?? 'member']}`}>
                  {ROLE_LABELS[profile.user_role ?? 'member']}
                </span>
              </div>
              <div className="flex gap-6 pt-3 border-t border-gray-100 dark:border-stone-800">
                <div className="text-center">
                  <div className="text-gray-900 dark:text-white font-bold text-lg">{posts.length}</div>
                  <div className="text-gray-500 dark:text-stone-500 text-xs">Posts</div>
                </div>
                <button onClick={openFollowers} className="text-center hover:opacity-80 transition-opacity">
                  <div className="text-gray-900 dark:text-white font-bold text-lg">{followerCount}</div>
                  <div className="text-gray-500 dark:text-stone-500 text-xs flex items-center gap-1"><Users className="w-3 h-3" />Followers</div>
                </button>
                <button onClick={openFollowing} className="text-center hover:opacity-80 transition-opacity">
                  <div className="text-gray-900 dark:text-white font-bold text-lg">{followingCount}</div>
                  <div className="text-gray-500 dark:text-stone-500 text-xs flex items-center gap-1"><UserCheck className="w-3 h-3" />Following</div>
                </button>
                <div className="text-center">
                  <div className="text-gray-900 dark:text-white font-bold text-lg">{badges.length}</div>
                  <div className="text-gray-500 dark:text-stone-500 text-xs">Badges</div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex bg-gray-100 dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl p-1 mb-4">
        {(['posts', 'badges'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all capitalize ${
              activeTab === tab ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'
            }`}>
            {tab}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
        </div>
      ) : activeTab === 'posts' ? (
        posts.length === 0 ? (
          <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-12 text-center">
            <Target className="w-10 h-10 text-gray-300 dark:text-stone-600 mx-auto mb-3" />
            <p className="text-gray-500 dark:text-stone-400">No posts yet. Share your first archery moment!</p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map(post => <PostCard key={post.id} post={post} onUpdate={loadData} onViewProfile={onViewProfile} />)}
          </div>
        )
      ) : (
        badges.length === 0 ? (
          <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-12 text-center">
            <div className="text-gray-500 dark:text-stone-400 mb-2">No badges yet</div>
            <div className="text-gray-400 dark:text-stone-500 text-sm">Start engaging with the community to earn badges!</div>
          </div>
        ) : (
          <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-6 grid grid-cols-3 sm:grid-cols-4 gap-4">
            {badges.map(ub => ub.badge && (
              <BadgeIcon key={ub.id} badge={ub.badge} size="lg" showLabel />
            ))}
          </div>
        )
      )}

      {/* Followers Modal */}
      {showFollowers && (
        <UserListModal
          title="Followers"
          users={followersList}
          loading={listLoading}
          onClose={() => setShowFollowers(false)}
          onViewProfile={handleProfileClick}
        />
      )}

      {/* Following Modal */}
      {showFollowing && (
        <UserListModal
          title="Following"
          users={followingList}
          loading={listLoading}
          onClose={() => setShowFollowing(false)}
          onViewProfile={handleProfileClick}
        />
      )}
    </div>
  );
}

interface UserListModalProps {
  title: string;
  users: Profile[];
  loading: boolean;
  onClose: () => void;
  onViewProfile: (userId: string) => void;
}

function UserListModal({ title, users, loading, onClose, onViewProfile }: UserListModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl w-full max-w-sm max-h-[70vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-stone-800">
          <h3 className="text-gray-900 dark:text-white font-semibold">{title}</h3>
          <button onClick={onClose} className="text-gray-500 dark:text-stone-500 hover:text-gray-900 dark:hover:text-white transition-colors text-sm">Close</button>
        </div>
        <div className="overflow-y-auto flex-1 p-2">
          {loading ? (
            <div className="flex justify-center py-8">
              <div className="w-6 h-6 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
            </div>
          ) : users.length === 0 ? (
            <p className="text-gray-500 dark:text-stone-500 text-sm text-center py-8">No users yet</p>
          ) : (
            users.map(u => (
              <button
                key={u.id}
                onClick={() => onViewProfile(u.id)}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-gray-50 dark:hover:bg-stone-800 transition-colors text-left"
              >
                <Avatar src={u.avatar_url} name={u.full_name || u.username} size="sm" />
                <div className="min-w-0">
                  <div className="text-gray-900 dark:text-white text-sm font-medium truncate">{u.full_name || u.username}</div>
                  <div className="text-gray-500 dark:text-stone-500 text-xs truncate">@{u.username}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
