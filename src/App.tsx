import { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { CartProvider, useCart } from './context/CartContext';
import { supabase } from './lib/supabase';
import AuthPage from './pages/AuthPage';
import FeedPage from './pages/FeedPage';
import ExplorePage from './pages/ExplorePage';
import RangesPage from './pages/RangesPage';
import ClubsPage from './pages/ClubsPage';
import CoachesPage from './pages/CoachesPage';
import StoresPage from './pages/StoresPage';
import TournamentsPage from './pages/TournamentsPage';
import ProfilePage from './pages/ProfilePage';
import UserProfilePage from './pages/UserProfilePage';
import NotificationsPage from './pages/NotificationsPage';
import UserManagementPage from './pages/UserManagementPage';
import ChatPage from './pages/ChatPage';
import OrdersPage from './pages/OrdersPage';
import TrainingPage from './pages/TrainingPage';
import Sidebar from './components/layout/Sidebar';
import MobileNav from './components/layout/MobileNav';
import MobileHeader from './components/layout/MobileHeader';
import { PWAInstallProvider } from './components/ui/PWAInstallPrompt';

type Page = 'feed' | 'explore' | 'ranges' | 'clubs' | 'stores' | 'coaches' | 'tournaments' | 'training' | 'profile' | 'notifications' | 'user-management' | 'chat' | 'orders';

function AppContent() {
  const { user, profile, loading, isSystemAdmin } = useAuth();
  const { count: cartCount } = useCart();
  const [page, setPage] = useState<Page>('feed');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const fetchUnreadNotifications = useCallback(async () => {
    if (!profile) return;
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', profile.id)
      .eq('read', false);
    setUnreadNotifications(count ?? 0);
  }, [profile]);

  const fetchUnreadMessages = useCallback(async () => {
    if (!profile) return;
    // Count conversations where last message is after last_read_at
    const { data: participantRows } = await supabase
      .from('conversation_participants')
      .select('conversation_id, last_read_at')
      .eq('user_id', profile.id);

    if (!participantRows || participantRows.length === 0) { setUnreadMessages(0); return; }

    const convIds = participantRows.map(r => r.conversation_id);
    const { data: partners } = await supabase.rpc('get_conversation_partners', { conv_ids: convIds });
    if (!partners) { setUnreadMessages(0); return; }

    let unread = 0;
    await Promise.all(participantRows.map(async row => {
      const { data } = await supabase
        .from('messages')
        .select('id', { count: 'exact', head: false })
        .eq('conversation_id', row.conversation_id)
        .neq('sender_id', profile.id)
        .gt('created_at', row.last_read_at ?? '1970-01-01');
      if (data && data.length > 0) unread++;
    }));
    setUnreadMessages(unread);
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    fetchUnreadNotifications();
    fetchUnreadMessages();

    // Realtime: new notifications
    const notifChannel = supabase
      .channel('unread-notifications')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_id=eq.${profile.id}`,
      }, () => fetchUnreadNotifications())
      .subscribe();

    // Realtime: new messages
    const msgChannel = supabase
      .channel('unread-messages')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
      }, () => fetchUnreadMessages())
      .subscribe();

    return () => {
      supabase.removeChannel(notifChannel);
      supabase.removeChannel(msgChannel);
    };
  }, [profile, fetchUnreadNotifications, fetchUnreadMessages]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-stone-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-gray-200 dark:border-stone-700 border-t-orange-500 rounded-full animate-spin" />
          <span className="text-gray-500 dark:text-stone-400 text-sm">Loading BowTrix...</span>
        </div>
      </div>
    );
  }

  if (!user) return <AuthPage />;

  function handleViewProfile(userId: string) {
    setViewingUserId(userId);
  }

  function handleNavigate(p: Page) {
    setViewingUserId(null);
    setPage(p);
    if (p === 'notifications') setUnreadNotifications(0);
    if (p === 'chat') setUnreadMessages(0);
  }

  const pageComponents: Record<Page, React.ReactNode> = {
    feed: <FeedPage onViewProfile={handleViewProfile} />,
    explore: <ExplorePage onViewProfile={handleViewProfile} />,
    ranges: <RangesPage />,
    clubs: <ClubsPage />,
    coaches: <CoachesPage />,
    stores: <StoresPage />,
    tournaments: <TournamentsPage />,
    training: <TrainingPage />,
    profile: <ProfilePage onViewProfile={handleViewProfile} />,
    notifications: <NotificationsPage onUnreadCountChange={setUnreadNotifications} />,
    'user-management': isSystemAdmin ? <UserManagementPage /> : <FeedPage onViewProfile={handleViewProfile} />,
    chat: <ChatPage />,
    orders: <OrdersPage />,
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-stone-950">
      <MobileHeader />
      <Sidebar
        currentPage={page}
        onNavigate={handleNavigate}
        mobileOpen={sidebarOpen}
        onMobileClose={() => setSidebarOpen(false)}
        unreadNotifications={unreadNotifications}
        unreadMessages={unreadMessages}
        cartCount={cartCount}
      />
      <MobileNav
        currentPage={page}
        onNavigate={handleNavigate}
        onMenuPress={() => setSidebarOpen(o => !o)}
        unreadMessages={unreadMessages}
        unreadNotifications={unreadNotifications}
      />
      <main className="lg:pl-64 pt-14 lg:pt-0 pb-20 lg:pb-0">
        <div className="max-w-5xl mx-auto px-4 py-6 sm:px-6">
          {viewingUserId ? (
            <UserProfilePage
              userId={viewingUserId}
              onBack={() => setViewingUserId(null)}
              onViewProfile={handleViewProfile}
            />
          ) : (
            pageComponents[page]
          )}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CartProvider>
          <PWAInstallProvider>
            <AppContent />
          </PWAInstallProvider>
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
