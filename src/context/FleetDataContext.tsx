import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from './AuthContext';
import {
  COMPANY_ID,
  isManagerialRole,
  type AppSetting,
  type AuditLog,
  type DerivedNotification,
  type MaintenanceLog,
  type MaintenanceSchedule,
  type RepairOrder,
  type UserProfile,
  type Vehicle,
  type VehicleInventory,
  type WarehousePart,
} from '../types/fleet';
import { evaluateMaintenanceSchedule, formatDateID, formatKm } from '../utils/format';

interface FleetDataContextValue {
  vehicles: Vehicle[];
  repairs: RepairOrder[];
  vehicleInventories: VehicleInventory[];
  warehouseParts: WarehousePart[];
  maintenanceSchedules: MaintenanceSchedule[];
  maintenanceLogs: MaintenanceLog[];
  users: UserProfile[];
  auditLogs: AuditLog[];
  settings: AppSetting;
  notifications: DerivedNotification[];
  readNotificationIds: string[];
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  loading: boolean;
}

const DEFAULT_SETTINGS: AppSetting = {
  id: 'default',
  companyId: COMPANY_ID,
  companyName: 'PO Aura Kasih Trans',
  companyAddress: 'Pool Utama PO Aura Kasih Trans',
  companyPhone: '',
  oilWarningKmThreshold: 1000,
  oilWarningDaysThreshold: 14,
  updatedBy: 'system',
};

const FleetDataContext = createContext<FleetDataContextValue | null>(null);

