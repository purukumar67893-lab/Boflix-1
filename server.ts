import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  BrowseResponse,
  CuratedCollection,
  EpisodeInfo,
  GenreItem,
  HomeCatalogResponse,
  MediaDetail,
  MediaItem,
  MediaType,
  PagerInfo,
} from './src/types/media.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const API_BASE_V3 = 'https://api2.imdb3.shop/api';
const API_BASE_V4 = 'https://api2.imdb4.shop';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_W500 = 'https://image.tmdb.org/t/p/w500';
const TMDB_IMG_W1280 = 'https://image.tmdb.org/t/p/w1280';

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  Origin: 'https://netmirror.gold',
  Referer: 'https://netmirror.gold/',
};

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

async function fetchJson<T>(url: string, timeoutMs = 9000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function getTmdbCredential(): string {
  return (process.env.TMDB_API_KEY || '').trim();
}

async function tmdbFetch<T>(
  endpoint: string,
  params: Record<string, string> = {},
  timeoutMs = 7000
): Promise<T | null> {
  const cred = getTmdbCredential();
  if (!cred) return null;

  const isBearer = cred.startsWith('eyJ');
  const qs = new URLSearchParams(params);
  if (!isBearer) {
    qs.set('api_key', cred);
  }
  const sep = endpoint.includes('?') ? '&' : '?';
  const url = `${TMDB_BASE}${endpoint}${sep}${qs.toString()}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (isBearer) {
      headers.Authorization = `Bearer ${cred}`;
    }
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function cleanText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/^"+|"+$/g, '')
    .replace(/\\"/g, '"')
    .replace(/\\n/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseReleaseYear(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  const str = String(raw).trim();
  if (/^\d{4}$/.test(str)) return str;
  if (/^\d{9,11}$/.test(str)) {
    const ms = Number(str) * 1000;
    const d = new Date(ms);
    if (!Number.isNaN(d.getUTCFullYear())) {
      return String(d.getUTCFullYear());
    }
  }
  const yearMatch = str.match(/\b(19|20)\d{2}\b/);
  return yearMatch ? yearMatch[0] : str;
}

function normalizeRating(raw: unknown): string {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return '—';
  return num.toFixed(1);
}

function normalizeMediaType(raw: unknown): MediaType {
  const s = String(raw || '').toLowerCase();
  return s === 'tv' || s === 'series' ? 'tv' : 'movie';
}

interface RawMediaRow {
  id?: string | number;
  title?: string;
  backdrop_path?: string;
  release_date?: string | number;
  media_type?: string;
  vote_average?: string | number;
  cn?: string;
  country?: string;
  genre?: Array<string | number>;
  info?: string;
  dis?: string;
  duration?: string | number;
  trailer?: string;
  season?: Array<{ se?: number; ep?: number; allEp?: string }> | null;
  stafflist?: Array<{
    staffId?: string;
    name?: string;
    character?: string;
    avatarUrl?: string;
  }>;
  subjectid?: string;
  tm_id?: string;
}

interface TmdbMediaRow {
  id?: number;
  title?: string;
  name?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  media_type?: string;
  vote_average?: number;
  overview?: string;
  original_language?: string;
  origin_country?: string[];
  genre_ids?: number[];
  adult?: boolean;
}

const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10765: 'Sci-Fi & Fantasy',
  10768: 'War & Politics',
};

let genreLookupCache: Record<string, string> = {};

const EXCLUDED_GENRE_TIDS = new Set(['101', '315', '273']);

async function loadGenres(): Promise<GenreItem[]> {
  const cached = getCached<GenreItem[]>('genres');
  if (cached) return cached;

  const raw = await fetchJson<{ results?: Array<{ tid?: string; name?: string; count?: string }> }>(
    `${API_BASE_V3}/genre`
  );
  const allClean: GenreItem[] = (raw.results || [])
    .filter((g) => g.tid && g.name)
    .map((g) => ({
      tid: String(g.tid),
      name: cleanText(g.name),
      count: Number(g.count || 0),
    }));

  const lookup: Record<string, string> = {};
  for (const g of allClean) {
    lookup[g.tid] = g.name;
  }
  genreLookupCache = lookup;

  const seenNames = new Set<string>();
  const genres = allClean
    .filter((g) => !EXCLUDED_GENRE_TIDS.has(g.tid) && g.count >= 10)
    .sort((a, b) => b.count - a.count)
    .filter((g) => {
      const key = g.name.toLowerCase();
      if (seenNames.has(key)) return false;
      seenNames.add(key);
      return true;
    });

  setCached('genres', genres, 6 * 60 * 60 * 1000);
  return genres;
}

function mapMediaItem(row: RawMediaRow): MediaItem {
  const genreIds = Array.isArray(row.genre) ? row.genre.map(String) : [];
  const genres = genreIds
    .map((gid) => genreLookupCache[gid])
    .filter((name): name is string => Boolean(name));

  return {
    id: String(row.id || ''),
    title: cleanText(row.title) || 'Untitled',
    backdropPath: cleanText(row.backdrop_path),
    releaseYear: parseReleaseYear(row.release_date),
    releaseDateRaw: cleanText(String(row.release_date ?? '')),
    mediaType: normalizeMediaType(row.media_type),
    voteAverage: normalizeRating(row.vote_average),
    country: cleanText(row.country || row.cn || ''),
    genreIds,
    genres,
    info: cleanText(row.info),
    source: 'catalog',
  };
}

function mapTmdbItem(row: TmdbMediaRow, fallbackType: MediaType = 'movie'): MediaItem {
  const mediaType: MediaType =
    row.media_type === 'tv' || (!row.media_type && fallbackType === 'tv') ? 'tv' : 'movie';
  const gids = Array.isArray(row.genre_ids) ? row.genre_ids : [];
  const genres = gids.map((id) => TMDB_GENRE_MAP[id]).filter(Boolean);
  const poster = row.poster_path ? `${TMDB_IMG_W500}${row.poster_path}` : '';
  const backdrop = row.backdrop_path ? `${TMDB_IMG_W1280}${row.backdrop_path}` : poster;
  const rawDate = row.release_date || row.first_air_date || '';

  return {
    id: String(row.id || ''),
    tmdbId: String(row.id || ''),
    title: cleanText(row.title || row.name) || 'Untitled',
    backdropPath: poster || backdrop,
    posterPath: poster,
    releaseYear: parseReleaseYear(rawDate),
    releaseDateRaw: rawDate,
    mediaType,
    voteAverage: normalizeRating(row.vote_average),
    country: row.origin_country?.[0] || (row.original_language === 'hi' ? 'India' : ''),
    language: row.original_language ? row.original_language.toUpperCase() : undefined,
    contentRating: row.adult ? '18+' : mediaType === 'tv' ? 'TV-14' : 'PG-13',
    genres,
    genreIds: gids.map(String),
    overview: cleanText(row.overview),
    source: 'tmdb',
  };
}

function mapMediaDetail(row: RawMediaRow): MediaDetail {
  const base = mapMediaItem(row);
  const durationSec = Number(row.duration || 0);
  const durationMinutes =
    Number.isFinite(durationSec) && durationSec > 60 ? Math.round(durationSec / 60) : null;

  return {
    ...base,
    contentRating: base.mediaType === 'tv' ? 'TV-14' : 'UA 13+',
    languages: base.country === 'India' ? ['Hindi', 'English'] : ['English', 'Hindi'],
    description: cleanText(row.dis) || 'No synopsis available for this title yet.',
    durationMinutes,
    trailerUrl: cleanText(row.trailer),
    seasons: Array.isArray(row.season)
      ? row.season.map((s) => ({
          se: Number(s.se || 1),
          ep: Number(s.ep || 1),
          allEp: s.allEp || '',
        }))
      : [],
    cast: Array.isArray(row.stafflist)
      ? Array.from(
          row.stafflist
            .filter((c) => c.name)
            .reduce((acc, c) => {
              const staffId = String(c.staffId || c.name);
              const existing = acc.get(staffId);
              const role = cleanText(c.character);
              if (existing) {
                if (role && !existing.character.includes(role)) {
                  existing.character = existing.character
                    ? `${existing.character} / ${role}`
                    : role;
                }
              } else {
                acc.set(staffId, {
                  staffId,
                  name: cleanText(c.name),
                  character: role,
                  avatarUrl: cleanText(c.avatarUrl),
                });
              }
              return acc;
            }, new Map<string, { staffId: string; name: string; character: string; avatarUrl: string }>())
            .values()
        ).slice(0, 16)
      : [],
    subjectId: cleanText(row.subjectid),
    tmdbId: cleanText(row.tm_id),
  };
}

function mapPager(rawPager: unknown, fallbackCount: number): PagerInfo {
  const p = (rawPager && typeof rawPager === 'object' ? rawPager : {}) as Record<string, unknown>;
  return {
    currentPage: Number(p.current_page || 0),
    itemsPerPage: Number(p.items_per_page || 30),
    totalPages: Number(p.total_pages || 1),
    totalResults: Number(p.total_results || fallbackCount),
  };
}

const NON_ENGLISH_TAG_REGEX =
  /\[(hindi|telugu|tamil|malayalam|kannada|punjabi|marathi|bengali|bhojpuri|gujarati|urdu|chinese|korean|japanese|spanish|french|cam|dual audio)\]/i;
const NON_HINDI_TAG_REGEX =
  /\[(telugu|tamil|malayalam|kannada|punjabi|marathi|bengali|bhojpuri|gujarati)\]/i;

function filterByLanguage(items: MediaItem[], mode: 'hindi' | 'english'): MediaItem[] {
  if (mode === 'hindi') {
    return items.filter((item) => !NON_HINDI_TAG_REGEX.test(item.title));
  }
  return items.filter(
    (item) =>
      !NON_ENGLISH_TAG_REGEX.test(item.title) &&
      !/\bhindi\s*dubbed\b/i.test(item.title)
  );
}

interface CollectionConfig {
  id: string;
  title: string;
  subtitle: string;
  isTopTen?: boolean;
  tmdbEndpoint?: string;
  tmdbParams?: Record<string, string>;
  tmdbFallbackType?: MediaType;
  netmirrorMode: 'trending' | 'filter';
  trendingId?: string;
  filterParams?: Record<string, string>;
  langMode?: 'hindi' | 'english';
}

const HOMEPAGE_COLLECTIONS: CollectionConfig[] = [
  {
    id: '11',
    title: 'Trending Today',
    subtitle: 'Most watched films and web series streaming right now',
    tmdbEndpoint: '/trending/all/day',
    netmirrorMode: 'trending',
    trendingId: '11',
  },
  {
    id: 'popular-movies',
    title: 'Popular Movies',
    subtitle: 'Audience favorites and blockbuster theatrical hits',
    tmdbEndpoint: '/movie/popular',
    tmdbFallbackType: 'movie',
    netmirrorMode: 'filter',
    filterParams: { type: '1', sort_by: 'rating' },
  },
  {
    id: 'bollywood-latest',
    title: 'Latest Bollywood Movies',
    subtitle: 'Fresh Hindi cinema releases straight from Mumbai',
    tmdbEndpoint: '/discover/movie',
    tmdbParams: { with_origin_country: 'IN', with_original_language: 'hi', sort_by: 'popularity.desc' },
    tmdbFallbackType: 'movie',
    netmirrorMode: 'filter',
    filterParams: { type: '1', country: 'India', sort_by: 'date' },
    langMode: 'hindi',
  },
  {
    id: '15',
    title: 'South Indian Movies in Hindi',
    subtitle: 'Telugu, Tamil, Malayalam, and Kannada action dramas in Hindi',
    netmirrorMode: 'trending',
    trendingId: '15',
  },
  {
    id: 'hindi-movies',
    title: 'Hollywood Movies in Hindi',
    subtitle: 'International action & sci-fi blockbusters dubbed in Hindi',
    netmirrorMode: 'filter',
    filterParams: { type: '1', dubbing: 'Hindi', country: 'United States', sort_by: 'date' },
    langMode: 'hindi',
  },
  {
    id: 'hindi-series',
    title: 'Hindi Web Series',
    subtitle: 'Acclaimed Hindi originals & dubbed multi-season series',
    netmirrorMode: 'filter',
    filterParams: { type: '2', dubbing: 'Hindi', sort_by: 'date' },
    langMode: 'hindi',
  },
  {
    id: 'english-series',
    title: 'English Web Series',
    subtitle: 'Original English drama, crime, thriller & sci-fi series',
    tmdbEndpoint: '/tv/popular',
    tmdbFallbackType: 'tv',
    netmirrorMode: 'filter',
    filterParams: { type: '2', country: 'United States', sort_by: 'date' },
    langMode: 'english',
  },
  {
    id: '18',
    title: 'Korean Dramas',
    subtitle: 'Seoul romance, thriller & mystery limited series',
    tmdbEndpoint: '/discover/tv',
    tmdbParams: { with_origin_country: 'KR', sort_by: 'popularity.desc' },
    tmdbFallbackType: 'tv',
    netmirrorMode: 'trending',
    trendingId: '18',
  },
  {
    id: 'anime-collection',
    title: 'Anime Collection',
    subtitle: 'Top shonen, seinen & Japanese animated series and films',
    tmdbEndpoint: '/discover/tv',
    tmdbParams: { with_genres: '16', with_origin_country: 'JP', sort_by: 'popularity.desc' },
    tmdbFallbackType: 'tv',
    netmirrorMode: 'filter',
    filterParams: { country: 'Japan', sort_by: 'rating' },
  },
  {
    id: 'top-10',
    title: 'Top 10 Movies',
    subtitle: 'Highest-rated critically acclaimed films of all time',
    isTopTen: true,
    tmdbEndpoint: '/movie/top_rated',
    tmdbFallbackType: 'movie',
    netmirrorMode: 'filter',
    filterParams: { type: '1', sort_by: 'rating' },
  },
  {
    id: 'upcoming-movies',
    title: 'Upcoming Movies',
    subtitle: 'Anticipated premieres and upcoming theatrical releases',
    tmdbEndpoint: '/movie/upcoming',
    tmdbFallbackType: 'movie',
    netmirrorMode: 'filter',
    filterParams: { type: '1', sort_by: 'date' },
  },
  {
    id: 'recently-added',
    title: 'Recently Added',
    subtitle: 'Newest movies and episodes indexed on Boflix today',
    tmdbEndpoint: '/movie/now_playing',
    tmdbFallbackType: 'movie',
    netmirrorMode: 'filter',
    filterParams: { sort_by: 'created' },
  },
];

async function fetchCollection(id: string, page = 0): Promise<BrowseResponse> {
  const cacheKey = `collection:${id}:${page}:${Boolean(getTmdbCredential())}`;
  const cached = getCached<BrowseResponse>(cacheKey);
  if (cached) return cached;

  await loadGenres().catch(() => []);

  // Legacy virtual ids compatibility
  const normalizedId = id === 'english-movies' ? 'popular-movies' : id === '9' ? 'top-10' : id;
  const cfg = HOMEPAGE_COLLECTIONS.find((c) => c.id === normalizedId);

  // If TMDB key is configured and collection defines a TMDB feed, prefer TMDB for rich metadata
  if (cfg?.tmdbEndpoint && getTmdbCredential()) {
    const tmdbPage = String(page + 1);
    const data = await tmdbFetch<{
      results?: TmdbMediaRow[];
      total_pages?: number;
      total_results?: number;
    }>(cfg.tmdbEndpoint, {
      ...(cfg.tmdbParams || {}),
      page: tmdbPage,
    });

    if (data?.results && data.results.length > 0) {
      let mapped = data.results
        .filter((r) => r.id && (r.title || r.name) && (r.poster_path || r.backdrop_path))
        .map((r, idx) => ({
          ...mapTmdbItem(r, cfg.tmdbFallbackType || 'movie'),
          rank: cfg.isTopTen && page === 0 ? idx + 1 : undefined,
        }));
      if (cfg.isTopTen && page === 0) {
        mapped = mapped.slice(0, 10);
      }
      const payload: BrowseResponse = {
        results: mapped,
        pager: {
          currentPage: page,
          itemsPerPage: mapped.length,
          totalPages: Math.min(data.total_pages || 1, 50),
          totalResults: cfg.isTopTen ? 10 : Number(data.total_results || mapped.length),
        },
      };
      setCached(cacheKey, payload, 5 * 60 * 1000);
      return payload;
    }
  }

  // Catalog API fallback / primary for NetMirror regional/Hindi collections
  if (cfg && cfg.netmirrorMode === 'filter' && cfg.filterParams) {
    const params = new URLSearchParams({
      page: String(page),
      ...cfg.filterParams,
    });
    const raw = await fetchJson<{ results?: RawMediaRow[]; pager?: unknown }>(
      `${API_BASE_V3}/movies/list/filter?${params.toString()}`
    );
    let results = (raw.results || []).map(mapMediaItem).filter((item) => item.id);
    if (cfg.langMode) {
      results = filterByLanguage(results, cfg.langMode);
    }
    if (cfg.isTopTen && page === 0) {
      results = results.slice(0, 10).map((item, idx) => ({ ...item, rank: idx + 1 }));
    }
    const payload: BrowseResponse = {
      results,
      pager: mapPager(raw.pager, results.length),
    };
    setCached(cacheKey, payload, 5 * 60 * 1000);
    return payload;
  }

  const trendingId = cfg?.trendingId || id;
  const raw = await fetchJson<{ results?: RawMediaRow[]; pager?: unknown }>(
    `${API_BASE_V3}/tranding/list?page=${page}&id=${encodeURIComponent(trendingId)}`
  );
  let results = (raw.results || []).map(mapMediaItem).filter((item) => item.id);
  if (id === 'english-movies') {
    results = filterByLanguage(results, 'english');
  }
  const payload: BrowseResponse = {
    results,
    pager: mapPager(raw.pager, results.length),
  };
  setCached(cacheKey, payload, 5 * 60 * 1000);
  return payload;
}

async function fetchTmdbDetail(mediaType: MediaType, id: string): Promise<MediaDetail | null> {
  if (!getTmdbCredential()) return null;

  interface TmdbDetailPayload {
    id?: number;
    title?: string;
    name?: string;
    tagline?: string;
    overview?: string;
    backdrop_path?: string | null;
    poster_path?: string | null;
    release_date?: string;
    first_air_date?: string;
    vote_average?: number;
    runtime?: number;
    episode_run_time?: number[];
    origin_country?: string[];
    spoken_languages?: Array<{ english_name?: string; name?: string }>;
    genres?: Array<{ id?: number; name?: string }>;
    seasons?: Array<{
      season_number?: number;
      episode_count?: number;
      name?: string;
      overview?: string;
      poster_path?: string | null;
    }>;
    credits?: {
      cast?: Array<{ id?: number; name?: string; character?: string; profile_path?: string | null }>;
      crew?: Array<{ name?: string; job?: string }>;
    };
    videos?: {
      results?: Array<{ key?: string; site?: string; type?: string; official?: boolean }>;
    };
    content_ratings?: { results?: Array<{ iso_3166_1?: string; rating?: string }> };
    release_dates?: {
      results?: Array<{ iso_3166_1?: string; release_dates?: Array<{ certification?: string }> }>;
    };
  }

  const append =
    mediaType === 'tv'
      ? 'credits,videos,content_ratings'
      : 'credits,videos,release_dates';

  const data = await tmdbFetch<TmdbDetailPayload>(`/${mediaType}/${encodeURIComponent(id)}`, {
    append_to_response: append,
  });

  if (!data?.id) return null;

  const trailer =
    data.videos?.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
    data.videos?.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
    data.videos?.results?.find((v) => v.site === 'YouTube');

  const director =
    data.credits?.crew?.find((c) => c.job === 'Director')?.name ||
    data.credits?.crew?.find((c) => c.job === 'Executive Producer')?.name;

  let contentRating = mediaType === 'tv' ? 'TV-14' : 'PG-13';
  if (mediaType === 'tv') {
    const cr =
      data.content_ratings?.results?.find((r) => r.iso_3166_1 === 'US' || r.iso_3166_1 === 'IN')
        ?.rating || data.content_ratings?.results?.[0]?.rating;
    if (cr) contentRating = cr;
  } else {
    const rd =
      data.release_dates?.results?.find((r) => r.iso_3166_1 === 'US' || r.iso_3166_1 === 'IN')
        ?.release_dates?.find((x) => x.certification)?.certification;
    if (rd) contentRating = rd;
  }

  const poster = data.poster_path ? `${TMDB_IMG_W500}${data.poster_path}` : '';
  const backdrop = data.backdrop_path ? `${TMDB_IMG_W1280}${data.backdrop_path}` : poster;
  const rawDate = data.release_date || data.first_air_date || '';

  return {
    id: String(data.id),
    tmdbId: String(data.id),
    subjectId: '',
    title: cleanText(data.title || data.name) || 'Untitled',
    tagline: cleanText(data.tagline),
    director: cleanText(director),
    contentRating,
    languages: (data.spoken_languages || [])
      .map((l) => l.english_name || l.name || '')
      .filter(Boolean)
      .slice(0, 5),
    backdropPath: backdrop || poster,
    posterPath: poster,
    releaseYear: parseReleaseYear(rawDate),
    releaseDateRaw: rawDate,
    mediaType,
    voteAverage: normalizeRating(data.vote_average),
    country: data.origin_country?.[0] || 'US',
    genreIds: (data.genres || []).map((g) => String(g.id || '')),
    genres: (data.genres || []).map((g) => g.name || '').filter(Boolean),
    description: cleanText(data.overview) || 'No synopsis available for this title yet.',
    durationMinutes:
      data.runtime || (data.episode_run_time && data.episode_run_time[0]) || null,
    trailerUrl: '',
    trailerEmbedUrl: trailer?.key
      ? `https://www.youtube.com/embed/${encodeURIComponent(trailer.key)}?autoplay=1&rel=0`
      : undefined,
    seasons: (data.seasons || [])
      .filter((s) => (s.season_number ?? 0) > 0)
      .map((s) => ({
        se: Number(s.season_number || 1),
        ep: Number(s.episode_count || 1),
        name: cleanText(s.name),
        overview: cleanText(s.overview),
        posterPath: s.poster_path ? `${TMDB_IMG_W500}${s.poster_path}` : undefined,
      })),
    cast: (data.credits?.cast || []).slice(0, 12).map((c) => ({
      staffId: String(c.id || c.name),
      name: cleanText(c.name),
      character: cleanText(c.character),
      avatarUrl: c.profile_path ? `${TMDB_IMG_W500}${c.profile_path}` : '',
    })),
    source: 'tmdb',
  };
}

