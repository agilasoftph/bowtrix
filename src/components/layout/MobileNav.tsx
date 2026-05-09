import { Home, Search, MessageSquare, Target, Menu } from 'lucide-react';

type Page = 'feed' | 'explore' | 'ranges' | 'clubs' | 'stores' | 'coaches' | 'tournaments' | 'training' | 'profile' | 'notifications' | 'user-management' | 'chat' | 'orders';

interface MobileNavProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
  onMenuPress: () => void;
  unreadMessages?: number;
  unreadNotifications?: number;
}

export default function MobileNav({ currentPage, onNavigate, onMenuPress, unreadMessages = 0, unreadNotifications = 0 }: MobileNavProps) {
  const items = [
    { id: 'feed' as Page, icon: Home, badge: 0 },
    { id: 'explore' as Page, icon: Search, badge: 0 },
    { id: 'training' as Page, icon: Target, badge: 0 },
    { id: 'chat' as Page, icon: MessageSquare, badge: unreadMessages },
  ];

  const menuBadge = unreadNotifications;

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white dark:bg-stone-950 border-t border-gray-200 dark:border-stone-800 z-40 flex">
      {items.map(({ id, icon: Icon, badge }) => (
        <button
          key={id}
          onClick={() => onNavigate(id)}
          className={`flex-1 py-4 flex items-center justify-center transition-colors ${
            currentPage === id
              ? 'text-orange-500 dark:text-orange-400'
              : 'text-gray-400 dark:text-stone-500 hover:text-gray-700 dark:hover:text-stone-300'
          }`}
        >
          <div className="relative">
            <Icon className="w-5 h-5" />
            {badge > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-0.5 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center leading-none">
                {badge > 99 ? '99+' : badge}
              </span>
            )}
          </div>
        </button>
      ))}
      <button
        onClick={onMenuPress}
        className="flex-1 py-4 flex items-center justify-center text-gray-400 dark:text-stone-500 hover:text-gray-700 dark:hover:text-stone-300 transition-colors"
      >
        <div className="relative">
          <Menu className="w-5 h-5" />
          {menuBadge > 0 && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white dark:border-stone-950" />
          )}
        </div>
      </button>
    </nav>
  );
}