export function FleetDataProvider({ children }: { children: React.ReactNode }) {
  const { authReady, profile } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [repairs, setRepairs] = useState<RepairOrder[]>([]);
  const [vehicleInventories, setVehicleInventories] = useState<VehicleInventory[]>([]);
  const [warehouseParts, setWarehouseParts] = useState<WarehousePart[]>([]);
  const [maintenanceSchedules, setMaintenanceSchedules] = useState<MaintenanceSchedule[]>([]);
  const [maintenanceLogs, setMaintenanceLogs] = useState<MaintenanceLog[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [settings, setSettings] = useState<AppSetting>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);

  const uid = profile.uid;
  const role = profile.role;
  const isActive = Boolean(profile.isActive);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`aura_fleet_read_notifs_${uid}`);
      setReadNotificationIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setReadNotificationIds([]);
    }
  }, [uid]);

  useEffect(() => {
    if (!authReady || !isActive) {
      setVehicles([]);
      setRepairs([]);
      setVehicleInventories([]);
      setWarehouseParts([]);
      setMaintenanceSchedules([]);
      setMaintenanceLogs([]);
      setUsers([]);
      setAuditLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    let settledCount = 0;
    const expectedBase = 7;
    const markSettled = () => {
      settledCount += 1;
      if (settledCount >= expectedBase) setLoading(false);
    };

    const unsubs: (() => void)[] = [];

    const subscribeCol = <T extends { id: string }>(
      colName: string,
      maxDocs: number,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      trackLoad: boolean,
    ) => {
      const q = query(
        collection(db, colName),
        where('companyId', '==', COMPANY_ID),
        limit(maxDocs),
      );
      let first = true;
      const unsub = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<T, 'id'>),
          })) as T[];
          setter(items);
          if (first && trackLoad) {
            first = false;
            markSettled();
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colName);
        },
      );
      unsubs.push(unsub);
    };

    subscribeCol<Vehicle>('vehicles', 250, setVehicles, true);
    subscribeCol<RepairOrder>('repairs', 300, setRepairs, true);
    subscribeCol<VehicleInventory>('vehicleInventories', 400, setVehicleInventories, true);
    subscribeCol<WarehousePart>('warehouseParts', 300, setWarehouseParts, true);
    subscribeCol<MaintenanceSchedule>('maintenanceSchedules', 300, setMaintenanceSchedules, true);
    subscribeCol<MaintenanceLog>('maintenanceLogs', 300, setMaintenanceLogs, true);

    // App settings listener
    const settingsQ = query(
      collection(db, 'appSettings'),
      where('companyId', '==', COMPANY_ID),
      limit(5),
    );
    let settingsFirst = true;
    unsubs.push(
      onSnapshot(
        settingsQ,
        (snap) => {
          if (!snap.empty) {
            const docSnap = snap.docs[0];
            setSettings({
              id: docSnap.id,
              ...(docSnap.data() as Omit<AppSetting, 'id'>),
            });
          } else {
            setSettings(DEFAULT_SETTINGS);
          }
          if (settingsFirst) {
            settingsFirst = false;
            markSettled();
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'appSettings');
        },
      ),
    );

    // Managerial-only collections (PII isolated users & auditLogs)
    if (isManagerialRole(role)) {
      const usersQ = query(
        collection(db, 'users'),
        where('companyId', '==', COMPANY_ID),
        limit(200),
      );
      unsubs.push(
        onSnapshot(
          usersQ,
          (snap) => {
            const items = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<UserProfile, 'id'>),
            }));
            setUsers(items);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'users');
          },
        ),
      );

      subscribeCol<AuditLog>('auditLogs', 200, setAuditLogs, false);
    } else {
      setUsers([]);
      setAuditLogs([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, isActive, role]);

  const notifications = useMemo<DerivedNotification[]>(() => {
    const list: DerivedNotification[] = [];
    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

    // 1 & 2. Oil approaching & periodic service overdue
    for (const sched of maintenanceSchedules) {
      const veh = vehicleMap.get(sched.vehicleId);
      const evalRes = evaluateMaintenanceSchedule(
        sched,
        veh,
        settings.oilWarningKmThreshold,
        settings.oilWarningDaysThreshold,
      );
      if (evalRes.health === 'MERAH') {
        list.push({
          id: `sched-overdue-${sched.id}`,
          severity: 'MERAH',
          category: 'Servis Terlambat',
          title: `${sched.maintenanceType} Terlambat — ${sched.vehicleHullNumber}`,
          description: `${sched.vehicleName} melewati jadwal (${evalRes.reason}). Target: ${formatKm(sched.nextTargetOdometer)} / ${formatDateID(sched.nextEstimatedDate)}.`,
          targetPage: sched.isOilType ? 'jadwal-oli' : 'perawatan-berkala',
          targetVehicleId: sched.vehicleId,
          targetEntityId: sched.id,
          timestampLabel: formatDateID(sched.nextEstimatedDate),
        });
      } else if (evalRes.health === 'KUNING') {
        list.push({
          id: `sched-soon-${sched.id}`,
          severity: 'KUNING',
          category: 'Oli Segera',
          title: `${sched.maintenanceType} Mendekati Jatuh Tempo — ${sched.vehicleHullNumber}`,
          description: `${sched.vehicleName} segera perlu servis (${evalRes.reason}). Target: ${formatKm(sched.nextTargetOdometer)}.`,
          targetPage: sched.isOilType ? 'jadwal-oli' : 'perawatan-berkala',
          targetVehicleId: sched.vehicleId,
          targetEntityId: sched.id,
          timestampLabel: formatDateID(sched.nextEstimatedDate),
        });
      }
    }

    // 3 & 4. New damage reports & unfinished repairs
    for (const rep of repairs) {
      if (rep.status === 'Laporan Baru') {
        list.push({
          id: `rep-new-${rep.id}`,
          severity: rep.urgency === 'Darurat' || rep.urgency === 'Tinggi' ? 'MERAH' : 'KUNING',
          category: 'Laporan Baru',
          title: `Laporan Baru ${rep.reportNumber} — ${rep.vehicleHullNumber}`,
          description: `${rep.damageCategory}: ${rep.damageType} (Urgensi: ${rep.urgency}). Dilaporkan oleh ${rep.reporterName}.`,
          targetPage: 'laporan-kerusakan',
          targetVehicleId: rep.vehicleId,
          targetEntityId: rep.id,
          timestampLabel: formatDateID(rep.reportDate),
        });
      } else if (
        rep.status === 'Menunggu Persetujuan' ||
        rep.status === 'Menunggu Spare Part' ||
        rep.status === 'Sedang Dikerjakan'
      ) {
        list.push({
          id: `rep-open-${rep.id}`,
          severity: rep.status === 'Menunggu Persetujuan' ? 'KUNING' : 'INFO',
          category: 'Perbaikan Aktif',
          title: `${rep.status} (${rep.reportNumber}) — ${rep.vehicleHullNumber}`,
          description: `${rep.damageType} · Mekanik: ${rep.mechanicName || 'Belum ditugaskan'}.`,
          targetPage: 'laporan-kerusakan',
          targetVehicleId: rep.vehicleId,
          targetEntityId: rep.id,
          timestampLabel: formatDateID(rep.reportDate),
        });
      }
    }

    // 5. Low warehouse stock
    for (const part of warehouseParts) {
      if (part.stock <= part.minStock) {
        list.push({
          id: `part-low-${part.id}`,
          severity: part.stock === 0 ? 'MERAH' : 'KUNING',
          category: 'Stok Menipis',
          title: `Stok Gudang Menipis — ${part.partName}`,
          description: `Kode ${part.partCode} tersisa ${part.stock} ${part.unit} (batas minimum ${part.minStock} ${part.unit}).`,
          targetPage: 'gudang',
          targetEntityId: part.id,
          timestampLabel: 'Gudang Pusat',
        });
      }
    }

    // 6. Missing or damaged vehicle inventory
    for (const inv of vehicleInventories) {
      if (
        inv.condition === 'Hilang' ||
        inv.condition === 'Rusak' ||
        inv.checkStatus === 'Tidak tersedia' ||
        inv.checkStatus === 'Rusak' ||
        inv.checkStatus === 'Perlu ditambah'
      ) {
        list.push({
          id: `inv-issue-${inv.id}`,
          severity: inv.condition === 'Hilang' || inv.checkStatus === 'Tidak tersedia' ? 'MERAH' : 'KUNING',
          category: 'Inventaris Bermasalah',
          title: `Inventaris ${inv.checkStatus} — ${inv.vehicleHullNumber}`,
          description: `${inv.itemName} (${inv.category}) berstatus ${inv.checkStatus} / Kondisi ${inv.condition}.`,
          targetPage: 'inventaris',
          targetVehicleId: inv.vehicleId,
          targetEntityId: inv.id,
          timestampLabel: formatDateID(inv.lastCheckedDate),
        });
      }
    }

    // 7. Vehicles not ready to operate
    for (const veh of vehicles) {
      if (veh.status !== 'READY') {
        list.push({
          id: `veh-status-${veh.id}`,
          severity: veh.status === 'BREAKDOWN' ? 'MERAH' : 'KUNING',
          category: 'Armada Belum Siap',
          title: `Unit ${veh.hullNumber} Status ${veh.status}`,
          description: `${veh.name} (${veh.plateNumber}) saat ini belum siap operasional.`,
          targetPage: 'armada',
          targetVehicleId: veh.id,
          targetEntityId: veh.id,
          timestampLabel: formatKm(veh.lastOdometer),
        });
      }
    }

    const orderWeight = { MERAH: 0, KUNING: 1, INFO: 2 };
    return list.sort((a, b) => orderWeight[a.severity] - orderWeight[b.severity]);
  }, [vehicles, repairs, warehouseParts, vehicleInventories, maintenanceSchedules, settings]);

  const markNotificationRead = (id: string) => {
    if (!uid || readNotificationIds.includes(id)) return;
    const next = [...readNotificationIds, id].slice(-500);
    setReadNotificationIds(next);
    try {
      localStorage.setItem(`aura_fleet_read_notifs_${uid}`, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  };

  const markAllNotificationsRead = () => {
    if (!uid) return;
    const next = Array.from(new Set([...readNotificationIds, ...notifications.map((n) => n.id)]));
    setReadNotificationIds(next);
    try {
      localStorage.setItem(`aura_fleet_read_notifs_${uid}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <FleetDataContext.Provider
      value={{
        vehicles,
        repairs,
        vehicleInventories,
        warehouseParts,
        maintenanceSchedules,
        maintenanceLogs,
        users,
        auditLogs,
        settings,
        notifications,
        readNotificationIds,
        markNotificationRead,
        markAllNotificationsRead,
        loading,
      }}
    >
      {children}
    </FleetDataContext.Provider>
  );
}

export function useFleetData(): FleetDataContextValue {
  const ctx = useContext(FleetDataContext);
  if (!ctx) throw new Error('useFleetData harus digunakan di dalam FleetDataProvider');
  return ctx;
}