async function fetchDetail(mediaType: MediaType, id: string): Promise<MediaDetail | null> {
  const cacheKey = `detail:${mediaType}:${id}:${Boolean(getTmdbCredential())}`;
  const cached = getCached<MediaDetail>(cacheKey);
  if (cached) return cached;

  await loadGenres().catch(() => []);

  // Try NetMirror catalog detail first
  const primary = await fetchJson<{ results?: RawMediaRow[] }>(
    `${API_BASE_V3}/${mediaType}/${encodeURIComponent(id)}`
  ).catch(() => ({ results: [] }));
  let row = primary.results?.[0];

  if (!row) {
    const altType: MediaType = mediaType === 'movie' ? 'tv' : 'movie';
    const fallback = await fetchJson<{ results?: RawMediaRow[] }>(
      `${API_BASE_V3}/${altType}/${encodeURIComponent(id)}`
    ).catch(() => ({ results: [] }));
    row = fallback.results?.[0];
  }

  let detail = row ? mapMediaDetail(row) : null;

  // Enrich with TMDB if credential is present
  const tmdbLookupId = detail?.tmdbId || id;
  if (getTmdbCredential() && /^\d+$/.test(tmdbLookupId)) {
    const tmdbDetail = await fetchTmdbDetail(detail?.mediaType || mediaType, tmdbLookupId);
    if (tmdbDetail) {
      if (!detail) {
        detail = tmdbDetail;
      } else {
        detail = {
          ...detail,
          director: tmdbDetail.director || detail.director,
          tagline: tmdbDetail.tagline || detail.tagline,
          contentRating: tmdbDetail.contentRating || detail.contentRating,
          languages: tmdbDetail.languages?.length ? tmdbDetail.languages : detail.languages,
          trailerEmbedUrl: tmdbDetail.trailerEmbedUrl || detail.trailerEmbedUrl,
          posterPath: tmdbDetail.posterPath || detail.posterPath,
          seasons: detail.seasons.length > 0 ? detail.seasons : tmdbDetail.seasons,
          cast: detail.cast.length > 0 ? detail.cast : tmdbDetail.cast,
        };
      }
    }
  }

  if (!detail) return null;
  setCached(cacheKey, detail, 15 * 60 * 1000);
  return detail;
}

