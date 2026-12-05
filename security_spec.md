# Security Specification — EBS FRET MARITIME Contest

## 1. Data Invariants
1. **Admin RBAC Isolation**: Only verified Google-authenticated administrators (`request.auth.token.email_verified == true` and either bootstrapped owner email or an existing `/admins/{uid}` document) may read PII collections (`participants`, `questionnaire_answers`, `game_sessions`, `game_results`, `whatsapp_shares`, `prize_claims`, `audit_logs`) or mutate game configuration (`campaigns`, `mystery_boxes`, `rewards`).
2. **PII Protection**: Unauthenticated or non-admin users cannot list or read `participants`, `prize_claims`, `whatsapp_shares`, `game_results`, or `questionnaire_answers`.
3. **Server-Authoritative Draw**: Outcome determination (`isWinner`, `rewardId`, stock decrement) happens exclusively on the backend Express API using `crypto.randomInt`, HMAC-signed session tokens, and atomic server state locking. Clients cannot forge or mutate `game_results`.
4. **Immutable Audit Trail**: `audit_logs` documents are append-only (`allow create: if isAdmin()`; `allow update, delete: if false;`).
5. **Path & Size Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), and all string fields enforce explicit `.size()` caps.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/participants/p1` -> `PERMISSION_DENIED`
2. Unauthenticated list of `/prize_claims` -> `PERMISSION_DENIED`
3. Unverified email admin spoof (`email_verified: false`) writing `/campaigns/c1` -> `PERMISSION_DENIED`
4. Non-admin signed-in user trying to create `/admins/attackerUid` with `role: "super_admin"` -> `PERMISSION_DENIED`
5. Non-admin user trying to write a fake winning `/game_results/r1` (`isWinner: true`) -> `PERMISSION_DENIED`
6. Admin shadow-field injection on `/campaigns/c1` with ghost key `hackedFlag: true` -> `PERMISSION_DENIED`
7. Admin trying to mutate or delete an existing `/audit_logs/log1` -> `PERMISSION_DENIED`
8.oversized document ID poisoning (`id` > 128 chars or containing `../`) on `/campaigns/{id}` -> `PERMISSION_DENIED`
9. Negative `winProbability` or > 100 on `/mystery_boxes/box1` -> `PERMISSION_DENIED`
10. Negative `remainingQuantity` on `/rewards/r1` -> `PERMISSION_DENIED`
11. Unauthenticated update to `/prize_claims/claim1` changing `status` to `delivered` -> `PERMISSION_DENIED`
12. Non-admin read of `/audit_logs` -> `PERMISSION_DENIED`
