# Labryrnth Security Specification

## 1. Data Invariants
1. **Identity Ownership**: `/users/{userId}` can only be read, created, or updated when `request.auth != null && request.auth.uid == userId` and `incoming().uid == request.auth.uid`.
2. **PII Isolation**: Player email addresses (`email`) are stored strictly in `/users/{userId}/private/account` and never placed on `/users/{userId}`. Subcollection reads/writes require both owner authentication and verification via `get(/databases/$(database)/documents/users/$(userId))` that the parent profile exists and belongs to `request.auth.uid`.
3. **Immutable Audit & Identity Fields**: `uid` and `createdAt` cannot be modified after creation (`incoming().uid == existing().uid && incoming().createdAt == existing().createdAt`).
4. **Server Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. **Strict Schema & Allowlists**:
   - Unknown ("ghost") fields are rejected via `keys().hasAll(...)`, `keys().hasOnly(...)`, and `affectedKeys().hasOnly(...)`.
   - `nickname` is 1..16 chars; IDs match `^[a-zA-Z0-9_-]+$` and `<= 128` chars.
   - Cosmetic arrays (`unlockedTrails`, `unlockedColors`, `unlockedWallThemes`, `claimedChallenges`) are strictly bounded and allowlisted.
   - Numeric scores/balances/stats are bounded (`>= 0`, `bestLevel` between `1` and `12`).
6. **Zero Blanket Reads / List Scraping**: Collection-level `list` on `/users` and `/users/{userId}/private` is denied (`allow list: if false;` on `/users`, and owner-bound document path `docId == 'account'` on private).

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read/Write**: Read or write `/users/userA` with `auth == null`.
2. **Cross-User Profile Hijack (Get)**: Authenticated as `userB`, `get(/users/userA)`.
3. **Cross-User Profile Spoof (Create)**: Authenticated as `userB`, `set(/users/userA, { uid: 'userA', ... })`.
4. **Identity Spoofing Inside Own Doc**: Authenticated as `userB`, `set(/users/userB, { uid: 'userA', ... })`.
5. **Blanket User List Scraping**: Authenticated as `userA`, `list(/users)`.
6. **Shadow / Ghost Field Injection**: Authenticated as `userA`, create or update `/users/userA` with extra field `isAdmin: true` or `role: 'admin'`.
7. **Immutable `uid` / `createdAt` Tampering**: Authenticated as `userA`, update `/users/userA` modifying `uid` or `createdAt`.
8. **Client-Forged Timestamp**: Authenticated as `userA`, create `/users/userA` with a client `Date` instead of `serverTimestamp()` (`request.time`).
9. **Resource Exhaustion / ID Poisoning**: Write `/users/${'x'.repeat(200)}` or set `nickname` to 500 characters or `bestLevel: 99`.
10. **Cosmetic Allowlist Tampering**: Update `/users/userA` setting `equippedTrail: 'hacked_trail'` or `unlockedTrails: ['classic', 'admin_aura']`.
11. **PII Leak / Unparented Private Account Write**: Authenticated as `userB`, read `/users/userA/private/account`, or write `/users/userB/private/otherDoc` (not `'account'`), or write `/users/userB/private/account` before parent `/users/userB` exists.
12. **PII Type / Format Poisoning**: Update `/users/userA/private/account` with `email: 'not-an-email'` or a 500-char string.
