import { useState, useEffect, useRef } from 'react';
import { X, Users, Send, MessageSquare, Check, XCircle, Clock, Crown, Shield, Trash2, Image, Target, HelpCircle, Trophy, Crosshair, Heart, Flame, Award, ChevronDown, ChevronUp, MoreHorizontal, Package, Plus, CreditCard as Edit3, ShoppingCart } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import FormModal from '../ui/FormModal';
import AvatarUI from '../ui/Avatar';
import LoadingSpinner from '../ui/LoadingSpinner';
import MentionInput, { RichContent, type Mention } from '../ui/MentionInput';
import { uploadClubPostImage, getClubPostImageUrl } from '../../lib/imageUpload';
import { timeAgo } from '../../lib/utils';
import type { Club, ClubMember, ClubPost, ClubMessage, PostType, ReactionType } from '../../lib/database.types';

type Tab = 'feed' | 'chat' | 'members' | 'packages';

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

const EMPTY_PACKAGE: PackageFormData = {
  name: '', description: '', price: '', duration_minutes: '', max_participants: '', is_available: true,
};

function PackageFormModal({ venueId, initial, onClose, onSaved }: {
  venueId: string; initial?: VenuePackage; onClose: () => void; onSaved: () => void;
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
      venue_type: 'club',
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

interface Props {
  club: Club;
  memberStatus: 'none' | 'pending' | 'approved';
  isOwnerOrAdmin: boolean;
  onClose: () => void;
  onMembershipChange: () => void;
}

// ── Post type config ──────────────────────────────────────────────────────────

const POST_TYPES: { type: PostType; label: string; icon: React.ElementType; color: string }[] = [
  { type: 'general',     label: 'Post',        icon: Send,       color: 'text-gray-500 dark:text-stone-400' },
  { type: 'score',       label: 'Score',       icon: Target,     color: 'text-green-500' },
  { type: 'tip',         label: 'Tip',         icon: Crosshair,  color: 'text-orange-500' },
  { type: 'question',    label: 'Question',    icon: HelpCircle, color: 'text-yellow-500' },
  { type: 'achievement', label: 'Achievement', icon: Trophy,     color: 'text-orange-500' },
];

const POST_TYPE_STYLES: Partial<Record<PostType, { label: string; icon: React.ElementType; bg: string; text: string }>> = {
  score:       { label: 'Score',       icon: Target,      bg: 'bg-green-500/10',  text: 'text-green-600 dark:text-green-400' },
  tip:         { label: 'Tip',         icon: Crosshair,   bg: 'bg-orange-500/10',   text: 'text-orange-600 dark:text-orange-400' },
  question:    { label: 'Question',    icon: HelpCircle,  bg: 'bg-yellow-500/10', text: 'text-yellow-600 dark:text-yellow-400' },
  achievement: { label: 'Achievement', icon: Trophy,      bg: 'bg-orange-500/10',   text: 'text-orange-600 dark:text-orange-400' },
};

// ── Reaction config ───────────────────────────────────────────────────────────

const REACTIONS: { type: ReactionType; icon: React.ElementType; label: string; color: string }[] = [
  { type: 'like',     icon: Heart,  label: 'Like',       color: 'text-red-400' },
  { type: 'fire',     icon: Flame,  label: 'Fire',       color: 'text-orange-400' },
  { type: 'bullseye', icon: Target, label: "Bull's-Eye", color: 'text-orange-400' },
  { type: 'clap',     icon: Award,  label: 'Clap',       color: 'text-orange-400' },
];

// ── Compose panel ─────────────────────────────────────────────────────────────

function ComposePost({ clubId, onCreated }: { clubId: string; onCreated: () => void }) {
  const { profile } = useAuth();
  const [content, setContent] = useState('');
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [postType, setPostType] = useState<PostType>('general');
  const [scoreValue, setScoreValue] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  }

  function clearImage() {
    setImageFile(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim() || !profile) return;
    setLoading(true);

    let imagePath = '';
    if (imageFile) {
      setUploading(true);
      try { imagePath = await uploadClubPostImage(imageFile, profile.id); }
      catch { setUploading(false); setLoading(false); return; }
      setUploading(false);
    }

    await supabase.from('club_posts').insert({
      club_id: clubId,
      user_id: profile.id,
      content: content.trim(),
      post_type: postType,
      score_value: scoreValue ? Number(scoreValue) : null,
      image_path: imagePath,
      mentions,
    });

    setContent(''); setMentions([]); setScoreValue('');
    clearImage(); setPostType('general'); setExpanded(false);
    setLoading(false);
    onCreated();
  }

  if (!profile) return null;

  return (
    <div className="p-4 border-b border-gray-100 dark:border-stone-800">
      <div className="flex gap-3">
        <AvatarUI src={profile.avatar_url} name={profile.full_name || profile.username} size="sm" />
        <div className="flex-1">
          <div className="bg-gray-50 dark:bg-stone-900 rounded-xl focus-within:ring-1 focus-within:ring-orange-500/50 transition-all border border-gray-200 dark:border-stone-800">
            <MentionInput
              value={content}
              onChange={(val, m) => { setContent(val); setMentions(m); }}
              onFocus={() => setExpanded(true)}
              placeholder="Share something with your club..."
              multiline
              rows={expanded ? 3 : 1}
              className="rounded-xl"
            />
          </div>

          {expanded && (
            <div className="mt-3 space-y-3">
              <div className="flex gap-1.5 flex-wrap">
                {POST_TYPES.map(({ type, label, icon: Icon, color }) => (
                  <button key={type} type="button" onClick={() => setPostType(type)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      postType === type
                        ? 'bg-orange-500/20 text-orange-600 dark:text-orange-400 ring-1 ring-orange-500/50'
                        : 'bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'
                    }`}>
                    <Icon className={`w-3.5 h-3.5 ${postType === type ? 'text-orange-500' : color}`} />
                    {label}
                  </button>
                ))}
              </div>

              {postType === 'score' && (
                <input type="number" value={scoreValue} onChange={e => setScoreValue(e.target.value)}
                  placeholder="Enter your score (e.g. 290)"
                  className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm placeholder:text-gray-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-orange-500 transition-colors" />
              )}

              {imagePreview && (
                <div className="relative rounded-xl overflow-hidden bg-gray-100 dark:bg-stone-800">
                  <img src={imagePreview} alt="Preview" className="w-full max-h-48 object-cover" />
                  <button type="button" onClick={clearImage}
                    className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-lg hover:bg-black/80 transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                  {uploading && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                      <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2">
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-stone-800 hover:bg-gray-200 dark:hover:bg-stone-700 text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white rounded-xl text-xs font-medium transition-colors">
                  <Image className="w-4 h-4" />
                  {imageFile ? 'Change' : 'Add Photo'}
                </button>
                <button onClick={handleSubmit} disabled={!content.trim() || loading}
                  className="ml-auto bg-orange-500 hover:bg-orange-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl px-4 py-1.5 text-sm transition-colors flex items-center gap-1.5">
                  {loading
                    ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <><Send className="w-3.5 h-3.5" />Post</>}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Single post card ──────────────────────────────────────────────────────────

type SimpleComment = {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  author?: { full_name: string; username: string; avatar_url: string };
};

function ClubPostCard({ post, onUpdate }: { post: ClubPost; onUpdate: () => void }) {
  const { profile } = useAuth();
  const [showComments, setShowComments] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const [currentReaction, setCurrentReaction] = useState<ReactionType | null>(post.user_reaction ?? null);
  const [reactionCount, setReactionCount] = useState(post.reaction_count);
  const [commentCount, setCommentCount] = useState(post.comment_count);
  const [showMenu, setShowMenu] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [comments, setComments] = useState<SimpleComment[]>([]);
  const [commentsFetched, setCommentsFetched] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | null>(post.image_path ? null : post.image_url || null);

  useEffect(() => {
    if (!post.image_path) {
      setImageSrc(post.image_url || null);
      return;
    }
    let cancelled = false;
    getClubPostImageUrl(post.image_path).then(url => { if (!cancelled) setImageSrc(url); });
    return () => { cancelled = true; };
  }, [post.image_path, post.image_url]);

  const reactionRef = useRef<HTMLDivElement>(null);
  const hideReactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const typeStyle = POST_TYPE_STYLES[post.post_type];
  const activeReaction = REACTIONS.find(r => r.type === currentReaction);
  const ReactionIcon = activeReaction?.icon ?? Heart;

  useEffect(() => {
    if (!lightboxSrc) return;
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setLightboxSrc(null); }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [lightboxSrc]);

  useEffect(() => {
    if (!showReactions) return;
    function onClickOut(e: MouseEvent | TouchEvent) {
      if (reactionRef.current && !reactionRef.current.contains(e.target as Node)) setShowReactions(false);
    }
    document.addEventListener('mousedown', onClickOut);
    document.addEventListener('touchstart', onClickOut);
    return () => {
      document.removeEventListener('mousedown', onClickOut);
      document.removeEventListener('touchstart', onClickOut);
    };
  }, [showReactions]);

  function showPicker() {
    if (hideReactionTimer.current) { clearTimeout(hideReactionTimer.current); hideReactionTimer.current = null; }
    setShowReactions(true);
  }
  function hidePicker() { hideReactionTimer.current = setTimeout(() => setShowReactions(false), 120); }

  async function handleReaction(type: ReactionType) {
    if (!profile) return;
    setShowReactions(false);
    if (currentReaction === type) {
      setCurrentReaction(null);
      setReactionCount(c => Math.max(0, c - 1));
      await supabase.from('club_post_reactions').delete().eq('post_id', post.id).eq('user_id', profile.id);
    } else if (currentReaction) {
      setCurrentReaction(type);
      await supabase.from('club_post_reactions').update({ reaction_type: type }).eq('post_id', post.id).eq('user_id', profile.id);
    } else {
      setCurrentReaction(type);
      setReactionCount(c => c + 1);
      await supabase.from('club_post_reactions').insert({ post_id: post.id, user_id: profile.id, reaction_type: type });
    }
    const { data } = await supabase.from('club_posts').select('reaction_count').eq('id', post.id).maybeSingle();
    if (data) setReactionCount(data.reaction_count);
  }

  function handleTap() { if (!showReactions) handleReaction(currentReaction ?? 'like'); }

  async function loadComments() {
    const { data } = await supabase
      .from('club_post_comments')
      .select('id, user_id, content, created_at, author:profiles(full_name, username, avatar_url)')
      .eq('post_id', post.id)
      .order('created_at', { ascending: true });
    setComments((data as SimpleComment[]) ?? []);
    setCommentsFetched(true);
  }

  async function toggleComments() {
    if (!showComments && !commentsFetched) await loadComments();
    setShowComments(v => !v);
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentInput.trim() || !profile) return;
    setCommentLoading(true);
    await supabase.from('club_post_comments').insert({ post_id: post.id, user_id: profile.id, content: commentInput.trim() });
    setCommentInput('');
    setCommentLoading(false);
    setCommentCount(c => c + 1);
    loadComments();
  }

  async function handleDelete() {
    if (!profile || profile.id !== post.user_id) return;
    await supabase.from('club_posts').delete().eq('id', post.id);
    onUpdate();
  }

  return (
    <>
      <article className="border-b border-gray-100 dark:border-stone-800 last:border-0">
        {/* Header */}
        <div className="px-4 pt-4 pb-2 flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <AvatarUI src={post.author?.avatar_url} name={post.author?.full_name || post.author?.username || '?'} size="sm" />
            <div>
              <div className="text-gray-900 dark:text-white text-sm font-semibold leading-tight">
                {post.author?.full_name || post.author?.username}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-gray-400 dark:text-stone-500 text-xs">@{post.author?.username}</span>
                <span className="text-gray-300 dark:text-stone-700 text-xs">·</span>
                <span className="text-gray-400 dark:text-stone-500 text-xs">{timeAgo(post.created_at)}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {typeStyle && (
              <span className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg font-medium ${typeStyle.bg} ${typeStyle.text}`}>
                <typeStyle.icon className="w-3 h-3" />
                {typeStyle.label}
              </span>
            )}
            {profile?.id === post.user_id && (
              <div className="relative">
                <button onClick={() => setShowMenu(v => !v)}
                  className="text-gray-400 dark:text-stone-600 hover:text-gray-700 dark:hover:text-stone-300 p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors">
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {showMenu && (
                  <div className="absolute right-0 top-full mt-1 bg-white dark:bg-stone-800 border border-gray-200 dark:border-stone-700 rounded-xl shadow-xl z-10 min-w-32">
                    <button onClick={() => { handleDelete(); setShowMenu(false); }}
                      className="w-full flex items-center gap-2 px-3 py-2.5 text-red-500 dark:text-red-400 hover:bg-gray-50 dark:hover:bg-stone-700 text-sm rounded-xl transition-colors">
                      <Trash2 className="w-4 h-4" />Delete Post
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Score highlight */}
        {post.post_type === 'score' && post.score_value !== null && (
          <div className="mx-4 mb-2 bg-green-500/10 border border-green-500/20 rounded-xl p-3 flex items-center gap-3">
            <Target className="w-7 h-7 text-green-500" />
            <div>
              <div className="text-green-600 dark:text-green-400 text-2xl font-bold">{post.score_value}</div>
              <div className="text-gray-500 dark:text-stone-400 text-xs">Points scored</div>
            </div>
          </div>
        )}

        {/* Content */}
        <div className="px-4 pb-2">
          <p className="text-gray-700 dark:text-stone-200 text-sm leading-relaxed whitespace-pre-wrap">
            <RichContent content={post.content} mentions={post.mentions as Mention[]} />
          </p>
        </div>

        {/* Image */}
        {imageSrc && (
          <div className="mx-4 mb-2 rounded-xl overflow-hidden">
            <img src={imageSrc} alt="" className="w-full max-h-72 object-cover cursor-zoom-in hover:opacity-95 transition-opacity"
              onClick={() => setLightboxSrc(imageSrc)} />
          </div>
        )}

        {/* Actions */}
        <div className="px-4 py-2 flex items-center gap-2">
          <div ref={reactionRef} className="relative" onMouseEnter={showPicker} onMouseLeave={hidePicker}>
            <button onClick={handleTap}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-all select-none ${
                currentReaction
                  ? `${activeReaction?.color} bg-gray-100 dark:bg-stone-800`
                  : 'text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-stone-800'
              }`}>
              <ReactionIcon className="w-4 h-4" />
              <span>{reactionCount}</span>
            </button>
            {showReactions && (
              <div className="absolute bottom-full left-0 pb-1" onMouseEnter={showPicker} onMouseLeave={hidePicker}>
                <div className="flex gap-1 bg-white dark:bg-stone-800 border border-gray-200 dark:border-stone-700 rounded-2xl p-2 shadow-xl">
                  {REACTIONS.map(({ type, icon: Icon, label, color }) => (
                    <button key={type} onClick={() => handleReaction(type)} title={label}
                      className={`p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-stone-700 active:scale-95 transition-all hover:scale-110 ${currentReaction === type ? color : 'text-gray-400 dark:text-stone-400'}`}>
                      <Icon className="w-5 h-5" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button onClick={toggleComments}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-all ${
              showComments
                ? 'text-orange-500 dark:text-orange-400 bg-gray-100 dark:bg-stone-800'
                : 'text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-stone-800'
            }`}>
            <MessageSquare className="w-4 h-4" />
            <span>{commentCount}</span>
            {showComments ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {/* Comments */}
        {showComments && (
          <div className="px-4 pb-4 border-t border-gray-50 dark:border-stone-800/50 pt-3 space-y-3">
            {comments.length === 0 ? (
              <p className="text-gray-400 dark:text-stone-500 text-xs text-center py-1">No comments yet.</p>
            ) : (
              <div className="space-y-2">
                {comments.map(c => (
                  <div key={c.id} className="flex gap-2">
                    <AvatarUI src={c.author?.avatar_url} name={c.author?.full_name || c.author?.username || '?'} size="sm" />
                    <div className="flex-1 bg-gray-50 dark:bg-stone-800 rounded-xl px-3 py-2">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-gray-900 dark:text-white text-xs font-semibold">{c.author?.full_name || c.author?.username}</span>
                        <span className="text-gray-400 dark:text-stone-600 text-xs">{timeAgo(c.created_at)}</span>
                      </div>
                      <p className="text-gray-700 dark:text-stone-300 text-sm leading-relaxed">{c.content}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {profile && (
              <form onSubmit={submitComment} className="flex gap-2 items-center">
                <AvatarUI src={profile.avatar_url} name={profile.full_name || profile.username} size="sm" />
                <div className="flex-1 flex items-center gap-2 bg-gray-50 dark:bg-stone-800 rounded-xl px-3 py-2 border border-gray-200 dark:border-stone-700 focus-within:border-orange-500 transition-colors">
                  <input value={commentInput} onChange={e => setCommentInput(e.target.value)} placeholder="Write a comment..."
                    className="flex-1 bg-transparent text-gray-900 dark:text-white text-sm placeholder:text-gray-400 dark:placeholder:text-stone-500 focus:outline-none" />
                  <button type="submit" disabled={!commentInput.trim() || commentLoading}
                    className="text-orange-500 hover:text-orange-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex-shrink-0">
                    {commentLoading
                      ? <div className="w-4 h-4 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
                      : <Send className="w-4 h-4" />}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </article>

      {lightboxSrc && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 backdrop-blur-sm"
          onClick={() => setLightboxSrc(null)}>
          <button className="absolute top-4 right-4 text-white/70 hover:text-white p-2 rounded-full bg-black/40 hover:bg-black/60 transition-colors"
            onClick={() => setLightboxSrc(null)}>
            <X className="w-6 h-6" />
          </button>
          <img src={lightboxSrc} alt="" className="max-w-[92vw] max-h-[90vh] rounded-xl object-contain shadow-2xl"
            onClick={e => e.stopPropagation()} />
        </div>
      )}
    </>
  );
}

// ── Main drawer ───────────────────────────────────────────────────────────────

export default function ClubDetailDrawer({ club, memberStatus, isOwnerOrAdmin, onClose, onMembershipChange }: Props) {
  const { profile } = useAuth();
  const { addItem, items: cartItems } = useCart();
  const [tab, setTab] = useState<Tab>(memberStatus === 'approved' ? 'feed' : 'members');

  const [posts, setPosts] = useState<ClubPost[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);

  const [messages, setMessages] = useState<ClubMessage[]>([]);
  const [msgContent, setMsgContent] = useState('');
  const [msgLoading, setMsgLoading] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const [members, setMembers] = useState<ClubMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const [packages, setPackages] = useState<VenuePackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [showAddPackage, setShowAddPackage] = useState(false);
  const [editingPackage, setEditingPackage] = useState<VenuePackage | null>(null);

  async function fetchFeed() {
    setFeedLoading(true);
    const { data } = await supabase
      .from('club_posts')
      .select('*, author:profiles(*)')
      .eq('club_id', club.id)
      .order('created_at', { ascending: false });
    if (!data) { setFeedLoading(false); return; }

    if (profile) {
      const postIds = data.map((p: ClubPost) => p.id);
      const { data: rxns } = postIds.length > 0
        ? await supabase.from('club_post_reactions').select('post_id, reaction_type').eq('user_id', profile.id).in('post_id', postIds)
        : { data: [] };
      const rxnMap = new Map((rxns ?? []).map((r: { post_id: string; reaction_type: string }) => [r.post_id, r.reaction_type as ReactionType]));
      setPosts(data.map((p: ClubPost) => ({ ...p, user_reaction: rxnMap.get(p.id) ?? null })));
    } else {
      setPosts(data as ClubPost[]);
    }
    setFeedLoading(false);
  }

  async function fetchMessages() {
    const { data } = await supabase
      .from('club_messages')
      .select('*, author:profiles(*)')
      .eq('club_id', club.id)
      .order('created_at', { ascending: true });
    setMessages((data as ClubMessage[]) ?? []);
    setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !msgContent.trim()) return;
    setMsgLoading(true);
    await supabase.from('club_messages').insert({ club_id: club.id, user_id: profile.id, content: msgContent.trim() });
    setMsgContent('');
    setMsgLoading(false);
    fetchMessages();
  }

  async function deleteMessage(msgId: string) {
    await supabase.from('club_messages').delete().eq('id', msgId);
    setMessages(ms => ms.filter(m => m.id !== msgId));
  }

  async function fetchMembers() {
    setMembersLoading(true);
    const { data } = await supabase
      .from('club_members')
      .select('*, profile:profiles(*)')
      .eq('club_id', club.id)
      .order('joined_at', { ascending: true });
    setMembers((data as ClubMember[]) ?? []);
    setMembersLoading(false);
  }

  async function updateMemberStatus(memberId: string, status: 'approved' | 'rejected') {
    await supabase.from('club_members').update({ status }).eq('id', memberId);
    setMembers(ms => ms.map(m => m.id === memberId ? { ...m, status } : m));
    onMembershipChange();
  }

  async function fetchPackages() {
    setPackagesLoading(true);
    const { data } = await supabase
      .from('venue_packages')
      .select('*')
      .eq('venue_type', 'club')
      .eq('venue_id', club.id)
      .order('created_at', { ascending: false });
    setPackages((data as VenuePackage[]) ?? []);
    setPackagesLoading(false);
  }

  async function deletePackage(pkg: VenuePackage) {
    if (!confirm(`Remove package "${pkg.name}"?`)) return;
    await supabase.from('venue_packages').delete().eq('id', pkg.id);
    fetchPackages();
  }

  useEffect(() => {
    if (tab === 'feed' && memberStatus === 'approved') fetchFeed();
    if (tab === 'chat' && memberStatus === 'approved') fetchMessages();
    if (tab === 'members') fetchMembers();
    if (tab === 'packages') fetchPackages();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (tab !== 'chat' || memberStatus !== 'approved') return;
    const channel = supabase
      .channel(`club_messages:${club.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'club_messages', filter: `club_id=eq.${club.id}` },
        () => fetchMessages())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, club.id]);

  const pendingMembers = members.filter(m => m.status === 'pending');
  const approvedMembers = members.filter(m => m.status === 'approved');

  const roleIcon = (role: string) => {
    if (role === 'admin') return <Crown className="w-3 h-3 text-amber-500" />;
    if (role === 'officer' || role === 'captain') return <Shield className="w-3 h-3 text-orange-500" />;
    return null;
  };

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative ml-auto w-full max-w-lg h-full bg-white dark:bg-stone-950 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-stone-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {club.image_url ? (
              <img src={club.image_url} alt={club.name} className="w-10 h-10 rounded-xl object-cover shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-orange-500" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-gray-900 dark:text-white font-semibold truncate">{club.name}</h2>
              <p className="text-xs text-gray-500 dark:text-stone-500">
                {approvedMembers.length > 0 ? `${approvedMembers.length} member${approvedMembers.length !== 1 ? 's' : ''}` : 'Club'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 dark:text-stone-500 hover:text-gray-700 dark:hover:text-white transition-colors ml-2 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {memberStatus === 'pending' && (
          <div className="mx-4 mt-3 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400">
            <Clock className="w-4 h-4 shrink-0" />
            Your membership request is awaiting approval from the club admin.
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-gray-200 dark:border-stone-800 shrink-0 px-1 mt-1">
          {memberStatus === 'approved' && (
            <>
              <TabBtn active={tab === 'feed'} onClick={() => setTab('feed')}>Feed</TabBtn>
              <TabBtn active={tab === 'chat'} onClick={() => setTab('chat')}>Group Chat</TabBtn>
            </>
          )}
          <TabBtn active={tab === 'members'} onClick={() => setTab('members')}>
            Members
            {isOwnerOrAdmin && pendingMembers.length > 0 && (
              <span className="ml-1.5 bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5 leading-none">{pendingMembers.length}</span>
            )}
          </TabBtn>
          <TabBtn active={tab === 'packages'} onClick={() => setTab('packages')}>
            <Package className="w-3.5 h-3.5" />Packages
          </TabBtn>
        </div>

        {/* Feed */}
        {tab === 'feed' && memberStatus === 'approved' && (
          <div className="flex-1 overflow-y-auto">
            <ComposePost clubId={club.id} onCreated={fetchFeed} />
            {feedLoading ? (
              <div className="py-10"><LoadingSpinner /></div>
            ) : posts.length === 0 ? (
              <div className="py-16 text-center text-gray-400 dark:text-stone-500 text-sm px-6">
                No posts yet. Be the first to share something!
              </div>
            ) : (
              posts.map(post => <ClubPostCard key={post.id} post={post} onUpdate={fetchFeed} />)
            )}
          </div>
        )}

        {/* Chat */}
        {tab === 'chat' && memberStatus === 'approved' && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
              {messages.length === 0 && (
                <div className="py-16 text-center text-gray-400 dark:text-stone-500 text-sm">No messages yet. Start the conversation!</div>
              )}
              {messages.map(msg => {
                const isMe = msg.user_id === profile?.id;
                return (
                  <div key={msg.id} className={`flex items-end gap-2 group ${isMe ? 'flex-row-reverse' : ''}`}>
                    {!isMe && <AvatarUI src={msg.author?.avatar_url} name={msg.author?.full_name || msg.author?.username || '?'} size="sm" />}
                    <div className={`max-w-[75%] ${isMe ? 'items-end' : 'items-start'} flex flex-col gap-0.5`}>
                      {!isMe && (
                        <span className="text-xs text-gray-400 dark:text-stone-500 px-1">{msg.author?.full_name || msg.author?.username}</span>
                      )}
                      <div className={`px-3 py-2 rounded-2xl text-sm ${isMe ? 'bg-orange-500 text-white rounded-br-sm' : 'bg-gray-100 dark:bg-stone-800 text-gray-900 dark:text-white rounded-bl-sm'}`}>
                        {msg.content}
                      </div>
                      <span className="text-xs text-gray-400 dark:text-stone-600 px-1">{timeAgo(msg.created_at)}</span>
                    </div>
                    {isMe && (
                      <button onClick={() => deleteMessage(msg.id)} className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 transition-all mb-5">
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
              <div ref={chatBottomRef} />
            </div>
            <form onSubmit={sendMessage} className="p-3 border-t border-gray-200 dark:border-stone-800 flex gap-2 shrink-0">
              <input value={msgContent} onChange={e => setMsgContent(e.target.value)} placeholder="Message your club..."
                className="flex-1 bg-gray-100 dark:bg-stone-900 border border-gray-200 dark:border-stone-800 text-gray-900 dark:text-white rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-orange-500 transition-colors placeholder:text-gray-400 dark:placeholder:text-stone-500" />
              <button type="submit" disabled={!msgContent.trim() || msgLoading}
                className="bg-orange-500 hover:bg-orange-400 disabled:opacity-40 text-white p-2.5 rounded-xl transition-colors shrink-0">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* Packages */}
        {tab === 'packages' && (
          <div className="flex-1 overflow-y-auto p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-gray-900 dark:text-white font-semibold">Club Packages</h3>
              {isOwnerOrAdmin && (
                <button onClick={() => setShowAddPackage(true)} className="flex items-center gap-1.5 bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors">
                  <Plus className="w-3.5 h-3.5" />Add Package
                </button>
              )}
            </div>
            {packagesLoading ? (
              <div className="flex justify-center py-8"><div className="w-6 h-6 border-2 border-stone-700 border-t-orange-500 rounded-full animate-spin" /></div>
            ) : packages.length === 0 ? (
              <div className="text-center py-12">
                <Package className="w-10 h-10 text-gray-300 dark:text-stone-600 mx-auto mb-3" />
                <p className="text-gray-500 dark:text-stone-400 text-sm">
                  {isOwnerOrAdmin ? 'No packages yet. Add your first package.' : 'No packages available yet.'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {packages.filter(p => isOwnerOrAdmin || p.is_available).map(pkg => {
                  const inCart = cartItems.some(i => i.id === pkg.id);
                  return (
                    <div key={pkg.id} className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-xl p-4 group hover:border-orange-300 dark:hover:border-orange-600 transition-colors">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="text-gray-900 dark:text-white font-semibold text-sm">{pkg.name}</h4>
                            {!pkg.is_available && isOwnerOrAdmin && (
                              <span className="text-xs bg-stone-100 dark:bg-stone-800 text-gray-500 dark:text-stone-400 px-2 py-0.5 rounded-full">Hidden</span>
                            )}
                          </div>
                          {pkg.description && <p className="text-gray-500 dark:text-stone-400 text-xs mt-0.5">{pkg.description}</p>}
                        </div>
                        {isOwnerOrAdmin && (
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => setEditingPackage(pkg)} className="text-orange-400 hover:text-orange-300 p-1"><Edit3 className="w-3.5 h-3.5" /></button>
                            <button onClick={() => deletePackage(pkg)} className="text-red-400 hover:text-red-300 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-gray-900 dark:text-white font-bold">₱{pkg.price.toLocaleString()}</span>
                          {pkg.duration_minutes && (
                            <span className="text-gray-500 dark:text-stone-400 text-xs">{pkg.duration_minutes >= 60 ? `${pkg.duration_minutes / 60}h` : `${pkg.duration_minutes}min`}</span>
                          )}
                          {pkg.max_participants && (
                            <span className="text-gray-500 dark:text-stone-400 text-xs">Up to {pkg.max_participants}</span>
                          )}
                        </div>
                        {!isOwnerOrAdmin && pkg.is_available && (
                          <button
                            onClick={() => addItem({ id: pkg.id, type: 'package', name: pkg.name, price: pkg.price, vendorName: club.name })}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                              inCart ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-orange-500 hover:bg-orange-400 text-white'
                            }`}
                          >
                            {inCart ? <><Check className="w-3 h-3" />Added</> : <><ShoppingCart className="w-3 h-3" />Book</>}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {showAddPackage && (
              <PackageFormModal venueId={club.id} onClose={() => setShowAddPackage(false)} onSaved={fetchPackages} />
            )}
            {editingPackage && (
              <PackageFormModal venueId={club.id} initial={editingPackage} onClose={() => setEditingPackage(null)} onSaved={fetchPackages} />
            )}
          </div>
        )}

        {/* Members */}
        {tab === 'members' && (
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
            {membersLoading ? <LoadingSpinner /> : (
              <>
                {isOwnerOrAdmin && pendingMembers.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-amber-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />Pending Requests ({pendingMembers.length})
                    </h3>
                    <div className="flex flex-col gap-2">
                      {pendingMembers.map(m => (
                        <div key={m.id} className="flex items-center gap-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
                          <AvatarUI src={m.profile?.avatar_url} name={m.profile?.full_name || m.profile?.username || '?'} size="sm" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{m.profile?.full_name || m.profile?.username}</p>
                            <p className="text-xs text-gray-400 dark:text-stone-500">@{m.profile?.username}</p>
                          </div>
                          <div className="flex gap-1.5 shrink-0">
                            <button onClick={() => updateMemberStatus(m.id, 'approved')}
                              className="flex items-center gap-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors">
                              <Check className="w-3.5 h-3.5" />Approve
                            </button>
                            <button onClick={() => updateMemberStatus(m.id, 'rejected')}
                              className="flex items-center gap-1 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors">
                              <XCircle className="w-3.5 h-3.5" />Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <h3 className="text-xs font-semibold text-gray-400 dark:text-stone-500 uppercase tracking-wider mb-2">
                    Members ({approvedMembers.length})
                  </h3>
                  {approvedMembers.length === 0 ? (
                    <p className="text-sm text-gray-400 dark:text-stone-500 text-center py-6">No approved members yet.</p>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {approvedMembers.map(m => (
                        <div key={m.id} className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-gray-50 dark:hover:bg-stone-900 transition-colors">
                          <AvatarUI src={m.profile?.avatar_url} name={m.profile?.full_name || m.profile?.username || '?'} size="sm" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-medium text-gray-900 dark:text-white truncate">{m.profile?.full_name || m.profile?.username}</span>
                              {roleIcon(m.role)}
                            </div>
                            <p className="text-xs text-gray-400 dark:text-stone-500">@{m.profile?.username}</p>
                          </div>
                          <span className="text-xs text-gray-400 dark:text-stone-600 capitalize">{m.role}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick}
      className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 flex items-center gap-1 ${
        active
          ? 'border-orange-500 text-orange-600 dark:text-orange-400'
          : 'border-transparent text-gray-500 dark:text-stone-500 hover:text-gray-800 dark:hover:text-white'
      }`}>
      {children}
    </button>
  );
}
