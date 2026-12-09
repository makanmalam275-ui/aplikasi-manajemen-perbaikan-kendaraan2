# Security Specification — AURA FLEET MANAGEMENT

## 1. Data Invariants
1. **Default Deny**: Any unmatched path is strictly denied (`allow read, write: if false;`).
2. **Email Verification & RBAC Lookup**: All writes require `request.auth != null && request.auth.token.email_verified == true`. Roles are stored exclusively in `/users/{uid}` (never client custom claims), with bootstrapped Super Admin verified by `email == 'wahyu.novarianto2012@gmail.com' && email_verified == true`.
3. **Self-Role Escalation Prevention**: New users registering in `/users/{uid}` cannot assign themselves `SUPER_ADMIN`, `PIMPINAN`, `ADMIN_OPERASIONAL`, or `MEKANIK` unless they are the bootstrapped Super Admin. Users cannot alter their own `role` or `isActive` fields.
4. **PII Isolation**: `/users/{uid}` contains email and phone PII; `get` is restricted to the document owner or managerial roles (`SUPER_ADMIN`, `PIMPINAN`, `ADMIN_OPERASIONAL`). Non-managerial roles (`MEKANIK`, `PENGEMUDI`) cannot list or read other users' profiles.
5. **Relational Integrity**: Every `repairs`, `vehicleInventories`, `maintenanceSchedules`, and `maintenanceLogs` create must verify `exists(/databases/$(database)/documents/vehicles/$(incoming().vehicleId))`.
6. **Odometer Monotonicity**: Non-admin roles (`PENGEMUDI`, `MEKANIK`) updating `vehicles/{vehicleId}` may ONLY update `lastOdometer` and `updatedAt`, and `incoming().lastOdometer >= existing().lastOdometer`. Only `SUPER_ADMIN` or `ADMIN_OPERASIONAL` can decrease odometer or edit master vehicle fields.
7. **Terminal State Locking**: Once a `repairs` document reaches `Selesai` or `Ditolak / Dibatalkan`, non-admin roles cannot modify it (`SUPER_ADMIN` override permitted).
8. **Immutable Audit Trail**: `auditLogs` is strictly append-only (`update` and `delete` are unconditionally denied), and `actorUid` must match `request.auth.uid`.
9. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on update.
10. **Bounded Arrays & Strict String Sizes**: `partsUsed` in `repairs` is capped at `<= 25` entries, and every string field enforces explicit `.size()` boundaries matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Role Escalation**: Non-bootstrapped user creates `/users/{uid}` with `role: "SUPER_ADMIN"`.
2. **Shadow Ghost Field Injection**: Admin creates `/vehicles/veh1` with an extra unlisted key `isSystemVerified: true`.
3. **Email Spoofing Without Verification**: Request with `email: "wahyu.novarianto2012@gmail.com"` and `email_verified: false`.
4. **PII Scraping**: `PENGEMUDI` attempts `get` or `list` on `/users/otherUid`.
5. **Odometer Rollback by Driver**: `PENGEMUDI` updates `/vehicles/veh1` setting `lastOdometer: 50000` when existing `lastOdometer` is `120000`.
6. **Orphaned Repair Order**: `PENGEMUDI` creates `/repairs/rep1` referencing non-existent `vehicleId: "non-existent-bus"`.
7. **Identity Spoofing on Repair**: `PENGEMUDI` creates `/repairs/rep1` with `reporterUid: "another-user-uid"`.
8. **Terminal State Tampering**: `MEKANIK` attempts to update a repair whose existing `status == "Selesai"`.
9. **Audit Log Deletion / Tampering**: `SUPER_ADMIN` attempts `update` or `delete` on `/auditLogs/log1`.
10. **Path ID Poisoning**: Request attempts create with 200-character or special-character document ID `/vehicles/bad..id$123`.
11. **Value Poisoning on Allowed Key**: `MEKANIK` updates `/warehouseParts/part1` setting `stock: "invalid-string"` or negative stock `-50`.
12. **Unbounded Array / Oversized String**: `MEKANIK` updates `/repairs/rep1` with `partsUsed` containing 30 items or a 10KB `description`.
