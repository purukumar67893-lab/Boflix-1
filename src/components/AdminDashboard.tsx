import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Film,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { isSafeHttpUrl } from '../lib/seo';
import {
  deleteAdminCatalogItem,
  fetchAdminBrokenReports,
  fetchAdminCatalog,
  fetchAdminCategories,
  fetchAdminStats,
  saveAdminCatalogItem,
  saveAdminCategory,
  updateBrokenReportStatusAdmin,
} from '../lib/userSync';
import type { BrokenLinkReportItem, MediaDetail, MediaType } from '../types/media';

interface AdminDashboardProps {
  user: User | null;
  isAdmin: boolean;
  onCatalogUpdated: () => void;
}

type AdminTab = 'catalog' | 'categories' | 'reports';

export function AdminDashboard({ user, isAdmin, onCatalogUpdated }: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('catalog');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalUsers: 0, totalCustomTitles: 0, openReports: 0 });
  const [catalog, setCatalog] = useState<MediaDetail[]>([]);
  const [categories, setCategories] = useState<
    Array<{ id: string; title: string; subtitle: string; order: number; published: boolean }>
  >([]);
  const [reports, setReports] = useState<BrokenLinkReportItem[]>([]);

  // Catalog Form State
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('movie');
  const [posterPath, setPosterPath] = useState('');
  const [backdropPath, setBackdropPath] = useState('');
  const [releaseYear, setReleaseYear] = useState('2025');
  const [voteAverage, setVoteAverage] = useState('8.2');
  const [contentRating, setContentRating] = useState('UA 13+');
  const [country, setCountry] = useState('India');
  const [language, setLanguage] = useState('Hindi');
  const [genresText, setGenresText] = useState('Action, Drama');
  const [trailerUrl, setTrailerUrl] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [streamName, setStreamName] = useState('Authorized HD Stream');
  const [seasonCount, setSeasonCount] = useState(1);
  const [episodesPerSeason, setEpisodesPerSeason] = useState(8);
  const [published, setPublished] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Category Form State
  const [catId, setCatId] = useState('');
  const [catTitle, setCatTitle] = useState('');
  const [catSubtitle, setCatSubtitle] = useState('');
  const [catOrder, setCatOrder] = useState(1);
  const [catPublished, setCatPublished] = useState(true);

  const loadAll = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [s, c, cats, reps] = await Promise.all([
        fetchAdminStats(),
        fetchAdminCatalog(),
        fetchAdminCategories(),
        fetchAdminBrokenReports(),
      ]);
      setStats(s);
      setCatalog(c);
      setCategories(cats);
      setReports(reps);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAll();
    }
  }, [isAdmin]);

  if (!user || !isAdmin) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-20 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="mt-4 font-display text-2xl font-bold text-zinc-900 dark:text-white">
          Administrator Access Required
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Please sign in with an authorized, email-verified administrator account to access content management.
        </p>
      </section>
    );
  }

  const resetCatalogForm = () => {
    setEditingId(undefined);
    setTitle('');
    setDescription('');
    setMediaType('movie');
    setPosterPath('');
    setBackdropPath('');
    setReleaseYear('2025');
    setVoteAverage('8.2');
    setContentRating('UA 13+');
    setCountry('India');
    setLanguage('Hindi');
    setGenresText('Action, Drama');
    setTrailerUrl('');
    setStreamUrl('');
    setStreamName('Authorized HD Stream');
    setSeasonCount(1);
    setEpisodesPerSeason(8);
    setPublished(true);
    setFeatured(false);
  };

  const handleEditCatalog = (entry: MediaDetail) => {
    setEditingId(entry.id);
    setTitle(entry.title);
    setDescription(entry.description || '');
    setMediaType(entry.mediaType);
    setPosterPath(entry.posterPath || '');
    setBackdropPath(entry.backdropPath || '');
    setReleaseYear(entry.releaseYear || '2025');
    setVoteAverage(entry.voteAverage || '8.0');
    setContentRating(entry.contentRating || 'UA 13+');
    setCountry(entry.country || 'India');
    setLanguage(entry.language || 'Hindi');
    setGenresText((entry.genres || []).join(', '));
    setTrailerUrl(entry.trailerUrl || '');
    setStreamUrl(entry.customStreams?.[0]?.embedUrl || '');
    setStreamName(entry.customStreams?.[0]?.name || 'Authorized HD Stream');
    setSeasonCount(entry.seasons?.length || 1);
    setEpisodesPerSeason(entry.seasons?.[0]?.ep || 8);
    setPublished(Boolean(entry.published));
    setFeatured(Boolean(entry.featured));
    setTab('catalog');
  };

  const handleSaveCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const seasons =
        mediaType === 'tv'
          ? Array.from({ length: Math.max(1, Math.min(seasonCount, 30)) }, (_, idx) => ({
              se: idx + 1,
              ep: Math.max(1, Math.min(episodesPerSeason, 100)),
              name: `Season ${idx + 1}`,
            }))
          : [];
      const streams =
        streamUrl.trim() && isSafeHttpUrl(streamUrl.trim())
          ? [
              {
                id: 'custom_primary',
                name: streamName.trim() || 'Authorized Stream',
                quality: '1080p HD',
                embedUrl: streamUrl.trim(),
              },
            ]
          : [];

      await saveAdminCatalogItem(user.uid, {
        id: editingId,
        title,
        description,
        mediaType,
        backdropPath: isSafeHttpUrl(backdropPath) ? backdropPath : '',
        posterPath: isSafeHttpUrl(posterPath) ? posterPath : '',
        releaseYear,
        voteAverage,
        contentRating,
        country,
        language,
        genres: genresText
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean),
        categories: featured ? ['featured'] : ['custom'],
        trailerUrl: isSafeHttpUrl(trailerUrl) ? trailerUrl : '',
        streamUrls: streams,
        seasons,
        published,
        featured,
      });

      resetCatalogForm();
      setNotice('Title saved cleanly to Firestore catalog.');
      await loadAll();
      onCatalogUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (entry: MediaDetail) => {
    await saveAdminCatalogItem(user.uid, {
      id: entry.id,
      title: entry.title,
      description: entry.description,
      mediaType: entry.mediaType,
      backdropPath: entry.backdropPath,
      posterPath: entry.posterPath || entry.backdropPath,
      releaseYear: entry.releaseYear,
      voteAverage: entry.voteAverage,
      contentRating: entry.contentRating || 'PG-13',
      country: entry.country || 'India',
      language: entry.language || 'Hindi',
      genres: entry.genres || [],
      categories: entry.featured ? ['featured'] : ['custom'],
      trailerUrl: entry.trailerUrl || '',
      streamUrls: entry.customStreams || [],
      seasons: entry.seasons || [],
      published: !entry.published,
      featured: Boolean(entry.featured),
    });
    await loadAll();
    onCatalogUpdated();
  };

  const handleToggleFeatured = async (entry: MediaDetail) => {
    await saveAdminCatalogItem(user.uid, {
      id: entry.id,
      title: entry.title,
      description: entry.description,
      mediaType: entry.mediaType,
      backdropPath: entry.backdropPath,
      posterPath: entry.posterPath || entry.backdropPath,
      releaseYear: entry.releaseYear,
      voteAverage: entry.voteAverage,
      contentRating: entry.contentRating || 'PG-13',
      country: entry.country || 'India',
      language: entry.language || 'Hindi',
      genres: entry.genres || [],
      categories: !entry.featured ? ['featured'] : ['custom'],
      trailerUrl: entry.trailerUrl || '',
      streamUrls: entry.customStreams || [],
      seasons: entry.seasons || [],
      published: Boolean(entry.published),
      featured: !entry.featured,
    });
    await loadAll();
    onCatalogUpdated();
  };

  const handleDeleteCatalog = async (itemId: string) => {
    await deleteAdminCatalogItem(itemId);
    await loadAll();
    onCatalogUpdated();
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catTitle.trim()) return;
    setSaving(true);
    try {
      const slug = catId.trim() || catTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await saveAdminCategory({
        id: slug,
        title: catTitle,
        subtitle: catSubtitle,
        order: catOrder,
        published: catPublished,
      });
      setCatId('');
      setCatTitle('');
      setCatSubtitle('');
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleReportStatus = async (reportId: string, status: 'resolved' | 'dismissed') => {
    await updateBrokenReportStatusAdmin(reportId, status);
    await loadAll();
  };

  return (
    <section className="py-8 sm:py-10 min-h-[75vh]">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-zinc-200 dark:border-white/8 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <ShieldCheck className="h-4 w-4" />
              <span>Secure Admin Panel</span>
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white">
              Catalog &amp; Operations Dashboard
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'catalog' as const, label: 'Movies & Series', icon: Film },
              { id: 'categories' as const, label: 'Categories', icon: FolderKanban },
              {
                id: 'reports' as const,
                label: `Broken Reports (${stats.openReports})`,
                icon: AlertTriangle,
              },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors ${
                    tab === t.id
                      ? 'border-rose-500 bg-rose-600 text-white'
                      : 'border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* User & Platform Stats */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] p-5">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>Registered Users</span>
              <Users className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
              {stats.totalUsers.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] p-5">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>Custom Catalog Titles</span>
              <Film className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
              {stats.totalCustomTitles.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] p-5">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>Open Broken-Link Reports</span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-zinc-900 dark:text-white tabular-nums">
              {stats.openReports.toLocaleString()}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-7 w-7 animate-spin text-rose-500" />
          </div>
        ) : tab === 'catalog' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Add/Edit Movie & Web Series Form */}
            <form
              onSubmit={handleSaveCatalog}
              className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] p-6 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                  {editingId ? 'Edit Custom Title' : 'Add Movie or Web Series'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetCatalogForm}
                    className="text-xs text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    New Entry
                  </button>
                )}
              </div>

              {notice && (
                <p className="rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {notice}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">Type</label>
                  <select
                    value={mediaType}
                    onChange={(e) => setMediaType(e.target.value as MediaType)}
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                  >
                    <option value="movie">Movie</option>
                    <option value="tv">Web Series</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">Release Year</label>
                  <input
                    type="text"
                    value={releaseYear}
                    onChange={(e) => setReleaseYear(e.target.value)}
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter movie or series title"
                  className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Synopsis / storyline..."
                  className="w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] p-3 text-sm text-zinc-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">Poster URL</label>
                  <input
                    type="url"
                    value={posterPath}
                    onChange={(e) => setPosterPath(e.target.value)}
                    placeholder="https://..."
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">Backdrop URL</label>
                  <input
                    type="url"
                    value={backdropPath}
                    onChange={(e) => setBackdropPath(e.target.value)}
                    placeholder="https://..."
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">Rating</label>
                  <input
                    type="text"
                    value={voteAverage}
                    onChange={(e) => setVoteAverage(e.target.value)}
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">Age Badge</label>
                  <input
                    type="text"
                    value={contentRating}
                    onChange={(e) => setContentRating(e.target.value)}
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">Language</label>
                  <input
                    type="text"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              {mediaType === 'tv' && (
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-200 dark:border-white/8 bg-zinc-50 dark:bg-[#09090B] p-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-500 mb-1">Seasons</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={seasonCount}
                      onChange={(e) => setSeasonCount(Number(e.target.value))}
                      className="h-9 w-full rounded border border-zinc-300 dark:border-white/12 bg-white dark:bg-[#141418] px-2 text-xs text-zinc-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-500 mb-1">
                      Episodes / Season
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={episodesPerSeason}
                      onChange={(e) => setEpisodesPerSeason(Number(e.target.value))}
                      className="h-9 w-full rounded border border-zinc-300 dark:border-white/12 bg-white dark:bg-[#141418] px-2 text-xs text-zinc-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1">
                  Genres (comma separated)
                </label>
                <input
                  type="text"
                  value={genresText}
                  onChange={(e) => setGenresText(e.target.value)}
                  className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1">
                  Trailer URL (HTTPS MP4 or YouTube Embed)
                </label>
                <input
                  type="url"
                  value={trailerUrl}
                  onChange={(e) => setTrailerUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">
                    Stream Server Label
                  </label>
                  <input
                    type="text"
                    value={streamName}
                    onChange={(e) => setStreamName(e.target.value)}
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 mb-1">
                    Authorized Video URL
                  </label>
                  <input
                    type="url"
                    value={streamUrl}
                    onChange={(e) => setStreamUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                    className="accent-rose-600 h-4 w-4"
                  />
                  <span>Published</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="accent-rose-600 h-4 w-4"
                  />
                  <span>Featured Carousel</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-rose-600 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                <span>{editingId ? 'Save Changes' : 'Publish Title'}</span>
              </button>
            </form>

            {/* Managed Titles Table */}
            <div className="lg:col-span-7 space-y-3">
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                Managed Titles ({catalog.length})
              </h2>
              {catalog.length === 0 ? (
                <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] p-10 text-center text-sm text-zinc-500">
                  No custom titles added yet. Use the form on the left to add featured movies or series.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {catalog.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] p-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-white truncate">
                            {entry.title}
                          </h3>
                          <span className="font-mono text-[11px] text-zinc-500">
                            {entry.mediaType.toUpperCase()} · {entry.releaseYear}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-500 line-clamp-1">
                          {entry.published ? 'Published' : 'Draft'} ·{' '}
                          {entry.featured ? 'Featured' : 'Standard'} · {entry.language}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleFeatured(entry)}
                          title="Toggle Featured"
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${
                            entry.featured
                              ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                              : 'border-zinc-200 dark:border-white/10 text-zinc-500'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${entry.featured ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTogglePublish(entry)}
                          title={entry.published ? 'Unpublish' : 'Publish'}
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${
                            entry.published
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                              : 'border-zinc-200 dark:border-white/10 text-zinc-500'
                          }`}
                        >
                          {entry.published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditCatalog(entry)}
                          title="Edit"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:border-rose-500"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCatalog(entry.id)}
                          title="Delete"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 dark:border-white/10 text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : tab === 'categories' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={handleSaveCategory}
              className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] p-6 space-y-4 h-fit"
            >
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                Add / Update Category
              </h2>
              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1">Category Title</label>
                <input
                  type="text"
                  required
                  value={catTitle}
                  onChange={(e) => setCatTitle(e.target.value)}
                  placeholder="e.g. Weekend Sci-Fi Picks"
                  className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1">Subtitle</label>
                <input
                  type="text"
                  value={catSubtitle}
                  onChange={(e) => setCatSubtitle(e.target.value)}
                  placeholder="Short editorial note..."
                  className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-4">
                <div className="w-28">
                  <label className="block text-xs font-medium text-zinc-500 mb-1">Sort Order</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={catOrder}
                    onChange={(e) => setCatOrder(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-zinc-300 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-3 text-sm text-zinc-900 dark:text-white"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 mt-5">
                  <input
                    type="checkbox"
                    checked={catPublished}
                    onChange={(e) => setCatPublished(e.target.checked)}
                    className="accent-rose-600 h-4 w-4"
                  />
                  <span>Published</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[42px] rounded-lg bg-rose-600 text-sm font-semibold text-white hover:bg-rose-500"
              >
                Save Category
              </button>
            </form>

            <div className="lg:col-span-7 space-y-2.5">
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                Custom Categories ({categories.length})
              </h2>
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] p-4"
                >
                  <div>
                    <p className="font-display text-sm font-bold text-zinc-900 dark:text-white">
                      {c.title}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Order: {c.order} · {c.published ? 'Published' : 'Hidden'} · {c.subtitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
              Broken-Link Reports ({reports.length})
            </h2>
            {reports.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] p-10 text-center text-sm text-zinc-500">
                No broken-link reports submitted.
              </div>
            ) : (
              <div className="space-y-2.5">
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141418] p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-zinc-900 dark:text-white">
                          {rep.title}
                        </span>
                        <span className="font-mono text-[11px] uppercase px-2 py-0.5 rounded bg-zinc-100 dark:bg-white/10 text-zinc-700 dark:text-zinc-300">
                          {rep.status}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        Server: {rep.serverId || 'N/A'}
                        {rep.season ? ` · S${rep.season} E${rep.episode}` : ''} — {rep.reason}
                      </p>
                    </div>
                    {rep.status === 'open' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleReportStatus(rep.id, 'resolved')}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Resolve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReportStatus(rep.id, 'dismissed')}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-white/15 px-3 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