const app = express();
app.use(express.json());

app.get('/api/netmirror/genres', async (_req, res) => {
  try {
    const genres = await loadGenres();
    res.json({ genres });
  } catch (err) {
    res.status(502).json({ error: 'Unable to load genres from catalog API', details: String(err) });
  }
});

app.get('/api/netmirror/home', async (_req, res) => {
  try {
    const hasTmdb = Boolean(getTmdbCredential());
    const cacheKey = `home:${hasTmdb}`;
    const cached = getCached<HomeCatalogResponse>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const genres = await loadGenres().catch(() => [] as GenreItem[]);

    const [catalogProbe, ...collectionResponses] = await Promise.all([
      fetchJson<{ pager?: { total_results?: number } }>(
        `${API_BASE_V3}/movies/list/filter?page=0`
      ).catch(() => ({ pager: { total_results: 120548 } })),
      ...HOMEPAGE_COLLECTIONS.map((meta) =>
        fetchCollection(meta.id, 0).catch(() => ({
          results: [],
          pager: { currentPage: 0, itemsPerPage: 12, totalPages: 0, totalResults: 0 },
        }))
      ),
    ]);

    const collections: CuratedCollection[] = HOMEPAGE_COLLECTIONS.map((meta, idx) => ({
      id: meta.id,
      title: meta.title,
      subtitle: meta.subtitle,
      isTopTen: meta.isTopTen,
      items: collectionResponses[idx]?.results || [],
      totalResults: collectionResponses[idx]?.pager.totalResults || 0,
    })).filter((c) => c.items.length > 0);

    // Build up to 5 featured spotlight items for the full-width Featured Carousel
    const trendingItems = collections[0]?.items || [];
    const currentYear = new Date().getFullYear();
    const sortedCandidates = [...trendingItems].sort((a, b) => {
      const ay = Number(a.releaseYear) || currentYear + 1;
      const by = Number(b.releaseYear) || currentYear + 1;
      const aReleased = ay <= currentYear ? 1 : 0;
      const bReleased = by <= currentYear ? 1 : 0;
      return bReleased - aReleased;
    });

    const featuredList: MediaDetail[] = [];
    for (const candidate of sortedCandidates.slice(0, 7)) {
      if (featuredList.length >= 5) break;
      const detail = await fetchDetail(candidate.mediaType, candidate.id).catch(() => null);
      if (detail && detail.backdropPath) {
        featuredList.push(detail);
      }
    }

    const payload: HomeCatalogResponse = {
      featured: featuredList[0] || null,
      featuredList,
      collections,
      genres,
      totalCatalogCount: Number(catalogProbe.pager?.total_results || 120548),
      tmdbConnected: hasTmdb,
    };

    setCached(cacheKey, payload, 5 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    res.status(502).json({ error: 'Failed to load catalog home feed', details: String(err) });
  }
});

app.get('/api/netmirror/trending', async (req, res) => {
  try {
    const typeParam = String(req.query.type || 'all').toLowerCase();
    const filterType: 'all' | 'movie' | 'tv' =
      typeParam === 'movie' || typeParam === 'tv' ? typeParam : 'all';
    const cacheKey = `trending:${filterType}:${Boolean(getTmdbCredential())}`;
    const cached = getCached<CuratedCollection>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const [page0, page1] = await Promise.all([
      fetchCollection('11', 0),
      fetchCollection('11', 1).catch(() => ({
        results: [] as MediaItem[],
        pager: { currentPage: 1, itemsPerPage: 12, totalPages: 1, totalResults: 0 },
      })),
    ]);

    const seen = new Set<string>();
    const combined: MediaItem[] = [];
    for (const item of [...page0.results, ...page1.results]) {
      if (!item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      if (filterType === 'all' || item.mediaType === filterType) {
        combined.push(item);
      }
    }

    const payload: CuratedCollection = {
      id: '11',
      title: 'Trending Today',
      subtitle: 'Most popular movies and web series streaming right now',
      items: combined,
      totalResults: page0.pager.totalResults || combined.length,
    };

    setCached(cacheKey, payload, 5 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    res.status(502).json({ error: 'Failed to load Trending Today collection', details: String(err) });
  }
});

app.get('/api/netmirror/collection/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const page = Math.max(0, Number(req.query.page || 0));
    const data = await fetchCollection(id, page);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: 'Failed to load collection', details: String(err) });
  }
});

