import type { Timestamp } from 'firebase/firestore';

export const COMPANY_ID = 'aura-kasih-trans';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'wahyu.novarianto2012@gmail.com';

export const DEFAULT_FLEET_IMAGES = {
  HERO_LOGIN: '/src/assets/images/hero_login_bus_1796785360204.jpg',
  'Big Bus': '/src/assets/images/fleet_big_bus_1796785361273.jpg',
  'Medium Bus': '/src/assets/images/fleet_medium_bus_1796785362487.jpg',
  'Mobil Kecil': '/src/assets/images/fleet_ops_vehicle_1796785363233.jpg',
  Operasional: '/src/assets/images/fleet_ops_vehicle_1796785363233.jpg',
} as const;

export type UserRole =
  | 'SUPER_ADMIN'
  | 'PIMPINAN'
  | 'ADMIN_OPERASIONAL'
  | 'MEKANIK'
  | 'PENGEMUDI';

export const USER_ROLES: { value: UserRole; label: string; desc: string }[] = [
  {
    value: 'SUPER_ADMIN',
    label: 'Super Admin',
    desc: 'Akses penuh seluruh data, pengguna, audit log, backup & pengaturan.',
  },
  {
    value: 'PIMPINAN',
    label: 'Pimpinan',
    desc: 'Pantau dashboard, laporan biaya, kondisi armada, dan persetujuan perbaikan.',
  },
  {
    value: 'ADMIN_OPERASIONAL',
    label: 'Admin Operasional',
    desc: 'Kelola data armada, jadwal servis, inventaris, gudang & laporan.',
  },
  {
    value: 'MEKANIK',
    label: 'Mekanik',
    desc: 'Kerjakan tugas perbaikan, catat pemakaian spare part & servis berkala.',
  },
  {
    value: 'PENGEMUDI',
    label: 'Pengemudi',
    desc: 'Laporkan kerusakan, perbarui kilometer & checklist inventaris unit.',
  },
];

export type VehicleCategory = 'Big Bus' | 'Medium Bus' | 'Mobil Kecil' | 'Operasional';
export type VehicleStatus = 'READY' | 'MAINTENANCE' | 'BREAKDOWN' | 'NOT READY';
export type TransmissionType = 'Manual' | 'Automatic' | 'AMT';

export const VEHICLE_CATEGORIES: VehicleCategory[] = [
  'Big Bus',
  'Medium Bus',
  'Mobil Kecil',
  'Operasional',
];
export const VEHICLE_STATUSES: { value: VehicleStatus; label: string }[] = [
  { value: 'READY', label: 'READY — Siap Operasional' },
  { value: 'MAINTENANCE', label: 'MAINTENANCE — Sedang Perawatan' },
  { value: 'BREAKDOWN', label: 'BREAKDOWN — Mengalami Kerusakan' },
  { value: 'NOT READY', label: 'NOT READY — Belum Siap Operasional' },
];

export const DAMAGE_CATEGORIES = [
  'Mesin',
  'Transmisi',
  'Sistem pengereman',
  'Kelistrikan',
  'AC',
  'Suspensi',
  'Ban dan roda',
  'Body dan eksterior',
  'Interior',
  'Sistem pendingin',
  'Lainnya',
] as const;

export type DamageCategory = (typeof DAMAGE_CATEGORIES)[number];

export const REPAIR_STATUSES = [
  'Laporan Baru',
  'Menunggu Persetujuan',
  'Menunggu Spare Part',
  'Sedang Dikerjakan',
  'Selesai',
  'Ditolak / Dibatalkan',
] as const;

export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export const URGENCY_LEVELS = ['Rendah', 'Sedang', 'Tinggi', 'Darurat'] as const;
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];

export const INVENTORY_CATEGORIES = [
  'Spare part cadangan',
  'Peralatan mekanik',
  'Peralatan keselamatan',
  'Peralatan kebersihan',
  'Peralatan operasional',
  'Perlengkapan kendaraan',
] as const;

export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];
export type InventoryType = 'HABIS_PAKAI' | 'TIDAK_HABIS_PAKAI';
export type InventoryCondition = 'Baik' | 'Rusak' | 'Hilang' | 'Perlu Penggantian';
export type InventoryCheckStatus = 'Tersedia' | 'Tidak tersedia' | 'Rusak' | 'Perlu ditambah';

export const MAINTENANCE_TYPES = [
  'Oli mesin',
  'Filter oli',
  'Filter solar',
  'Filter udara',
  'Oli transmisi',
  'Oli gardan',
  'Air radiator / coolant',
  'Minyak rem',
  'Pemeriksaan kampas rem',
  'Pemeriksaan ban',
  'Pemeriksaan aki',
  'Servis AC',
  'Pemeriksaan kaki-kaki',
] as const;

export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number];

export const OIL_MAINTENANCE_TYPES: MaintenanceType[] = [
  'Oli mesin',
  'Filter oli',
  'Oli transmisi',
  'Oli gardan',
];

