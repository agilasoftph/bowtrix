import { useState, useRef } from 'react';
import { Image, Target, HelpCircle, Trophy, Crosshair, Send, X, ChevronDown, Users, Store } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../ui/Avatar';
import MentionInput, { type Mention } from '../ui/MentionInput';
import { uploadPostImage } from '../../lib/imageUpload';
import type { PostType, VenueType } from '../../lib/database.types';

const postTypes: { type: PostType; label: string; icon: React.ElementType; color: string }[] = [
  { type: 'general',     label: 'Post',        icon: Send,       color: 'text-gray-500 dark:text-stone-400' },
  { type: 'score',       label: 'Score',       icon: Target,     color: 'text-green-500 dark:text-green-400' },
  { type: 'tip',         label: 'Tip',         icon: Crosshair,  color: 'text-orange-500 dark:text-orange-400' },
  { type: 'question',    label: 'Question',    icon: HelpCircle, color: 'text-yellow-500 dark:text-yellow-400' },
  { type: 'achievement', label: 'Achievement', icon: Trophy,     color: 'text-orange-500 dark:text-orange-400' },
];

const VENUE_ICON: Record<VenueType, React.ElementType> = {
  club: Users,
  range: Target,
  store: Store,
};

interface CreatePostProps {
  onCreated: () => void;
}

export default function CreatePost({ onCreated }: CreatePostProps) {
  const { profile, managedVenues } = useAuth();
  const [content, setContent] = useState('');
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [postType, setPostType] = useState<PostType>('general');
  const [scoreValue, setScoreValue] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // null = post as self, venue id = post as venue
  const [selectedVenueId, setSelectedVenueId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedVenue = managedVenues.find(v => v.id === selectedVenueId) ?? null;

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

    let imageUrl = '';
    if (imageFile) {
      setUploading(true);
      try {
        imageUrl = await uploadPostImage(imageFile, profile.id);
      } catch {
        setUploading(false);
        setLoading(false);
        return;
      }
      setUploading(false);
    }

    await supabase.from('posts').insert({
      author_id: profile.id,
      content: content.trim(),
      post_type: postType,
      score_value: scoreValue ? Number(scoreValue) : null,
      image_url: imageUrl,
      mentions,
      venue_id: selectedVenue?.id ?? null,
      venue_type: selectedVenue?.type ?? null,
      venue_name: selectedVenue?.name ?? null,
      venue_image_url: selectedVenue?.image_url ?? null,
    });

    setContent('');
    setMentions([]);
    setScoreValue('');
    clearImage();
    setPostType('general');
    setExpanded(false);
    setLoading(false);
    onCreated();
  }

  if (!profile) return null;

  const avatarSrc = selectedVenue?.image_url || profile.avatar_url;
  const avatarName = selectedVenue?.name || profile.full_name || profile.username;

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-gray-200 dark:border-stone-800">
      <div className="flex gap-3">
        {/* Avatar — venue or personal */}
        <div className="relative flex-shrink-0">
          <Avatar src={avatarSrc} name={avatarName} />
          {selectedVenue && (
            <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-white dark:bg-stone-900 rounded-full flex items-center justify-center">
              <Avatar src={profile.avatar_url} name={profile.full_name || profile.username} size="xs" />
            </div>
          )}
        </div>

        <div className="flex-1">
          {/* Identity picker — only shown if user manages venues */}
          {managedVenues.length > 0 && (
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs text-gray-400 dark:text-stone-500">Posting as</span>
              <div className="relative">
                <select
                  value={selectedVenueId ?? ''}
                  onChange={e => setSelectedVenueId(e.target.value || null)}
                  className="appearance-none pl-2.5 pr-7 py-1 bg-gray-100 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-700 dark:text-stone-200 rounded-lg text-xs font-medium focus:outline-none focus:border-orange-500 transition-colors cursor-pointer"
                >
                  <option value="">{profile.full_name || profile.username} (You)</option>
                  {managedVenues.map(v => {
                    const Icon = VENUE_ICON[v.type];
                    return (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    );
                  })}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400 pointer-events-none" />
              </div>
              {selectedVenue && (
                <span className="flex items-center gap-1 text-xs text-orange-600 dark:text-orange-400 bg-orange-500/10 px-2 py-0.5 rounded-full">
                  {(() => { const Icon = VENUE_ICON[selectedVenue.type]; return <Icon className="w-3 h-3" />; })()}
                  {selectedVenue.type}
                </span>
              )}
            </div>
          )}

          <div className="bg-gray-50 dark:bg-stone-800 rounded-xl focus-within:ring-1 focus-within:ring-orange-500/50 transition-all">
            <MentionInput
              value={content}
              onChange={(val, m) => { setContent(val); setMentions(m); }}
              onFocus={() => setExpanded(true)}
              placeholder={selectedVenue ? `Share something as ${selectedVenue.name}...` : 'Share your archery journey...'}
              multiline
              rows={expanded ? 3 : 1}
              className="rounded-xl"
            />
          </div>

          {expanded && (
            <div className="mt-3 space-y-3">
              <div className="flex gap-2 flex-wrap">
                {postTypes.map(({ type, label, icon: Icon, color }) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setPostType(type)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      postType === type
                        ? 'bg-orange-500/20 text-orange-600 dark:text-orange-400 ring-1 ring-orange-500/50'
                        : 'bg-gray-100 dark:bg-stone-800 text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${postType === type ? 'text-orange-500 dark:text-orange-400' : color}`} />
                    {label}
                  </button>
                ))}
              </div>

              {postType === 'score' && (
                <input
                  type="number"
                  value={scoreValue}
                  onChange={e => setScoreValue(e.target.value)}
                  placeholder="Enter your score (e.g. 290)"
                  className="w-full bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white rounded-xl px-4 py-2.5 text-sm placeholder:text-gray-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-orange-500 transition-colors"
                />
              )}

              {imagePreview && (
                <div className="relative rounded-xl overflow-hidden bg-gray-100 dark:bg-stone-800">
                  <img src={imagePreview} alt="Preview" className="w-full max-h-56 object-cover" />
                  <button
                    type="button"
                    onClick={clearImage}
                    className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-lg hover:bg-black/80 transition-colors"
                  >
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
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 dark:bg-stone-800 hover:bg-gray-200 dark:hover:bg-stone-700 text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white rounded-xl text-xs font-medium transition-colors"
                >
                  <Image className="w-4 h-4" />
                  {imageFile ? 'Change' : 'Add Photo'}
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={!content.trim() || loading}
                  className="ml-auto bg-orange-500 hover:bg-orange-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl px-4 py-2 text-sm transition-colors flex items-center gap-2"
                >
                  {loading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <><Send className="w-4 h-4" />Post</>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
