export type MediaType = 'movie' | 'tv';

export interface GenreItem {
  tid: string;
  name: string;
  count: number;
}

export interface CustomStreamLink {
  id: string;
  name: string;
  quality: string;
  embedUrl: string;
  hlsUrl?: string;
}

export interface EpisodeInfo {
  episodeNumber: number;
  name: string;
  overview?: string;
  stillPath?: string;
  runtimeMinutes?: number | null;
  airDate?: string;
}

export interface SeasonInfo {
  se: number;
  ep: number;
  allEp?: string;
  name?: string;
  overview?: string;
  posterPath?: string;
  episodes?: EpisodeInfo[];
}

export interface MediaItem {
  id: string;
  title: string;
  backdropPath: string;
  posterPath?: string;
  releaseYear: string;
  releaseDateRaw: string;
  mediaType: MediaType;
  voteAverage: string;
  country: string;
  language?: string;
  contentRating?: string;
  genres: string[];
  genreIds: string[];
  info?: string;
  overview?: string;
  tmdbId?: string;
  rank?: number;
  featured?: boolean;
  published?: boolean;
  customStreams?: CustomStreamLink[];
  source?: 'catalog' | 'tmdb' | 'admin';
}

export interface CastMember {
  staffId: string;
  name: string;
  character: string;
  avatarUrl: string;
}

export interface MediaDetail extends MediaItem {
  description: string;
  tagline?: string;
  director?: string;
  languages?: string[];
  durationMinutes: number | null;
  trailerUrl: string;
  trailerEmbedUrl?: string;
  seasons: SeasonInfo[];
  cast: CastMember[];
  subjectId: string;
  tmdbId: string;
}

export interface CuratedCollection {
  id: string;
  title: string;
  subtitle: string;
  items: MediaItem[];
  totalResults: number;
  isTopTen?: boolean;
}

export interface PagerInfo {
  currentPage: number;
  itemsPerPage: number;
  totalPages: number;
  totalResults: number;
}

export interface BrowseResponse {
  results: MediaItem[];
  pager: PagerInfo;
}

export interface HomeCatalogResponse {
  featured: MediaDetail | null;
  featuredList: MediaDetail[];
  collections: CuratedCollection[];
  genres: GenreItem[];
  totalCatalogCount: number;
  tmdbConnected?: boolean;
}

export interface BrowseFilters {
  page?: number;
  type?: 'all' | '1' | '2' | 'anime';
  genreId?: string;
  platform?: string;
  dubbing?: string;
  country?: string;
  year?: string;
  sortBy?: 'date' | 'created' | 'rating';
}

export interface DirectStreamOption {
  resolution: string;
  url: string;
  format: string;
  size?: string;
}

export interface SubtitleTrack {
  lan: string;
  lanName: string;
  url: string;
}

export interface StreamServer {
  id: string;
  name: string;
  quality: string;
  embedUrl: string;
  hlsUrl?: string;
  hlsProxyUrl?: string;
}

export interface StreamResponse {
  tmdbId: string;
  subjectId: string;
  mediaType: MediaType;
  season: number;
  episode: number;
  directStreams: DirectStreamOption[];
  subtitles: SubtitleTrack[];
  servers: StreamServer[];
}

export interface WatchHistoryItem extends MediaItem {
  season: number;
  episode: number;
  progressSeconds: number;
  durationSeconds: number;
  watchedAtMs: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  mediaId?: string;
  mediaType?: MediaType;
  read: boolean;
  createdAtMs: number;
}

export interface BrokenLinkReportItem {
  id: string;
  reporterId: string;
  mediaId: string;
  mediaType: MediaType;
  title: string;
  serverId?: string;
  season?: number;
  episode?: number;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAtMs: number;
}