export interface UserProfile {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  role: UserRole;
  isActive: boolean;
  assignedVehicleId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Vehicle {
  id: string;
  companyId: string;
  hullNumber: string;
  name: string;
  category: VehicleCategory;
  brand: string;
  model: string;
  year: number;
  plateNumber: string;
  chassisNumber?: string;
  engineNumber?: string;
  passengerCapacity: number;
  transmissionType: TransmissionType;
  engineType?: string;
  lastOdometer: number;
  purchaseDate?: string;
  photoUrl?: string;
  primaryDriverName?: string;
  status: VehicleStatus;
  notes?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RepairPartItem {
  partId?: string;
  partCode: string;
  partName: string;
  qty: number;
  unit: string;
  unitPrice: number;
  fromWarehouse: boolean;
  stockDeducted?: boolean;
}

export interface RepairOrder {
  id: string;
  companyId: string;
  reportNumber: string;
  reportDate: string;
  vehicleId: string;
  vehicleHullNumber: string;
  vehicleName: string;
  odometerAtDamage: number;
  reporterName: string;
  reporterUid: string;
  damageType: string;
  damageCategory: DamageCategory;
  description: string;
  mediaUrl?: string;
  urgency: UrgencyLevel;
  repairAction?: string;
  mechanicName?: string;
  partsUsed: RepairPartItem[];
  laborCost: number;
  partsCost: number;
  totalCost: number;
  startDate?: string;
  completionDate?: string;
  notes?: string;
  status: RepairStatus;
  approvedBy?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface VehicleInventory {
  id: string;
  companyId: string;
  vehicleId: string;
  vehicleHullNumber: string;
  vehicleName: string;
  itemCode: string;
  itemName: string;
  category: InventoryCategory;
  inventoryType: InventoryType;
  quantity: number;
  unit: string;
  condition: InventoryCondition;
  checkStatus: InventoryCheckStatus;
  lastCheckedDate: string;
  lastCheckedBy?: string;
  storageLocation?: string;
  photoUrl?: string;
  notes?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WarehousePart {
  id: string;
  companyId: string;
  partCode: string;
  partName: string;
  category: string;
  stock: number;
  minStock: number;
  unit: string;
  unitPrice: number;
  supplier?: string;
  rackLocation?: string;
  notes?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MaintenanceSchedule {
  id: string;
  companyId: string;
  vehicleId: string;
  vehicleHullNumber: string;
  vehicleName: string;
  maintenanceType: MaintenanceType;
  isOilType: boolean;
  lastServiceOdometer: number;
  lastServiceDate: string;
  intervalKm: number;
  intervalDays: number;
  nextTargetOdometer: number;
  nextEstimatedDate: string;
  estimatedCost: number;
  notes?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MaintenanceLog {
  id: string;
  companyId: string;
  scheduleId: string;
  vehicleId: string;
  vehicleHullNumber: string;
  vehicleName: string;
  maintenanceType: string;
  isOilType: boolean;
  serviceOdometer: number;
  serviceDate: string;
  cost: number;
  mechanicName?: string;
  notes?: string;
  recordedBy: string;
  createdAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  companyId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  entityId: string;
  summary: string;
  createdAt?: Timestamp;
}

export interface AppSetting {
  id: string;
  companyId: string;
  companyName: string;
  companyAddress?: string;
  companyPhone?: string;
  oilWarningKmThreshold: number;
  oilWarningDaysThreshold: number;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export type NavPage =
  | 'dashboard'
  | 'armada'
  | 'laporan-kerusakan'
  | 'riwayat-perbaikan'
  | 'inventaris'
  | 'gudang'
  | 'jadwal-oli'
  | 'perawatan-berkala'
  | 'laporan-biaya'
  | 'notifikasi'
  | 'pengguna'
  | 'pengaturan';

export interface DerivedNotification {
  id: string;
  severity: 'MERAH' | 'KUNING' | 'INFO';
  category:
    | 'Oli Segera'
    | 'Servis Terlambat'
    | 'Laporan Baru'
    | 'Perbaikan Aktif'
    | 'Stok Menipis'
    | 'Inventaris Bermasalah'
    | 'Armada Belum Siap';
  title: string;
  description: string;
  targetPage: NavPage;
  targetVehicleId?: string;
  targetEntityId?: string;
  timestampLabel: string;
}

export function isFleetAdminRole(role?: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN_OPERASIONAL';
}

export function isManagerialRole(role?: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'PIMPINAN' || role === 'ADMIN_OPERASIONAL';
}

export function canEditRepairs(role?: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN_OPERASIONAL' || role === 'MEKANIK';
}

export function canApproveRepairs(role?: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'PIMPINAN' || role === 'ADMIN_OPERASIONAL';
}

export function getRoleLabel(role?: UserRole): string {
  return USER_ROLES.find((r) => r.value === role)?.label || role || 'Pengguna';
}