app.get('/api/netmirror/browse', async (req, res) => {
  try {
    await loadGenres().catch(() => []);
    const page = Math.max(0, Number(req.query.page || 0));
    const type = String(req.query.type || '');
    const genreId = String(req.query.genreId || '').trim();
    const platform = String(req.query.platform || '').trim();
    const dubbing = String(req.query.dubbing || '').trim();
    const country = String(req.query.country || '').trim();
    const year = String(req.query.year || '').trim();
    const sortBy = String(req.query.sortBy || 'date').trim();

    if (type === 'anime' && getTmdbCredential()) {
      const data = await fetchCollection('anime-collection', page);
      res.json(data);
      return;
    }

    const params = new URLSearchParams();
    params.set('page', String(page));
    if (type === '1' || type === '2') {
      params.set('type', type);
    } else if (type === 'anime') {
      params.set('country', 'Japan');
    }
    if (genreId) params.append('genre_ids[]', genreId);
    if (platform) params.set('platform', platform);

    if (dubbing === 'English' && !country) {
      params.set('country', 'United States');
    } else {
      if (dubbing) params.set('dubbing', dubbing);
      if (country) params.set('country', country);
    }

    if (sortBy === 'date' || sortBy === 'created' || sortBy === 'rating') {
      params.set('sort_by', sortBy);
    }

    const raw = await fetchJson<{ results?: RawMediaRow[]; pager?: unknown }>(
      `${API_BASE_V3}/movies/list/filter?${params.toString()}`
    );
    let results = (raw.results || []).map(mapMediaItem).filter((item) => item.id);
    if (dubbing === 'Hindi') {
      results = filterByLanguage(results, 'hindi');
    } else if (dubbing === 'English') {
      results = filterByLanguage(results, 'english');
    }
    if (year && /^\d{4}$/.test(year)) {
      results = results.filter((item) => item.releaseYear === year);
    }
    res.json({
      results,
      pager: mapPager(raw.pager, results.length),
    });
  } catch (err) {
    res.status(502).json({ error: 'Failed to browse catalog', details: String(err) });
  }
});

