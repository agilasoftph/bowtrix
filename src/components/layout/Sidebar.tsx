import { Home, Search, MapPin, Users, ShoppingBag, GraduationCap, User, Bell, LogOut, Trophy, X, Sun, Moon, Shield, MessageSquare, ShoppingCart, Target } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { PWAInstallButton } from '../ui/PWAInstallPrompt';

type Page = 'feed' | 'explore' | 'ranges' | 'clubs' | 'stores' | 'coaches' | 'tournaments' | 'training' | 'profile' | 'notifications' | 'user-management' | 'chat' | 'orders';

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
  unreadNotifications?: number;
  unreadMessages?: number;
  cartCount?: number;
}

const navItems = [
  { id: 'feed' as Page, label: 'Home', icon: Home },
  { id: 'explore' as Page, label: 'Explore', icon: Search },
  { id: 'tournaments' as Page, label: 'Tournaments', icon: Trophy },
  { id: 'training' as Page, label: 'Training', icon: Target },
  { id: 'ranges' as Page, label: 'Ranges', icon: MapPin },
  { id: 'clubs' as Page, label: 'Clubs', icon: Users },
  { id: 'coaches' as Page, label: 'Coaches', icon: GraduationCap },
  { id: 'stores' as Page, label: 'Stores', icon: ShoppingBag },
  { id: 'orders' as Page, label: 'Orders', icon: ShoppingCart },
  { id: 'notifications' as Page, label: 'Notifications', icon: Bell },
  { id: 'chat' as Page, label: 'Messages', icon: MessageSquare },
  { id: 'profile' as Page, label: 'Profile', icon: User },
];

export default function Sidebar({ currentPage, onNavigate, mobileOpen, onMobileClose, unreadNotifications = 0, unreadMessages = 0, cartCount = 0 }: SidebarProps) {
  const { profile, signOut, isSystemAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();

  function navigate(page: Page) {
    onNavigate(page);
    onMobileClose();
  }

  function getBadge(id: Page) {
    if (id === 'notifications') return unreadNotifications;
    if (id === 'chat') return unreadMessages;
    if (id === 'orders') return cartCount;
    return 0;
  }

  const sidebarContent = (
    <aside className="h-full w-screen lg:w-64 bg-white dark:bg-stone-950 border-r border-gray-200 dark:border-stone-800 flex flex-col">
      <div className="p-6 border-b border-gray-200 dark:border-stone-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/20260509_172657_0000.png" alt="BowTrix" className="w-9 h-9 rounded-xl object-cover flex-shrink-0" />
          <div>
            <span className="text-gray-900 dark:text-white text-xl font-bold tracking-tight">BowTrix</span>
            <div className="text-gray-500 dark:text-stone-500 text-xs">Archery Training & Community</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <PWAInstallButton />
          <button
            onClick={toggleTheme}
            className="p-1.5 rounded-lg text-gray-500 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button onClick={onMobileClose} className="lg:hidden p-1 text-gray-500 dark:text-stone-500 hover:text-gray-900 dark:hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <nav className="flex-1 py-4 overflow-y-auto">
        {navItems.map(({ id, label, icon: Icon }) => {
          const badge = getBadge(id);
          return (
            <button
              key={id}
              onClick={() => navigate(id)}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-medium transition-all ${
                currentPage === id
                  ? 'text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-500/10 border-r-2 border-orange-500'
                  : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-stone-900'
              }`}
            >
              <div className="relative flex-shrink-0">
                <Icon className="w-5 h-5" />
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center leading-none">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </div>
              {label}
            </button>
          );
        })}
        {isSystemAdmin && (
          <>
            <div className="mx-5 my-2 border-t border-gray-100 dark:border-stone-800" />
            <button
              onClick={() => navigate('user-management')}
              className={`w-full flex items-center gap-3 px-5 py-3 text-sm font-medium transition-all ${
                currentPage === 'user-management'
                  ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border-r-2 border-red-500'
                  : 'text-gray-600 dark:text-stone-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-stone-900'
              }`}
            >
              <Shield className="w-5 h-5 flex-shrink-0" />
              User Management
            </button>
          </>
        )}
      </nav>

      {profile && (
        <div className="p-4 border-t border-gray-200 dark:border-stone-800">
          <button
            onClick={() => navigate('profile')}
            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-stone-900 transition-colors mb-2"
          >
            <div className="w-9 h-9 rounded-full bg-orange-500/20 flex items-center justify-center overflow-hidden flex-shrink-0">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-orange-600 dark:text-orange-400 text-sm font-bold">
                  {(profile.full_name || profile.username).charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex-1 text-left min-w-0">
              <div className="text-gray-900 dark:text-white text-sm font-medium truncate">{profile.full_name || profile.username}</div>
              <div className="text-gray-500 dark:text-stone-500 text-xs truncate">@{profile.username}</div>
            </div>
          </button>
          <button
            onClick={signOut}
            className="w-full flex items-center gap-2 px-3 py-2 text-gray-500 dark:text-stone-500 hover:text-red-500 dark:hover:text-red-400 text-sm transition-colors rounded-lg hover:bg-gray-100 dark:hover:bg-stone-900"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      )}
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block fixed left-0 top-0 h-full z-40">
        {sidebarContent}
      </div>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onMobileClose} />
          <div className="relative z-10 flex-shrink-0">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
