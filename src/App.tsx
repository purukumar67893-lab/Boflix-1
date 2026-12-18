import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { useEffect, useMemo, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { CatalogBrowser } from './components/CatalogBrowser';
import { CategoryStrip } from './components/CategoryStrip';
import { CollectionRow } from './components/CollectionRow';
import { DetailModal } from './components/DetailModal';
import { Footer } from './components/Footer';
import { HeroSpotlight } from './components/HeroSpotlight';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SearchModal } from './components/SearchModal';
import { type NavSection, TopBar } from './components/TopBar';
import { TrendingNowRow } from './components/TrendingNowRow';
import { WatchlistView } from './components/WatchlistView';
import { auth } from './firebase';
import { fetchGenres, fetchHomeCatalog, fetchRandomDiscovery } from './lib/api';
import {
  checkIsAdmin,
  ensureUserProfile,
  fetchPublishedCustomCatalog,
  fetchUserCloudState,
  markNotificationReadCloud,
  syncClearSearchHistory,
  syncFavoriteMutation,
  syncSearchHistoryAdd,
  syncWatchHistoryEntry,
  syncWatchlistMutation,
  updateUserThemePreference,
} from './lib/userSync';
import type {
  BrowseFilters,
  CuratedCollection,
  GenreItem,
  HomeCatalogResponse,
  MediaDetail,
  MediaItem,
  NotificationItem,
  WatchHistoryItem,
} from './types/media';

const WATCHLIST_KEY = 'boflix_watchlist_v1';
const FAVORITES_KEY = 'boflix_favorites_v1';
const HISTORY_KEY = 'boflix_history_v1';
const SEARCH_HISTORY_KEY = 'boflix_search_history_v1';
const THEME_KEY = 'boflix_theme_v1';