app.get('/api/netmirror/suggest', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ results: [] });
      return;
    }
    await loadGenres().catch(() => []);
    const raw = await fetchJson<{ results?: RawMediaRow[] }>(
      `${API_BASE_V4}/suggest.php?q=${encodeURIComponent(q)}&p=12`
    );
    const results = (raw.results || []).map(mapMediaItem).filter((item) => item.id);
    res.json({ results });
  } catch (err) {
    res.status(502).json({ error: 'Search suggestion failed', details: String(err) });
  }
});

app.get('/api/netmirror/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const page = Math.max(0, Number(req.query.page || 0));
    const type = String(req.query.type || '').trim();
    const year = String(req.query.year || '').trim();
    const language = String(req.query.language || '').trim();
    const mode = String(req.query.mode || 'all').trim(); // all | title | actor

    if (!q) {
      res.json({
        results: [],
        pager: { currentPage: 0, itemsPerPage: 30, totalPages: 0, totalResults: 0 },
      });
      return;
    }

    await loadGenres().catch(() => []);

    // Actor search via TMDB when configured
    if (mode === 'actor' && getTmdbCredential()) {
      const personRes = await tmdbFetch<{ results?: Array<{ id?: number }> }>('/search/person', {
        query: q,
      });
      const personId = personRes?.results?.[0]?.id;
      if (personId) {
        const credits = await tmdbFetch<{ cast?: TmdbMediaRow[] }>(
          `/person/${personId}/combined_credits`
        );
        let mapped = (credits?.cast || [])
          .filter((c) => c.id && (c.poster_path || c.backdrop_path))
          .map((c) => mapTmdbItem(c));
        if (type === '1') mapped = mapped.filter((m) => m.mediaType === 'movie');
        if (type === '2') mapped = mapped.filter((m) => m.mediaType === 'tv');
        if (year) mapped = mapped.filter((m) => m.releaseYear === year);
        res.json({
          results: mapped.slice(0, 30),
          pager: {
            currentPage: 0,
            itemsPerPage: 30,
            totalPages: 1,
            totalResults: mapped.length,
          },
        });
        return;
      }
    }

    const encodedQuery = encodeURIComponent(q.replace(/\//g, '--slash--'));
    const params = new URLSearchParams({ page: String(page), p: '12' });
    if (type === '1' || type === '2') {
      params.set('type', type);
    }

    const raw = await fetchJson<{ results?: RawMediaRow[]; pager?: unknown }>(
      `${API_BASE_V4}/api/search2/${encodedQuery}?${params.toString()}`
    );
    let results = (raw.results || []).map(mapMediaItem).filter((item) => item.id);
    if (year && /^\d{4}$/.test(year)) {
      results = results.filter((item) => item.releaseYear === year);
    }
    if (language === 'Hindi') {
      results = results.filter((item) => /hindi/i.test(item.title) || item.country === 'India');
    } else if (language === 'English') {
      results = filterByLanguage(results, 'english');
    }
    res.json({
      results,
      pager: mapPager(raw.pager, results.length),
    });
  } catch (err) {
    res.status(502).json({ error: 'Search failed', details: String(err) });
  }
});

