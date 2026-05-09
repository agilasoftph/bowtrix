import { useState, useEffect, useRef, useCallback } from 'react';
import { Send, MessageSquare, Search, ArrowLeft, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/ui/Avatar';
import { timeAgo } from '../lib/utils';
import type { Profile } from '../lib/database.types';

interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  sender?: Profile;
}

interface Conversation {
  id: string;
  created_at: string;
  other_user: Profile;
  last_message?: string;
  last_message_at?: string;
  unread: boolean;
}

export default function ChatPage() {
  const { profile } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [searchResults, setSearchResults] = useState<Profile[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const activeConv = conversations.find(c => c.id === activeConvId);

  const loadConversations = useCallback(async () => {
    if (!profile) return;
    setLoadingConvs(true);

    const { data, error } = await supabase.rpc('get_conversations_for_user');
    if (error) console.error('[loadConversations]', error);

    const convs: Conversation[] = (data || []).map((row: {
      conversation_id: string;
      partner_id: string;
      partner_username: string;
      partner_full_name: string;
      partner_avatar_url: string;
      last_message: string | null;
      last_message_at: string | null;
      last_read_at: string | null;
    }) => ({
      id: row.conversation_id,
      created_at: row.last_message_at ?? '',
      other_user: {
        id: row.partner_id,
        username: row.partner_username,
        full_name: row.partner_full_name,
        avatar_url: row.partner_avatar_url,
      } as Profile,
      last_message: row.last_message ?? undefined,
      last_message_at: row.last_message_at ?? undefined,
      unread: row.last_message_at
        ? new Date(row.last_message_at) > new Date(row.last_read_at ?? 0)
        : false,
    }));

    setConversations(convs);
    setLoadingConvs(false);
  }, [profile]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const loadMessages = useCallback(async (convId: string) => {
    setLoadingMsgs(true);
    const { data: rawMessages, error } = await supabase
      .from('messages')
      .select('id, conversation_id, sender_id, content, created_at')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true });
    if (error) console.error('[loadMessages]', error);

    const msgs = rawMessages || [];
    const senderIds = [...new Set(msgs.map(m => m.sender_id))];
    const { data: senderProfiles } = senderIds.length > 0
      ? await supabase.from('profiles').select('*').in('id', senderIds)
      : { data: [] };
    const profileMap: Record<string, Profile> = {};
    for (const p of (senderProfiles || []) as Profile[]) profileMap[p.id] = p;

    setMessages(msgs.map(m => ({ ...m, sender: profileMap[m.sender_id] })) as Message[]);
    setLoadingMsgs(false);

    // Mark as read
    if (profile) {
      await supabase
        .from('conversation_participants')
        .update({ last_read_at: new Date().toISOString() })
        .eq('conversation_id', convId)
        .eq('user_id', profile.id);
      setConversations(prev =>
        prev.map(c => c.id === convId ? { ...c, unread: false } : c)
      );
    }
  }, [profile]);

  useEffect(() => {
    if (!activeConvId) return;
    loadMessages(activeConvId);

    // Subscribe to realtime messages
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }
    channelRef.current = supabase
      .channel(`messages:${activeConvId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${activeConvId}`,
      }, async payload => {
        const newMsg = payload.new as Message;
        if (newMsg.sender_id === profile?.id) return; // already added optimistically
        const { data: sender } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', newMsg.sender_id)
          .maybeSingle();
        setMessages(prev => [...prev, { ...newMsg, sender: sender as Profile }]);
        setConversations(prev =>
          prev.map(c => c.id === activeConvId
            ? { ...c, last_message: newMsg.content, last_message_at: newMsg.created_at }
            : c)
        );
      })
      .subscribe();

    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
    };
  }, [activeConvId, loadMessages, profile?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || !profile || !activeConvId) return;
    setSending(true);
    const content = input.trim();
    setInput('');

    // Optimistic insert
    const optimistic: Message = {
      id: `tmp-${Date.now()}`,
      conversation_id: activeConvId,
      sender_id: profile.id,
      content,
      created_at: new Date().toISOString(),
      sender: profile,
    };
    setMessages(prev => [...prev, optimistic]);

    await supabase.from('messages').insert({
      conversation_id: activeConvId,
      sender_id: profile.id,
      content,
    });

    setConversations(prev =>
      prev.map(c => c.id === activeConvId
        ? { ...c, last_message: content, last_message_at: new Date().toISOString() }
        : c)
    );
    setSending(false);
  }

  async function searchUsers(q: string) {
    if (!profile) return;
    setSearchLoading(true);

    // Only show users that mutually follow each other (both directions required)
    const { data: mutualFollows } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', profile.id);

    const followingIds = (mutualFollows ?? []).map((f: { following_id: string }) => f.following_id);

    if (followingIds.length === 0) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    // Filter to users who also follow back (mutual)
    const { data: mutualBack } = await supabase
      .from('follows')
      .select('follower_id')
      .eq('following_id', profile.id)
      .in('follower_id', followingIds);

    const mutualIds = (mutualBack ?? []).map((f: { follower_id: string }) => f.follower_id);

    if (mutualIds.length === 0) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    let query = supabase.from('profiles').select('*').in('id', mutualIds);
    if (q.trim()) {
      query = query.or(`username.ilike.%${q}%,full_name.ilike.%${q}%`);
    }
    const { data } = await query.limit(8);
    setSearchResults((data as Profile[]) || []);
    setSearchLoading(false);
  }

  async function startConversation(otherUser: Profile) {
    if (!profile) return;

    // Check if conversation already exists
    const { data: existingParticipants } = await supabase
      .from('conversation_participants')
      .select('conversation_id')
      .eq('user_id', profile.id);

    const myConvIds = (existingParticipants || []).map(r => r.conversation_id);

    if (myConvIds.length > 0) {
      // Use SECURITY DEFINER RPC to bypass self-referential RLS recursion
      const { data: partners } = await supabase
        .rpc('get_conversation_partners', { conv_ids: myConvIds });

      const sharedConv = (partners || []).find(
        (p: { conversation_id: string; user_id: string }) => p.user_id === otherUser.id
      );

      if (sharedConv) {
        setShowNewChat(false);
        setUserSearch('');
        setSearchResults([]);
        setActiveConvId(sharedConv.conversation_id);
        return;
      }
    }

    // Generate the ID client-side so we can add participants without needing
    // to SELECT the new row (which would fail RLS before we're a participant).
    const convId = crypto.randomUUID();

    const { error: convErr } = await supabase
      .from('conversations')
      .insert({ id: convId });

    if (convErr) return;

    // Add self first (required by "Creator can add the other participant" policy)
    await supabase.from('conversation_participants').insert({ conversation_id: convId, user_id: profile.id });
    await supabase.from('conversation_participants').insert({ conversation_id: convId, user_id: otherUser.id });

    const newConv: Conversation = {
      id: convId,
      created_at: new Date().toISOString(),
      other_user: otherUser,
      unread: false,
    };
    setConversations(prev => [newConv, ...prev]);
    setShowNewChat(false);
    setUserSearch('');
    setSearchResults([]);
    setActiveConvId(convId);
  }

  if (!profile) return null;

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex gap-4 h-[calc(100vh-8rem)] lg:h-[calc(100vh-4rem)]">
        {/* Sidebar: conversation list */}
        <div className={`${activeConvId ? 'hidden lg:flex' : 'flex'} flex-col w-full lg:w-80 bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden flex-shrink-0`}>
          <div className="p-4 border-b border-gray-100 dark:border-stone-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-orange-500" />
              <h1 className="text-gray-900 dark:text-white font-bold text-lg">Messages</h1>
            </div>
            <button
              onClick={() => { setShowNewChat(true); setUserSearch(''); setSearchResults([]); }}
              className="p-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-white transition-colors"
              title="New conversation"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {showNewChat && (
            <div className="p-3 border-b border-gray-100 dark:border-stone-800 space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-stone-500" />
                <input
                  type="text"
                  placeholder="Search users..."
                  value={userSearch}
                  autoFocus
                  onChange={e => { setUserSearch(e.target.value); searchUsers(e.target.value); }}
              onFocus={() => { if (!userSearch) searchUsers(''); }}
                  className="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-stone-500 focus:outline-none focus:border-orange-500 transition-colors"
                />
              </div>
              {searchLoading && (
                <div className="flex justify-center py-2">
                  <div className="w-4 h-4 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
                </div>
              )}
              {!searchLoading && searchResults.length === 0 && (
                <p className="text-xs text-gray-400 dark:text-stone-500 text-center py-2">
                  Only mutual followers can be messaged.
                </p>
              )}
              {searchResults.map(u => (
                <button
                  key={u.id}
                  onClick={() => startConversation(u)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 dark:hover:bg-stone-800 transition-colors text-left"
                >
                  <Avatar src={u.avatar_url} name={u.full_name || u.username} size="sm" />
                  <div className="min-w-0">
                    <div className="text-gray-900 dark:text-white text-sm font-medium truncate">{u.full_name || u.username}</div>
                    <div className="text-gray-500 dark:text-stone-500 text-xs">@{u.username}</div>
                  </div>
                </button>
              ))}
              <button
                onClick={() => setShowNewChat(false)}
                className="w-full text-xs text-gray-400 dark:text-stone-600 hover:text-gray-600 dark:hover:text-stone-400 transition-colors py-1"
              >
                Cancel
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            {loadingConvs ? (
              <div className="flex justify-center py-12">
                <div className="w-6 h-6 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center px-4">
                <MessageSquare className="w-10 h-10 text-gray-300 dark:text-stone-600 mb-3" />
                <p className="text-gray-500 dark:text-stone-400 text-sm">No conversations yet.</p>
                <p className="text-gray-400 dark:text-stone-500 text-xs mt-1">Start one by tapping the + button.</p>
              </div>
            ) : (
              conversations.map(conv => (
                <button
                  key={conv.id}
                  onClick={() => setActiveConvId(conv.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 border-b border-gray-50 dark:border-stone-800 text-left transition-colors ${
                    activeConvId === conv.id
                      ? 'bg-orange-50 dark:bg-orange-500/10'
                      : 'hover:bg-gray-50 dark:hover:bg-stone-800/60'
                  }`}
                >
                  <div className="relative flex-shrink-0">
                    <Avatar src={conv.other_user.avatar_url} name={conv.other_user.full_name || conv.other_user.username} size="md" />
                    {conv.unread && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-orange-500 rounded-full border-2 border-white dark:border-stone-900" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm truncate ${conv.unread ? 'font-semibold text-gray-900 dark:text-white' : 'font-medium text-gray-800 dark:text-stone-200'}`}>
                        {conv.other_user.full_name || conv.other_user.username}
                      </span>
                      {conv.last_message_at && (
                        <span className="text-xs text-gray-400 dark:text-stone-600 flex-shrink-0">
                          {timeAgo(conv.last_message_at)}
                        </span>
                      )}
                    </div>
                    <p className={`text-xs truncate mt-0.5 ${conv.unread ? 'text-gray-700 dark:text-stone-300 font-medium' : 'text-gray-400 dark:text-stone-500'}`}>
                      {conv.last_message ?? 'No messages yet'}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Message pane */}
        {activeConvId && activeConv ? (
          <div className="flex flex-col flex-1 bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl overflow-hidden min-w-0">
            {/* Header */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-100 dark:border-stone-800 flex-shrink-0">
              <button
                onClick={() => setActiveConvId(null)}
                className="lg:hidden text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <Avatar src={activeConv.other_user.avatar_url} name={activeConv.other_user.full_name || activeConv.other_user.username} size="sm" />
              <div className="min-w-0">
                <div className="text-gray-900 dark:text-white font-semibold text-sm truncate">
                  {activeConv.other_user.full_name || activeConv.other_user.username}
                </div>
                <div className="text-gray-400 dark:text-stone-500 text-xs">@{activeConv.other_user.username}</div>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingMsgs ? (
                <div className="flex justify-center py-8">
                  <div className="w-6 h-6 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <MessageSquare className="w-10 h-10 text-gray-300 dark:text-stone-600 mb-3" />
                  <p className="text-gray-500 dark:text-stone-400 text-sm">
                    Say hi to {activeConv.other_user.full_name || activeConv.other_user.username}!
                  </p>
                </div>
              ) : (
                messages.map((msg, i) => {
                  const isMe = msg.sender_id === profile.id;
                  const showAvatar = !isMe && (i === 0 || messages[i - 1].sender_id !== msg.sender_id);
                  const showTimestamp = i === messages.length - 1 || messages[i + 1].sender_id !== msg.sender_id;
                  return (
                    <div key={msg.id} className={`flex items-end gap-2 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                      {!isMe && (
                        <div className="w-7 flex-shrink-0">
                          {showAvatar && (
                            <Avatar src={msg.sender?.avatar_url} name={msg.sender?.full_name || msg.sender?.username || '?'} size="sm" />
                          )}
                        </div>
                      )}
                      <div className={`max-w-[72%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                        <div className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                          isMe
                            ? 'bg-orange-500 text-white rounded-br-sm'
                            : 'bg-gray-100 dark:bg-stone-800 text-gray-900 dark:text-white rounded-bl-sm'
                        }`}>
                          {msg.content}
                        </div>
                        {showTimestamp && (
                          <span className="text-xs text-gray-400 dark:text-stone-600 mt-1 px-1">
                            {timeAgo(msg.created_at)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <form onSubmit={sendMessage} className="flex items-center gap-3 px-4 py-3 border-t border-gray-100 dark:border-stone-800 flex-shrink-0">
              <input
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 bg-gray-50 dark:bg-stone-800 border border-gray-200 dark:border-stone-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-stone-500 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-orange-500 transition-colors"
              />
              <button
                type="submit"
                disabled={!input.trim() || sending}
                className="p-2.5 bg-orange-500 hover:bg-orange-400 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl transition-colors flex-shrink-0"
              >
                {sending ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        ) : (
          <div className="hidden lg:flex flex-1 items-center justify-center bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-800 rounded-2xl">
            <div className="text-center">
              <MessageSquare className="w-12 h-12 text-gray-300 dark:text-stone-600 mx-auto mb-3" />
              <p className="text-gray-500 dark:text-stone-400 font-medium">Select a conversation</p>
              <p className="text-gray-400 dark:text-stone-500 text-sm mt-1">or start a new one with +</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
