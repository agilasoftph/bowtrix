import { useState, useEffect, createContext, useContext } from 'react';
import { Download, X, Share } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PWAInstallContextValue {
  canInstall: boolean;
  isIOS: boolean;
  isInstalled: boolean;
  triggerInstall: () => void;
  showIOSGuide: () => void;
}

const PWAInstallContext = createContext<PWAInstallContextValue>({
  canInstall: false,
  isIOS: false,
  isInstalled: false,
  triggerInstall: () => {},
  showIOSGuide: () => {},
});

export function usePWAInstall() {
  return useContext(PWAInstallContext);
}

interface PWAInstallProviderProps {
  children: React.ReactNode;
}

export function PWAInstallProvider({ children }: PWAInstallProviderProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIOS, setShowIOS] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  const isIOSDevice = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const standalone =
      ('standalone' in navigator && (navigator as { standalone?: boolean }).standalone) ||
      window.matchMedia('(display-mode: standalone)').matches;

    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    });

    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function triggerInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setIsInstalled(true);
    }
  }

  function showIOSGuide() {
    setShowIOS(true);
  }

  const canInstall = !!deferredPrompt;

  return (
    <PWAInstallContext.Provider value={{ canInstall, isIOS: isIOSDevice, isInstalled, triggerInstall, showIOSGuide }}>
      {children}
      {showIOS && (
        <div className="fixed bottom-24 left-4 right-4 z-50 animate-in slide-in-from-bottom-4 duration-300">
          <div className="bg-white dark:bg-stone-900 border border-gray-200 dark:border-stone-700 rounded-2xl shadow-2xl p-4">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <img src="/20260509_172657_0000.png" alt="BowTrix" className="w-8 h-8 rounded-lg object-cover flex-shrink-0" />
                <p className="text-gray-900 dark:text-white font-semibold text-sm">Install BowTrix</p>
              </div>
              <button onClick={() => setShowIOS(false)} className="text-gray-400 dark:text-stone-500 hover:text-gray-600 dark:hover:text-stone-300 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-gray-500 dark:text-stone-400 text-xs mb-3">Add to your home screen for the best experience:</p>
            <ol className="space-y-2">
              <li className="flex items-center gap-2 text-xs text-gray-600 dark:text-stone-300">
                <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 flex items-center justify-center font-bold flex-shrink-0 text-[10px]">1</span>
                Tap the <Share className="w-3.5 h-3.5 text-orange-500 inline mx-0.5" /> <strong>Share</strong> button in Safari
              </li>
              <li className="flex items-center gap-2 text-xs text-gray-600 dark:text-stone-300">
                <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 flex items-center justify-center font-bold flex-shrink-0 text-[10px]">2</span>
                Scroll down and tap <strong>"Add to Home Screen"</strong>
              </li>
              <li className="flex items-center gap-2 text-xs text-gray-600 dark:text-stone-300">
                <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 flex items-center justify-center font-bold flex-shrink-0 text-[10px]">3</span>
                Tap <strong>"Add"</strong> to confirm
              </li>
            </ol>
            <div className="mt-3 pt-3 border-t border-gray-100 dark:border-stone-800 flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-orange-500 flex-shrink-0" />
              <p className="text-gray-400 dark:text-stone-500 text-[11px]">Works best in Safari on iPhone & iPad</p>
            </div>
          </div>
        </div>
      )}
    </PWAInstallContext.Provider>
  );
}

export function PWAInstallButton() {
  const { canInstall, isIOS, isInstalled, triggerInstall, showIOSGuide } = usePWAInstall();

  if (isInstalled) return null;
  if (!canInstall && !isIOS) return null;

  function handleClick() {
    if (isIOS) {
      showIOSGuide();
    } else {
      triggerInstall();
    }
  }

  return (
    <button
      onClick={handleClick}
      title="Install BowTrix"
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-orange-50 dark:bg-orange-500/10 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-500/20 transition-colors text-xs font-medium border border-orange-200 dark:border-orange-500/30"
    >
      <Download className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Install</span>
    </button>
  );
}

export default function PWAInstallPrompt() {
  return null;
}
