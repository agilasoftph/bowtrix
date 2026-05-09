import { useState, useEffect } from 'react';
import { ArrowLeft, MapPin, Globe, Instagram, Target, Users, UserCheck, UserPlus, UserMinus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/ui/Avatar';
import BadgeIcon from '../components/ui/Badge';
import PostCard from '../components/feed/PostCard';
import type { Post, UserBadge, Profile, UserRole } from '../lib/database.types';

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

const ALL_ROLES: UserRole[] = ['member', 'store_owner', 'club_admin', 'range_owner', 'system_admin'];

interface UserProfilePageProps {
  userId: string;
  onBack: () => void;
  onViewProfile: (userId: string) => void;
}

export default function UserProfilePage({ userId, onBack, onViewProfile }: UserProfilePageProps) {
  const { profile: currentUser, isSystemAdmin, updateRole } = useAuth();
  const [roleChanging, setRoleChanging] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [badges, setBadges] = useState<UserBadge[]>([]);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'posts' | 'badges'>('posts');
  const [showFollowers, setShowFollowers] = useState(false);
  const [showFollowing, setShowFollowing] = useState(false);
  const [followersList, setFollowersList] = useState<Profile[]>([]);
  const [followingList, setFollowingList] = useState<Profile[]>([]);
  const [listLoading, setListLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, [userId]);

  async function loadData() {
    setLoading(true);
    const [profileRes, postsRes, badgesRes, followersRes, followingRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('posts').select('*, author:profiles(*)').eq('author_id', userId).order('created_at', { ascending: false }),
      supabase.from('user_badges').select('*, badge:badges(*)').eq('user_id', userId),
      supabase.from('follows').select('id', { count: 'exact' }).eq('following_id', userId),
      supabase.from('follows').select('id', { count: 'exact' }).eq('follower_id', userId),
    ]);
    setProfile(profileRes.data);
    setPosts((postsRes.data as Post[]) || []);
    setBadges((badgesRes.data as UserBadge[]) || []);
    setFollowerCount(followersRes.count ?? 0);
    setFollowingCount(followingRes.count ?? 0);

    if (currentUser) {
      const { data } = await supabase
        .from('follows')
        .select('id')
        .eq('follower_id', currentUser.id)
        .eq('following_id', userId)
        .maybeSingle();
      setIsFollowing(!!data);
    }
    setLoading(false);
  }

  async function toggleFollow() {
    if (!currentUser) return;
    setFollowLoading(true);
    if (isFollowing) {
      await supabase.from('follows').delete().eq('follower_id', currentUser.id).eq('following_id', userId);
      setIsFollowing(false);
      setFollowerCount(c => c - 1);
    } else {
      await supabase.from('follows').insert({ follower_id: currentUser.id, following_id: userId });
      setIsFollowing(true);
      setFollowerCount(c => c + 1);
    }
    setFollowLoading(false);
  }

  async function openFollowers() {
    setListLoading(true);
    setShowFollowers(true);
    const { data } = await supabase
      .from('follows')
      .select('follower:profiles!follower_id(*)')
      .eq('following_id', userId);
    setFollowersList((data?.map((r: { follower: Profile }) => r.follower).filter(Boolean)) || []);
    setListLoading(false);
  }

  async function openFollowing() {
    setListLoading(true);
    setShowFollowing(true);
    const { data } = await supabase
      .from('follows')
      .select('following:profiles!following_id(*)')
      .eq('follower_id', userId);
    setFollowingList((data?.map((r: { following: Profile }) => r.following).filter(Boolean)) || []);
    setListLoading(false);
  }

  function handleProfileClick(uid: string) {
    setShowFollowers(false);
    setShowFollowing(false);
    if (uid === currentUser?.id) {
      onBack();
    } else {
      onViewProfile(uid);
    }
  }

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto flex justify-center py-16">
        <div className="w-8 h-8 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-2xl mx-auto text-center py-16">
        <p className="text-gray-500 dark:text-stone-400">User not found.</p>
        <button onClick={onBack} className="mt-4 text-orange-500 dark:text-orange-400 hover:text-orange-600 dark:hover:text-orange-300 text-sm">Go back</button>
      </div>
    );
  }

  const isOwnProfile = currentUser?.id === userId;

  return (
    <div className="max-w-2xl mx-auto">
      <button onClick={onBack} className="flex items-center gap-2 text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white text-sm mb-4 transition-colors">
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      {/* Profile Card */}
      <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden mb-6">
        <div className="h-32 bg-gradient-to-br from-orange-100 dark:from-orange-900/40 to-gray-100 dark:to-stone-800 relative">
          <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 20% 80%, #f97316 0%, transparent 50%)' }} />
        </div>

        <div className="px-5 pb-5">
          <div className="flex items-end justify-between -mt-10 mb-4">
            <Avatar src={profile.avatar_url} name={profile.full_name || profile.username} size="xl" className="ring-4 ring-white dark:ring-stone-900" />
            {!isOwnProfile && (
              <button
                onClick={toggleFollow}
                disabled={followLoading}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                  isFollowing
                    ? 'bg-gray-100 dark:bg-stone-800 hover:bg-red-50 dark:hover:bg-red-900/40 text-gray-700 dark:text-stone-300 hover:text-red-600 dark:hover:text-red-400'
                    : 'bg-orange-500 hover:bg-orange-400 text-white'
                }`}
              >
                {followLoading ? (
                  <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                ) : isFollowing ? (
                  <><UserMinus className="w-4 h-4" />Unfollow</>
                ) : (
                  <><UserPlus className="w-4 h-4" />Follow</>
                )}
              </button>
            )}
          </div>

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
          {isSystemAdmin && (
            <div className="flex items-center gap-2 mb-4">
              <label className="text-gray-500 dark:text-stone-400 text-xs font-medium">Change Role:</label>
              <select
                value={profile.user_role ?? 'member'}
                disabled={roleChanging}
                onChange={async e => {
                  setRoleChanging(true);
                  const { error } = await updateRole(userId, e.target.value as UserRole);
                  if (!error) setProfile(p => p ? { ...p, user_role: e.target.value as UserRole } : p);
                  setRoleChanging(false);
                }}
                className="bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-orange-500 transition-colors"
              >
                {ALL_ROLES.map(r => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
              {roleChanging && <div className="w-3.5 h-3.5 border-2 border-gray-300 dark:border-stone-600 border-t-orange-500 rounded-full animate-spin" />}
            </div>
          )}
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

      {activeTab === 'posts' ? (
        posts.length === 0 ? (
          <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-12 text-center">
            <Target className="w-10 h-10 text-gray-300 dark:text-stone-600 mx-auto mb-3" />
            <p className="text-gray-500 dark:text-stone-400">No posts yet.</p>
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
          </div>
        ) : (
          <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-6 grid grid-cols-3 sm:grid-cols-4 gap-4">
            {badges.map(ub => ub.badge && <BadgeIcon key={ub.id} badge={ub.badge} size="lg" showLabel />)}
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
