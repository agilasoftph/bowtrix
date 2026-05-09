import { useState, useEffect, useRef } from 'react';
import { Send, CornerDownRight, Heart, Flame, Target, Award } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../ui/Avatar';
import MentionInput, { RichContent, type Mention } from '../ui/MentionInput';
import type { Comment, ReactionType } from '../../lib/database.types';
import { timeAgo } from '../../lib/utils';

interface CommentSectionProps {
  postId: string;
  onCommentAdded: () => void;
}

interface CommentWithReplies extends Comment {
  replies: Comment[];
}

const REACTIONS: { type: ReactionType; icon: React.ElementType; color: string; label: string }[] = [
  { type: 'like', icon: Heart, color: 'text-red-400', label: 'Like' },
  { type: 'fire', icon: Flame, color: 'text-orange-400', label: 'Fire' },
  { type: 'bullseye', icon: Target, color: 'text-orange-400', label: "Bull's-Eye" },
  { type: 'clap', icon: Award, color: 'text-orange-400', label: 'Clap' },
];

function ReactionButton({
  comment,
  onReacted,
}: {
  comment: Comment;
  onReacted: (id: string, type: ReactionType | null, delta: number) => void;
}) {
  const { profile } = useAuth();
  const [showPicker, setShowPicker] = useState(false);
  const [current, setCurrent] = useState<ReactionType | null>(comment.user_reaction ?? null);
  const [count, setCount] = useState(comment.reaction_count ?? 0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const active = REACTIONS.find(r => r.type === current);
  const ActiveIcon = active?.icon ?? Heart;

  function showPick() {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    setShowPicker(true);
  }
  function hidePick() {
    hideTimer.current = setTimeout(() => setShowPicker(false), 120);
  }

  async function handleReact(type: ReactionType) {
    if (!profile) return;
    setShowPicker(false);
    if (current === type) {
      setCurrent(null);
      setCount(c => Math.max(0, c - 1));
      onReacted(comment.id, null, -1);
      await supabase.from('comment_reactions').delete().eq('comment_id', comment.id).eq('user_id', profile.id);
      const { data } = await supabase.from('comments').select('reaction_count').eq('id', comment.id).maybeSingle();
      if (data) setCount(data.reaction_count);
    } else if (current) {
      setCurrent(type);
      onReacted(comment.id, type, 0);
      await supabase.from('comment_reactions').update({ reaction_type: type }).eq('comment_id', comment.id).eq('user_id', profile.id);
    } else {
      setCurrent(type);
      setCount(c => c + 1);
      onReacted(comment.id, type, 1);
      await supabase.from('comment_reactions').insert({ comment_id: comment.id, user_id: profile.id, reaction_type: type });
      const { data } = await supabase.from('comments').select('reaction_count').eq('id', comment.id).maybeSingle();
      if (data) setCount(data.reaction_count);
    }
  }

  function handleTap() {
    if (showPicker) return;
    handleReact(current ?? 'like');
  }

  return (
    <div className="relative" onMouseEnter={showPick} onMouseLeave={hidePick}>
      <button
        type="button"
        onClick={handleTap}
        className={`flex items-center gap-1 text-xs rounded-lg px-1.5 py-0.5 transition-all select-none ${
          current
            ? `${active?.color} bg-gray-100 dark:bg-stone-700`
            : 'text-gray-400 dark:text-stone-500 hover:text-gray-700 dark:hover:text-stone-300 hover:bg-gray-100 dark:hover:bg-stone-700'
        }`}
      >
        <ActiveIcon className="w-3.5 h-3.5" />
        {count > 0 && <span>{count}</span>}
      </button>

      {showPicker && (
        <div
          className="absolute bottom-full left-0 pb-1 z-50"
          onMouseEnter={showPick}
          onMouseLeave={hidePick}
        >
          <div className="flex gap-1 bg-white dark:bg-stone-800 border border-gray-200 dark:border-stone-700 rounded-xl p-1.5 shadow-xl">
            {REACTIONS.map(({ type, icon: Icon, color, label }) => (
              <button
                key={type}
                type="button"
                onClick={() => handleReact(type)}
                title={label}
                className={`p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-stone-700 active:scale-95 transition-all hover:scale-110 ${
                  current === type ? color : 'text-gray-400 dark:text-stone-400'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function CommentSection({ postId, onCommentAdded }: CommentSectionProps) {
  const { profile } = useAuth();
  const [comments, setComments] = useState<CommentWithReplies[]>([]);
  const [input, setInput] = useState('');
  const [inputMentions, setInputMentions] = useState<Mention[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [replyTo, setReplyTo] = useState<{ id: string; username: string } | null>(null);

  useEffect(() => {
    fetchComments();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  async function fetchComments() {
    setFetching(true);
    const { data: rawComments } = await supabase
      .from('comments')
      .select('*, author:profiles(*)')
      .eq('post_id', postId)
      .order('created_at', { ascending: true });

    const all = (rawComments as Comment[]) || [];

    let userReactions: Record<string, ReactionType> = {};
    if (profile && all.length > 0) {
      const ids = all.map(c => c.id);
      const { data: rxns } = await supabase
        .from('comment_reactions')
        .select('comment_id, reaction_type')
        .eq('user_id', profile.id)
        .in('comment_id', ids);
      for (const r of (rxns || [])) {
        userReactions[r.comment_id] = r.reaction_type as ReactionType;
      }
    }

    const allWithReactions = all.map(c => ({ ...c, user_reaction: userReactions[c.id] ?? null }));

    const roots: CommentWithReplies[] = [];
    const replyMap: Record<string, Comment[]> = {};
    for (const c of allWithReactions) {
      if (c.parent_id) {
        if (!replyMap[c.parent_id]) replyMap[c.parent_id] = [];
        replyMap[c.parent_id].push(c);
      } else {
        roots.push({ ...c, replies: [] });
      }
    }
    for (const r of roots) r.replies = replyMap[r.id] || [];

    setComments(roots);
    setFetching(false);
  }

  function handleReacted(commentId: string, type: ReactionType | null, delta: number) {
    setComments(prev => prev.map(c => {
      if (c.id === commentId) {
        return { ...c, user_reaction: type, reaction_count: Math.max(0, c.reaction_count + delta) };
      }
      return {
        ...c,
        replies: c.replies.map(r =>
          r.id === commentId
            ? { ...r, user_reaction: type, reaction_count: Math.max(0, r.reaction_count + delta) }
            : r
        ),
      };
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || !profile) return;
    setLoading(true);
    await supabase.from('comments').insert({
      post_id: postId,
      author_id: profile.id,
      content: input.trim(),
      parent_id: replyTo?.id ?? null,
      mentions: inputMentions,
    });
    setInput('');
    setInputMentions([]);
    setReplyTo(null);
    setLoading(false);
    onCommentAdded();
    fetchComments();
  }

  function CommentBubble({ comment, isReply = false }: { comment: Comment; isReply?: boolean }) {
    return (
      <div className={`flex gap-2.5 ${isReply ? 'ml-9' : ''}`}>
        <Avatar src={comment.author?.avatar_url} name={comment.author?.full_name || comment.author?.username || '?'} size="sm" />
        <div className="flex-1 min-w-0">
          <div className="bg-gray-50 dark:bg-stone-800 rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-gray-900 dark:text-white text-xs font-semibold">{comment.author?.full_name || comment.author?.username}</span>
              <span className="text-gray-400 dark:text-stone-600 text-xs">{timeAgo(comment.created_at)}</span>
            </div>
            <p className="text-gray-700 dark:text-stone-300 text-sm leading-relaxed">
              <RichContent content={comment.content} mentions={comment.mentions as Mention[] | undefined} />
            </p>
          </div>
          <div className="flex items-center gap-2 mt-1 ml-1">
            <ReactionButton comment={comment} onReacted={handleReacted} />
            {!isReply && (
              <button
                type="button"
                onClick={() => setReplyTo(
                  replyTo?.id === comment.id
                    ? null
                    : { id: comment.id, username: comment.author?.username || '' }
                )}
                className="flex items-center gap-1 text-gray-400 dark:text-stone-500 hover:text-orange-500 dark:hover:text-orange-400 text-xs transition-colors"
              >
                <CornerDownRight className="w-3 h-3" />
                {replyTo?.id === comment.id ? 'Cancel reply' : 'Reply'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="border-t border-gray-100 dark:border-stone-800 p-4 space-y-4">
      {fetching ? (
        <div className="flex justify-center py-4">
          <div className="w-5 h-5 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
        </div>
      ) : comments.length === 0 ? (
        <p className="text-gray-400 dark:text-stone-500 text-sm text-center py-2">No comments yet. Be the first!</p>
      ) : (
        <div className="space-y-3">
          {comments.map(comment => (
            <div key={comment.id} className="space-y-2">
              <CommentBubble comment={comment} />
              {comment.replies.map(reply => (
                <CommentBubble key={reply.id} comment={reply} isReply />
              ))}
              {replyTo?.id === comment.id && (
                <form onSubmit={handleSubmit} className="ml-9 flex gap-2 items-center">
                  <Avatar src={profile?.avatar_url} name={profile?.full_name || profile?.username || '?'} size="sm" />
                  <div className="flex-1 flex items-center gap-2 bg-gray-50 dark:bg-stone-800 rounded-xl px-3 py-2 border border-orange-200 dark:border-orange-500/30">
                    <MentionInput
                      value={input}
                      onChange={(val, m) => { setInput(val); setInputMentions(m); }}
                      placeholder={`Reply to @${replyTo.username}...`}
                      multiline={false}
                      className="flex-1 min-w-0"
                    />
                    <button
                      type="submit"
                      disabled={!input.trim() || loading}
                      className="text-orange-500 hover:text-orange-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex-shrink-0"
                    >
                      {loading ? (
                        <div className="w-4 h-4 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      {profile && !replyTo && (
        <form onSubmit={handleSubmit} className="flex gap-2.5 items-center">
          <Avatar src={profile.avatar_url} name={profile.full_name || profile.username} size="sm" />
          <div className="flex-1 flex items-center gap-2 bg-gray-50 dark:bg-stone-800 rounded-xl px-3 py-2">
            <MentionInput
              value={input}
              onChange={(val, m) => { setInput(val); setInputMentions(m); }}
              placeholder="Write a comment..."
              multiline={false}
              className="flex-1 min-w-0"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="text-orange-500 hover:text-orange-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex-shrink-0"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
