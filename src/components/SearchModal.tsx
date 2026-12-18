import { Clock, Flame, Loader2, Search, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchTrendingKeywords, searchTitles, suggestTitles } from '../lib/api';
import { DUBBING_OPTIONS, YEAR_OPTIONS } from '../lib/constants';
import type { MediaItem, PagerInfo } from '../types/media';
import { MediaCard } from './MediaCard';
import { MediaImage } from './MediaImage';

interface SearchModalProps {
  isOpen: boolean;
  watchlistIds: Set<string>;
  favoriteIds: Set<string>;
  searchHistory: string[];
  onClose: () => void;
  onSelectItem: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onToggleFavorite: (item: MediaItem) => void;
  onAddSearchHistory: (query: string) => void;
  onClearSearchHistory: () => void;
}

export function SearchModal({
  isOpen,
  watchlistIds,
  favoriteIds,
  searchHistory,
  onClose,
  onSelectItem,
  onToggleWatchlist,
  onToggleFavorite,
  onAddSearchHistory,
  onClearSearchHistory,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'' | '1' | '2'>('');
  const [searchMode, setSearchMode] = useState<'all' | 'title' | 'actor'>('all');
  const [yearFilter, setYearFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [trendingKeywords, setTrendingKeywords] = useState<string[]>([
    'Stranger Things',
    'Mirzapur',
    'Solo Leveling',
    'Inception',
    'Squid Game',
    'Pushpa',
  ]);
  const [suggestions, setSuggestions] = useState<MediaItem[]>([]);
  const [results, setResults] = useState<MediaItem[]>([]);
  const [pager, setPager] = useState<PagerInfo | null>(null);
  const [page, setPage] = useState(0);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetchTrendingKeywords()
      .then((res) => {
        if (res.keywords?.length) setTrendingKeywords(res.keywords);
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => inputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || trimmed.length < 2 || hasSubmitted || searchMode === 'actor') {
      if (trimmed.length < 2 || searchMode === 'actor') setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSuggestLoading(true);
      try {
        const res = await suggestTitles(trimmed);
        if (!cancelled) setSuggestions(res.results.slice(0, 8));
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setSuggestLoading(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen, hasSubmitted, searchMode]);

  const executeSearch = async (
    targetQuery: string,
    targetPage = 0,
    targetType = typeFilter,
    targetMode = searchMode,
    targetYear = yearFilter,
    targetLang = languageFilter
  ) => {
    const q = targetQuery.trim();
    if (!q) return;
    setLoading(true);
    setHasSubmitted(true);
    if (targetPage === 0) {
      onAddSearchHistory(q);
    }
    try {
      const res = await searchTitles(q, targetPage, targetType, {
        mode: targetMode,
        year: targetYear,
        language: targetLang,
      });
      setPager(res.pager);
      setPage(targetPage);
      setResults((prev) => (targetPage === 0 ? res.results : [...prev, ...res.results]));
    } catch {
      if (targetPage === 0) setResults([]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Smart Search Boflix Catalog"
      className="fixed inset-0 z-50 flex flex-col bg-zinc-50/95 dark:bg-black/88 backdrop-blur-md"
    >
      <div className="mx-auto flex w-full max-w-[1160px] flex-col overflow-hidden px-4 py-6 sm:px-8 h-full">
        {/* Search Header */}
        <div className="flex items-center gap-3 border-b border-zinc-200 dark:border-white/10 pb-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeSearch(query, 0);
            }}
            className="relative flex-1"
          >
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHasSubmitted(false);
              }}
              placeholder={
                searchMode === 'actor'
                  ? 'Search by actor or director name (e.g. Shah Rukh Khan, Tom Cruise)...'
                  : 'Search movies, web series, actors, genres, or years...'
              }
              className="h-12 w-full rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#141418] pl-11 pr-28 text-sm sm:text-base text-zinc-900 dark:text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
            />
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Search
            </button>
          </form>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#141418] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Smart Filter Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] p-1">
              {[
                { label: 'All', value: 'all' as const },
                { label: 'Title', value: 'title' as const },
                { label: 'Actor / Cast', value: 'actor' as const },
              ].map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => {
                    setSearchMode(m.value);
                    if (query.trim()) void executeSearch(query, 0, typeFilter, m.value);
                  }}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors ${
                    searchMode === m.value
                      ? 'bg-rose-600 text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] p-1">
              {[
                { label: 'All Types', value: '' as const },
                { label: 'Movies', value: '1' as const },
                { label: 'Series', value: '2' as const },
              ].map((opt) => (
                <button
                  key={opt.value || 'all'}
                  type="button"
                  onClick={() => {
                    setTypeFilter(opt.value);
                    if (query.trim()) void executeSearch(query, 0, opt.value);
                  }}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    typeFilter === opt.value
                      ? 'bg-rose-600 text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter search by year"
              value={yearFilter}
              onChange={(e) => {
                const next = e.target.value;
                setYearFilter(next);
                if (query.trim()) void executeSearch(query, 0, typeFilter, searchMode, next, languageFilter);
              }}
              className="h-10 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] px-2.5 text-xs text-zinc-800 dark:text-zinc-200"
            >
              {YEAR_OPTIONS.map((y) => (
                <option key={y.value || 'all-yrs'} value={y.value}>
                  {y.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter search by language"
              value={languageFilter}
              onChange={(e) => {
                const next = e.target.value;
                setLanguageFilter(next);
                if (query.trim()) void executeSearch(query, 0, typeFilter, searchMode, yearFilter, next);
              }}
              className="h-10 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] px-2.5 text-xs text-zinc-800 dark:text-zinc-200"
            >
              {DUBBING_OPTIONS.slice(0, 5).map((l) => (
                <option key={l.value || 'all-langs'} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          {hasSubmitted && pager && (
            <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              {pager.totalResults.toLocaleString()} results for &quot;{query.trim()}&quot;
            </p>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="mt-5 flex-1 overflow-y-auto pr-1 space-y-6">
          {!hasSubmitted && query.trim().length < 2 && (
            <div className="space-y-8 py-4">
              {/* Recent Search History */}
              {searchHistory.length > 0 && (
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Recent Searches</span>
                    </div>
                    <button
                      type="button"
                      onClick={onClearSearchHistory}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Clear History</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {searchHistory.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item);
                          void executeSearch(item, 0);
                        }}
                        className="min-h-[36px] rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] px-3.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:border-rose-500/60"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Trending Keywords */}
              <div>
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <Flame className="h-3.5 w-3.5 text-rose-500" />
                  <span>Trending Search Keywords</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {trendingKeywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => {
                        setQuery(kw);
                        void executeSearch(kw, 0);
                      }}
                      className="min-h-[36px] rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] px-3.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:border-rose-500/60 hover:text-rose-600 dark:hover:text-white"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Instant Suggestions */}
          {!hasSubmitted && query.trim().length >= 2 && (
            <div>
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Instant Suggestions
                </p>
                {suggestLoading && <Loader2 className="h-4 w-4 animate-spin text-rose-500" />}
              </div>

              {suggestions.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {suggestions.map((item, idx) => (
                    <button
                      key={`suggest-${item.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        onAddSearchHistory(item.title);
                        onSelectItem(item);
                        onClose();
                      }}
                      className="flex items-center gap-3.5 rounded-xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] p-2.5 text-left transition-colors hover:border-rose-500/50"
                    >
                      <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-900">
                        <MediaImage
                          src={item.backdropPath}
                          alt={item.title}
                          mediaType={item.mediaType}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-sm font-semibold text-zinc-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        <p className="mt-1 font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {item.mediaType === 'tv' ? 'Web Series' : 'Movie'}
                          {item.releaseYear ? ` · ${item.releaseYear}` : ''}
                          {item.voteAverage !== '—' ? ` · ${item.voteAverage} IMDb` : ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                !suggestLoading && (
                  <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Press Enter to search across all movies, series, and cast credits.
                  </p>
                )
              )}
            </div>
          )}

          {/* Full Search Results */}
          {hasSubmitted && (
            <>
              {loading && page === 0 ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <div key={idx} className="space-y-2">
                      <div className="aspect-[3/4] animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-900" />
                      <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-200 dark:bg-zinc-900" />
                    </div>
                  ))}
                </div>
              ) : results.length === 0 ? (
                <div className="py-12 text-center rounded-2xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] p-8">
                  <p className="font-display text-lg font-medium text-zinc-900 dark:text-white">
                    No titles matched &quot;{query.trim()}&quot;
                  </p>
                  <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                    Try clearing year/language filters or pick a popular search below:
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {trendingKeywords.slice(0, 6).map((kw) => (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => {
                          setQuery(kw);
                          setYearFilter('');
                          setLanguageFilter('');
                          void executeSearch(kw, 0, '', 'all', '', '');
                        }}
                        className="min-h-[36px] rounded-lg border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#09090B] px-3.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:border-rose-500/60"
                      >
                        {kw}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
                    {results.map((item, idx) => (
                      <MediaCard
                        key={`search-${item.id}-${idx}`}
                        item={item}
                        isSaved={watchlistIds.has(item.id)}
                        isFavorite={favoriteIds.has(item.id)}
                        onSelect={(selected) => {
                          onSelectItem(selected);
                          onClose();
                        }}
                        onToggleWatchlist={onToggleWatchlist}
                        onToggleFavorite={onToggleFavorite}
                      />
                    ))}
                  </div>

                  {pager && page + 1 < pager.totalPages && (
                    <div className="mt-8 flex justify-center pb-4">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void executeSearch(query, page + 1)}
                        className="inline-flex min-h-[44px] items-center rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#141418] px-6 text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:border-rose-500/60"
                      >
                        {loading ? 'Loading...' : 'Load More Results'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
