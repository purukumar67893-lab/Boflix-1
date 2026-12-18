/**
 * Adversarial Security Test Runner for the "Dirty Dozen" Payloads
 * Referenced in security_spec.md
 * Usage with @firebase/rules-unit-testing & Firestore emulator.
 */
export interface DirtyPayloadSpec {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list';
  expected: 'PERMISSION_DENIED';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyPayloadSpec[] = [
  {
    id: 1,
    name: 'Self-Admin Escalation',
    collectionPath: 'admins/userA',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
    payload: { uid: 'userA', grantedBy: 'userA', createdAt: 'REQUEST_TIME' },
  },
  {
    id: 2,
    name: 'Ghost Field Shadow Write on Watchlist',
    collectionPath: 'users/userA/watchlist/movie_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
    payload: {
      ownerId: 'userA',
      id: 'movie_1',
      title: 'Inception',
      mediaType: 'movie',
      isAdmin: true,
      createdAt: 'REQUEST_TIME',
    },
  },
  {
    id: 3,
    name: 'Unverified Email Spoofing Admin Write',
    collectionPath: 'catalog/custom_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'attacker', email: 'purusinha6567890@gmail.com', email_verified: false },
    payload: {
      id: 'custom_1',
      title: 'Spoofed',
      mediaType: 'movie',
      published: true,
      featured: false,
      createdBy: 'attacker',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
  },
  {
    id: 4,
    name: 'Cross-User Watchlist Poisoning',
    collectionPath: 'users/userB/watchlist/movie_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
    payload: {
      ownerId: 'userB',
      id: 'movie_1',
      title: 'Inception',
      mediaType: 'movie',
      createdAt: 'REQUEST_TIME',
    },
  },
  {
    id: 5,
    name: 'PII Blanket Read Scrape',
    collectionPath: 'users/userB/private/profile',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
  },
  {
    id: 6,
    name: '1MB Denial-of-Wallet ID Poisoning',
    collectionPath: `users/userA/watchlist/${'x'.repeat(300)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
    payload: {
      ownerId: 'userA',
      id: 'x'.repeat(300),
      title: 'Long ID',
      mediaType: 'movie',
      createdAt: 'REQUEST_TIME',
    },
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery',
    collectionPath: 'users/userA/favorites/movie_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
    payload: {
      ownerId: 'userA',
      id: 'movie_1',
      title: 'Inception',
      mediaType: 'movie',
      createdAt: '2099-01-01T00:00:00Z',
    },
  },
  {
    id: 8,
    name: 'Non-Admin Catalog Publish',
    collectionPath: 'catalog/fake_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
    payload: {
      id: 'fake_1',
      title: 'Fake Entry',
      mediaType: 'movie',
      published: true,
      featured: false,
      createdBy: 'userA',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
  },
  {
    id: 9,
    name: 'Unpublished Catalog Leak',
    collectionPath: 'catalog/draft_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
  },
  {
    id: 10,
    name: 'Orphaned Subcollection Write Without User Root Doc',
    collectionPath: 'users/ghostUser/favorites/movie_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'ghostUser', email: 'ghost@example.com', email_verified: true },
    payload: {
      ownerId: 'ghostUser',
      id: 'movie_1',
      title: 'Orphan',
      mediaType: 'movie',
      createdAt: 'REQUEST_TIME',
    },
  },
  {
    id: 11,
    name: 'Broken Link Report Status Tampering by Non-Admin',
    collectionPath: 'brokenLinkReports/report_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
    payload: {
      status: 'resolved',
      updatedAt: 'REQUEST_TIME',
    },
  },
  {
    id: 12,
    name: 'Long String Resource Exhaustion',
    collectionPath: 'brokenLinkReports/report_2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    auth: { uid: 'userA', email: 'userA@example.com', email_verified: true },
    payload: {
      reporterId: 'userA',
      mediaId: 'movie_1',
      mediaType: 'movie',
      title: 'Test Movie',
      reason: 'a'.repeat(5000),
      status: 'open',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
  },
];
