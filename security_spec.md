# Baseera Security Specification (Payload-First TDD)

## 1. Data Invariants
1. A `/users/{userId}` document belongs strictly to `request.auth.uid == userId`, requires `email_verified == true`, and cannot be listed by any client.
2. A `/documents/{documentId}` document must have `ownerId == request.auth.uid`, valid bounded strings/arrays, and server-verified `createdAt`/`updatedAt == request.time`.
3. `ownerId`, `uid`, and `createdAt` are immutable after creation.
4. No arbitrary extra keys ("shadow fields") are permitted on any write.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/uid_1` -> `PERMISSION_DENIED`
2. Unverified email (`email_verified: false`) create on `/users/uid_1` -> `PERMISSION_DENIED`
3. List query on `/users` -> `PERMISSION_DENIED`
4. Shadow field (`isAdmin: true`) in `/users/uid_1` create -> `PERMISSION_DENIED`
5. Spoofed UID (`uid: "other_user"`) in `/users/uid_1` -> `PERMISSION_DENIED`
6. Invalid `preferredLanguage: "es"` in `/users/uid_1` -> `PERMISSION_DENIED`
7. Client-forged `createdAt` timestamp in `/documents/doc_1` -> `PERMISSION_DENIED`
8. Oversized `documentId` (> 128 chars or invalid chars) -> `PERMISSION_DENIED`
9. List query on `/documents` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`
10. Cross-user read/update/delete on `/documents/doc_other` -> `PERMISSION_DENIED`
11. Changing `ownerId` during `/documents/doc_1` update -> `PERMISSION_DENIED`
12. Resource exhaustion payload (`whatIsThis` > 8000 chars or `embedding` > 768 items) -> `PERMISSION_DENIED`
