import type { User } from 'firebase/auth';
import Hls from 'hls.js';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Flag,
  Heart,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Server,
  Share2,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  fetchSeasonEpisodes,
  fetchStreamServers,
  fetchTitleDetail,
} from '../lib/api';
import { GENERATED_ASSETS } from '../lib/constants';
import { isSafeHttpUrl, resetHomeSeo, updateMediaSeo } from '../lib/seo';
import { submitBrokenLinkReport } from '../lib/userSync';
import type {
  DirectStreamOption,
  EpisodeInfo,
  MediaDetail,
  MediaItem,
  SeasonInfo,
  StreamServer,
  SubtitleTrack,
  WatchHistoryItem,
} from '../types/media';
import { MediaCard } from './MediaCard';
import { MediaImage } from './MediaImage';

interface DetailModalProps {
  item: MediaItem | null;
  user: User | null;
  watchlistIds: Set<string>;
  favoriteIds: Set<string>;
  historyEntry?: WatchHistoryItem;
  onClose: () => void;
  onSelectItem: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onToggleFavorite: (item: MediaItem) => void;
  onSaveProgress: (entry: WatchHistoryItem) => void;
  onRequireAuth: () => void;
}

type TheaterMode = 'backdrop' | 'stream' | 'trailer';

function getEpisodesForSeason(seasonObj?: SeasonInfo): number[] {
  if (!seasonObj) return [1];
  if (seasonObj.allEp && seasonObj.allEp.trim()) {
    const parsed = seasonObj.allEp
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (parsed.length > 0) return parsed;
  }
  const count = Math.max(1, Math.min(seasonObj.ep || 1, 100));
  return Array.from({ length: count }, (_, idx) => idx + 1);
}

interface CustomVideoPlayerProps {
  src: string;
  proxySrc?: string;
  poster: string;
  subtitles: SubtitleTrack[];
  initialProgressSeconds?: number;
  qualities?: DirectStreamOption[];
  activeQualityIdx?: number;
  onSelectQuality?: (idx: number) => void;
  onProgress?: (currentTime: number, duration: number) => void;
  onFatalError: () => void;
}

