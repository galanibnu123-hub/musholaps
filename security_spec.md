# Security Specification — Mushola KCIC Padalarang

## 1. Data Invariants

1. **Identity Integrity**: Every document created in `users`, `attendance`, `workPlans`, `workPrograms`, and `workReports` must bind `uid` / `userId` strictly to `request.auth.uid`. `userId` / `uid` are immutable on update.
2. **Verified Users Only**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin Escalation Prevention**: Only the bootstrapped verified admin (`galanibnu123@gmail.com`) or users explicitly listed in `/admins/{uid}` possess admin privileges. Clients cannot create or mutate `/admins/{uid}` to grant themselves privileges.
4. **PII / Profile Isolation**: `/users/{userId}` can only be read by its owner or an admin. Blanket `isSignedIn()` list/read queries are forbidden across every collection.
5. **Path Hardening**: Single-document operations (`get`, `create`, `update`, `delete`) validate document IDs via `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
6. **Strict Blueprint & Key Allowlisting**: Every write validates payload keys strictly (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` inside action-based update branches), string length bounds, numeric bounds, and enum values.
7. **Temporal Integrity**: `createdAt` must equal `request.time` on create and is immutable on update. `updatedAt` must equal `request.time` on create and update.
8. **Terminal State Locking**:
   - `attendance`: Once `status == 'completed'` (clocked out), regular users cannot modify or revert the record. Only admin can correct.
   - `workPlans` & `workPrograms`: Once `status == 'selesai'`, regular users cannot modify the record. Only admin can reopen or adjust.
9. **Photo Storage Integrity**: `photoUrl` and `photoStoragePath` must match expected `/api/uploads/` relative paths (no external arbitrary URLs or base64 blobs stored inside Firestore).
10. **List Query Enforcement**: Every `allow list` verifies `resource.data.userId == request.auth.uid || isAdmin()` so un-scoped scraping queries are rejected server-side.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Target Collection | Attack Vector | Expected Result |
|---|-------------------|---------------|-----------------|
| 1 | `attendance` | Spoofed `userId` belonging to another staff member on create | `PERMISSION_DENIED` |
| 2 | `attendance` | Unverified email (`email_verified: false`) attempting clock-in | `PERMISSION_DENIED` |
| 3 | `attendance` | Shadow field injection (`isApproved: true`) on clock-in create | `PERMISSION_DENIED` |
| 4 | `attendance` | Client-spoofed `createdAt` timestamp instead of `request.time` | `PERMISSION_DENIED` |
| 5 | `attendance` | Updating an already `completed` attendance record as non-admin | `PERMISSION_DENIED` |
| 6 | `attendance` | Base64 image data URI injected into `clockInPhotoUrl` | `PERMISSION_DENIED` |
| 7 | `users` | Another non-admin user attempting `get` on someone else's profile | `PERMISSION_DENIED` |
| 8 | `admins` | Non-admin user attempting self-promotion by writing `/admins/{uid}` | `PERMISSION_DENIED` |
| 9 | `workPlans` | Checklist array with > 15 items (resource exhaustion / DoW) | `PERMISSION_DENIED` |
| 10 | `workPlans` | Modifying `status` after reaching terminal state `selesai` as non-admin | `PERMISSION_DENIED` |
| 11 | `workPrograms` | Value poisoning: `progressPercent: 250` or string type | `PERMISSION_DENIED` |
| 12 | `workReports` | Mismatched `reportType: 'progress'` with `folderName: 'laporan-hasil'` or 10KB path ID | `PERMISSION_DENIED` |
