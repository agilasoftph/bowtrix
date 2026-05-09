import { useState, useRef, useEffect } from 'react';
import { Heart, Flame, MessageCircle, Target, Award, ChevronDown, ChevronUp, MoreHorizontal, Trash2, HelpCircle, Crosshair, X, Users, Store } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../ui/Avatar';
import CommentSection from './CommentSection';
import { RichContent, type Mention } from '../ui/MentionInput';
import type { Post, PostType, ReactionType, VenueType } from '../../lib/database.types';
import { timeAgo } from '../../lib/utils';

const reactions: { type: ReactionType; icon: React.ElementType; label: string; color: string }[] = [
  { type: 'like', icon: Heart, label: 'Like', color: 'text-red-400' },
  { type: 'fire', icon: Flame, label: 'Fire', color: 'text-orange-400' },
  { type: 'bullseye', icon: Target, label: "Bull's-Eye", color: 'text-orange-400' },
  { type: 'clap', icon: Award, label: 'Clap', color: 'text-orange-400' },
];

const VENUE_ICON: Record<VenueType, React.ElementType> = {
  club: Users,
  range: Target,
  store: Store,
};

const VENUE_COLOR: Record<VenueType, string> = {
  club: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
  range: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  store: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
};

const postTypeStyles: Partial<Record<PostType, { label: string; icon: React.ElementType; bg: string; text: string }>> = {
  score: { label: 'Score', icon: Target, bg: 'bg-green-500/10', text: 'text-green-600 dark:text-green-400' },
  tip: { label: 'Tip', icon: Crosshair, bg: 'bg-orange-500/10', text: 'text-orange-600 dark:text-orange-400' },
  question: { label: 'Question', icon: HelpCircle, bg: 'bg-yellow-500/10', text: 'text-yellow-600 dark:text-yellow-400' },
  achievement: { label: 'Achievement', icon: Award, bg: 'bg-orange-500/10', text: 'text-orange-600 dark:text-orange-400' },
  event: { label: 'Event', icon: MessageCircle, bg: 'bg-orange-500/10', text: 'text-orange-600 dark:text-orange-400' },
};

interface PostCardProps {
  post: Post;
  onUpdate: () => void;
  onViewProfile?: (userId: string) => void;
}

