# Security Specification & Hardened Rules Plan

## 1. Data Invariants
1. **Default Deny**: No collection outside explicitly modeled paths in `firebase-blueprint.json` can ever be read or written.
2. **PII Isolation**: User email addresses are isolated in `/users/{userId}/private/{docId}` and never readable by non-owners (`isOwner(userId) || isAdmin()`). `/users/{userId}` itself is also strictly `isOwner(userId) || isAdmin()` with no blanket `isSignedIn()` list/get access.
3. **Owner & Master Gate Enforcement**: Every user subcollection (`watchlist`, `favorites`, `history`, `searchHistory`, `notifications`) enforces parent `exists(/databases/$(database)/documents/users/$(userId))` (Master Gate), `ownerId == request.auth.uid`, valid ID format (`^[a-zA-Z0-9_\-]+$`), verified user (`email_verified == true`), and strict `hasOnly()` allowlists.
4. **Admin RBAC Protection**: Only verified admins (`purusinha6567890@gmail.com` with `email_verified == true` or document in `/admins/{uid}`) may publish/edit/delete `/catalog`, `/categories`, manage `/admins`, list all `/brokenLinkReports`, or resolve/dismiss reports.
5. **Immutable & Server-Validated Timestamps**: `createdAt`, `uid`, `ownerId`, `reporterId`, and `createdBy` are immutable on update; timestamps strictly match `request.time`.
6. **Public Catalog Scoping**: Unpublished `/catalog` and `/categories` documents are invisible to non-admins (`existing().published == true || isAdmin()`).
7. **Broken Report Terminal State Lock**: Once a broken-link report status reaches `'resolved'` or `'dismissed'`, non-admins cannot mutate it; regular users can only create `'open'` reports for themselves.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation**: Regular user writes `/admins/{theirUid}` pretending `grantedBy: "system"`.
2. **Ghost Field Shadow Write**: User creates watchlist item with extra `isAdmin: true` or `verified: true` field.
3. **Unverified Email Spoofing**: Attacker signs in with `email == 'purusinha6567890@gmail.com'` and `email_verified == false` to access `/catalog`.
4. **Cross-User Watchlist Poisoning**: User A tries to write `/users/{userB}/watchlist/m1` setting `ownerId: userB`.
5. **PII Blanket Read Scrape**: Signed-in User A calls `get` or `list` on `/users/{userB}` or `/users/{userB}/private/profile`.
6. **1MB Denial-of-Wallet ID Poisoning**: User creates document with 1,500-character ID or junk characters (`../admin`).
7. **Client Timestamp Forgery**: User submits `createdAt: "2099-01-01T00:00:00Z"` instead of `request.time`.
8. **Non-Admin Catalog Publish**: Verified regular user creates or updates `/catalog/fake-movie` with `published: true`.
9. **Unpublished Catalog Leak**: Anonymous or non-admin user reads `/catalog/draft-1` where `published == false`.
10. **Orphaned Subcollection Write**: User writes `/users/{uid}/favorites/123` before `/users/{uid}` exists or after deletion.
11. **Report Status Tampering**: Regular user updates `/brokenLinkReports/{id}` to `status: "resolved"` or rewrites after resolution.
12. **Unbounded Array / Long String Exhaustion**: User writes 100 genres or a 50,000-character string into `title` or `reason`.