app.get('/api/catalog/keywords', async (_req, res) => {
  try {
    const trending = await fetchCollection('11', 0).catch(() => ({
      results: [] as MediaItem[],
      pager: { currentPage: 0, itemsPerPage: 12, totalPages: 1, totalResults: 0 },
    }));
    const fromTrending = trending.results.slice(0, 8).map((item) => item.title);
    const defaults = ['Dune', 'Stranger Things', 'Mirzapur', 'Solo Leveling', 'Pushpa', 'Squid Game'];
    const keywords = Array.from(new Set([...fromTrending, ...defaults])).slice(0, 10);
    res.json({ keywords });
  } catch {
    res.json({ keywords: ['Stranger Things', 'Mirzapur', 'Avengers', 'Squid Game', 'Solo Leveling'] });
  }
});

app.get('/api/catalog/random', async (_req, res) => {
  try {
    const pools = await Promise.all([
      fetchCollection('11', 0).catch(() => ({ results: [] as MediaItem[] })),
      fetchCollection('popular-movies', 0).catch(() => ({ results: [] as MediaItem[] })),
      fetchCollection('hindi-series', 0).catch(() => ({ results: [] as MediaItem[] })),
    ]);
    const all = pools.flatMap((p) => p.results).filter((item) => item.id && item.backdropPath);
    if (all.length === 0) {
      res.status(404).json({ error: 'No catalog titles available for random discovery.' });
      return;
    }
    const picked = all[Math.floor(Math.random() * all.length)];
    res.json({ item: picked });
  } catch (err) {
    res.status(502).json({ error: 'Random discovery failed', details: String(err) });
  }
});

