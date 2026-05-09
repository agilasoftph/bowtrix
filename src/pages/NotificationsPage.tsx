import { useEffect, useState, useCallback } from 'react';
import { Bell, Heart, Flame, Target, Award, MessageCircle, UserPlus, AtSign, CheckCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/ui/Avatar';
import { timeAgo } from '../lib/utils';
import type { Notification, NotificationType } from '../lib/database.types';

const typeConfig: Record<NotificationType, { icon: React.ElementType; color: string; bg: string; label: string }> = {
  reaction: { icon: Heart, color: 'text-red-500', bg: 'bg-red-50 dark:bg-red-500/10', label: 'reacted to your post' },
  comment: { icon: MessageCircle, color: 'text-orange-500', bg: 'bg-orange-50 dark:bg-orange-500/10', label: 'commented on your post' },
  follow: { icon: UserPlus, color: 'text-green-500', bg: 'bg-green-50 dark:bg-green-500/10', label: 'started following you' },
  mention: { icon: AtSign, color: 'text-orange-500', bg: 'bg-orange-50 dark:bg-orange-500/10', label: 'mentioned you in a comment' },
};

// Reaction type icons (for reaction notifications)
const reactionIcons: Record<string, React.ElementType> = {
  like: Heart,
  fire: Flame,
  bullseye: Target,
  clap: Award,
  love: Heart,
};

interface NotificationsPageProps {
  onUnreadCountChange?: (count: number) => void;
}

export default function NotificationsPage({ onUnreadCountChange }: NotificationsPageProps) {
  const { profile } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  const unreadCount = notifications.filter(n => !n.read).length;

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('notifications')
      .select('*, actor:actor_id(*), post:post_id(id, content, post_type)')
      .eq('recipient_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) console.error('[notifications]', error);
    setNotifications((data as Notification[]) || []);
    setLoading(false);
  }, [profile]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    onUnreadCountChange?.(unreadCount);
  }, [unreadCount, onUnreadCountChange]);

  async function markAllRead() {
    if (!profile || unreadCount === 0) return;
    setMarkingAll(true);
    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('recipient_id', profile.id)
      .eq('read', false);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setMarkingAll(false);
  }

  async function markRead(id: string) {
    await supabase.from('notifications').update({ read: true }).eq('id', id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-gray-900 dark:text-white text-2xl font-bold">Notifications</h1>
          <p className="text-gray-500 dark:text-stone-400 text-sm">Stay updated with activity in your network</p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={markAllRead}
            disabled={markingAll}
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 rounded-xl transition-colors disabled:opacity-50"
          >
            <CheckCheck className="w-4 h-4" />
            Mark all read
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-6 h-6 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl p-12 text-center">
          <Bell className="w-12 h-12 text-gray-300 dark:text-stone-600 mx-auto mb-3" />
          <p className="text-gray-700 dark:text-stone-300 font-medium">You're all caught up!</p>
          <p className="text-gray-500 dark:text-stone-500 text-sm mt-1">Notifications from reactions, comments, and follows will appear here.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden divide-y divide-gray-100 dark:divide-stone-800">
          {notifications.map(n => {
            const cfg = typeConfig[n.type];
            const Icon = n.type === 'reaction' ? (reactionIcons['like'] ?? cfg.icon) : cfg.icon;
            const actor = n.actor;
            return (
              <button
                key={n.id}
                onClick={() => !n.read && markRead(n.id)}
                className={`w-full flex items-start gap-3 px-4 py-4 text-left transition-colors hover:bg-gray-50 dark:hover:bg-stone-800/60 ${
                  !n.read ? 'bg-orange-50/50 dark:bg-orange-500/5' : ''
                }`}
              >
                {/* Avatar with type icon overlay */}
                <div className="relative flex-shrink-0 mt-0.5">
                  <Avatar
                    src={actor?.avatar_url}
                    name={actor?.full_name || actor?.username || '?'}
                    size="md"
                  />
                  <span className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center ${cfg.bg} border-2 border-white dark:border-stone-900`}>
                    <Icon className={`w-2.5 h-2.5 ${cfg.color}`} />
                  </span>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 dark:text-white leading-snug">
                    <span className="font-semibold">{actor?.full_name || actor?.username}</span>
                    {' '}
                    <span className="text-gray-600 dark:text-stone-400">{cfg.label}</span>
                  </p>
                  {n.post && (
                    <p className="text-xs text-gray-400 dark:text-stone-500 mt-0.5 truncate">
                      "{n.post.content}"
                    </p>
                  )}
                  <p className="text-xs text-gray-400 dark:text-stone-600 mt-1">{timeAgo(n.created_at)}</p>
                </div>

                {/* Unread dot */}
                {!n.read && (
                  <span className="w-2 h-2 rounded-full bg-orange-500 flex-shrink-0 mt-2" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