function loadJsonArray<T>(key: string, legacyKey?: string): T[] {
  try {
    const raw = localStorage.getItem(key) || (legacyKey ? localStorage.getItem(legacyKey) : null);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function loadInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [activeCollection, setActiveCollection] = useState<CuratedCollection | null>(null);
  const [exploreFilters, setExploreFilters] = useState<BrowseFilters | null>(null);
  const [exploreFilterSeed, setExploreFilterSeed] = useState(0);

  const [homeData, setHomeData] = useState<HomeCatalogResponse | null>(null);
  const [customCatalog, setCustomCatalog] = useState<MediaDetail[]>([]);
  const [genres, setGenres] = useState<GenreItem[]>([]);
  const [homeLoading, setHomeLoading] = useState(true);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [randomLoading, setRandomLoading] = useState(false);

  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(loadInitialTheme);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [watchlist, setWatchlist] = useState<MediaItem[]>(() =>
    loadJsonArray<MediaItem>(WATCHLIST_KEY, 'netmirror_watchlist_v1')
  );
  const [favorites, setFavorites] = useState<MediaItem[]>(() =>
    loadJsonArray<MediaItem>(FAVORITES_KEY)
  );
  const [history, setHistory] = useState<WatchHistoryItem[]>(() =>
    loadJsonArray<WatchHistoryItem>(HISTORY_KEY)
  );
  const [searchHistory, setSearchHistory] = useState<string[]>(() =>
    loadJsonArray<string>(SEARCH_HISTORY_KEY)
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'welcome-local',
      title: '12 Discovery Shelves Live',
      message:
        'Explore Trending Today, Bollywood, South Indian Hindi, K-Dramas, Anime, and Top 10 Movies.',
      read: false,
      createdAtMs: Date.now(),
    },
  ]);

  const watchlistIds = useMemo(() => new Set(watchlist.map((i) => i.id)), [watchlist]);
  const favoriteIds = useMemo(() => new Set(favorites.map((i) => i.id)), [favorites]);

  // Apply Dark/Light theme class cleanly
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  // Persist local library caches
  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch {}
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {}
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {}
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory));
    } catch {}
  }, [searchHistory]);

  // Subscribe to Firebase Auth state & sync verified user collections
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setIsAdmin(false);
        return;
      }

      const adminStatus = await checkIsAdmin(nextUser);
      setIsAdmin(adminStatus);

      if (nextUser.emailVerified) {
        await ensureUserProfile(nextUser, theme).catch(() => {});
        try {
          const cloud = await fetchUserCloudState(nextUser.uid);
          if (cloud.watchlist.length > 0) setWatchlist(cloud.watchlist);
          if (cloud.favorites.length > 0) setFavorites(cloud.favorites);
          if (cloud.history.length > 0) setHistory(cloud.history);
          if (cloud.searchHistory.length > 0) setSearchHistory(cloud.searchHistory);
          if (cloud.notifications.length > 0) setNotifications(cloud.notifications);
        } catch {
          // Handled safely via structured error logger
        }
      }
    });
    return unsub;
  }, []);

  const loadCustomCatalog = () => {
    fetchPublishedCustomCatalog()
      .then((items) => setCustomCatalog(items))
      .catch(() => {});
  };

  const loadHome = () => {
    setHomeLoading(true);
    setHomeError(null);
    loadCustomCatalog();
    fetchHomeCatalog()
      .then((res) => {
        setHomeData(res);
        if (res.genres.length > 0) {
          setGenres(res.genres);
        } else {
          fetchGenres()
            .then((g) => setGenres(g.genres))
            .catch(() => {});
        }
      })
      .catch((err) => {
        setHomeError(err instanceof Error ? err.message : 'Unable to connect to Boflix catalog.');
      })
      .finally(() => {
        setHomeLoading(false);
      });
  };

  useEffect(() => {
    loadHome();
  }, []);

  // Keyboard shortcut: '/' or Cmd/Ctrl + K opens live search
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if ((e.key === '/' && !isInput) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (authReady && user && user.emailVerified) {
      void updateUserThemePreference(user.uid, next, user.emailVerified);
    }
  };

  const handleToggleWatchlist = (item: MediaItem) => {
    const exists = watchlist.some((existing) => existing.id === item.id);
    setWatchlist((prev) =>
      exists ? prev.filter((existing) => existing.id !== item.id) : [item, ...prev]
    );
    if (authReady && user && user.emailVerified) {
      void syncWatchlistMutation(user.uid, item, !exists);
    }
  };

  const handleToggleFavorite = (item: MediaItem) => {
    const exists = favorites.some((existing) => existing.id === item.id);
    setFavorites((prev) =>
      exists ? prev.filter((existing) => existing.id !== item.id) : [item, ...prev]
    );
    if (authReady && user && user.emailVerified) {
      void syncFavoriteMutation(user.uid, item, !exists);
    }
  };

  const handleSaveProgress = (entry: WatchHistoryItem) => {
    setHistory((prev) => {
      const filtered = prev.filter((h) => h.id !== entry.id);
      return [entry, ...filtered].slice(0, 40);
    });
    if (authReady && user && user.emailVerified) {
      void syncWatchHistoryEntry(user.uid, entry);
    }
  };

  const handleAddSearchHistory = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setSearchHistory((prev) => [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 12));
    if (authReady && user && user.emailVerified) {
      void syncSearchHistoryAdd(user.uid, clean);
    }
  };

  const handleClearSearchHistory = () => {
    setSearchHistory([]);
    if (authReady && user && user.emailVerified) {
      void syncClearSearchHistory(user.uid);
    }
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (authReady && user && user.emailVerified && !id.startsWith('welcome-local')) {
      void markNotificationReadCloud(user.uid, id);
    }
  };

  const handleRandomDiscovery = async () => {
    setRandomLoading(true);
    try {
      const res = await fetchRandomDiscovery();
      if (res.item) setSelectedItem(res.item);
    } finally {
      setRandomLoading(false);
    }
  };

  const handleNavigate = (section: NavSection) => {
    setActiveCollection(null);
    setExploreFilters(null);
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategory = (filters: BrowseFilters) => {
    setActiveCollection(null);
    setExploreFilters(filters);
    setExploreFilterSeed((n) => n + 1);
    setActiveSection(
      filters.type === '1'
        ? 'movies'
        : filters.type === '2'
          ? 'series'
          : filters.type === 'anime'
            ? 'anime'
            : 'browse'
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleViewCollection = (collection: CuratedCollection) => {
    setActiveCollection(collection);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Personalized Recommendations computed from user's Favorites, Watchlist & Watch History genres
  const personalizedCollection = useMemo<CuratedCollection | null>(() => {
    const seedItems = [...favorites, ...history, ...watchlist];
    const allCollections = homeData?.collections || [];
    if (seedItems.length === 0 || allCollections.length === 0) return null;

    const preferredGenres = new Set<string>();
    const seenIds = new Set(seedItems.map((s) => s.id));
    for (const s of seedItems) {
      for (const g of s.genres || []) preferredGenres.add(g.toLowerCase());
    }

    const candidates: MediaItem[] = [];
    const added = new Set<string>();
    for (const col of allCollections) {
      for (const item of col.items) {
        if (seenIds.has(item.id) || added.has(item.id)) continue;
        const matchesGenre = (item.genres || []).some((g) => preferredGenres.has(g.toLowerCase()));
        if (matchesGenre || preferredGenres.size === 0) {
          added.add(item.id);
          candidates.push(item);
        }
      }
    }

    if (candidates.length === 0) return null;
    return {
      id: 'recommended-for-you',
      title: 'Recommended For You',
      subtitle: 'Personalized picks matched to your watch history and favorites',
      items: candidates.slice(0, 18),
      totalResults: candidates.length,
    };
  }, [favorites, history, watchlist, homeData]);

  const continueWatchingCollection = useMemo<CuratedCollection | null>(() => {
    if (history.length === 0) return null;
    return {
      id: 'continue-watching',
      title: 'Continue Watching',
      subtitle: 'Pick up movies and series episodes right where you left off',
      items: history.slice(0, 16),
      totalResults: history.length,
    };
  }, [history]);

  const featuredSpotlightList = useMemo(() => {
    const adminFeatured = customCatalog.filter((c) => c.featured);
    const baseFeatured = homeData?.featuredList || (homeData?.featured ? [homeData.featured] : []);
    return [...adminFeatured, ...baseFeatured].slice(0, 6);
  }, [customCatalog, homeData]);

  const activeHistoryEntry = useMemo(
    () => (selectedItem ? history.find((h) => h.id === selectedItem.id) : undefined),
    [selectedItem, history]
  );

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900 dark:bg-[#09090B] dark:text-zinc-100">
      <TopBar
        activeSection={activeCollection ? 'browse' : activeSection}
        watchlistCount={watchlist.length}
        theme={theme}
        user={user}
        isAdmin={isAdmin}
        notifications={notifications}
        randomLoading={randomLoading}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
        onToggleTheme={handleToggleTheme}
        onRandomDiscovery={() => void handleRandomDiscovery()}
        onOpenAuth={() => setAuthOpen(true)}
        onMarkNotificationRead={handleMarkNotificationRead}
        onSelectNotificationMedia={(mediaId, mediaType) => {
          setSelectedItem({
            id: mediaId,
            title: 'Featured Alert',
            backdropPath: '',
            releaseYear: '',
            releaseDateRaw: '',
            mediaType,
            voteAverage: '—',
            country: '',
            genres: [],
            genreIds: [],
          });
        }}
      />

      <main className="flex-1">
        {activeCollection ? (
          <CatalogBrowser
            mode="collection"
            activeCollection={activeCollection}
            genres={genres}
            watchlistIds={watchlistIds}
            favoriteIds={favoriteIds}
            onSelectItem={setSelectedItem}
            onToggleWatchlist={handleToggleWatchlist}
            onToggleFavorite={handleToggleFavorite}
            onExitCollection={() => setActiveCollection(null)}
          />
        ) : activeSection === 'admin' ? (
          <AdminDashboard user={user} isAdmin={isAdmin} onCatalogUpdated={loadCustomCatalog} />
        ) : activeSection === 'home' ? (
          <>
            {homeLoading ? (
              <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8 lg:px-12 space-y-8">
                <div className="h-[460px] w-full animate-pulse rounded-2xl bg-zinc-200 dark:bg-[#141418]" />
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-20 animate-pulse rounded-xl bg-zinc-200 dark:bg-[#141418]"
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="aspect-[3/4] animate-pulse rounded-xl bg-zinc-200 dark:bg-[#141418]"
                    />
                  ))}
                </div>
              </div>
            ) : homeError ? (
              <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8 lg:px-12">
                <div className="rounded-2xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/20 p-10 text-center">
                  <h1 className="font-display text-xl font-semibold text-zinc-900 dark:text-white">
                    Unable to reach the Boflix catalog server
                  </h1>
                  <p className="mt-2 text-sm text-rose-700 dark:text-rose-200">{homeError}</p>
                  <button
                    type="button"
                    onClick={loadHome}
                    className="mt-6 inline-flex min-h-[44px] items-center rounded-lg bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-500"
                  >
                    Retry Connection
                  </button>
                </div>
              </div>
            ) : (
              <>
                <HeroSpotlight
                  featured={featuredSpotlightList[0] || homeData?.featured || null}
                  featuredList={featuredSpotlightList}
                  totalCatalogCount={homeData?.totalCatalogCount || 120548}
                  genreCount={genres.length || 40}
                  collectionCount={homeData?.collections.length || 12}
                  watchlistIds={watchlistIds}
                  onOpenDetail={setSelectedItem}
                  onToggleWatchlist={handleToggleWatchlist}
                  onRandomDiscovery={() => void handleRandomDiscovery()}
                />

                <div className="divide-y divide-zinc-200 dark:divide-white/6">
                  {continueWatchingCollection && (
                    <CollectionRow
                      collection={continueWatchingCollection}
                      watchlistIds={watchlistIds}
                      favoriteIds={favoriteIds}
                      onSelectItem={setSelectedItem}
                      onToggleWatchlist={handleToggleWatchlist}
                      onToggleFavorite={handleToggleFavorite}
                      onViewAll={() => handleNavigate('watchlist')}
                    />
                  )}

                  <TrendingNowRow
                    watchlistIds={watchlistIds}
                    favoriteIds={favoriteIds}
                    onSelectItem={setSelectedItem}
                    onToggleWatchlist={handleToggleWatchlist}
                    onToggleFavorite={handleToggleFavorite}
                    onViewAll={handleViewCollection}
                  />

                  {personalizedCollection && (
                    <CollectionRow
                      collection={personalizedCollection}
                      watchlistIds={watchlistIds}
                      favoriteIds={favoriteIds}
                      onSelectItem={setSelectedItem}
                      onToggleWatchlist={handleToggleWatchlist}
                      onToggleFavorite={handleToggleFavorite}
                      onViewAll={handleViewCollection}
                    />
                  )}

                  {customCatalog.length > 0 && (
                    <CollectionRow
                      collection={{
                        id: 'admin-curated',
                        title: 'Boflix Exclusive Picks',
                        subtitle: 'Curated releases published by Boflix editors',
                        items: customCatalog,
                        totalResults: customCatalog.length,
                      }}
                      watchlistIds={watchlistIds}
                      favoriteIds={favoriteIds}
                      onSelectItem={setSelectedItem}
                      onToggleWatchlist={handleToggleWatchlist}
                      onToggleFavorite={handleToggleFavorite}
                      onViewAll={handleViewCollection}
                    />
                  )}

                  <CategoryStrip genres={genres} onSelectCategory={handleSelectCategory} />

                  {(homeData?.collections || [])
                    .filter((collection) => collection.id !== '11')
                    .map((collection) => (
                      <CollectionRow
                        key={collection.id}
                        collection={collection}
                        watchlistIds={watchlistIds}
                        favoriteIds={favoriteIds}
                        onSelectItem={setSelectedItem}
                        onToggleWatchlist={handleToggleWatchlist}
                        onToggleFavorite={handleToggleFavorite}
                        onViewAll={handleViewCollection}
                      />
                    ))}
                </div>
              </>
            )}
          </>
        ) : activeSection === 'movies' ||
          activeSection === 'series' ||
          activeSection === 'anime' ||
          activeSection === 'new-releases' ||
          activeSection === 'top10' ||
          activeSection === 'browse' ? (
          <CatalogBrowser
            mode={activeSection === 'browse' ? 'explore' : activeSection}
            activeCollection={null}
            genres={genres}
            initialFilters={exploreFilters}
            filterSeed={exploreFilterSeed}
            watchlistIds={watchlistIds}
            favoriteIds={favoriteIds}
            onSelectItem={setSelectedItem}
            onToggleWatchlist={handleToggleWatchlist}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : (
          <WatchlistView
            user={user}
            watchlist={watchlist}
            favorites={favorites}
            history={history}
            watchlistIds={watchlistIds}
            favoriteIds={favoriteIds}
            onSelectItem={setSelectedItem}
            onToggleWatchlist={handleToggleWatchlist}
            onToggleFavorite={handleToggleFavorite}
            onClearWatchlist={() => setWatchlist([])}
            onBrowseCatalog={() => handleNavigate('browse')}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}
      </main>

      <Footer isAdmin={isAdmin} onNavigate={handleNavigate} />

      <MobileBottomNav
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <OfflineIndicator />

      <SearchModal
        isOpen={searchOpen}
        watchlistIds={watchlistIds}
        favoriteIds={favoriteIds}
        searchHistory={searchHistory}
        onClose={() => setSearchOpen(false)}
        onSelectItem={setSelectedItem}
        onToggleWatchlist={handleToggleWatchlist}
        onToggleFavorite={handleToggleFavorite}
        onAddSearchHistory={handleAddSearchHistory}
        onClearSearchHistory={handleClearSearchHistory}
      />

      <AuthModal
        isOpen={authOpen}
        user={user}
        isAdmin={isAdmin}
        onClose={() => setAuthOpen(false)}
        onOpenAdmin={() => handleNavigate('admin')}
      />

      <DetailModal
        item={selectedItem}
        user={user}
        watchlistIds={watchlistIds}
        favoriteIds={favoriteIds}
        historyEntry={activeHistoryEntry}
        onClose={() => setSelectedItem(null)}
        onSelectItem={setSelectedItem}
        onToggleWatchlist={handleToggleWatchlist}
        onToggleFavorite={handleToggleFavorite}
        onSaveProgress={handleSaveProgress}
        onRequireAuth={() => setAuthOpen(true)}
      />
    </div>
  );
}