app.get('/api/catalog/season-episodes', async (req, res) => {
  try {
    const tmdbId = String(req.query.tmdbId || req.query.id || '').trim();
    const season = Math.max(1, Number(req.query.season || 1));
    const count = Math.max(1, Math.min(Number(req.query.count || 10), 100));
    const backdropFallback = String(req.query.backdrop || '').trim();

    if (tmdbId && getTmdbCredential() && /^\d+$/.test(tmdbId)) {
      const tmdbSeason = await tmdbFetch<{
        episodes?: Array<{
          episode_number?: number;
          name?: string;
          overview?: string;
          still_path?: string | null;
          runtime?: number | null;
          air_date?: string;
        }>;
      }>(`/tv/${encodeURIComponent(tmdbId)}/season/${season}`);

      if (tmdbSeason?.episodes && tmdbSeason.episodes.length > 0) {
        const episodes: EpisodeInfo[] = tmdbSeason.episodes.map((ep) => ({
          episodeNumber: Number(ep.episode_number || 1),
          name: cleanText(ep.name) || `Episode ${ep.episode_number || 1}`,
          overview: cleanText(ep.overview),
          stillPath: ep.still_path ? `${TMDB_IMG_W500}${ep.still_path}` : backdropFallback,
          runtimeMinutes: ep.runtime || 45,
          airDate: ep.air_date || '',
        }));
        res.json({ season, episodes });
        return;
      }
    }

    const episodes: EpisodeInfo[] = Array.from({ length: count }, (_, idx) => ({
      episodeNumber: idx + 1,
      name: `Episode ${idx + 1}`,
      overview: `Season ${season}, Episode ${idx + 1} — Ready to stream in HD across multiple audio tracks.`,
      stillPath: backdropFallback,
      runtimeMinutes: 42,
    }));
    res.json({ season, episodes });
  } catch (err) {
    res.status(502).json({ error: 'Unable to load season episodes', details: String(err) });
  }
});

