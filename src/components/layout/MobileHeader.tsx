import { PWAInstallButton } from '../ui/PWAInstallPrompt';

export default function MobileHeader() {
  return (
    <header className="lg:hidden fixed top-0 left-0 right-0 h-14 bg-white dark:bg-stone-950 border-b border-gray-200 dark:border-stone-800 flex items-center justify-between px-4 z-30">
      <div className="flex items-center gap-2.5">
        <img src="/20260509_172657_0000.png" alt="BowTrix" className="w-7 h-7 rounded-lg object-cover" />
        <span className="text-gray-900 dark:text-white font-bold tracking-tight">BowTrix</span>
      </div>
      <PWAInstallButton />
    </header>
  );
}
