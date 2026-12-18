import type { User } from 'firebase/auth';
import {
  Bell,
  Bookmark,
  Check,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Shuffle,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { NotificationItem } from '../types/media';
import { PWAInstallButton } from './PWAInstallButton';

export type NavSection =
  | 'home'
  | 'movies'
  | 'series'
  | 'anime'
  | 'new-releases'
  | 'top10'
  | 'browse'
  | 'watchlist'
  | 'admin';

interface TopBarProps {
  activeSection: NavSection;
  watchlistCount: number;
  theme: 'dark' | 'light';
  user: User | null;
  isAdmin: boolean;
  notifications: NotificationItem[];
  randomLoading?: boolean;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
  onToggleTheme: () => void;
  onRandomDiscovery: () => void;
  onOpenAuth: () => void;
  onMarkNotificationRead: (id: string) => void;
  onSelectNotificationMedia: (mediaId: string, mediaType: 'movie' | 'tv') => void;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'movies', label: 'Movies' },
  { id: 'series', label: 'Web Series' },
  { id: 'anime', label: 'Anime' },
  { id: 'new-releases', label: 'New Releases' },
  { id: 'top10', label: 'Top 10' },
  { id: 'browse', label: 'Browse' },
];

export function TopBar({
  activeSection,
  watchlistCount,
  theme,
  user,
  isAdmin,
  notifications,
  randomLoading = false,
  onNavigate,
  onOpenSearch,
  onToggleTheme,
  onRandomDiscovery,
  onOpenAuth,
  onMarkNotificationRead,
  onSelectNotificationMedia,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleNavClick = (section: NavSection) => {
    onNavigate(section);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 dark:border-white/8 bg-white/92 dark:bg-[#09090B]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-10">
        {/* Brand Logo & Wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('home');
          }}
          className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
        >
          <img src="/icon.svg" alt="" className="h-8 w-8 rounded-lg shrink-0" />
          <span>Boflix</span>
        </a>

        {/* Primary Desktop Navigation */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-5">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded ${
                  isActive
                    ? 'text-zinc-900 dark:text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-rose-600"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Actions Zone */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search titles"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200 dark:border-white/12 bg-zinc-100 dark:bg-[#141418] px-3 text-sm font-medium text-zinc-700 dark:text-zinc-200 transition-colors hover:border-rose-500/50 hover:text-zinc-900 dark:hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <Search className="h-4 w-4 text-rose-500 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden xl:inline rounded bg-zinc-200 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:text-zinc-400">
              /
            </kbd>
          </button>

          <button
            type="button"
            onClick={onRandomDiscovery}
            disabled={randomLoading}
            title="Discover a random movie or series"
            aria-label="Discover random title"
            className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#141418] text-zinc-700 dark:text-zinc-200 hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-400 transition-colors disabled:opacity-50"
          >
            <Shuffle className={`h-4 w-4 ${randomLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('watchlist')}
            title="Your Library & Watchlist"
            aria-label="Open Watchlist & Library"
            className={`hidden md:inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              activeSection === 'watchlist'
                ? 'border-rose-500 bg-rose-600 text-white'
                : 'border-zinc-200 dark:border-white/12 bg-white dark:bg-[#141418] text-zinc-700 dark:text-zinc-200 hover:border-rose-500/50'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Library{watchlistCount > 0 ? ` (${watchlistCount})` : ''}</span>
          </button>

          {/* Notifications Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
              aria-expanded={notifOpen}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#141418] text-zinc-700 dark:text-zinc-200 hover:border-rose-500/50 transition-colors"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#141418] p-3 shadow-2xl z-50">
                <div className="flex items-center justify-between border-b border-zinc-200 dark:border-white/10 pb-2 mb-2">
                  <p className="font-display text-sm font-semibold text-zinc-900 dark:text-white">
                    Notifications
                  </p>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                  >
                    Close
                  </button>
                </div>

                {notifications.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    No new alerts yet.
                  </p>
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          n.read
                            ? 'border-zinc-200 dark:border-white/8 bg-zinc-50 dark:bg-[#09090B]/60 opacity-75'
                            : 'border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                            {n.title}
                          </p>
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => onMarkNotificationRead(n.id)}
                              aria-label="Mark as read"
                              className="text-rose-600 dark:text-rose-400 hover:text-rose-500"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                          {n.message}
                        </p>
                        {n.mediaId && n.mediaType && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectNotificationMedia(n.mediaId!, n.mediaType!);
                              setNotifOpen(false);
                            }}
                            className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                          >
                            Open Title
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#141418] text-zinc-700 dark:text-zinc-200 hover:border-rose-500/50 transition-colors"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <div className="hidden sm:block">
            <PWAInstallButton compact />
          </div>

          {/* Admin Panel Shortcut (strictly when verified admin) */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleNavClick('admin')}
              title="Admin Dashboard"
              className={`hidden sm:inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                activeSection === 'admin'
                  ? 'border-rose-500 bg-rose-600 text-white'
                  : 'border-rose-500/40 bg-rose-600/10 text-rose-600 dark:text-rose-300 hover:bg-rose-600/20'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Admin</span>
            </button>
          )}

          {/* Account / Sign In Button */}
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-rose-600 px-3.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-rose-500 whitespace-nowrap shrink-0"
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Profile'}
                className="h-5 w-5 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <UserIcon className="h-4 w-4 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {user ? user.displayName?.split(' ')[0] || 'Account' : 'Sign In'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200 lg:hidden hover:bg-zinc-100 dark:hover:bg-white/5"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-zinc-200 dark:border-white/8 bg-white dark:bg-[#0E0E12] px-4 py-3 lg:hidden"
        >
          <div className="flex flex-wrap gap-2">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`min-h-[44px] rounded-lg px-3.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-rose-600 text-white'
                      : 'bg-zinc-100 dark:bg-white/5 text-zinc-800 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                onRandomDiscovery();
                setMobileMenuOpen(false);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-zinc-100 dark:bg-white/5 px-3.5 text-sm font-medium text-zinc-800 dark:text-zinc-200"
            >
              <Shuffle className="h-4 w-4 text-rose-500" />
              <span>Surprise Me</span>
            </button>
            <PWAInstallButton />
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleNavClick('admin')}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-rose-600/15 px-3.5 text-sm font-semibold text-rose-600 dark:text-rose-300"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Admin Panel</span>
              </button>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
