# Security Specification & Threat Model (Phase 0)

## Data Invariants
1. **Identity & Ownership**: Orders, transactions, support messages, notifications, projects, and private PII vaults belong strictly to `ownerId == request.auth.uid`.
2. **PII Isolation**: Sensitive customer fields (phone number, delivery address, UPI VPA, billing notes) are encrypted client-side with AES-GCM 256-bit (`encryptedPii`, `encryptedVault`, `encryptedReceiptMeta`) and stored only in owner-restricted paths (`/users/{userId}/private/pii`, `/orders/{orderId}`, `/transactions/{transactionId}`).
3. **Admin Privilege Integrity**: No user can self-assign `role: "admin"` or write to `/admins/{userId}` unless they are the verified bootstrapped admin (`onlinedigitalsolution0@gmail.com` with `email_verified == true`) or already listed in `/admins`.
4. **Master Gate Subcollection Sync**: Tasks under `/projects/{projectId}/tasks/{taskId}` require the parent project document to exist and belong to `request.auth.uid` (or an admin).
5. **Terminal Order Locking**: Orders with `deliveryStatus == "Delivered"` cannot be reverted or modified by non-admin users.
6. **Strict Timestamp & Key Integrity**: All `createdAt` / `updatedAt` fields must equal `request.time`, and shadow/ghost fields are blocked via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Order**: `{ ownerId: uid, ..., isVerified: true, adminOverride: true }` -> Blocked by `hasOnly(...)`.
2. **Owner Spoofing on Project Create**: `{ ownerId: "victim-uid", ... }` -> Blocked by `data.ownerId == request.auth.uid`.
3. **Unverified Email Admin Spoof**: Token with `email: "onlinedigitalsolution0@gmail.com"` and `email_verified: false` -> Blocked by `isVerifiedUser()`.
4. **Cross-User PII Read**: Authenticated User B attempting `get(/users/userA/private/pii)` -> Blocked by `request.auth.uid == userId`.
5. **Self-Assigned Admin Escalation**: Non-admin User B attempting `set(/admins/userB, { role: "admin" })` -> Blocked by `isAdmin()`.
6. **Orphan Task Injection**: Creating `/projects/nonexistent/tasks/t1` -> Blocked by `exists(/projects/nonexistent)` Master Gate.
7. **Terminal Order Reversal**: Non-admin updating an order where `existing().deliveryStatus == "Delivered"` -> Blocked by terminal state lock.
8. **Client Timestamp Forgery**: Creating an order with `createdAt: "2020-01-01T00:00:00Z"` -> Blocked by `data.createdAt == request.time`.
9. **ID Poisoning**: Creating document with 2KB ID string or `/` characters -> Blocked by `isValidId()`.
10. **Blanket List Scraping**: Non-admin running unconstrained `getDocs(collection(db, 'orders'))` -> Blocked by `resource.data.ownerId == request.auth.uid`.
11. **Value Poisoning on Update**: Updating `deliveryStatus` to a 500KB string or boolean -> Blocked by `isValidOrder(incoming())`.
12. **Catalog Tampering by Civilian**: Customer attempting to set product `price: 0` on `/products/p1` -> Blocked by `isAdmin()`.
