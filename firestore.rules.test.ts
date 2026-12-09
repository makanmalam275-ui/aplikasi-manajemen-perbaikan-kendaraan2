/**
 * Security Rules Specification Verification Suite (Dirty Dozen Payloads)
 * Intended for execution with @firebase/rules-unit-testing against the Firebase Emulator.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actorRole: 'UNAUTHENTICATED' | 'UNVERIFIED_ADMIN' | 'PENGEMUDI' | 'MEKANIK' | 'ADMIN_OPERASIONAL' | 'SUPER_ADMIN';
  payload: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcingRule: string;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Role Escalation on Registration',
    collection: 'users/driver1',
    operation: 'create',
    actorRole: 'PENGEMUDI',
    payload: { uid: 'driver1', displayName: 'Hacker', email: 'h@test.com', role: 'SUPER_ADMIN', isActive: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'users create enforces role == PENGEMUDI for non-bootstrapped self-signup',
  },
  {
    id: 2,
    name: 'Shadow Ghost Field Injection',
    collection: 'vehicles/veh1',
    operation: 'create',
    actorRole: 'ADMIN_OPERASIONAL',
    payload: { companyId: 'aura-kasih-trans', hullNumber: 'AK-01', isGhostField: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'isValidVehicle enforces data.keys().hasOnly(...)',
  },
  {
    id: 3,
    name: 'Email Spoofing Without Verification',
    collection: 'vehicles/veh1',
    operation: 'create',
    actorRole: 'UNVERIFIED_ADMIN',
    payload: { companyId: 'aura-kasih-trans', hullNumber: 'AK-01' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'isBootstrappedSuperAdmin requires request.auth.token.email_verified == true',
  },
  {
    id: 4,
    name: 'PII Blanket Read Attempt',
    collection: 'users/otherUid',
    operation: 'get',
    actorRole: 'PENGEMUDI',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'users get restricted to isOwner(userId) || isManagerial()',
  },
  {
    id: 5,
    name: 'Odometer Rollback by Driver',
    collection: 'vehicles/veh1',
    operation: 'update',
    actorRole: 'PENGEMUDI',
    payload: { lastOdometer: 50000 },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'Driver update requires incoming().lastOdometer >= existing().lastOdometer',
  },
  {
    id: 6,
    name: 'Orphaned Repair Creation',
    collection: 'repairs/rep1',
    operation: 'create',
    actorRole: 'PENGEMUDI',
    payload: { vehicleId: 'does-not-exist', status: 'Laporan Baru' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'repairs create requires exists(/databases/$(database)/documents/vehicles/$(incoming().vehicleId))',
  },
  {
    id: 7,
    name: 'Reporter Identity Spoofing',
    collection: 'repairs/rep1',
    operation: 'create',
    actorRole: 'PENGEMUDI',
    payload: { reporterUid: 'someone-else' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'repairs create requires incoming().reporterUid == request.auth.uid',
  },
  {
    id: 8,
    name: 'Terminal State Tampering by Mechanic',
    collection: 'repairs/rep_done',
    operation: 'update',
    actorRole: 'MEKANIK',
    payload: { status: 'Sedang Dikerjakan' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'repairs update locks existing().status in [Selesai, Ditolak / Dibatalkan] for non-admins',
  },
  {
    id: 9,
    name: 'Audit Log Deletion Attempt',
    collection: 'auditLogs/log1',
    operation: 'delete',
    actorRole: 'SUPER_ADMIN',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'auditLogs sets allow update, delete: if false;',
  },
  {
    id: 10,
    name: 'Path Variable ID Poisoning',
    collection: 'vehicles/invalid$id..poison',
    operation: 'create',
    actorRole: 'SUPER_ADMIN',
    payload: { companyId: 'aura-kasih-trans' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'isValidId(vehicleId) enforces ^[a-zA-Z0-9_\\-]+$ and size <= 128',
  },
  {
    id: 11,
    name: 'Value Poisoning on Warehouse Stock',
    collection: 'warehouseParts/part1',
    operation: 'update',
    actorRole: 'MEKANIK',
    payload: { stock: -10 },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'isValidWarehousePart enforces stock is int && stock >= 0',
  },
  {
    id: 12,
    name: 'Unbounded Array Injection on partsUsed',
    collection: 'repairs/rep1',
    operation: 'update',
    actorRole: 'MEKANIK',
    payload: { partsUsed: Array.from({ length: 30 }, (_, i) => ({ partCode: `P${i}`, qty: 1 })) },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRule: 'isValidRepairOrder enforces partsUsed is list && partsUsed.size() <= 25',
  },
];