function CustomVideoPlayer({
  src,
  proxySrc,
  poster,
  subtitles,
  initialProgressSeconds = 0,
  qualities = [],
  activeQualityIdx = 0,
  onSelectQuality,
  onProgress,
  onFatalError,
}: CustomVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const onFatalErrorRef = useRef(onFatalError);
  onFatalErrorRef.current = onFatalError;
  const [activeSrc, setActiveSrc] = useState(src);
  const triedProxyRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [activeSub, setActiveSub] = useState(subtitles[0]?.lan || 'off');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    setActiveSrc(src);
    triedProxyRef.current = false;
  }, [src, proxySrc]);

  const handleSourceFailure = () => {
    if (proxySrc && !triedProxyRef.current && activeSrc !== proxySrc) {
      triedProxyRef.current = true;
      setActiveSrc(proxySrc);
      return;
    }
    onFatalErrorRef.current();
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeSrc) return;
    const isHls = activeSrc.includes('.m3u8');

    const applyInitialSeek = () => {
      if (initialProgressSeconds > 5 && Number.isFinite(video.duration)) {
        if (initialProgressSeconds < video.duration - 15) {
          video.currentTime = initialProgressSeconds;
        }
      }
    };

    if (!isHls || video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = activeSrc;
      video.addEventListener('loadedmetadata', applyInitialSeek, { once: true });
      video.play().catch(() => setIsPlaying(false));
      return;
    }

    if (!Hls.isSupported()) {
      handleSourceFailure();
      return;
    }

    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
      startFragPrefetch: true,
      maxBufferLength: 30,
      maxMaxBufferLength: 60,
    });

    hls.loadSource(activeSrc);
    hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      applyInitialSeek();
      video.play().catch(() => setIsPlaying(false));
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) {
        hls.destroy();
        handleSourceFailure();
      }
    });

    return () => {
      hls.destroy();
    };
  }, [activeSrc]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const handleVolumeChange = (next: number) => {
    const v = videoRef.current;
    setVolume(next);
    if (v) {
      v.volume = next;
      v.muted = next === 0;
      setMuted(next === 0);
    }
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen?.();
    }
  };

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec <= 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div ref={containerRef} className="relative h-full w-full bg-black group">
      <video
        ref={videoRef}
        poster={poster}
        playsInline
        onClick={togglePlay}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          setDuration(v.duration || 0);
          onProgress?.(v.currentTime, v.duration || 0);
        }}
        onError={handleSourceFailure}
        className="h-full w-full bg-black object-contain"
      >
        {subtitles.map((sub) => (
          <track
            key={sub.lan}
            kind="subtitles"
            src={sub.url}
            srcLang={sub.lan}
            label={sub.lanName}
            default={sub.lan === activeSub}
          />
        ))}
      </video>

      {/* Responsive Player Controls Overlay */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 pb-3 pt-8 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        <input
          type="range"
          min={0}
          max={duration || 100}
          value={currentTime}
          aria-label="Seek timeline"
          onChange={(e) => {
            const val = Number(e.target.value);
            if (videoRef.current) videoRef.current.currentTime = val;
            setCurrentTime(val);
          }}
          className="w-full accent-rose-600 cursor-pointer h-1.5"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-white text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-rose-600"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              aria-label="Volume"
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              className="w-16 accent-rose-500 hidden sm:block"
            />

            <span className="font-mono tabular-nums text-zinc-300">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              className="rounded bg-black/70 border border-white/15 px-2 py-1 text-[11px] font-mono"
            >
              {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                <option key={r} value={r}>
                  {r}x
                </option>
              ))}
            </select>

            {subtitles.length > 0 && (
              <select
                aria-label="Subtitles"
                value={activeSub}
                onChange={(e) => {
                  const next = e.target.value;
                  setActiveSub(next);
                  const tracks = videoRef.current?.textTracks;
                  if (tracks) {
                    for (let i = 0; i < tracks.length; i++) {
                      tracks[i].mode = tracks[i].language === next ? 'showing' : 'disabled';
                    }
                  }
                }}
                className="rounded bg-black/70 border border-white/15 px-2 py-1 text-[11px]"
              >
                <option value="off">CC Off</option>
                {subtitles.map((s) => (
                  <option key={s.lan} value={s.lan}>
                    {s.lanName}
                  </option>
                ))}
              </select>
            )}

            {qualities.length > 1 && onSelectQuality && (
              <select
                aria-label="Video Quality"
                value={activeQualityIdx}
                onChange={(e) => onSelectQuality(Number(e.target.value))}
                className="rounded bg-black/70 border border-white/15 px-2 py-1 text-[11px] font-mono"
              >
                {qualities.map((q, idx) => (
                  <option key={q.resolution} value={idx}>
                    {q.resolution}p
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Fullscreen"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 hover:bg-rose-600"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DetailModal({
  item,
  user,
  watchlistIds,
  favoriteIds,
  historyEntry,
  onClose,
  onSelectItem,
  onToggleWatchlist,
  onToggleFavorite,
  onSaveProgress,
  onRequireAuth,
}: DetailModalProps) {
  const [detail, setDetail] = useState<MediaDetail | null>(null);
  const [related, setRelated] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [theaterMode, setTheaterMode] = useState<TheaterMode>('stream');
  const [selectedSeason, setSelectedSeason] = useState<number>(historyEntry?.season || 1);
  const [selectedEpisode, setSelectedEpisode] = useState<number>(historyEntry?.episode || 1);
  const [episodesMeta, setEpisodesMeta] = useState<EpisodeInfo[]>([]);

  const [directStreams, setDirectStreams] = useState<DirectStreamOption[]>([]);
  const [activeDirectIdx, setActiveDirectIdx] = useState<number>(0);
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);
  const [servers, setServers] = useState<StreamServer[]>([]);
  const [activeServerId, setActiveServerId] = useState<string>('nxsha');
  const [failedHlsIds, setFailedHlsIds] = useState<Set<string>>(() => new Set());
  const [streamLoading, setStreamLoading] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [shareCopied, setShareCopied] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportSent, setReportSent] = useState(false);

  const theaterRef = useRef<HTMLDivElement>(null);
  const userPickedServerRef = useRef(false);
  const lastProgressSavedAtRef = useRef(0);
  const [isCssRotated, setIsCssRotated] = useState(false);
  const [isNativeLandscapeLocked, setIsNativeLandscapeLocked] = useState(false);
  const [isPortraitViewport, setIsPortraitViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  // Dynamic SEO per movie/series open
  useEffect(() => {
    if (detail || item) {
      updateMediaSeo(detail || item!);
    }
    return () => {
      resetHomeSeo();
    };
  }, [detail, item]);

  const exitRotateMode = async () => {
    setIsCssRotated(false);
    setIsNativeLandscapeLocked(false);
    try {
      const orientationApi = screen.orientation as ScreenOrientation & { unlock?: () => void };
      orientationApi?.unlock?.();
    } catch {
      // Ignore unsupported unlock errors
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen().catch(() => {});
    }
  };

  const handleToggleRotate = async () => {
    if (isCssRotated || isNativeLandscapeLocked) {
      await exitRotateMode();
      return;
    }

    setTheaterMode('stream');
    let nativeLocked = false;

    try {
      const el = theaterRef.current;
      if (el && !document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
      }
      const orientationApi = screen.orientation as ScreenOrientation & {
        lock?: (orientation: 'landscape' | 'portrait' | 'any') => Promise<void>;
      };
      if (orientationApi && typeof orientationApi.lock === 'function') {
        await orientationApi.lock('landscape');
        nativeLocked = true;
        setIsNativeLandscapeLocked(true);
      }
    } catch {
      nativeLocked = false;
    }

    if (!nativeLocked) {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen().catch(() => {});
      }
      setIsCssRotated(true);
    }
  };

  useEffect(() => {
    const syncViewport = () => {
      setIsPortraitViewport(window.innerHeight > window.innerWidth);
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isCssRotated) {
          void exitRotateMode();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, isCssRotated, onClose]);

  useEffect(() => {
    if (!item) {
      setDetail(null);
      setRelated([]);
      setDirectStreams([]);
      setSubtitles([]);
      setServers([]);
      setEpisodesMeta([]);
      setFailedHlsIds(new Set());
      setIsCssRotated(false);
      setIsNativeLandscapeLocked(false);
      setReportOpen(false);
      setReportSent(false);
      userPickedServerRef.current = false;
      return;
    }

    let cancelled = false;
    userPickedServerRef.current = false;
    setIsCssRotated(false);
    setIsNativeLandscapeLocked(false);
    setError(null);
    setTheaterMode('stream');
    setSelectedSeason(historyEntry?.season || 1);
    setSelectedEpisode(historyEntry?.episode || 1);
    setDirectStreams([]);
    setSubtitles([]);
    setServers([]);
    setActiveServerId('');
    setFailedHlsIds(new Set());
    setActiveDirectIdx(0);
    setStreamError(null);
    setReportOpen(false);
    setReportSent(false);

    // If this is an admin-created custom entry, load directly without upstream call
    if (item.source === 'admin') {
      setDetail(item as MediaDetail);
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchTitleDetail(item.mediaType, item.id)
      .then((res) => {
        if (cancelled) return;
        setDetail(res.detail);
        setRelated(res.related);
        if (res.detail.seasons.length > 0 && !historyEntry) {
          const firstSeason = res.detail.seasons[0];
          const firstEps = getEpisodesForSeason(firstSeason);
          setSelectedSeason(firstSeason.se);
          setSelectedEpisode(firstEps[0] ?? 1);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load title details.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [item?.id, item?.mediaType]);

  // Fetch season episode thumbnails & descriptions
  useEffect(() => {
    const active = detail || item;
    if (!active || active.mediaType !== 'tv') {
      setEpisodesMeta([]);
      return;
    }
    const seasonObj = detail?.seasons.find((s) => s.se === selectedSeason) || detail?.seasons[0];
    const count = getEpisodesForSeason(seasonObj).length;
    let cancelled = false;

    fetchSeasonEpisodes({
      id: active.id,
      tmdbId: detail?.tmdbId || active.tmdbId,
      season: selectedSeason,
      count,
      backdrop: active.backdropPath,
    })
      .then((res) => {
        if (!cancelled) setEpisodesMeta(res.episodes || []);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [detail?.id, item?.id, selectedSeason]);

  // Save Continue Watching & Recently Watched entry whenever a title or episode opens
  useEffect(() => {
    if (!item) return;
    onSaveProgress({
      ...item,
      season: selectedSeason,
      episode: selectedEpisode,
      progressSeconds: historyEntry?.progressSeconds || 60,
      durationSeconds: historyEntry?.durationSeconds || 2400,
      watchedAtMs: Date.now(),
    });
  }, [item?.id, item?.mediaType, selectedSeason, selectedEpisode]);

  // Resolve streaming servers (preserving verified non-sandboxed NxSha + VidCore + custom admin links)
  useEffect(() => {
    if (!item) return;

    const customList = (item.customStreams || []).filter((c) => isSafeHttpUrl(c.embedUrl));
    if (item.source === 'admin' && customList.length > 0) {
      setServers(customList);
      setActiveServerId(customList[0].id);
      setStreamLoading(false);
      return;
    }

    let cancelled = false;
    setStreamLoading(true);
    setStreamError(null);
    setActiveDirectIdx(0);
    setFailedHlsIds(new Set());

    fetchStreamServers({
      id: item.id,
      tmdbId: item.tmdbId,
      title: item.title,
      mediaType: item.mediaType,
      season: selectedSeason,
      episode: selectedEpisode,
    })
      .then((res) => {
        if (cancelled) return;
        const mergedServers = [...customList, ...(res.servers || [])];
        const nextDirect = res.directStreams || [];
        setDirectStreams(nextDirect);
        setSubtitles(res.subtitles || []);
        setServers(mergedServers);

        const firstHlsServer = mergedServers.find((s) => Boolean(s.hlsUrl));
        const preferredDefault =
          firstHlsServer?.id ||
          mergedServers[0]?.id ||
          (nextDirect.length > 0 ? 'original' : '');

        setActiveServerId((prev) => {
          if (userPickedServerRef.current) {
            if (prev === 'original' && nextDirect.length > 0) return prev;
            if (mergedServers.some((s) => s.id === prev)) return prev;
          }
          return preferredDefault;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          if (customList.length > 0) {
            setServers(customList);
            setActiveServerId(customList[0].id);
          } else {
            setStreamError(err instanceof Error ? err.message : 'Streaming servers unavailable.');
          }
        }
      })
      .finally(() => {
        if (!cancelled) setStreamLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [item?.id, item?.mediaType, item?.title, selectedSeason, selectedEpisode]);

  if (!item) return null;

  const active = detail || item;
  const isSaved = watchlistIds.has(active.id);
  const isFav = favoriteIds.has(active.id);
  const activeSeasonObj = detail?.seasons.find((s) => s.se === selectedSeason) || detail?.seasons[0];
  const episodeNumbers = getEpisodesForSeason(activeSeasonObj);

  const hasOriginalDirect = directStreams.length > 0;
  const activeDirectStream = directStreams[activeDirectIdx] || directStreams[0] || null;
  const isUsingOriginal = activeServerId === 'original' && hasOriginalDirect;
  const activeEmbedServer = servers.find((s) => s.id === activeServerId) || servers[0] || null;

  const currentEpisodeIndex = episodeNumbers.indexOf(selectedEpisode);
  const prevEpisode = currentEpisodeIndex > 0 ? episodeNumbers[currentEpisodeIndex - 1] : null;
  const nextEpisode =
    currentEpisodeIndex >= 0 && currentEpisodeIndex + 1 < episodeNumbers.length
      ? episodeNumbers[currentEpisodeIndex + 1]
      : null;

  const metadataParts = [
    active.mediaType === 'tv' ? 'Web Series' : 'Movie',
    active.releaseYear,
    detail?.contentRating || active.contentRating,
    active.country,
    detail?.durationMinutes ? `${detail.durationMinutes} min` : null,
    active.voteAverage && active.voteAverage !== '—' ? `${active.voteAverage} IMDb` : null,
  ].filter(Boolean);

  const hasTrailer = Boolean(
    (detail?.trailerEmbedUrl && isSafeHttpUrl(detail.trailerEmbedUrl)) ||
      (detail?.trailerUrl && isSafeHttpUrl(detail.trailerUrl))
  );

  const handleShare = async () => {
    const shareText = `Watch ${active.title} on Boflix`;
    try {
      if (navigator.share) {
        await navigator.share({ title: active.title, text: shareText, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2500);
      }
    } catch {
      // Ignore user cancel
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      onRequireAuth();
      return;
    }
    if (!reportReason.trim()) return;
    setReportBusy(true);
    try {
      await submitBrokenLinkReport(user.uid, {
        mediaId: active.id,
        mediaType: active.mediaType,
        title: active.title,
        serverId: activeEmbedServer?.id || 'player',
        season: active.mediaType === 'tv' ? selectedSeason : undefined,
        episode: active.mediaType === 'tv' ? selectedEpisode : undefined,
        reason: reportReason,
      });
      setReportSent(true);
      setReportReason('');
    } finally {
      setReportBusy(false);
    }
  };

  const handleVideoProgress = (sec: number, dur: number) => {
    const now = Date.now();
    if (now - lastProgressSavedAtRef.current < 8000) return;
    lastProgressSavedAtRef.current = now;
    onSaveProgress({
      ...active,
      season: selectedSeason,
      episode: selectedEpisode,
      progressSeconds: Math.round(sec),
      durationSeconds: Math.round(dur),
      watchedAtMs: now,
    });
  };

  const startStreaming = () => {
    setTheaterMode('stream');
    theaterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={active.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[94vh] w-full max-w-[1080px] flex-col overflow-hidden rounded-2xl border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#0E0E12] shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close detail view"
          className="absolute right-4 top-4 z-20 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-black/70 text-zinc-200 transition-colors hover:bg-black hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="overflow-y-auto">
          {/* Theater Video Player Stage */}
          <div
            ref={theaterRef}
            className={
              isCssRotated
                ? 'fixed inset-0 z-[90] bg-black overflow-hidden'
                : 'relative aspect-video w-full bg-black overflow-hidden border-b border-zinc-200 dark:border-white/8'
            }
          >
            <div
              className={
                isCssRotated && isPortraitViewport
                  ? 'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 w-[100dvh] h-[100dvw] bg-black overflow-hidden'
                  : 'relative h-full w-full bg-black overflow-hidden'
              }
            >
              {isCssRotated && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void exitRotateMode();
                  }}
                  aria-label="Exit landscape rotation"
                  className="absolute right-3 top-3 z-30 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 bg-black/75 px-3 text-xs font-medium text-white backdrop-blur-sm hover:bg-rose-600"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Exit Rotate</span>
                </button>
              )}

              {theaterMode === 'stream' ? (
                streamLoading ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#09090B] text-zinc-300">
                    <Loader2 className="h-8 w-8 animate-spin text-rose-500" />
                    <p className="text-sm font-medium">Connecting stream server...</p>
                  </div>
                ) : isUsingOriginal && activeDirectStream ? (
                  <CustomVideoPlayer
                    key={`orig-${active.id}-${selectedSeason}-${selectedEpisode}-${activeDirectStream.url}`}
                    src={activeDirectStream.url}
                    poster={active.backdropPath || GENERATED_ASSETS.heroBackdrop}
                    subtitles={subtitles}
                    initialProgressSeconds={historyEntry?.progressSeconds}
                    qualities={directStreams}
                    activeQualityIdx={activeDirectIdx}
                    onSelectQuality={setActiveDirectIdx}
                    onProgress={handleVideoProgress}
                    onFatalError={() => {
                      if (activeDirectIdx + 1 < directStreams.length) {
                        setActiveDirectIdx(activeDirectIdx + 1);
                      }
                    }}
                  />
                ) : activeEmbedServer ? (
                  activeEmbedServer.hlsUrl && !failedHlsIds.has(activeEmbedServer.id) ? (
                    <CustomVideoPlayer
                      key={`hls-${activeEmbedServer.id}-${active.id}-${selectedSeason}-${selectedEpisode}`}
                      src={activeEmbedServer.hlsUrl}
                      proxySrc={activeEmbedServer.hlsProxyUrl}
                      poster={active.backdropPath || GENERATED_ASSETS.heroBackdrop}
                      subtitles={subtitles}
                      initialProgressSeconds={historyEntry?.progressSeconds}
                      onProgress={handleVideoProgress}
                      onFatalError={() => {
                        const failedId = activeEmbedServer.id;
                        setFailedHlsIds((prev) => {
                          const next = new Set(prev);
                          next.add(failedId);
                          return next;
                        });
                      }}
                    />
                  ) : (
                    <iframe
                      key={`${activeEmbedServer.id}-${active.id}-${selectedSeason}-${selectedEpisode}`}
                      src={activeEmbedServer.embedUrl}
                      title={`${active.title} — ${activeEmbedServer.name}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen; screen-wake-lock"
                      allowFullScreen
                      loading="eager"
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="h-full w-full border-0 bg-black"
                    />
                  )
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#09090B] p-6 text-center">
                    <p className="text-sm font-medium text-rose-300">
                      {streamError || 'No streaming server available for this title.'}
                    </p>
                    {hasTrailer && (
                      <button
                        type="button"
                        onClick={() => setTheaterMode('trailer')}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Play Official Trailer</span>
                      </button>
                    )}
                  </div>
                )
              ) : theaterMode === 'trailer' && hasTrailer ? (
                detail?.trailerEmbedUrl && isSafeHttpUrl(detail.trailerEmbedUrl) ? (
                  <iframe
                    src={detail.trailerEmbedUrl}
                    title={`${active.title} Official Trailer`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="h-full w-full border-0 bg-black"
                  />
                ) : (
                  <CustomVideoPlayer
                    src={detail!.trailerUrl}
                    poster={detail?.backdropPath || GENERATED_ASSETS.heroBackdrop}
                    subtitles={[]}
                    onFatalError={() => setTheaterMode('backdrop')}
                  />
                )
              ) : (
                <>
                  <MediaImage
                    src={active.backdropPath}
                    alt={active.title}
                    mediaType={active.mediaType}
                    variant="backdrop"
                    className="h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E0E12] via-[#0E0E12]/40 to-transparent"
                  />
                  <button
                    type="button"
                    onClick={startStreaming}
                    aria-label={`Play ${active.title}`}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex h-16 w-16 items-center justify-center rounded-full bg-rose-600/95 text-white shadow-xl transition-transform hover:scale-105 hover:bg-rose-500"
                  >
                    <Play className="h-7 w-7 fill-current ml-0.5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Server Switcher + Prev/Next Episode Controls */}
          <div className="border-b border-zinc-200 dark:border-white/8 bg-zinc-100 dark:bg-[#141418] px-5 py-3.5 sm:px-8">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <Server className="h-4 w-4 text-rose-500 shrink-0" aria-hidden="true" />
                  <span>
                    {active.mediaType === 'tv'
                      ? `Servers · S${String(selectedSeason).padStart(2, '0')} E${String(
                          selectedEpisode
                        ).padStart(2, '0')}`
                      : 'Verified Servers'}
                  </span>
                </div>

                {active.mediaType === 'tv' && (
                  <div className="flex items-center gap-1.5 lg:hidden">
                    {prevEpisode !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEpisode(prevEpisode);
                          setTheaterMode('stream');
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-zinc-300 dark:border-white/15 px-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span>Prev</span>
                      </button>
                    )}
                    {nextEpisode !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEpisode(nextEpisode);
                          setTheaterMode('stream');
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-600/15 px-2.5 text-xs font-medium text-rose-600 dark:text-rose-200"
                      >
                        <span>Next Ep</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {servers.map((srv) => {
                  const isActive =
                    theaterMode === 'stream' && !isUsingOriginal && activeEmbedServer?.id === srv.id;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => {
                        userPickedServerRef.current = true;
                        setActiveServerId(srv.id);
                        setTheaterMode('stream');
                      }}
                      className={`min-h-[36px] rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-rose-600 text-white'
                          : 'border border-zinc-300 dark:border-white/10 bg-white dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 hover:border-rose-500/50'
                      }`}
                    >
                      {srv.name}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => void handleToggleRotate()}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    isCssRotated || isNativeLandscapeLocked
                      ? 'bg-rose-600 text-white'
                      : 'border border-zinc-300 dark:border-white/10 bg-white dark:bg-[#09090B] text-zinc-700 dark:text-zinc-200 hover:border-rose-500/50'
                  }`}
                >
                  {isCssRotated || isNativeLandscapeLocked ? (
                    <RotateCcw className="h-3.5 w-3.5" />
                  ) : (
                    <RotateCw className="h-3.5 w-3.5" />
                  )}
                  <span>{isCssRotated || isNativeLandscapeLocked ? 'Portrait' : 'Rotate'}</span>
                </button>

                {active.mediaType === 'tv' && prevEpisode !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEpisode(prevEpisode);
                      setTheaterMode('stream');
                    }}
                    className="hidden lg:inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-rose-500/50"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Prev Ep ({prevEpisode})</span>
                  </button>
                )}

                {active.mediaType === 'tv' && nextEpisode !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEpisode(nextEpisode);
                      setTheaterMode('stream');
                    }}
                    className="hidden lg:inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-600/15 px-3 text-xs font-medium text-rose-700 dark:text-rose-200 hover:bg-rose-600/25"
                  >
                    <span>Next Ep ({nextEpisode})</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Rich Movie & Series Details Header with Poster + Backdrop Metadata */}
          <div className="p-6 sm:p-8 space-y-8">
            <div className="flex flex-col gap-6 sm:flex-row">
              <div className="hidden sm:block w-36 md:w-44 shrink-0 overflow-hidden rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-200 dark:bg-zinc-900 shadow-lg">
                <MediaImage
                  src={detail?.posterPath || active.posterPath || active.backdropPath}
                  alt={active.title}
                  mediaType={active.mediaType}
                  variant="poster"
                  className="h-full w-full object-cover aspect-[2/3]"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-4">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
                    {active.title}
                  </h2>
                  {detail?.tagline && (
                    <p className="mt-1 text-sm italic text-zinc-500 dark:text-zinc-400">
                      {detail.tagline}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 tabular-nums">
                    {metadataParts.map((part, idx) => (
                      <span key={`${part}-${idx}`} className="inline-flex items-center gap-2.5">
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
                            ·
                          </span>
                        )}
                        <span>{part}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={startStreaming}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-rose-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      {historyEntry && historyEntry.progressSeconds > 60 && theaterMode !== 'stream'
                        ? active.mediaType === 'tv'
                          ? `Resume S${selectedSeason} · E${selectedEpisode}`
                          : 'Resume Movie'
                        : active.mediaType === 'tv'
                          ? `Watch S${selectedSeason} · E${selectedEpisode}`
                          : 'Watch Movie'}
                    </span>
                  </button>

                  {hasTrailer && (
                    <button
                      type="button"
                      onClick={() =>
                        setTheaterMode((prev) => (prev === 'trailer' ? 'backdrop' : 'trailer'))
                      }
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-zinc-300 dark:border-white/15 bg-zinc-100 dark:bg-white/5 px-4 text-sm font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-white/10 whitespace-nowrap"
                    >
                      <Film className="h-4 w-4" />
                      <span>{theaterMode === 'trailer' ? 'Close Trailer' : 'Official Trailer'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleWatchlist(active)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-zinc-300 dark:border-white/15 bg-zinc-100 dark:bg-white/5 px-4 text-sm font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-white/10 whitespace-nowrap"
                  >
                    {isSaved ? <Check className="h-4 w-4 text-rose-500" /> : <Bookmark className="h-4 w-4" />}
                    <span>{isSaved ? 'Watchlisted' : 'Watchlist'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(active)}
                    aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 text-sm font-medium whitespace-nowrap transition-colors ${
                      isFav
                        ? 'border-rose-500/50 bg-rose-600/15 text-rose-600 dark:text-rose-300'
                        : 'border-zinc-300 dark:border-white/15 bg-zinc-100 dark:bg-white/5 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-white/10'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                    <span>{isFav ? 'Favorited' : 'Favorite'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-zinc-300 dark:border-white/15 bg-zinc-100 dark:bg-white/5 px-3.5 text-sm font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-white/10"
                  >
                    <Share2 className="h-4 w-4" />
                    <span>{shareCopied ? 'Link Copied' : 'Share'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReportOpen((prev) => !prev)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-white/15 bg-zinc-100 dark:bg-white/5 px-3.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-rose-500/50"
                  >
                    <Flag className="h-3.5 w-3.5 text-rose-500" />
                    <span>Report Link</span>
                  </button>
                </div>

                {/* Broken-Link Report Form */}
                {reportOpen && (
                  <form
                    onSubmit={handleReportSubmit}
                    className="rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#141418] p-4 space-y-3"
                  >
                    {reportSent ? (
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        Report submitted to the Boflix Admin Dashboard. Thank you for helping keep streams reliable.
                      </p>
                    ) : (
                      <>
                        <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                          Report Broken Stream ({activeEmbedServer?.name || 'Player'})
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            required
                            minLength={3}
                            value={reportReason}
                            onChange={(e) => setReportReason(e.target.value)}
                            placeholder="Describe the issue (e.g. buffering, wrong audio, dead server)..."
                            className="h-10 flex-1 rounded-lg border border-zinc-300 dark:border-white/12 bg-white dark:bg-[#09090B] px-3 text-xs text-zinc-900 dark:text-white"
                          />
                          <button
                            type="submit"
                            disabled={reportBusy}
                            className="min-h-[40px] rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                          >
                            {reportBusy ? 'Sending...' : 'Submit Report'}
                          </button>
                        </div>
                      </>
                    )}
                  </form>
                )}

                {loading ? (
                  <div className="space-y-3 pt-2">
                    <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                    <div className="h-4 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                  </div>
                ) : error ? (
                  <p className="text-sm text-rose-500">{error}</p>
                ) : (
                  <div className="space-y-2.5 text-sm">
                    <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">
                      {detail?.description || active.overview}
                    </p>
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                      {detail?.director && (
                        <span>
                          <strong className="text-zinc-900 dark:text-zinc-200">Director:</strong>{' '}
                          {detail.director}
                        </span>
                      )}
                      {detail?.genres && detail.genres.length > 0 && (
                        <span>
                          <strong className="text-zinc-900 dark:text-zinc-200">Genres:</strong>{' '}
                          {detail.genres.join(' · ')}
                        </span>
                      )}
                      {detail?.languages && detail.languages.length > 0 && (
                        <span>
                          <strong className="text-zinc-900 dark:text-zinc-200">Audio:</strong>{' '}
                          {detail.languages.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Web Series Seasons & Detailed Episode Cards */}
            {detail?.mediaType === 'tv' && detail.seasons.length > 0 && (
              <div className="border-t border-zinc-200 dark:border-white/8 pt-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <Tv className="h-4 w-4 text-rose-500" aria-hidden="true" />
                    <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-white">
                      Seasons &amp; Episodes
                    </h3>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {detail.seasons.map((season, idx) => (
                      <button
                        key={`season-${season.se}-${idx}`}
                        type="button"
                        onClick={() => {
                          const eps = getEpisodesForSeason(season);
                          setSelectedSeason(season.se);
                          setSelectedEpisode(eps[0] ?? 1);
                        }}
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-mono font-medium whitespace-nowrap transition-colors ${
                          selectedSeason === season.se
                            ? 'bg-rose-600 text-white'
                            : 'border border-zinc-300 dark:border-white/10 bg-zinc-100 dark:bg-[#141418] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-white/10'
                        }`}
                      >
                        Season {season.se} ({getEpisodesForSeason(season).length} eps)
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {episodeNumbers.map((epNum) => {
                    const isSelected = selectedEpisode === epNum;
                    const epMeta = episodesMeta.find((e) => e.episodeNumber === epNum);
                    return (
                      <button
                        key={`ep-${selectedSeason}-${epNum}`}
                        type="button"
                        onClick={() => {
                          setSelectedEpisode(epNum);
                          startStreaming();
                        }}
                        className={`group flex gap-3 rounded-xl border p-2.5 text-left transition-all ${
                          isSelected
                            ? 'border-rose-500 bg-rose-600/12 dark:bg-rose-600/15'
                            : 'border-zinc-200 dark:border-white/8 bg-zinc-50 dark:bg-[#141418] hover:border-rose-500/40'
                        }`}
                      >
                        <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                          <MediaImage
                            src={epMeta?.stillPath || active.backdropPath}
                            alt={epMeta?.name || `Episode ${epNum}`}
                            mediaType="tv"
                            variant="backdrop"
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-80 group-hover:opacity-100">
                            <Play className="h-5 w-5 text-white fill-current" />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                              S{String(selectedSeason).padStart(2, '0')} · E
                              {String(epNum).padStart(2, '0')}
                            </span>
                            {epMeta?.runtimeMinutes && (
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500 tabular-nums">
                                <Clock className="h-3 w-3" />
                                {epMeta.runtimeMinutes}m
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-display text-xs font-semibold text-zinc-900 dark:text-white line-clamp-1">
                            {epMeta?.name || `Episode ${epNum}`}
                          </p>
                          <p className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">
                            {epMeta?.overview ||
                              `Stream Season ${selectedSeason} Episode ${epNum} in HD.`}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cast & Crew */}
            {detail?.cast && detail.cast.length > 0 && (
              <div className="border-t border-zinc-200 dark:border-white/8 pt-6">
                <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-white mb-4">
                  Cast &amp; Credits
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {detail.cast.slice(0, 8).map((person, idx) => (
                    <div
                      key={`${person.staffId}-${idx}`}
                      className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-white/8 bg-zinc-50 dark:bg-[#141418] p-2.5"
                    >
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-900">
                        {person.avatarUrl ? (
                          <MediaImage
                            src={person.avatarUrl}
                            alt={person.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center font-display text-sm font-semibold text-zinc-500">
                            {person.name.charAt(0)}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {person.name}
                        </p>
                        {person.character && (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {person.character}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Similar Recommendations */}
            {related.length > 0 && (
              <div className="border-t border-zinc-200 dark:border-white/8 pt-6">
                <h3 className="font-display text-lg font-semibold text-zinc-900 dark:text-white mb-4">
                  Similar Titles
                </h3>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {related.slice(0, 4).map((rel, idx) => (
                    <MediaCard
                      key={`related-${rel.id}-${idx}`}
                      item={rel}
                      isSaved={watchlistIds.has(rel.id)}
                      isFavorite={favoriteIds.has(rel.id)}
                      onSelect={onSelectItem}
                      onToggleWatchlist={onToggleWatchlist}
                      onToggleFavorite={onToggleFavorite}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
