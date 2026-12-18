import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  BrokenLinkReportItem,
  MediaDetail,
  MediaItem,
  MediaType,
  NotificationItem,
  WatchHistoryItem,
} from '../types/media';
import { ADMIN_BOOTSTRAP_EMAIL } from './constants';
import { handleFirestoreError, OperationType } from './firestoreErrors';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || 'item_0';
}

export function makeMediaKey(item: Pick<MediaItem, 'mediaType' | 'id'>): string {
  return sanitizeId(`${item.mediaType}_${item.id}`);
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserProfile(
  user: User,
  theme: 'dark' | 'light' = 'dark'
): Promise<void> {
  if (!user.emailVerified) return;
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'profile');

  try {
    const existing = await getDoc(userRef);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Boflix Member').slice(
      0,
      100
    );
    const photoURL = (user.photoURL || '').slice(0, 500);

    if (!existing.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        photoURL,
        theme,
        preferredLanguage: 'Hindi',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Seed an initial welcome notification
      const welcomeId = sanitizeId(`welcome_${Date.now()}`);
      await setDoc(doc(db, 'users', user.uid, 'notifications', welcomeId), {
        ownerId: user.uid,
        title: 'Welcome to Boflix Cloud Sync',
        message: 'Your watchlist, favorites, and continue watching progress now sync across devices.',
        read: false,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        photoURL,
        theme,
        updatedAt: serverTimestamp(),
      });
    }

    if (user.email) {
      await setDoc(
        privateRef,
        {
          uid: user.uid,
          email: user.email.slice(0, 200),
          emailVerified: user.emailVerified,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateUserThemePreference(
  uid: string,
  theme: 'dark' | 'light',
  verified: boolean
): Promise<void> {
  if (!uid || !verified) return;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, { theme, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchUserCloudState(uid: string): Promise<{
  watchlist: MediaItem[];
  favorites: MediaItem[];
  history: WatchHistoryItem[];
  searchHistory: string[];
  notifications: NotificationItem[];
}> {
  const [wlSnap, favSnap, histSnap, searchSnap, notifSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, 'users', uid, 'watchlist'),
        where('ownerId', '==', uid),
        limit(80)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/watchlist`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'favorites'),
        where('ownerId', '==', uid),
        limit(80)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/favorites`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'history'),
        where('ownerId', '==', uid),
        limit(50)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/history`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'searchHistory'),
        where('ownerId', '==', uid),
        limit(30)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/searchHistory`)),
    getDocs(
      query(
        collection(db, 'users', uid, 'notifications'),
        where('ownerId', '==', uid),
        limit(30)
      )
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/notifications`)),
  ]);

  const mapSaved = (d: Record<string, unknown>): MediaItem => ({
    id: String(d.id || ''),
    title: String(d.title || 'Untitled'),
    backdropPath: String(d.backdropPath || ''),
    releaseYear: String(d.releaseYear || ''),
    releaseDateRaw: '',
    mediaType: d.mediaType === 'tv' ? 'tv' : 'movie',
    voteAverage: String(d.voteAverage || '—'),
    country: String(d.country || ''),
    genres: Array.isArray(d.genres) ? (d.genres as string[]) : [],
    genreIds: [],
  });

  const watchlist = wlSnap.docs.map((docSnap) => mapSaved(docSnap.data()));
  const favorites = favSnap.docs.map((docSnap) => mapSaved(docSnap.data()));

  const history: WatchHistoryItem[] = histSnap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      const ts = d.watchedAt as { toMillis?: () => number } | undefined;
      return {
        ...mapSaved(d),
        season: Number(d.season || 1),
        episode: Number(d.episode || 1),
        progressSeconds: Number(d.progressSeconds || 0),
        durationSeconds: Number(d.durationSeconds || 0),
        watchedAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      };
    })
    .sort((a, b) => b.watchedAtMs - a.watchedAtMs);

  const searchHistory = searchSnap.docs
    .map((docSnap) => String(docSnap.data().query || ''))
    .filter(Boolean);

  const notifications: NotificationItem[] = notifSnap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt as { toMillis?: () => number } | undefined;
      return {
        id: docSnap.id,
        title: String(d.title || ''),
        message: String(d.message || ''),
        mediaId: d.mediaId ? String(d.mediaId) : undefined,
        mediaType: d.mediaType === 'tv' ? ('tv' as MediaType) : d.mediaType === 'movie' ? 'movie' : undefined,
        read: Boolean(d.read),
        createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  return { watchlist, favorites, history, searchHistory, notifications };
}

export async function syncWatchlistMutation(
  uid: string,
  item: MediaItem,
  add: boolean
): Promise<void> {
  const key = makeMediaKey(item);
  const path = `users/${uid}/watchlist/${key}`;
  try {
    if (add) {
      await setDoc(doc(db, 'users', uid, 'watchlist', key), {
        ownerId: uid,
        id: sanitizeId(item.id),
        title: item.title.slice(0, 240),
        backdropPath: (item.backdropPath || '').slice(0, 600),
        releaseYear: (item.releaseYear || '').slice(0, 20),
        mediaType: item.mediaType,
        voteAverage: (item.voteAverage || '—').slice(0, 12),
        country: (item.country || '').slice(0, 80),
        genres: (item.genres || []).slice(0, 12),
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'users', uid, 'watchlist', key));
    }
  } catch (err) {
    handleFirestoreError(err, add ? OperationType.CREATE : OperationType.DELETE, path);
  }
}

export async function syncFavoriteMutation(
  uid: string,
  item: MediaItem,
  add: boolean
): Promise<void> {
  const key = makeMediaKey(item);
  const path = `users/${uid}/favorites/${key}`;
  try {
    if (add) {
      await setDoc(doc(db, 'users', uid, 'favorites', key), {
        ownerId: uid,
        id: sanitizeId(item.id),
        title: item.title.slice(0, 240),
        backdropPath: (item.backdropPath || '').slice(0, 600),
        releaseYear: (item.releaseYear || '').slice(0, 20),
        mediaType: item.mediaType,
        voteAverage: (item.voteAverage || '—').slice(0, 12),
        country: (item.country || '').slice(0, 80),
        genres: (item.genres || []).slice(0, 12),
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'users', uid, 'favorites', key));
    }
  } catch (err) {
    handleFirestoreError(err, add ? OperationType.CREATE : OperationType.DELETE, path);
  }
}

export async function syncWatchHistoryEntry(
  uid: string,
  entry: WatchHistoryItem
): Promise<void> {
  const key = makeMediaKey(entry);
  const path = `users/${uid}/history/${key}`;
  try {
    const ref = doc(db, 'users', uid, 'history', key);
    const snap = await getDoc(ref);
    const payload = {
      ownerId: uid,
      id: sanitizeId(entry.id),
      title: entry.title.slice(0, 240),
      backdropPath: (entry.backdropPath || '').slice(0, 600),
      releaseYear: (entry.releaseYear || '').slice(0, 20),
      mediaType: entry.mediaType,
      voteAverage: (entry.voteAverage || '—').slice(0, 12),
      season: Math.max(1, entry.season || 1),
      episode: Math.max(1, entry.episode || 1),
      progressSeconds: Math.max(0, Math.round(entry.progressSeconds || 0)),
      durationSeconds: Math.max(0, Math.round(entry.durationSeconds || 0)),
      watchedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, {
        title: payload.title,
        backdropPath: payload.backdropPath,
        season: payload.season,
        episode: payload.episode,
        progressSeconds: payload.progressSeconds,
        durationSeconds: payload.durationSeconds,
        watchedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncSearchHistoryAdd(uid: string, q: string): Promise<void> {
  const clean = q.trim().slice(0, 120);
  if (!clean) return;
  const entryId = sanitizeId(`q_${clean.toLowerCase()}`);
  const path = `users/${uid}/searchHistory/${entryId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'searchHistory', entryId), {
      ownerId: uid,
      query: clean,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function syncClearSearchHistory(uid: string): Promise<void> {
  const path = `users/${uid}/searchHistory`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'searchHistory'), where('ownerId', '==', uid), limit(50))
    );
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function markNotificationReadCloud(uid: string, notifId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitBrokenLinkReport(
  uid: string,
  payload: {
    mediaId: string;
    mediaType: MediaType;
    title: string;
    serverId?: string;
    season?: number;
    episode?: number;
    reason: string;
  }
): Promise<void> {
  const reportId = sanitizeId(`rep_${Date.now()}_${uid.slice(0, 6)}`);
  const path = `brokenLinkReports/${reportId}`;
  try {
    await setDoc(doc(db, 'brokenLinkReports', reportId), {
      reporterId: uid,
      mediaId: sanitizeId(payload.mediaId),
      mediaType: payload.mediaType,
      title: payload.title.slice(0, 240),
      serverId: (payload.serverId || '').slice(0, 80),
      ...(payload.mediaType === 'tv' && payload.season ? { season: payload.season } : {}),
      ...(payload.mediaType === 'tv' && payload.episode ? { episode: payload.episode } : {}),
      reason: payload.reason.trim().slice(0, 500),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// -----------------------------------------------------------------------------
// Public & Admin Catalog Queries
// -----------------------------------------------------------------------------
export async function fetchPublishedCustomCatalog(): Promise<MediaDetail[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'catalog'), where('published', '==', true), limit(50))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || 'Untitled'),
        description: String(data.description || ''),
        mediaType: data.mediaType === 'tv' ? 'tv' : 'movie',
        backdropPath: String(data.backdropPath || data.posterPath || ''),
        posterPath: String(data.posterPath || data.backdropPath || ''),
        releaseYear: String(data.releaseYear || ''),
        releaseDateRaw: String(data.releaseYear || ''),
        voteAverage: String(data.voteAverage || '—'),
        contentRating: String(data.contentRating || 'PG-13'),
        country: String(data.country || 'India'),
        language: String(data.language || 'Hindi'),
        genres: Array.isArray(data.genres) ? (data.genres as string[]) : [],
        genreIds: [],
        trailerUrl: String(data.trailerUrl || ''),
        customStreams: Array.isArray(data.streamUrls) ? data.streamUrls : [],
        seasons: Array.isArray(data.seasons) ? data.seasons : [],
        cast: [],
        durationMinutes: null,
        subjectId: '',
        tmdbId: '',
        featured: Boolean(data.featured),
        published: Boolean(data.published),
        source: 'admin',
      };
    });
  } catch {
    return [];
  }
}

export async function fetchAdminCatalog(): Promise<MediaDetail[]> {
  try {
    const snap = await getDocs(query(collection(db, 'catalog'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || 'Untitled'),
        description: String(data.description || ''),
        mediaType: data.mediaType === 'tv' ? 'tv' : 'movie',
        backdropPath: String(data.backdropPath || ''),
        posterPath: String(data.posterPath || ''),
        releaseYear: String(data.releaseYear || ''),
        releaseDateRaw: '',
        voteAverage: String(data.voteAverage || '—'),
        contentRating: String(data.contentRating || 'PG-13'),
        country: String(data.country || ''),
        language: String(data.language || ''),
        genres: Array.isArray(data.genres) ? (data.genres as string[]) : [],
        genreIds: [],
        trailerUrl: String(data.trailerUrl || ''),
        customStreams: Array.isArray(data.streamUrls) ? data.streamUrls : [],
        seasons: Array.isArray(data.seasons) ? data.seasons : [],
        cast: [],
        durationMinutes: null,
        subjectId: '',
        tmdbId: '',
        featured: Boolean(data.featured),
        published: Boolean(data.published),
        source: 'admin',
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'catalog');
  }
}

export async function saveAdminCatalogItem(
  uid: string,
  item: {
    id?: string;
    title: string;
    description: string;
    mediaType: MediaType;
    backdropPath: string;
    posterPath: string;
    releaseYear: string;
    voteAverage: string;
    contentRating: string;
    country: string;
    language: string;
    genres: string[];
    categories: string[];
    trailerUrl: string;
    streamUrls: Array<{ id: string; name: string; quality: string; embedUrl: string }>;
    seasons: Array<{ se: number; ep: number; name?: string }>;
    published: boolean;
    featured: boolean;
  }
): Promise<string> {
  const itemId = sanitizeId(item.id || `custom_${Date.now()}`);
  const ref = doc(db, 'catalog', itemId);
  try {
    const existing = await getDoc(ref);
    const body = {
      id: itemId,
      title: item.title.trim().slice(0, 240),
      description: item.description.trim().slice(0, 3000),
      mediaType: item.mediaType,
      backdropPath: item.backdropPath.trim().slice(0, 600),
      posterPath: item.posterPath.trim().slice(0, 600),
      releaseYear: item.releaseYear.trim().slice(0, 20),
      voteAverage: item.voteAverage.trim().slice(0, 12),
      contentRating: item.contentRating.trim().slice(0, 20),
      country: item.country.trim().slice(0, 80),
      language: item.language.trim().slice(0, 60),
      genres: item.genres.slice(0, 12),
      categories: item.categories.slice(0, 12),
      trailerUrl: item.trailerUrl.trim().slice(0, 600),
      streamUrls: item.streamUrls.slice(0, 10),
      seasons: item.seasons.slice(0, 50),
      published: item.published,
      featured: item.featured,
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, body);
    } else {
      await setDoc(ref, {
        ...body,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }
    return itemId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `catalog/${itemId}`);
  }
}

export async function deleteAdminCatalogItem(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'catalog', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `catalog/${itemId}`);
  }
}

export async function fetchAdminCategories(): Promise<
  Array<{ id: string; title: string; subtitle: string; order: number; published: boolean }>
> {
  try {
    const snap = await getDocs(
      query(collection(db, 'categories'), orderBy('order', 'asc'), limit(40))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || ''),
        subtitle: String(data.subtitle || ''),
        order: Number(data.order || 0),
        published: Boolean(data.published),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }
}

export async function saveAdminCategory(cat: {
  id: string;
  title: string;
  subtitle: string;
  order: number;
  published: boolean;
}): Promise<void> {
  const id = sanitizeId(cat.id);
  try {
    await setDoc(doc(db, 'categories', id), {
      id,
      title: cat.title.trim().slice(0, 120),
      subtitle: cat.subtitle.trim().slice(0, 240),
      order: Math.max(0, Math.min(1000, Number(cat.order || 0))),
      published: cat.published,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${id}`);
  }
}

export async function fetchAdminBrokenReports(): Promise<BrokenLinkReportItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'brokenLinkReports'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as { toMillis?: () => number } | undefined;
      return {
        id: d.id,
        reporterId: String(data.reporterId || ''),
        mediaId: String(data.mediaId || ''),
        mediaType: data.mediaType === 'tv' ? 'tv' : 'movie',
        title: String(data.title || ''),
        serverId: data.serverId ? String(data.serverId) : undefined,
        season: data.season ? Number(data.season) : undefined,
        episode: data.episode ? Number(data.episode) : undefined,
        reason: String(data.reason || ''),
        status:
          data.status === 'resolved' || data.status === 'dismissed' ? data.status : 'open',
        createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'brokenLinkReports');
  }
}

export async function updateBrokenReportStatusAdmin(
  reportId: string,
  status: 'open' | 'resolved' | 'dismissed'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'brokenLinkReports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `brokenLinkReports/${reportId}`);
  }
}

export async function fetchAdminStats(): Promise<{
  totalUsers: number;
  totalCustomTitles: number;
  openReports: number;
}> {
  try {
    const [usersCount, catalogCount, reportsCount] = await Promise.all([
      getCountFromServer(collection(db, 'users')),
      getCountFromServer(collection(db, 'catalog')),
      getCountFromServer(
        query(collection(db, 'brokenLinkReports'), where('status', '==', 'open'))
      ),
    ]);
    return {
      totalUsers: usersCount.data().count,
      totalCustomTitles: catalogCount.data().count,
      openReports: reportsCount.data().count,
    };
  } catch {
    return { totalUsers: 0, totalCustomTitles: 0, openReports: 0 };
  }
}
