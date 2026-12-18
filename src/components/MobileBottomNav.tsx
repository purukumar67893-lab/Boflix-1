import { Bookmark, Compass, Film, Home, Search, Tv } from 'lucide-react';
import type { NavSection } from './TopBar';

interface MobileBottomNavProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
}

export function MobileBottomNav({
  activeSection,
  onNavigate,
  onOpenSearch,
}: MobileBottomNavProps) {
  const items: Array<{ id: NavSection | 'search'; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'movies', label: 'Movies', icon: Film },
    { id: 'series', label: 'Series', icon: Tv },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'browse', label: 'Browse', icon: Compass },
    { id: 'watchlist', label: 'Library', icon: Bookmark },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 dark:border-white/10 bg-white/95 dark:bg-[#09090B]/95 backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-6 items-center px-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id !== 'search' && activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'search') {
                  onOpenSearch();
                } else {
                  onNavigate(item.id);
                }
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors ${
                active
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
