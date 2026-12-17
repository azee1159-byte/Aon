# Clearledger Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Single-Owner Isolation**: Every document under `/users/{userId}` and its subcollections (`transactions`, `subscriptions`, `goals`) belongs exclusively to `userId` and must carry `userId == request.auth.uid`. Cross-user reads, lists, updates, and deletes are strictly forbidden.
2. **Verified Account Writes**: All create, update, and delete operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Audit Fields**: `userId` and `createdAt` are immutable after document creation. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on both create and update.
4. **No Shadow Fields**: Every `create` enforces `hasAll([...]) && hasOnly([...])`; every `update` enforces `isValid[Entity](incoming())` plus action-scoped `affectedKeys().hasOnly([...])`.
5. **Bounded Payloads & Valid IDs**: Every single-document target operation validates `isValidId(...)` matching `^[a-zA-Z0-9_\\-]+$` (max 128 chars). Every string field enforces `.size()` limits synchronized verbatim with `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Read (`GET /users/victimUid/transactions/tx1`)** as `attackerUid`: Violates Owner Isolation. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Create (`CREATE /users/u1/transactions/tx1` with `email_verified: false`)**: Violates Verified User Mandate. Expected: `PERMISSION_DENIED`.
3. **Identity Spoofing (`CREATE /users/u1/transactions/tx1` with `userId: "victimUid"`)**: Violates Identity Integrity. Expected: `PERMISSION_DENIED`.
4. **Shadow Ghost Field (`CREATE /users/u1/transactions/tx1` with extra `isAdmin: true`)**: Violates Strict Key Allowlist (`hasOnly`). Expected: `PERMISSION_DENIED`.
5. **Backdated Timestamp (`CREATE /users/u1/transactions/tx1` with client `createdAt`)**: Violates Temporal Integrity (`request.time`). Expected: `PERMISSION_DENIED`.
6. **Negative / Zero Transaction Amount (`CREATE` with `amount: -50`)**: Violates Positive Numeric Bound. Expected: `PERMISSION_DENIED`.
7. **Oversized String / Resource Poisoning (`CREATE` with 500-char `title`)**: Violates `title.size() <= 100`. Expected: `PERMISSION_DENIED`.
8. **Malformed Document ID (`CREATE /users/u1/transactions/bad$id/..`)**: Violates `isValidId()`. Expected: `PERMISSION_DENIED`.
9. **Immutable Field Mutation (`UPDATE` changing `userId` or `createdAt`)**: Violates Immortal Field Rule and `affectedKeys().hasOnly(...)`. Expected: `PERMISSION_DENIED`.
10. **Value Poisoning on Update (`UPDATE /users/u1/subscriptions/sub1` setting `status: "cancelled_hack"`)**: Violates `isValidSubscription(incoming())` enum guard. Expected: `PERMISSION_DENIED`.
11. **Malformed Date Pattern (`CREATE /users/u1/goals/g1` with `targetDate: "tomorrow"`)**: Violates `^[0-9]{4}-[0-9]{2}-[0-9]{2}$` regex guard. Expected: `PERMISSION_DENIED`.
12. **Unbounded Category Map Keys (`CREATE /users/u1` with `categoryBudgets: { arbitrary_key: 999 }`)**: Violates `categoryBudgets.keys().hasOnly(...)`. Expected: `PERMISSION_DENIED`.
