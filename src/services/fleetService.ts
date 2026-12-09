import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../firebase';
import {
  COMPANY_ID,
  OIL_MAINTENANCE_TYPES,
  type AppSetting,
  type MaintenanceSchedule,
  type RepairOrder,
  type RepairPartItem,
  type UserProfile,
  type UserRole,
  type Vehicle,
  type VehicleInventory,
  type WarehousePart,
} from '../types/fleet';
import { addDaysISO, todayISO } from '../utils/format';

export interface ActorInfo {
  uid: string;
  name: string;
  role: UserRole;
}

function cleanStr(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

export async function uploadFleetMedia(file: File, folder: string): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const path = `aura-fleet/${folder}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

export async function writeAuditLog(
  actor: ActorInfo,
  action: string,
  module: string,
  entityId: string,
  summary: string,
): Promise<void> {
  const colPath = 'auditLogs';
  try {
    const newRef = doc(collection(db, colPath));
    await setDoc(newRef, {
      companyId: COMPANY_ID,
      actorUid: actor.uid,
      actorName: cleanStr(actor.name, 120) || 'Staf',
      actorRole: actor.role,
      action: cleanStr(action, 60),
      module: cleanStr(module, 60),
      entityId: cleanStr(entityId, 128),
      summary: cleanStr(summary, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Audit log write warning:', error);
  }
}

// =============================================================================
// VEHICLES CRUD & ODOMETER UPDATE
// =============================================================================
export type VehicleInput = Omit<
  Vehicle,
  'id' | 'companyId' | 'createdBy' | 'createdAt' | 'updatedAt'
>;

export async function createVehicle(input: VehicleInput, actor: ActorInfo): Promise<string> {
  const colPath = 'vehicles';
  const newRef = doc(collection(db, colPath));
  try {
    const payload = stripUndefined({
      companyId: COMPANY_ID,
      hullNumber: cleanStr(input.hullNumber, 40),
      name: cleanStr(input.name, 120),
      category: input.category,
      brand: cleanStr(input.brand, 80),
      model: cleanStr(input.model, 100),
      year: Math.round(Number(input.year) || new Date().getFullYear()),
      plateNumber: cleanStr(input.plateNumber, 32).toUpperCase(),
      chassisNumber: cleanStr(input.chassisNumber, 80),
      engineNumber: cleanStr(input.engineNumber, 80),
      passengerCapacity: Math.max(1, Math.round(Number(input.passengerCapacity) || 1)),
      transmissionType: input.transmissionType,
      engineType: cleanStr(input.engineType, 80),
      lastOdometer: Math.max(0, Math.round(Number(input.lastOdometer) || 0)),
      purchaseDate: cleanStr(input.purchaseDate, 32),
      photoUrl: cleanStr(input.photoUrl, 2048),
      primaryDriverName: cleanStr(input.primaryDriverName, 120),
      status: input.status,
      notes: cleanStr(input.notes, 2000),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(newRef, payload);
    await writeAuditLog(
      actor,
      'TAMBAH_ARMADA',
      'Armada',
      newRef.id,
      `Menambahkan unit ${input.hullNumber} (${input.name} · ${input.plateNumber})`,
    );
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${colPath}/${newRef.id}`);
  }
}