app.get('/api/netmirror/detail/:mediaType/:id', async (req, res) => {
  try {
    const mediaType: MediaType = req.params.mediaType === 'tv' ? 'tv' : 'movie';
    const { id } = req.params;

    const [detail, relatedRaw] = await Promise.all([
      fetchDetail(mediaType, id),
      fetchJson<{ results?: RawMediaRow[] }>(
        `${API_BASE_V4}/api/related/${encodeURIComponent(id)}?page=0`
      ).catch(() => ({ results: [] })),
    ]);

    if (!detail) {
      res.status(404).json({ error: 'Title not found in catalog' });
      return;
    }

    let related = (relatedRaw.results || [])
      .map(mapMediaItem)
      .filter((item) => item.id && item.id !== id)
      .slice(0, 12);

    if (related.length === 0 && getTmdbCredential() && /^\d+$/.test(detail.tmdbId || id)) {
      const tmdbRecs = await tmdbFetch<{ results?: TmdbMediaRow[] }>(
        `/${detail.mediaType}/${encodeURIComponent(detail.tmdbId || id)}/recommendations`
      );
      related = (tmdbRecs?.results || [])
        .filter((r) => r.id && (r.poster_path || r.backdrop_path))
        .map((r) => mapTmdbItem(r, detail.mediaType))
        .slice(0, 10);
    }

    if (related.length === 0) {
      const fallbackParams = new URLSearchParams({
        page: '0',
        type: detail.mediaType === 'tv' ? '2' : '1',
      });
      if (detail.genreIds[0]) {
        fallbackParams.append('genre_ids[]', detail.genreIds[0]);
      }
      const fallbackRaw = await fetchJson<{ results?: RawMediaRow[] }>(
        `${API_BASE_V3}/movies/list/filter?${fallbackParams.toString()}`
      ).catch(() => ({ results: [] }));
      related = (fallbackRaw.results || [])
        .map(mapMediaItem)
        .filter((item) => item.id && item.id !== id)
        .slice(0, 8);
    }

    res.json({ detail, related });
  } catch (err) {
    res.status(502).json({ error: 'Failed to fetch title details', details: String(err) });
  }
});

app.get('/api/netmirror/stream', async (req, res) => {
  try {
    const id = String(req.query.id || '').trim();
    const mediaType: MediaType = req.query.mediaType === 'tv' ? 'tv' : 'movie';
    const se = Math.max(1, Number(req.query.se || 1));
    const ep = Math.max(1, Number(req.query.ep || 1));
    let tmdbId = String(req.query.tmdbId || '').trim();
    let subjectId = String(req.query.subjectId || '').trim();
    let titleQuery = String(req.query.title || '').trim();

    if ((!tmdbId || !subjectId || !titleQuery) && id) {
      const detail = await fetchDetail(mediaType, id).catch(() => null);
      if (detail) {
        if (!tmdbId && detail.tmdbId) tmdbId = detail.tmdbId;
        if (!subjectId && detail.subjectId) subjectId = detail.subjectId;
        if (!titleQuery && detail.title) titleQuery = detail.title;
      }
    }

    if (!tmdbId && titleQuery) {
      const cleanTitle = titleQuery
        .replace(/\[.*?\]/g, '')
        .replace(/\(.*?\)/g, '')
        .replace(/\bS\d+(-S\d+)?\b/gi, '')
        .replace(/\bSeason\s*\d+\b/gi, '')
        .replace(/\b(Hindi\s*Dubbed|Dual\s*Audio|4K|1080p|720p|HD)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      const suggest = await fetchJson<{ results?: Array<{ id?: string | number; media_type?: string }> }>(
        `${API_BASE_V4}/suggest.php?q=${encodeURIComponent(cleanTitle)}&p=12`
      ).catch(() => ({ results: [] }));
      const matched =
        suggest.results?.find((r) => normalizeMediaType(r.media_type) === mediaType) ||
        suggest.results?.[0];
      if (matched?.id) {
        tmdbId = String(matched.id);
      }
    }

    if (!tmdbId && /^\d+$/.test(id)) {
      tmdbId = id;
    }

    if (!tmdbId) {
      res.status(404).json({ error: 'No streaming server available for this title.' });
      return;
    }

    const encodedId = encodeURIComponent(tmdbId);

    const servers = [
      {
        id: 'nxsha',
        name: 'Server 1 · NxSha Multi-Lang',
        quality: 'Multi-Audio HD',
        embedUrl:
          mediaType === 'tv'
            ? `https://web.nxsha.app/embed/tv/${encodedId}/${se}/${ep}?server=AwsPly-%5BMulti-Lang%5D`
            : `https://web.nxsha.app/embed/movie/${encodedId}?server=AwsPly-%5BMulti-Lang%5D`,
      },
      {
        id: 'vidcore',
        name: 'Server 2 · VidCore HD',
        quality: 'Fast Auto HD',
        embedUrl:
          mediaType === 'tv'
            ? `https://vidcore.io/tv/${encodedId}/${se}/${ep}?theme=e11d48&autoPlay=true`
            : `https://vidcore.io/movie/${encodedId}?theme=e11d48&autoPlay=true`,
      },
    ];

    res.json({
      tmdbId,
      subjectId,
      mediaType,
      season: se,
      episode: ep,
      directStreams: [],
      subtitles: [],
      servers,
    });
  } catch (err) {
    res.status(502).json({ error: 'Failed to initialize streaming servers', details: String(err) });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Boflix catalog server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
