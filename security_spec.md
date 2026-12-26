# Security Specification — Veera Parental Control & Veera Kids

## 1. Data Invariants
- Every family profile `/families/{userId}` belongs exclusively to `request.auth.uid == userId` with verified email (`email_verified == true`).
- Email PII lives solely inside `/families/{userId}` and is unreadable by any other user.
- Every subcollection record (`devices`, `geofences`, `appPolicies`, `alerts`) inherits ownership strictly from its parent `/families/{userId}` document (`get()` Master Gate) and stores matching immutable `ownerId == request.auth.uid`.
- Every document ID path variable matches `^[a-zA-Z0-9_\-]+$` and is `<= 128` characters.
- All string lengths, numeric ranges (latitude `[-90, 90]`, longitude `[-180, 180]`, radius `[50, 20000]`, battery `[0, 100]`, daily limit `[0, 1440]`), and enum values are strictly bounded.
- Timestamps (`createdAt`, `updatedAt`) are enforced against server `request.time`.
- Every `allow update` validates incoming schema via `isValid[Entity]()` and restricts mutated keys with `affectedKeys().hasOnly(...)`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated read on `/families/parentA`**: Must fail `PERMISSION_DENIED`.
2. **Cross-user read of parentA email PII by parentB**: Must fail `PERMISSION_DENIED`.
3. **Spoofed `ownerId` on device create (`ownerId: "parentA"` while signed in as `parentB`)**: Must fail `PERMISSION_DENIED`.
4. **Shadow/ghost field on family create (`isAdmin: true`)**: Must fail `PERMISSION_DENIED` via `hasOnly`.
5. **Unverified email write (`email_verified: false`)**: Must fail `PERMISSION_DENIED`.
6. **Oversized document ID (`1500` chars)**: Must fail `PERMISSION_DENIED` via `isValidId`.
7. **Invalid geofence radius (`radiusMeters: -50` or `999999`)**: Must fail `PERMISSION_DENIED`.
8. **Out-of-bounds coordinates (`lat: 200, lng: -400`)**: Must fail `PERMISSION_DENIED`.
9. **Client-forged `createdAt` timestamp on create**: Must fail `PERMISSION_DENIED` via `== request.time`.
10. **Immutable `ownerId` mutation on device update**: Must fail `PERMISSION_DENIED`.
11. **Value poisoning on appPolicy update (`blocked: "yes"`)**: Must fail `PERMISSION_DENIED` via `isValidAppPolicy`.
12. **Blanket list query by non-owner on `/families/parentA/alerts`**: Must fail `PERMISSION_DENIED`.