export async function updateVehicle(
  vehicleId: string,
  input: VehicleInput,
  actor: ActorInfo,
): Promise<void> {
  const docPath = `vehicles/${vehicleId}`;
  try {
    const payload = stripUndefined({
      hullNumber: cleanStr(input.hullNumber, 40),
      name: cleanStr(input.name, 120),
      category: input.category,
      brand: cleanStr(input.brand, 80),
      model: cleanStr(input.model, 100),
      year: Math.round(Number(input.year) || new Date().getFullYear()),
      plateNumber: cleanStr(input.plateNumber, 32).toUpperCase(),
      chassisNumber: cleanStr(input.chassisNumber, 80),
      engineNumber: cleanStr(input.engineNumber, 80),
      passengerCapacity: Math.max(1, Math.round(Number(input.passengerCapacity) || 1)),
      transmissionType: input.transmissionType,
      engineType: cleanStr(input.engineType, 80),
      lastOdometer: Math.max(0, Math.round(Number(input.lastOdometer) || 0)),
      purchaseDate: cleanStr(input.purchaseDate, 32),
      photoUrl: cleanStr(input.photoUrl, 2048),
      primaryDriverName: cleanStr(input.primaryDriverName, 120),
      status: input.status,
      notes: cleanStr(input.notes, 2000),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'vehicles', vehicleId), payload);
    await writeAuditLog(
      actor,
      'UBAH_ARMADA',
      'Armada',
      vehicleId,
      `Memperbarui data unit ${input.hullNumber} (Status: ${input.status}, KM: ${input.lastOdometer})`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateVehicleOdometer(
  vehicle: Vehicle,
  newOdometer: number,
  actor: ActorInfo,
  adminOverride = false,
): Promise<void> {
  const rounded = Math.max(0, Math.round(newOdometer));
  if (rounded < vehicle.lastOdometer && !adminOverride) {
    throw new Error(
      `Kilometer baru (${rounded.toLocaleString('id-ID')} km) tidak boleh lebih rendah dari kilometer terakhir (${vehicle.lastOdometer.toLocaleString('id-ID')} km) tanpa persetujuan admin.`,
    );
  }
  const docPath = `vehicles/${vehicle.id}`;
  try {
    await updateDoc(doc(db, 'vehicles', vehicle.id), {
      lastOdometer: rounded,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      adminOverride ? 'KOREKSI_ODOMETER_ADMIN' : 'UPDATE_ODOMETER',
      'Armada',
      vehicle.id,
      `Odometer ${vehicle.hullNumber} diubah dari ${vehicle.lastOdometer} km ke ${rounded} km`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteVehicle(vehicle: Vehicle, actor: ActorInfo): Promise<void> {
  const docPath = `vehicles/${vehicle.id}`;
  try {
    await deleteDoc(doc(db, 'vehicles', vehicle.id));
    await writeAuditLog(
      actor,
      'HAPUS_ARMADA',
      'Armada',
      vehicle.id,
      `Menghapus unit ${vehicle.hullNumber} (${vehicle.name})`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// =============================================================================
// REPAIRS CRUD + WAREHOUSE STOCK AUTO-DEDUCTION
// =============================================================================
export type RepairCreateInput = Omit<
  RepairOrder,
  'id' | 'companyId' | 'reporterUid' | 'createdAt' | 'updatedAt'
>;

export async function createRepairOrder(
  input: RepairCreateInput,
  vehicle: Vehicle,
  actor: ActorInfo,
  warehouseParts: WarehousePart[],
  autoUpdateOdometer = true,
): Promise<string> {
  const newRef = doc(collection(db, 'repairs'));
  const safeOdo = Math.max(0, Math.round(Number(input.odometerAtDamage) || vehicle.lastOdometer));
  const sanitizedParts: RepairPartItem[] = (input.partsUsed || []).slice(0, 25).map((p) => ({
    partId: p.partId,
    partCode: cleanStr(p.partCode, 60),
    partName: cleanStr(p.partName, 140),
    qty: Math.max(1, Math.round(Number(p.qty) || 1)),
    unit: cleanStr(p.unit, 32) || 'Pcs',
    unitPrice: Math.max(0, Number(p.unitPrice) || 0),
    fromWarehouse: Boolean(p.fromWarehouse),
    stockDeducted: Boolean(p.fromWarehouse && p.partId),
  }));

  const partsCost =
    sanitizedParts.length > 0
      ? sanitizedParts.reduce((acc, p) => acc + p.qty * p.unitPrice, 0)
      : Math.max(0, Number(input.partsCost) || 0);
  const laborCost = Math.max(0, Number(input.laborCost) || 0);
  const totalCost = laborCost + partsCost;

  try {
    const batch = writeBatch(db);

    batch.set(newRef, {
      companyId: COMPANY_ID,
      reportNumber: cleanStr(input.reportNumber, 64),
      reportDate: cleanStr(input.reportDate, 32) || todayISO(),
      vehicleId: vehicle.id,
      vehicleHullNumber: vehicle.hullNumber,
      vehicleName: vehicle.name,
      odometerAtDamage: safeOdo,
      reporterName: cleanStr(input.reporterName, 120) || actor.name,
      reporterUid: actor.uid,
      damageType: cleanStr(input.damageType, 160),
      damageCategory: input.damageCategory,
      description: cleanStr(input.description, 3000),
      mediaUrl: cleanStr(input.mediaUrl, 2048),
      urgency: input.urgency,
      repairAction: cleanStr(input.repairAction, 3000),
      mechanicName: cleanStr(input.mechanicName, 120),
      partsUsed: sanitizedParts,
      laborCost,
      partsCost,
      totalCost,
      startDate: cleanStr(input.startDate, 32),
      completionDate: cleanStr(input.completionDate, 32),
      notes: cleanStr(input.notes, 2000),
      status: input.status,
      approvedBy: cleanStr(input.approvedBy, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Deduct warehouse stock atomically if parts come from warehouse
    for (const used of sanitizedParts) {
      if (used.fromWarehouse && used.partId) {
        const currentPart = warehouseParts.find((wp) => wp.id === used.partId);
        if (currentPart) {
          const nextStock = Math.max(0, currentPart.stock - used.qty);
          batch.update(doc(db, 'warehouseParts', used.partId), {
            stock: nextStock,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    // Update vehicle odometer if strictly higher
    if (autoUpdateOdometer && safeOdo > vehicle.lastOdometer) {
      batch.update(doc(db, 'vehicles', vehicle.id), {
        lastOdometer: safeOdo,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await writeAuditLog(
      actor,
      'BUAT_LAPORAN_PERBAIKAN',
      'Perbaikan',
      newRef.id,
      `Laporan ${input.reportNumber} pada ${vehicle.hullNumber} (${input.damageCategory} · ${input.status})`,
    );
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `repairs/${newRef.id}`);
  }
}

export async function updateRepairOrder(
  existing: RepairOrder,
  updates: Partial<RepairOrder>,
  actor: ActorInfo,
  warehouseParts: WarehousePart[],
  vehicle?: Vehicle,
): Promise<void> {
  const docPath = `repairs/${existing.id}`;
  try {
    const batch = writeBatch(db);

    const incomingParts: RepairPartItem[] = (updates.partsUsed ?? existing.partsUsed ?? [])
      .slice(0, 25)
      .map((p) => ({
        partId: p.partId,
        partCode: cleanStr(p.partCode, 60),
        partName: cleanStr(p.partName, 140),
        qty: Math.max(1, Math.round(Number(p.qty) || 1)),
        unit: cleanStr(p.unit, 32) || 'Pcs',
        unitPrice: Math.max(0, Number(p.unitPrice) || 0),
        fromWarehouse: Boolean(p.fromWarehouse),
        stockDeducted: Boolean(p.stockDeducted),
      }));

    // Deduct stock ONLY for newly added warehouse parts not yet deducted
    const stockDeltaMap = new Map<string, number>();
    const finalizedParts = incomingParts.map((p) => {
      if (p.fromWarehouse && p.partId && !p.stockDeducted) {
        stockDeltaMap.set(p.partId, (stockDeltaMap.get(p.partId) || 0) + p.qty);
        return { ...p, stockDeducted: true };
      }
      return p;
    });

    for (const [partId, qtyToDeduct] of stockDeltaMap.entries()) {
      const wp = warehouseParts.find((item) => item.id === partId);
      if (wp) {
        batch.update(doc(db, 'warehouseParts', partId), {
          stock: Math.max(0, wp.stock - qtyToDeduct),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const partsCost =
      finalizedParts.length > 0
        ? finalizedParts.reduce((acc, p) => acc + p.qty * p.unitPrice, 0)
        : Math.max(0, Number(updates.partsCost ?? existing.partsCost) || 0);
    const laborCost = Math.max(0, Number(updates.laborCost ?? existing.laborCost) || 0);
    const totalCost = laborCost + partsCost;

    let payload: Record<string, unknown>;
    if (actor.role === 'PIMPINAN') {
      payload = {
        status: updates.status ?? existing.status,
        approvedBy: cleanStr(updates.approvedBy ?? actor.name, 120),
        notes: cleanStr(updates.notes ?? existing.notes, 2000),
        updatedAt: serverTimestamp(),
      };
    } else if (actor.role === 'MEKANIK') {
      payload = {
        repairAction: cleanStr(updates.repairAction ?? existing.repairAction, 3000),
        mechanicName: cleanStr(updates.mechanicName ?? existing.mechanicName ?? actor.name, 120),
        partsUsed: finalizedParts,
        laborCost,
        partsCost,
        totalCost,
        startDate: cleanStr(updates.startDate ?? existing.startDate, 32),
        completionDate: cleanStr(updates.completionDate ?? existing.completionDate, 32),
        notes: cleanStr(updates.notes ?? existing.notes, 2000),
        status: updates.status ?? existing.status,
        updatedAt: serverTimestamp(),
      };
    } else {
      payload = {
        odometerAtDamage: Math.max(
          0,
          Math.round(Number(updates.odometerAtDamage ?? existing.odometerAtDamage) || 0),
        ),
        damageType: cleanStr(updates.damageType ?? existing.damageType, 160),
        damageCategory: updates.damageCategory ?? existing.damageCategory,
        description: cleanStr(updates.description ?? existing.description, 3000),
        mediaUrl: cleanStr(updates.mediaUrl ?? existing.mediaUrl, 2048),
        urgency: updates.urgency ?? existing.urgency,
        repairAction: cleanStr(updates.repairAction ?? existing.repairAction, 3000),
        mechanicName: cleanStr(updates.mechanicName ?? existing.mechanicName, 120),
        partsUsed: finalizedParts,
        laborCost,
        partsCost,
        totalCost,
        startDate: cleanStr(updates.startDate ?? existing.startDate, 32),
        completionDate: cleanStr(updates.completionDate ?? existing.completionDate, 32),
        notes: cleanStr(updates.notes ?? existing.notes, 2000),
        status: updates.status ?? existing.status,
        approvedBy: cleanStr(updates.approvedBy ?? existing.approvedBy, 120),
        updatedAt: serverTimestamp(),
      };
    }

    batch.update(doc(db, 'repairs', existing.id), payload);

    // Sync vehicle status when repair enters work or completes (for admin/mechanic)
    if (vehicle && (actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN_OPERASIONAL' || actor.role === 'MEKANIK')) {
      if (updates.status === 'Sedang Dikerjakan' && vehicle.status !== 'MAINTENANCE') {
        batch.update(doc(db, 'vehicles', vehicle.id), {
          status: 'MAINTENANCE',
          updatedAt: serverTimestamp(),
        });
      } else if (updates.status === 'Selesai' && vehicle.status !== 'READY') {
        batch.update(doc(db, 'vehicles', vehicle.id), {
          status: 'READY',
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    await writeAuditLog(
      actor,
      'UPDATE_PERBAIKAN',
      'Perbaikan',
      existing.id,
      `Perbaikan ${existing.reportNumber} (${existing.vehicleHullNumber}) → Status: ${updates.status ?? existing.status}, Total: Rp ${totalCost.toLocaleString('id-ID')}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteRepairOrder(repair: RepairOrder, actor: ActorInfo): Promise<void> {
  const docPath = `repairs/${repair.id}`;
  try {
    await deleteDoc(doc(db, 'repairs', repair.id));
    await writeAuditLog(
      actor,
      'HAPUS_PERBAIKAN',
      'Perbaikan',
      repair.id,
      `Menghapus laporan perbaikan ${repair.reportNumber} (${repair.vehicleHullNumber})`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// =============================================================================
// VEHICLE INVENTORIES (SEPARATE FROM WAREHOUSE STOCK)
// =============================================================================
export type VehicleInventoryInput = Omit<
  VehicleInventory,
  'id' | 'companyId' | 'vehicleHullNumber' | 'vehicleName' | 'createdBy' | 'createdAt' | 'updatedAt'
>;

export async function createVehicleInventory(
  input: VehicleInventoryInput,
  vehicle: Vehicle,
  actor: ActorInfo,
): Promise<string> {
  const newRef = doc(collection(db, 'vehicleInventories'));
  try {
    await setDoc(newRef, {
      companyId: COMPANY_ID,
      vehicleId: vehicle.id,
      vehicleHullNumber: vehicle.hullNumber,
      vehicleName: vehicle.name,
      itemCode: cleanStr(input.itemCode, 60),
      itemName: cleanStr(input.itemName, 140),
      category: input.category,
      inventoryType: input.inventoryType,
      quantity: Math.max(0, Math.round(Number(input.quantity) || 0)),
      unit: cleanStr(input.unit, 32) || 'Unit',
      condition: input.condition,
      checkStatus: input.checkStatus,
      lastCheckedDate: cleanStr(input.lastCheckedDate, 32) || todayISO(),
      lastCheckedBy: cleanStr(input.lastCheckedBy || actor.name, 120),
      storageLocation: cleanStr(input.storageLocation, 120),
      photoUrl: cleanStr(input.photoUrl, 2048),
      notes: cleanStr(input.notes, 1500),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'TAMBAH_INVENTARIS_BUS',
      'Inventaris',
      newRef.id,
      `Menambah inventaris ${input.itemName} (${input.quantity} ${input.unit}) pada ${vehicle.hullNumber}`,
    );
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `vehicleInventories/${newRef.id}`);
  }
}

export async function updateVehicleInventory(
  item: VehicleInventory,
  updates: Partial<VehicleInventory>,
  actor: ActorInfo,
): Promise<void> {
  const docPath = `vehicleInventories/${item.id}`;
  try {
    const payload =
      actor.role === 'PENGEMUDI'
        ? {
            quantity: Math.max(0, Math.round(Number(updates.quantity ?? item.quantity) || 0)),
            condition: updates.condition ?? item.condition,
            checkStatus: updates.checkStatus ?? item.checkStatus,
            lastCheckedDate: cleanStr(updates.lastCheckedDate || todayISO(), 32),
            lastCheckedBy: cleanStr(actor.name, 120),
            notes: cleanStr(updates.notes ?? item.notes, 1500),
            updatedAt: serverTimestamp(),
          }
        : {
            itemCode: cleanStr(updates.itemCode ?? item.itemCode, 60),
            itemName: cleanStr(updates.itemName ?? item.itemName, 140),
            category: updates.category ?? item.category,
            inventoryType: updates.inventoryType ?? item.inventoryType,
            quantity: Math.max(0, Math.round(Number(updates.quantity ?? item.quantity) || 0)),
            unit: cleanStr(updates.unit ?? item.unit, 32) || 'Unit',
            condition: updates.condition ?? item.condition,
            checkStatus: updates.checkStatus ?? item.checkStatus,
            lastCheckedDate: cleanStr(updates.lastCheckedDate || todayISO(), 32),
            lastCheckedBy: cleanStr(updates.lastCheckedBy || actor.name, 120),
            storageLocation: cleanStr(updates.storageLocation ?? item.storageLocation, 120),
            photoUrl: cleanStr(updates.photoUrl ?? item.photoUrl, 2048),
            notes: cleanStr(updates.notes ?? item.notes, 1500),
            updatedAt: serverTimestamp(),
          };
    await updateDoc(doc(db, 'vehicleInventories', item.id), payload);
    await writeAuditLog(
      actor,
      'PERIKSA_INVENTARIS_BUS',
      'Inventaris',
      item.id,
      `Checklist ${item.itemName} (${item.vehicleHullNumber}): ${payload.checkStatus} / Kondisi ${payload.condition}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteVehicleInventory(
  item: VehicleInventory,
  actor: ActorInfo,
): Promise<void> {
  const docPath = `vehicleInventories/${item.id}`;
  try {
    await deleteDoc(doc(db, 'vehicleInventories', item.id));
    await writeAuditLog(
      actor,
      'HAPUS_INVENTARIS_BUS',
      'Inventaris',
      item.id,
      `Menghapus inventaris ${item.itemName} dari ${item.vehicleHullNumber}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// =============================================================================
// WAREHOUSE PARTS CRUD
// =============================================================================
export type WarehousePartInput = Omit<
  WarehousePart,
  'id' | 'companyId' | 'createdBy' | 'createdAt' | 'updatedAt'
>;

export async function createWarehousePart(
  input: WarehousePartInput,
  actor: ActorInfo,
): Promise<string> {
  const newRef = doc(collection(db, 'warehouseParts'));
  try {
    await setDoc(newRef, {
      companyId: COMPANY_ID,
      partCode: cleanStr(input.partCode, 60).toUpperCase(),
      partName: cleanStr(input.partName, 160),
      category: cleanStr(input.category, 80),
      stock: Math.max(0, Math.round(Number(input.stock) || 0)),
      minStock: Math.max(0, Math.round(Number(input.minStock) || 0)),
      unit: cleanStr(input.unit, 32) || 'Pcs',
      unitPrice: Math.max(0, Number(input.unitPrice) || 0),
      supplier: cleanStr(input.supplier, 120),
      rackLocation: cleanStr(input.rackLocation, 80),
      notes: cleanStr(input.notes, 1500),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'TAMBAH_SPARE_PART',
      'Gudang',
      newRef.id,
      `Menambah stok gudang ${input.partCode} — ${input.partName} (Stok: ${input.stock} ${input.unit})`,
    );
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `warehouseParts/${newRef.id}`);
  }
}

export async function updateWarehousePart(
  partId: string,
  input: WarehousePartInput,
  actor: ActorInfo,
): Promise<void> {
  const docPath = `warehouseParts/${partId}`;
  try {
    await updateDoc(doc(db, 'warehouseParts', partId), {
      partCode: cleanStr(input.partCode, 60).toUpperCase(),
      partName: cleanStr(input.partName, 160),
      category: cleanStr(input.category, 80),
      stock: Math.max(0, Math.round(Number(input.stock) || 0)),
      minStock: Math.max(0, Math.round(Number(input.minStock) || 0)),
      unit: cleanStr(input.unit, 32) || 'Pcs',
      unitPrice: Math.max(0, Number(input.unitPrice) || 0),
      supplier: cleanStr(input.supplier, 120),
      rackLocation: cleanStr(input.rackLocation, 80),
      notes: cleanStr(input.notes, 1500),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'UBAH_SPARE_PART',
      'Gudang',
      partId,
      `Memperbarui stok gudang ${input.partCode} — ${input.partName} (Stok: ${input.stock} ${input.unit})`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteWarehousePart(part: WarehousePart, actor: ActorInfo): Promise<void> {
  const docPath = `warehouseParts/${part.id}`;
  try {
    await deleteDoc(doc(db, 'warehouseParts', part.id));
    await writeAuditLog(
      actor,
      'HAPUS_SPARE_PART',
      'Gudang',
      part.id,
      `Menghapus suku cadang gudang ${part.partCode} — ${part.partName}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// =============================================================================
// MAINTENANCE SCHEDULES & COMPLETION LOGGING (ATOMIC ROLLOVER)
// =============================================================================
export interface MaintenanceScheduleInput {
  vehicleId: string;
  maintenanceType: MaintenanceSchedule['maintenanceType'];
  lastServiceOdometer: number;
  lastServiceDate: string;
  intervalKm: number;
  intervalDays: number;
  estimatedCost: number;
  notes?: string;
}

export async function createMaintenanceSchedule(
  input: MaintenanceScheduleInput,
  vehicle: Vehicle,
  actor: ActorInfo,
): Promise<string> {
  const newRef = doc(collection(db, 'maintenanceSchedules'));
  const lastKm = Math.max(0, Math.round(Number(input.lastServiceOdometer) || 0));
  const intKm = Math.max(500, Math.round(Number(input.intervalKm) || 10000));
  const intDays = Math.max(7, Math.round(Number(input.intervalDays) || 90));
  const lastDate = cleanStr(input.lastServiceDate, 32) || todayISO();
  const isOilType = OIL_MAINTENANCE_TYPES.includes(input.maintenanceType);

  try {
    await setDoc(newRef, {
      companyId: COMPANY_ID,
      vehicleId: vehicle.id,
      vehicleHullNumber: vehicle.hullNumber,
      vehicleName: vehicle.name,
      maintenanceType: input.maintenanceType,
      isOilType,
      lastServiceOdometer: lastKm,
      lastServiceDate: lastDate,
      intervalKm: intKm,
      intervalDays: intDays,
      nextTargetOdometer: lastKm + intKm,
      nextEstimatedDate: addDaysISO(lastDate, intDays),
      estimatedCost: Math.max(0, Number(input.estimatedCost) || 0),
      notes: cleanStr(input.notes, 1500),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'BUAT_JADWAL_PERAWATAN',
      isOilType ? 'Jadwal Oli' : 'Perawatan Berkala',
      newRef.id,
      `Jadwal ${input.maintenanceType} untuk ${vehicle.hullNumber} target ${(lastKm + intKm).toLocaleString('id-ID')} km`,
    );
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `maintenanceSchedules/${newRef.id}`);
  }
}

export async function completeMaintenanceSchedule(
  schedule: MaintenanceSchedule,
  vehicle: Vehicle,
  completionData: {
    serviceOdometer: number;
    serviceDate: string;
    cost: number;
    mechanicName: string;
    notes: string;
  },
  actor: ActorInfo,
): Promise<void> {
  const serviceKm = Math.max(
    schedule.lastServiceOdometer,
    Math.round(Number(completionData.serviceOdometer) || vehicle.lastOdometer),
  );
  const serviceDate = cleanStr(completionData.serviceDate, 32) || todayISO();
  const nextTargetOdometer = serviceKm + schedule.intervalKm;
  const nextEstimatedDate = addDaysISO(serviceDate, schedule.intervalDays);
  const cost = Math.max(0, Number(completionData.cost) || 0);

  const logRef = doc(collection(db, 'maintenanceLogs'));
  try {
    const batch = writeBatch(db);

    // 1. Roll schedule forward automatically
    batch.update(doc(db, 'maintenanceSchedules', schedule.id), {
      lastServiceOdometer: serviceKm,
      lastServiceDate: serviceDate,
      nextTargetOdometer,
      nextEstimatedDate,
      estimatedCost: cost > 0 ? cost : schedule.estimatedCost,
      notes: cleanStr(completionData.notes, 1500),
      updatedAt: serverTimestamp(),
    });

    // 2. Append permanent maintenance history log
    batch.set(logRef, {
      companyId: COMPANY_ID,
      scheduleId: schedule.id,
      vehicleId: vehicle.id,
      vehicleHullNumber: vehicle.hullNumber,
      vehicleName: vehicle.name,
      maintenanceType: schedule.maintenanceType,
      isOilType: schedule.isOilType,
      serviceOdometer: serviceKm,
      serviceDate,
      cost,
      mechanicName: cleanStr(completionData.mechanicName || actor.name, 120),
      notes: cleanStr(completionData.notes, 1500),
      recordedBy: actor.uid,
      createdAt: serverTimestamp(),
    });

    // 3. Advance vehicle odometer if serviceKm > lastOdometer
    if (serviceKm > vehicle.lastOdometer) {
      batch.update(doc(db, 'vehicles', vehicle.id), {
        lastOdometer: serviceKm,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await writeAuditLog(
      actor,
      'SELESAI_PERAWATAN',
      schedule.isOilType ? 'Jadwal Oli' : 'Perawatan Berkala',
      schedule.id,
      `Selesai ${schedule.maintenanceType} pada ${vehicle.hullNumber} di ${serviceKm.toLocaleString('id-ID')} km (Target baru: ${nextTargetOdometer.toLocaleString('id-ID')} km)`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `maintenanceSchedules/${schedule.id}`);
  }
}

export async function deleteMaintenanceSchedule(
  schedule: MaintenanceSchedule,
  actor: ActorInfo,
): Promise<void> {
  const docPath = `maintenanceSchedules/${schedule.id}`;
  try {
    await deleteDoc(doc(db, 'maintenanceSchedules', schedule.id));
    await writeAuditLog(
      actor,
      'HAPUS_JADWAL_PERAWATAN',
      'Perawatan Berkala',
      schedule.id,
      `Menghapus jadwal ${schedule.maintenanceType} untuk ${schedule.vehicleHullNumber}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// =============================================================================
// USERS & SETTINGS
// =============================================================================
export async function createStaffUser(
  input: {
    displayName: string;
    email?: string;
    phone: string;
    role: UserRole;
    isActive: boolean;
    assignedVehicleId: string;
  },
  actor: ActorInfo,
): Promise<string> {
  const newRef = doc(collection(db, 'users'));
  try {
    await setDoc(newRef, {
      companyId: COMPANY_ID,
      uid: newRef.id,
      displayName: cleanStr(input.displayName, 120),
      email: cleanStr(input.email, 200),
      phone: cleanStr(input.phone, 32),
      role: input.role,
      isActive: input.isActive,
      assignedVehicleId: cleanStr(input.assignedVehicleId, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'TAMBAH_PENGGUNA',
      'Pengguna',
      newRef.id,
      `Menambahkan staf ${input.displayName} dengan peran ${input.role}`,
    );
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${newRef.id}`);
  }
}

export async function updateUserRoleAndStatus(
  targetUser: UserProfile,
  updates: {
    displayName: string;
    email?: string;
    phone: string;
    role: UserRole;
    isActive: boolean;
    assignedVehicleId: string;
  },
  actor: ActorInfo,
): Promise<void> {
  const docPath = `users/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      displayName: cleanStr(updates.displayName, 120),
      email: cleanStr(updates.email ?? targetUser.email, 200),
      phone: cleanStr(updates.phone, 32),
      role: updates.role,
      isActive: updates.isActive,
      assignedVehicleId: cleanStr(updates.assignedVehicleId, 128),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'UBAH_HAK_AKSES',
      'Pengguna',
      targetUser.uid,
      `Mengubah peran ${targetUser.displayName} menjadi ${updates.role} (Aktif: ${updates.isActive ? 'Ya' : 'Tidak'})`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteStaffUser(targetUser: UserProfile, actor: ActorInfo): Promise<void> {
  const docPath = `users/${targetUser.uid}`;
  try {
    await deleteDoc(doc(db, 'users', targetUser.uid));
    await writeAuditLog(
      actor,
      'HAPUS_PENGGUNA',
      'Pengguna',
      targetUser.uid,
      `Menghapus data staf ${targetUser.displayName}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function saveAppSettings(
  input: Omit<AppSetting, 'id' | 'companyId' | 'updatedBy' | 'updatedAt'>,
  actor: ActorInfo,
): Promise<void> {
  const docPath = 'appSettings/default';
  try {
    await setDoc(
      doc(db, 'appSettings', 'default'),
      {
        companyId: COMPANY_ID,
        companyName: cleanStr(input.companyName, 120) || 'PO Aura Kasih Trans',
        companyAddress: cleanStr(input.companyAddress, 300),
        companyPhone: cleanStr(input.companyPhone, 40),
        oilWarningKmThreshold: Math.max(
          100,
          Math.min(50000, Math.round(Number(input.oilWarningKmThreshold) || 1000)),
        ),
        oilWarningDaysThreshold: Math.max(
          1,
          Math.min(365, Math.round(Number(input.oilWarningDaysThreshold) || 14)),
        ),
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    await writeAuditLog(
      actor,
      'UBAH_PENGATURAN',
      'Pengaturan',
      'default',
      `Memperbarui pengaturan ambang pengingat (${input.oilWarningKmThreshold} km / ${input.oilWarningDaysThreshold} hari)`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}
