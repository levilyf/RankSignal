# RankSignal Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **Root Default-Deny:** Every undefined path in Firestore is denied for all reads and writes.
2. **Verified Identity Gate:** Every read and write requires an authenticated user with `request.auth.token.email_verified == true`.
3. **Strict PII Isolation & Verified Admin Access:** User workspace documents (`/users/{userId}`) and team member entries (`/users/{userId}/teamMembers/{memberId}`) contain email addresses and are strictly restricted to `request.auth.uid == userId` or `isAdmin()` (which requires `email_verified == true` AND either bootstrapped founder email `rudrathod.69@gmail.com` or an existing `/admins/{request.auth.uid}` document).
4. **Master Gate Relational Sync:** Every subcollection document (`websites`, `prompts`, `competitors`, `teamMembers`, `monitoringRuns`) under `/users/{userId}` requires that the parent `/users/{userId}` document exists and that `ownerId == userId == request.auth.uid`.
5. **Anti-Update-Gap & Immutable Identity:** `uid`, `ownerId`, and `createdAt` are immutable after document creation. Every `update` validates the entire incoming document via `isValid[Entity](incoming())` AND restricts mutated fields via `affectedKeys().hasOnly(...)`.
6. **Temporal Integrity:** `createdAt == request.time` on `create`; `updatedAt == request.time` on both `create` and `update`.
7. **ID Poisoning & Resource Exhaustion Guard:** All single-document path IDs are validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars). Every string has explicit min/max `.size()` bounds; arrays (`engines`) are strictly allowlisted and bounded to `1..7`.
8. **Admin Privilege Isolation:** Non-admin users cannot self-assign into `/admins/{adminUid}` or modify `planId` on `/users/{userId}`. Only verified `isAdmin()` users can create or revoke `/admins/{adminUid}` grants.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Class | Target Path | Adversarial Payload / Condition | Expected Result |
|---|---|---|---|---|
| 1 | Unauthenticated Read | `/users/u1` | `request.auth == null` | `PERMISSION_DENIED` |
| 2 | Unverified Email Spoof | `/users/u1` | `auth.uid == "u1"`, `email_verified == false` | `PERMISSION_DENIED` |
| 3 | Cross-Tenant PII Leak | `/users/victim` | `auth.uid == "attacker"` (`get`) | `PERMISSION_DENIED` |
| 4 | Blanket User Scraping | `/users` | `auth.uid == "attacker"` (`list`) | `PERMISSION_DENIED` |
| 5 | Shadow / Ghost Field Injection | `/users/u1` | Valid create payload + `{ "isAdmin": true }` | `PERMISSION_DENIED` |
| 6 | Identity Spoofing | `/users/u1/prompts/p1` | Valid prompt with `ownerId: "victim"` | `PERMISSION_DENIED` |
| 7 | Orphaned Subcollection Write | `/users/u1/websites/w1` | Parent `/users/u1` does not exist | `PERMISSION_DENIED` |
| 8 | Path ID Poisoning | `/users/u1/prompts/../../evil` or 200-char ID | Invalid document ID characters / length | `PERMISSION_DENIED` |
| 9 | Client Timestamp Tampering | `/users/u1/prompts/p1` | `createdAt` set to past date instead of `request.time` | `PERMISSION_DENIED` |
| 10 | Immutable Field Hijack | `/users/u1/websites/w1` | `update` mutating `ownerId` or `createdAt` | `PERMISSION_DENIED` |
| 11 | Array / Engine Poisoning | `/users/u1/prompts/p1` | `engines: ["chatgpt", "malicious_engine"]` or 10 elements | `PERMISSION_DENIED` |
| 12 | Value Poisoning (Oversized String) | `/users/u1/prompts/p1` | `prompt` string of 500 characters (> 240 max) on `update` | `PERMISSION_DENIED` |
