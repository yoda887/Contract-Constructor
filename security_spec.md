# Security Specification — Clause9 Contract Studio & ClauseBuddy (Schema v2)

## Data Invariants
1. **Default-Deny Baseline**: Any path not explicitly matched is denied for all reads and writes.
2. **Admin Identity**: Administrators are listed in `/admins/{uid}` (`isListedAdmin()`). Only admins can manage `/api_access/{clientUid}` and `/admins/{uid}`; an admin cannot remove themselves, so at least one admin always remains. **Temporary bootstrap:** the verified owner account (`dedust1980@gmail.com` with `email_verified == true`, `isBootstrapOwner()`) is also treated as admin so that it can register itself in `/admins` on first sign-in; this clause is to be removed once that document exists.
3. **Delegated Bot/Service Access (ClauseBuddy)**: An external bot or service account authenticated via Firebase Auth (Email/Password) is granted access to `/clauses`, `/folders`, `/meta`, `/templates`, and `/contracts` ONLY if `/api_access/$(request.auth.uid)` exists and has `active == true`. Write operations additionally require `role == 'read_write'`.
4. **Revocation**: Deleting `/api_access/{clientUid}` or setting `active = false` immediately revokes all access for that bot/service UID.
5. **Optimistic Concurrency & Server Time (`validWrite` + `nextRev`)**:
   - Every create on `/clauses`, `/folders`, `/meta/attributeDefs` MUST set `rev == 1`, `updatedAt == request.time`, `updatedBy is string`, `deleted is bool`, and `id == docId` (where applicable).
   - Every update on `/clauses`, `/folders`, `/meta/attributeDefs` (including by Owner Admin) MUST satisfy `incoming().rev == existing().rev + 1` (`nextRev()`) and `incoming().updatedAt == request.time`. Client-forged timestamps or missing `rev` increments are rejected.
6. **Soft Delete & 30-Day Purge Protection (`purgeable`)**:
   - Physical `delete` on `/clauses/{id}` and `/folders/{id}` is rejected unless `existing().deleted == true && existing().deletedAt is timestamp && existing().deletedAt < request.time - duration.value(30, 'd')`.
   - Protects offline ClauseBuddy local copies and edit queues from losing delete markers.
7. **Schema Immutability (`/meta/schema`)**:
   - Readable by all authorized clients (`canReadWorkspace()`).
   - Permanently read-only (`allow write: if false;`) for all clients including Owner Admin and bots.
8. **Path ID Hardening & Field Bounds**:
   - All document IDs match `^[a-zA-Z0-9_\-]+$` (1..128 chars).
   - Required v2 fields (`id`, `name`, `folderId`/`parentId`, `order`, `titleRu`, `contentRu`, `titleEn`, `contentEn`, `description`, `comments`, `isFavorite`, `tags`, `keywords`, `attributes`, `rev`, `updatedAt`, `updatedBy`, `deleted`, `deletedAt`, `createdAt`) are strictly type- and size-checked. Unknown fields added by ClauseBuddy are preserved without wiping (`merge: true` / `updateMask`).
9. **PII & Access-List Isolation (`/api_access`)**: Non-owners cannot list `/api_access`; a client may only `get` its own `/api_access/$(request.auth.uid)` document.

10. **Templates & Contracts: Versions and Trash** (`/templates`, `/contracts`):
   - Bookkeeping fields `rev`, `updatedAt`, `updatedBy`, `deleted`, `deletedAt`, `deletedBy` are optional (older clients and bots keep working), but when present they are enforced:
     - `rev` must be `1` on create and `existing.rev + 1` on update (or `1` for documents created before `rev` existed). The web app writes inside a transaction and reports a conflict instead of overwriting a newer version.
     - `updatedAt` must equal `request.time` (or stay unchanged).
     - Moving to the trash (`deleted == true`) must stamp `deletedAt == request.time`, so the purge protection cannot be bypassed with a back-dated `deletedAt`.
   - Physical `delete` is allowed only via `purgeable()` (in the trash for more than 30 days), same as clauses and folders.

## The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous `GET /clauses/71` with `request.auth == null`.
2. **Unauthenticated Write**: Anonymous `CREATE /clauses/evil-1`.
3. **Email Spoofing Attack**: `GET /clauses/71` with `token.email == 'dedust1980@gmail.com'` and `token.email_verified == false`.
4. **Unauthorized Signed-In User**: Authenticated user not in `/api_access` attempting `LIST /clauses`.
5. **Self-Assigned API Access**: Non-owner attempting `CREATE /api_access/$(uid)`.
6. **Access List Scraping**: Authorized bot attempting `LIST /api_access` or `GET /api_access/other-uid`.
7. **Read-Only Bot Escalation**: Bot with `role == 'read_only'` attempting `CREATE` or `UPDATE` on `/clauses`.
8. **Revoked Bot Access**: Bot with `active == false` attempting `GET /clauses/71`.
9. **Missing rev + 1 Increment**: Authorized client (owner or bot) attempting `UPDATE /clauses/71` with `rev == existing.rev` (silent overwrite attempt).
10. **Client-Forged Timestamp**: Authorized client attempting `UPDATE /clauses/71` with client `updatedAt != request.time`.
11. **Premature Physical Delete (< 30 days)**: Authorized client attempting `DELETE /clauses/71` when `deleted == false` or `deletedAt` is newer than 30 days.
12. **Schema Tampering**: Any client (including owner or bot) attempting `CREATE`, `UPDATE`, or `DELETE` on `/meta/schema`.
13. **Template/Contract Lost Update**: Authorized client attempting `UPDATE /contracts/{id}` with `rev == existing.rev` or `rev == existing.rev + 2`.
14. **Back-dated Trash**: Authorized client attempting `UPDATE /contracts/{id}` with `deleted == true` and `deletedAt` 31 days in the past (to purge immediately).
15. **Template/Contract Hard Delete**: Authorized client attempting `DELETE /templates/{id}` or `DELETE /contracts/{id}` when the document is not in the trash for 30+ days.
16. **Self-Assigned Admin**: Non-admin attempting `CREATE /admins/$(uid)`.
17. **Last Admin Removal**: Admin attempting `DELETE /admins/$(request.auth.uid)` (removing themselves).
