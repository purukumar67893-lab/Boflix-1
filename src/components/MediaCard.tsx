import { Bookmark, Check, Heart } from 'lucide-react';
import { prefetchTitle } from '../lib/api';
import type { MediaItem } from '../types/media';
import { MediaImage } from './MediaImage';

interface MediaCardProps {
  item: MediaItem;
  isSaved: boolean;
  isFavorite?: boolean;
  rank?: number;
  progressPercent?: number;
  onSelect: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onToggleFavorite?: (item: MediaItem) => void;
}

export function MediaCard({
  item,
  isSaved,
  isFavorite = false,
  rank,
  progressPercent,
  onSelect,
  onToggleWatchlist,
  onToggleFavorite,
}: MediaCardProps) {
  const typeLabel = item.mediaType === 'tv' ? 'Series' : 'Movie';
  const metaItems = [
    typeLabel,
    item.releaseYear,
    item.voteAverage && item.voteAverage !== '—' ? item.voteAverage : null,
  ].filter(Boolean);

  return (
    <article
      onMouseEnter={() => prefetchTitle(item)}
      onPointerDown={() => prefetchTitle(item)}
      className="group relative flex flex-col"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-200 dark:bg-[#141418] transition-all duration-200 ease-out group-hover:-translate-y-1 group-hover:shadow-lg group-hover:shadow-black/25 dark:group-hover:border-rose-500/40">
        <button
          type="button"
          onClick={() => onSelect(item)}
          className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          aria-label={`Play ${item.title}`}
        >
          <MediaImage
            src={item.posterPath || item.backdropPath}
            alt={item.title}
            mediaType={item.mediaType}
            variant="poster"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent"
          />
        </button>

        {/* Top-10 or Rank Badge */}
        {typeof rank === 'number' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded-md border border-white/20 bg-black/80 px-2 py-0.5 font-mono text-xs font-bold text-white tabular-nums backdrop-blur-sm"
          >
            #{String(rank).padStart(2, '0')}
          </span>
        )}

        {/* Quick Actions: Watchlist + Favorite */}
        <div className="absolute top-2 right-2 flex items-center gap-1.5">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(item);
              }}
              aria-label={
                isFavorite
                  ? `Remove ${item.title} from favorites`
                  : `Add ${item.title} to favorites`
              }
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                isFavorite
                  ? 'border-rose-500/60 bg-rose-600/95 text-white'
                  : 'border-white/15 bg-black/65 text-zinc-200 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 hover:bg-black/85'
              }`}
            >
              <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchlist(item);
            }}
            aria-label={
              isSaved ? `Remove ${item.title} from watchlist` : `Save ${item.title} to watchlist`
            }
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
              isSaved
                ? 'border-rose-500/60 bg-rose-600/95 text-white'
                : 'border-white/15 bg-black/65 text-zinc-200 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 hover:bg-black/85'
            }`}
          >
            {isSaved ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </button>
        </div>

        {/* Bottom rating & certification overlay */}
        <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
          {item.voteAverage && item.voteAverage !== '—' ? (
            <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums">
              {item.voteAverage} IMDb
            </span>
          ) : (
            <span />
          )}
          {item.contentRating && (
            <span className="rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-200 border border-white/15">
              {item.contentRating}
            </span>
          )}
        </div>

        {/* Continue watching progress bar */}
        {typeof progressPercent === 'number' && progressPercent > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <div
              className="h-full bg-rose-500 transition-all"
              style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      {/* Unboxed title & metadata below poster */}
      <div className="mt-2.5 px-0.5">
        <button
          type="button"
          onClick={() => onSelect(item)}
          className="text-left font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-rose-600 dark:hover:text-rose-400 transition-colors line-clamp-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
        >
          {item.title}
        </button>

        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 font-mono tabular-nums truncate">
          {metaItems.map((meta, idx) => (
            <span key={`${meta}-${idx}`} className="inline-flex items-center gap-1.5">
              {idx > 0 && (
                <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
                  ·
                </span>
              )}
              <span>{meta}</span>
            </span>
          ))}
          {item.country && (
            <span className="inline-flex items-center gap-1.5 truncate font-sans">
              <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
                ·
              </span>
              <span className="truncate">{item.country}</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
