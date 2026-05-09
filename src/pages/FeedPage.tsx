import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import CreatePost from '../components/feed/CreatePost';
import PostCard from '../components/feed/PostCard';
import type { Post } from '../lib/database.types';

interface FeedPageProps {
  onViewProfile?: (userId: string) => void;
}

export default function FeedPage({ onViewProfile }: FeedPageProps) {
  const { profile } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPosts = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    const { data } = await supabase
      .from('posts')
      .select('*, author:profiles(*)')
      .order('created_at', { ascending: false })
      .limit(50);

    if (data) {
      const postIds = data.map(p => p.id);
      const { data: reactions } = await supabase
        .from('reactions')
        .select('post_id, reaction_type')
        .in('post_id', postIds)
        .eq('user_id', profile.id);

      const reactionMap = new Map(reactions?.map(r => [r.post_id, r.reaction_type]) ?? []);
      setPosts(data.map(p => ({ ...p, user_reaction: reactionMap.get(p.id) ?? null })) as Post[]);
    }
    setLoading(false);
  }, [profile]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="mb-6">
        <h1 className="text-gray-900 dark:text-white text-2xl font-bold">Home Feed</h1>
        <p className="text-gray-500 dark:text-stone-400 text-sm">See what the archery community is sharing</p>
      </div>
      <CreatePost onCreated={fetchPosts} />
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-gray-200 dark:border-stone-800 p-12 text-center">
          <div className="text-4xl mb-3">🏹</div>
          <p className="text-gray-700 dark:text-stone-300 font-medium">No posts yet</p>
          <p className="text-gray-500 dark:text-stone-500 text-sm mt-1">Be the first to share something with the community!</p>
        </div>
      ) : (
        posts.map(post => (
          <PostCard key={post.id} post={post} onUpdate={fetchPosts} onViewProfile={onViewProfile} />
        ))
      )}
    </div>
  );
}
