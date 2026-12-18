import { Bookmark, Check, ChevronLeft, ChevronRight, Play, Shuffle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { prefetchTitle } from '../lib/api';
import { GENERATED_ASSETS } from '../lib/constants';
import type { MediaDetail, MediaItem } from '../types/media';
import { MediaImage } from './MediaImage';

interface HeroSpotlightProps {
  featured: MediaDetail | null;
  featuredList?: MediaDetail[];
  totalCatalogCount: number;
  genreCount: number;
  collectionCount: number;
  watchlistIds: Set<string>;
  onOpenDetail: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onRandomDiscovery: () => void;
}

export function HeroSpotlight({
  featured,
  featuredList = [],
  totalCatalogCount,
  genreCount,
  collectionCount,
  watchlistIds,
  onOpenDetail,
  onToggleWatchlist,
  onRandomDiscovery,
}: HeroSpotlightProps) {
  const slides = featuredList.length > 0 ? featuredList : featured ? [featured] : [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
  }, [slides.length]);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [slides.length, paused]);

  const current = slides[activeIndex] || featured;
  const isSaved = current ? watchlistIds.has(current.id) : false;
  const title = current?.title || 'Curated Cinema & Prestige Web Series';
  const typeLabel = current?.mediaType === 'tv' ? 'Web Series' : 'Feature Film';
  const metadataParts = [
    typeLabel,
    current?.releaseYear,
    current?.contentRating,
    current?.country,
    current?.voteAverage && current.voteAverage !== '—' ? `${current.voteAverage} IMDb` : null,
    current?.genres?.slice(0, 2).join(' / '),
  ].filter(Boolean);

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % slides.length);

  return (
    <section
      aria-label="Featured spotlight carousel"
      className="border-b border-zinc-200 dark:border-white/8 bg-zinc-50 dark:bg-[#09090B]"
    >
      <div className="mx-auto max-w-[1440px] px-4 pt-5 pb-8 sm:px-8 lg:px-12 lg:pt-7 lg:pb-10">
        {/* Full-Width Featured Movie Carousel */}
        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          className="relative overflow-hidden rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-900 dark:bg-[#141418] shadow-xl"
        >
          <div className="grid lg:grid-cols-12 items-stretch min-h-[430px] lg:min-h-[500px]">
            {/* Left content column */}
            <div className="relative z-10 flex flex-col justify-end p-6 sm:p-10 lg:col-span-6 lg:p-12 bg-gradient-to-t lg:bg-gradient-to-r from-[#09090B] via-[#09090B]/92 to-[#09090B]/70 lg:to-transparent">
              <div className="flex items-center gap-3 mb-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                  Featured Spotlight
                </p>
                {slides.length > 1 && (
                  <span className="font-mono text-xs text-zinc-400 tabular-nums">
                    {activeIndex + 1} / {slides.length}
                  </span>
                )}
              </div>

              <h1
                className="font-display font-bold tracking-tight text-white max-w-2xl"
                style={{ fontSize: 'clamp(1.9rem, 3.6vw, 3.25rem)', lineHeight: 1.08 }}
              >
                {title}
              </h1>

              {metadataParts.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-zinc-300 font-mono tabular-nums">
                  {metadataParts.map((part, idx) => (
                    <span key={`${part}-${idx}`} className="inline-flex items-center gap-2.5">
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-zinc-600">
                          ·
                        </span>
                      )}
                      <span>{part}</span>
                    </span>
                  ))}
                </div>
              )}

              <p className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-zinc-300 line-clamp-3">
                {current?.description ||
                  'Browse and stream over 120,000 movies, regional blockbusters, anime, and multi-season web series on Boflix.'}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {current && (
                  <>
                    <button
                      type="button"
                      onMouseEnter={() => prefetchTitle(current)}
                      onPointerDown={() => prefetchTitle(current)}
                      onClick={() => onOpenDetail(current)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-rose-500 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    >
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>Watch Now</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleWatchlist(current)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors duration-150 hover:bg-white/15 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                    >
                      {isSaved ? (
                        <Check className="h-4 w-4 text-rose-400" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{isSaved ? 'In Watchlist' : 'Watchlist'}</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={onRandomDiscovery}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-rose-500/50 hover:text-white whitespace-nowrap shrink-0"
                >
                  <Shuffle className="h-4 w-4 text-rose-400" aria-hidden="true" />
                  <span>Surprise Me</span>
                </button>
              </div>
            </div>

            {/* Right visual frame */}
            <div className="relative min-h-[240px] lg:col-span-6 lg:h-full">
              <MediaImage
                src={current?.backdropPath || GENERATED_ASSETS.heroBackdrop}
                alt={title}
                mediaType={current?.mediaType || 'movie'}
                variant="backdrop"
                className="h-full w-full object-cover transition-opacity duration-500"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#09090B] lg:via-[#09090B]/25 lg:to-transparent"
              />
            </div>
          </div>

          {/* Carousel Controls */}
          {slides.length > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous featured title"
                className="absolute left-3 top-1/2 z-20 -translate-y-1/2 hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-rose-600"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next featured title"
                className="absolute right-3 top-1/2 z-20 -translate-y-1/2 hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-rose-600"
              >
                <ChevronRight className="h-5 w-5" />
              </button>

              <div className="absolute bottom-4 right-5 z-20 flex items-center gap-1.5">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Show slide ${idx + 1}: ${s.title}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === activeIndex
                        ? 'w-7 bg-rose-500'
                        : 'w-2 bg-white/35 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {/* 4-column catalog metrics strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] px-5 py-4">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Indexed Titles</p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 dark:text-white tabular-nums">
              {totalCatalogCount.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] px-5 py-4">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Active Genres</p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 dark:text-white tabular-nums">
              {genreCount || 40}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] px-5 py-4">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Homepage Shelves</p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 dark:text-white tabular-nums">
              {collectionCount || 12}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-white/8 bg-white dark:bg-[#141418] px-5 py-4">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Audio Tracks</p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-900 dark:text-white tabular-nums">
              9 Languages
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
