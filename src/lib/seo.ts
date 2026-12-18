import type { MediaDetail, MediaItem } from '../types/media';

const DEFAULT_TITLE = 'Boflix – Stream Movies, Anime & Prestige Web Series';
const DEFAULT_DESC =
  'Discover and stream trending movies, Bollywood, South Indian Hindi dubbed, K-dramas, anime, and prestige web series on Boflix.';

export function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function setMetaTag(selector: string, content: string): void {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) el.content = content;
}

function setJsonLd(payload: Record<string, unknown>): void {
  let script = document.getElementById('boflix-dynamic-ld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'boflix-dynamic-ld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function updateMediaSeo(item: MediaItem | MediaDetail): void {
  if (typeof document === 'undefined') return;
  const year = item.releaseYear ? ` (${item.releaseYear})` : '';
  const typeLabel = item.mediaType === 'tv' ? 'Web Series' : 'Movie';
  const title = `${item.title}${year} – Watch ${typeLabel} on Boflix`;
  const detailDesc =
    'description' in item && item.description
      ? item.description
      : item.overview || `Watch ${item.title}${year} in HD across multiple audio tracks on Boflix.`;
  const desc = detailDesc.slice(0, 160);

  document.title = title;
  setMetaTag('meta[name="description"]', desc);
  setMetaTag('meta[property="og:title"]', title);
  setMetaTag('meta[property="og:description"]', desc);
  setMetaTag('meta[name="twitter:title"]', title);
  setMetaTag('meta[name="twitter:description"]', desc);

  setJsonLd({
    '@context': 'https://schema.org',
    '@type': item.mediaType === 'tv' ? 'TVSeries' : 'Movie',
    name: item.title,
    datePublished: item.releaseYear || undefined,
    genre: item.genres?.slice(0, 4),
    image: isSafeHttpUrl(item.backdropPath) ? item.backdropPath : undefined,
    description: desc,
    aggregateRating:
      item.voteAverage && item.voteAverage !== '—'
        ? {
            '@type': 'AggregateRating',
            ratingValue: item.voteAverage,
            bestRating: '10',
            ratingCount: 100,
          }
        : undefined,
  });
}

export function resetHomeSeo(): void {
  if (typeof document === 'undefined') return;
  document.title = DEFAULT_TITLE;
  setMetaTag('meta[name="description"]', DEFAULT_DESC);
  setMetaTag('meta[property="og:title"]', 'Boflix – Stream Movies, Anime & Web Series');
  setMetaTag('meta[property="og:description"]', DEFAULT_DESC);
  setMetaTag('meta[name="twitter:title"]', 'Boflix – Stream Movies, Anime & Web Series');
  setMetaTag('meta[name="twitter:description"]', DEFAULT_DESC);
}
