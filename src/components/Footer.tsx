import type { NavSection } from './TopBar';

interface FooterProps {
  isAdmin?: boolean;
  onNavigate: (section: NavSection) => void;
}

export function Footer({ isAdmin = false, onNavigate }: FooterProps) {
  return (
    <footer className="mt-12 border-t border-zinc-200 dark:border-white/8 bg-white dark:bg-[#09090B] py-10 pb-24 md:pb-10">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
        <div>
          <span className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-white">
            Boflix
          </span>
          <p className="mt-1 text-xs text-zinc-500">
            Cinematic movie, anime &amp; web series discovery platform.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hover:text-rose-600 dark:hover:text-white transition-colors"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('movies')}
            className="hover:text-rose-600 dark:hover:text-white transition-colors"
          >
            Movies
          </button>
          <button
            type="button"
            onClick={() => onNavigate('series')}
            className="hover:text-rose-600 dark:hover:text-white transition-colors"
          >
            Web Series
          </button>
          <button
            type="button"
            onClick={() => onNavigate('anime')}
            className="hover:text-rose-600 dark:hover:text-white transition-colors"
          >
            Anime
          </button>
          <button
            type="button"
            onClick={() => onNavigate('new-releases')}
            className="hover:text-rose-600 dark:hover:text-white transition-colors"
          >
            New Releases
          </button>
          <button
            type="button"
            onClick={() => onNavigate('top10')}
            className="hover:text-rose-600 dark:hover:text-white transition-colors"
          >
            Top 10
          </button>
          <button
            type="button"
            onClick={() => onNavigate('browse')}
            className="hover:text-rose-600 dark:hover:text-white transition-colors"
          >
            Browse
          </button>
          <button
            type="button"
            onClick={() => onNavigate('watchlist')}
            className="hover:text-rose-600 dark:hover:text-white transition-colors"
          >
            Library
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="text-rose-600 dark:text-rose-400 hover:underline transition-colors"
            >
              Admin Dashboard
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