export default function PostCard({ post, onUpdate, onViewProfile }: PostCardProps) {
  const { profile } = useAuth();
  const [showComments, setShowComments] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const [currentReaction, setCurrentReaction] = useState<ReactionType | null>(post.user_reaction ?? null);
  const [reactionCount, setReactionCount] = useState(post.reaction_count);
  const [commentCount, setCommentCount] = useState(post.comment_count);
  const [showMenu, setShowMenu] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionRef = useRef<HTMLDivElement>(null);
  const hideReactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const author = post.author;
  const typeStyle = postTypeStyles[post.post_type];
  const activeReaction = reactions.find(r => r.type === currentReaction);
  const ReactionIcon = activeReaction?.icon ?? Heart;

  useEffect(() => {
    if (!showReactions) return;
    function handleClickOutside(e: MouseEvent | TouchEvent) {
      if (reactionRef.current && !reactionRef.current.contains(e.target as Node)) {
        setShowReactions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [showReactions]);

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxSrc) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightboxSrc(null);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [lightboxSrc]);

  function showReactionPicker() {
    if (hideReactionTimer.current) {
      clearTimeout(hideReactionTimer.current);
      hideReactionTimer.current = null;
    }
    setShowReactions(true);
  }

  function scheduleHideReactionPicker() {
    hideReactionTimer.current = setTimeout(() => setShowReactions(false), 120);
  }

  async function handleReaction(type: ReactionType) {
    if (!profile) return;
    setShowReactions(false);

    if (currentReaction === type) {
      setCurrentReaction(null);
      setReactionCount(c => Math.max(0, c - 1));
      await supabase.from('reactions').delete().eq('post_id', post.id).eq('user_id', profile.id);
    } else if (currentReaction) {
      setCurrentReaction(type);
      await supabase.from('reactions').update({ reaction_type: type }).eq('post_id', post.id).eq('user_id', profile.id);
    } else {
      setCurrentReaction(type);
      setReactionCount(c => c + 1);
      await supabase.from('reactions').insert({ post_id: post.id, user_id: profile.id, reaction_type: type });
    }

    // Sync count with DB after write settles
    const { data } = await supabase
      .from('posts')
      .select('reaction_count')
      .eq('id', post.id)
      .maybeSingle();
    if (data) setReactionCount(data.reaction_count);
  }

  async function handleDelete() {
    if (!profile || profile.id !== post.author_id) return;
    await supabase.from('posts').delete().eq('id', post.id);
    onUpdate();
  }

  function handleTouchStart() {
    longPressTimer.current = setTimeout(() => setShowReactions(true), 450);
  }

  function handleTouchEnd() {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }

  function handleTap() {
    if (showReactions) return;
    handleReaction(currentReaction ?? 'like');
  }

  return (
    <>
      <article className="bg-white dark:bg-stone-900 rounded-2xl border border-gray-200 dark:border-stone-800 overflow-hidden hover:border-gray-300 dark:hover:border-stone-700 transition-colors">
        {/* Header */}
        <div className="p-4 flex items-start justify-between">
          <button
            className="flex items-center gap-3 text-left"
            onClick={() => onViewProfile && author?.id && onViewProfile(author.id)}
          >
            {/* Avatar: venue image when posted as venue, otherwise author avatar */}
            <div className="relative flex-shrink-0">
              <Avatar
                src={post.venue_id ? (post.venue_image_url ?? '') : (author?.avatar_url ?? '')}
                name={post.venue_id ? (post.venue_name ?? '') : (author?.full_name || author?.username || '?')}
              />
              {post.venue_id && (
                <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-white dark:bg-stone-900 rounded-full flex items-center justify-center ring-1 ring-white dark:ring-stone-900">
                  <Avatar src={author?.avatar_url ?? ''} name={author?.full_name || author?.username || '?'} size="xs" />
                </div>
              )}
            </div>
            <div>
              {post.venue_id ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className="text-gray-900 dark:text-white text-sm font-semibold">{post.venue_name}</span>
                    {post.venue_type && (() => {
                      const VIcon = VENUE_ICON[post.venue_type];
                      return (
                        <span className={`flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded-md font-medium ${VENUE_COLOR[post.venue_type]}`}>
                          <VIcon className="w-3 h-3" />
                          {post.venue_type}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-gray-500 dark:text-stone-500 text-xs">by {author?.full_name || author?.username}</span>
                    <span className="text-gray-300 dark:text-stone-700 text-xs">·</span>
                    <span className="text-gray-500 dark:text-stone-500 text-xs">{timeAgo(post.created_at)}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-gray-900 dark:text-white text-sm font-semibold">{author?.full_name || author?.username}</div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500 dark:text-stone-500 text-xs">@{author?.username}</span>
                    <span className="text-gray-300 dark:text-stone-700 text-xs">·</span>
                    <span className="text-gray-500 dark:text-stone-500 text-xs">{timeAgo(post.created_at)}</span>
                  </div>
                </>
              )}
            </div>
          </button>
          <div className="flex items-center gap-2">
            {typeStyle && (
              <span className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg font-medium ${typeStyle.bg} ${typeStyle.text}`}>
                <typeStyle.icon className="w-3 h-3" />
                {typeStyle.label}
              </span>
            )}
            {profile?.id === post.author_id && (
              <div className="relative">
                <button
                  onClick={() => setShowMenu(!showMenu)}
                  className="text-gray-400 dark:text-stone-600 hover:text-gray-700 dark:hover:text-stone-300 p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {showMenu && (
                  <div className="absolute right-0 top-full mt-1 bg-white dark:bg-stone-800 border border-gray-200 dark:border-stone-700 rounded-xl shadow-xl z-10 min-w-32">
                    <button
                      onClick={() => { handleDelete(); setShowMenu(false); }}
                      className="w-full flex items-center gap-2 px-3 py-2.5 text-red-500 dark:text-red-400 hover:bg-gray-50 dark:hover:bg-stone-700 text-sm rounded-xl transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete Post
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Score highlight */}
        {post.post_type === 'score' && post.score_value !== null && (
          <div className="mx-4 mb-3 bg-green-500/10 border border-green-500/20 rounded-xl p-3 flex items-center gap-3">
            <Target className="w-8 h-8 text-green-500 dark:text-green-400" />
            <div>
              <div className="text-green-600 dark:text-green-400 text-2xl font-bold">{post.score_value}</div>
              <div className="text-gray-500 dark:text-stone-400 text-xs">Points scored</div>
            </div>
          </div>
        )}

        {/* Content */}
        <div className="px-4 pb-3">
          <p className="text-gray-700 dark:text-stone-200 text-sm leading-relaxed whitespace-pre-wrap">
            <RichContent content={post.content} mentions={(post as Post & { mentions?: Mention[] }).mentions} />
          </p>
        </div>

        {/* Image */}
        {post.image_url && (
          <div className="mx-4 mb-3 rounded-xl overflow-hidden">
            <img
              src={post.image_url}
              alt=""
              className="w-full max-h-80 object-cover cursor-zoom-in hover:opacity-95 transition-opacity"
              onClick={() => setLightboxSrc(post.image_url!)}
            />
          </div>
        )}

        {/* Actions */}
        <div className="px-4 py-3 border-t border-gray-100 dark:border-stone-800 flex items-center gap-2">
          {/* Reaction button — uses a bridged hover zone to prevent gap-triggered close */}
          <div
            ref={reactionRef}
            className="relative"
            onMouseEnter={showReactionPicker}
            onMouseLeave={scheduleHideReactionPicker}
          >
            <button
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onTouchMove={handleTouchEnd}
              onClick={handleTap}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-all select-none ${
                currentReaction
                  ? `${activeReaction?.color} bg-gray-100 dark:bg-stone-800`
                  : 'text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-stone-800'
              }`}
            >
              <ReactionIcon className="w-4 h-4" />
              <span>{reactionCount}</span>
            </button>

            {showReactions && (
              <div
                className="absolute bottom-full left-0 pb-1"
                onMouseEnter={showReactionPicker}
                onMouseLeave={scheduleHideReactionPicker}
              >
                <div className="flex gap-1 bg-white dark:bg-stone-800 border border-gray-200 dark:border-stone-700 rounded-2xl p-2 shadow-xl">
                  {reactions.map(({ type, icon: Icon, label, color }) => (
                    <button
                      key={type}
                      onClick={() => handleReaction(type)}
                      title={label}
                      className={`p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-stone-700 active:scale-95 transition-all hover:scale-110 ${
                        currentReaction === type ? color : 'text-gray-400 dark:text-stone-400'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => setShowComments(!showComments)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-all ${
              showComments
                ? 'text-orange-500 dark:text-orange-400 bg-gray-100 dark:bg-stone-800'
                : 'text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-stone-800'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span>{commentCount}</span>
            {showComments ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {/* Comments */}
        {showComments && (
          <CommentSection
            postId={post.id}
            onCommentAdded={() => setCommentCount(c => c + 1)}
          />
        )}
      </article>

      {/* Lightbox */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm"
          onClick={() => setLightboxSrc(null)}
        >
          <button
            className="absolute top-4 right-4 text-white/70 hover:text-white p-2 rounded-full bg-black/40 hover:bg-black/60 transition-colors"
            onClick={() => setLightboxSrc(null)}
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxSrc}
            alt=""
            className="max-w-[92vw] max-h-[90vh] rounded-xl object-contain shadow-2xl"
            onClick={e => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
