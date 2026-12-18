import type { User } from 'firebase/auth';
import { Bookmark, Clock, Heart, Play, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { MediaItem, WatchHistoryItem } from '../types/media';
import { MediaCard } from './MediaCard';

interface WatchlistViewProps {
  user: User | null;
  watchlist: MediaItem[];
  favorites: MediaItem[];
  history: WatchHistoryItem[];
  watchlistIds: Set<string>;
  favoriteIds: Set<string>;
  onSelectItem: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onToggleFavorite: (item: MediaItem) => void;
  onClearWatchlist: () => void;
  onBrowseCatalog: () => void;
  onOpenAuth: () => void;
}

type LibraryTab = 'watchlist' | 'favorites' | 'history';

export function WatchlistView({
  user,
  watchlist,
  favorites,
  history,
  watchlistIds,
  favoriteIds,
  onSelectItem,
  onToggleWatchlist,
  onToggleFavorite,
  onClearWatchlist,
  onBrowseCatalog,
  onOpenAuth,
}: WatchlistViewProps) {
  const [tab, setTab] = useState<LibraryTab>('watchlist');
  const [formatFilter, setFormatFilter] = useState<'all' | 'movie' | 'tv'>('all');

  const activeItems =
    tab === 'watchlist' ? watchlist : tab === 'favorites' ? favorites : history;

  const filteredItems = activeItems.filter((item) =>
    formatFilter === 'all' ? true : item.mediaType === formatFilter
  );

  return (
    <section className="py-8 sm:py-10 min-h-[70vh]">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="flex flex-col gap-4 border-b border-zinc-200 dark:border-white/8 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
              Your Library
            </h1>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              {user && user.emailVerified
                ? `Synced to your account (${user.email})`
                : 'Saved locally in your browser. Sign in to sync across devices.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!user && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex min-h-[40px] items-center rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Sign In to Sync
              </button>
            )}

            <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] p-1">
              {[
                { label: 'All', value: 'all' as const },
                { label: 'Movies', value: 'movie' as const },
                { label: 'Web Series', value: 'tv' as const },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormatFilter(opt.value)}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    formatFilter === opt.value
                      ? 'bg-rose-600 text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {tab === 'watchlist' && watchlist.length > 0 && (
              <button
                type="button"
                onClick={onClearWatchlist}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] px-3.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Watchlist</span>
              </button>
            )}
          </div>
        </div>

        {/* Library Navigation Tabs */}
        <div className="mt-6 flex flex-wrap gap-2">
          {[
            { id: 'watchlist' as const, label: `Watchlist (${watchlist.length})`, icon: Bookmark },
            { id: 'favorites' as const, label: `Favorites (${favorites.length})`, icon: Heart },
            { id: 'history' as const, label: `Continue & History (${history.length})`, icon: Clock },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-4 text-xs sm:text-sm font-semibold transition-colors ${
                  active
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : 'border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] text-zinc-700 dark:text-zinc-300 hover:border-rose-500/50'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {filteredItems.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] p-12 text-center">
            <Bookmark className="mx-auto h-8 w-8 text-zinc-400 dark:text-zinc-500" aria-hidden="true" />
            <h2 className="mt-4 font-display text-lg font-semibold text-zinc-900 dark:text-white">
              Nothing in {tab === 'watchlist' ? 'Watchlist' : tab === 'favorites' ? 'Favorites' : 'Watch History'} yet
            </h2>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
              Save movies and web series or start streaming to build your personal queue.
            </p>
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="mt-6 inline-flex min-h-[44px] items-center rounded-lg bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-500"
            >
              Browse Catalog
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {filteredItems.map((item) => {
              const hist = item as WatchHistoryItem;
              const pct =
                tab === 'history' && hist.durationSeconds > 0
                  ? Math.round((hist.progressSeconds / hist.durationSeconds) * 100)
                  : tab === 'history'
                    ? 25
                    : undefined;
              return (
                <div key={`${tab}-${item.id}`} className="flex flex-col">
                  <MediaCard
                    item={item}
                    progressPercent={pct}
                    isSaved={watchlistIds.has(item.id)}
                    isFavorite={favoriteIds.has(item.id)}
                    onSelect={onSelectItem}
                    onToggleWatchlist={onToggleWatchlist}
                    onToggleFavorite={onToggleFavorite}
                  />
                  {tab === 'history' && item.mediaType === 'tv' && (
                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>
                        Resume S{String(hist.season || 1).padStart(2, '0')} E
                        {String(hist.episode || 1).padStart(2, '0')}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
