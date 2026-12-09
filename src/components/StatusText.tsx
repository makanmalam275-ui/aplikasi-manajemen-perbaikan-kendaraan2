import React from 'react';
import type {
  InventoryCheckStatus,
  InventoryCondition,
  RepairStatus,
  UrgencyLevel,
  VehicleStatus,
} from '../types/fleet';
import type { ScheduleHealth } from '../utils/format';

export function VehicleStatusLabel({ status }: { status: VehicleStatus }) {
  const styles: Record<VehicleStatus, { text: string; color: string }> = {
    READY: { text: 'READY', color: 'text-emerald-700' },
    MAINTENANCE: { text: 'MAINTENANCE', color: 'text-amber-700' },
    BREAKDOWN: { text: 'BREAKDOWN', color: 'text-red-700' },
    'NOT READY': { text: 'NOT READY', color: 'text-slate-600' },
  };
  const cfg = styles[status] || styles['NOT READY'];
  return <span className={`text-xs font-semibold tracking-tight whitespace-nowrap ${cfg.color}`}>{cfg.text}</span>;
}

export function RepairStatusLabel({ status }: { status: RepairStatus }) {
  const colorMap: Record<RepairStatus, string> = {
    'Laporan Baru': 'text-red-700',
    'Menunggu Persetujuan': 'text-amber-700',
    'Menunggu Spare Part': 'text-amber-700',
    'Sedang Dikerjakan': 'text-[#0B1F3A]',
    Selesai: 'text-emerald-700',
    'Ditolak / Dibatalkan': 'text-slate-500',
  };
  return (
    <span className={`text-xs font-semibold whitespace-nowrap ${colorMap[status] || 'text-slate-600'}`}>
      {status}
    </span>
  );
}

export function UrgencyLabel({ urgency }: { urgency: UrgencyLevel }) {
  const colorMap: Record<UrgencyLevel, string> = {
    Darurat: 'text-red-700 font-bold',
    Tinggi: 'text-red-600 font-semibold',
    Sedang: 'text-amber-700 font-medium',
    Rendah: 'text-slate-600 font-medium',
  };
  return <span className={`text-xs whitespace-nowrap ${colorMap[urgency]}`}>{urgency}</span>;
}

export function ScheduleHealthLabel({ health, label }: { health: ScheduleHealth; label: string }) {
  const map: Record<ScheduleHealth, string> = {
    HIJAU: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    KUNING: 'text-amber-800 bg-amber-50 border-amber-200',
    MERAH: 'text-red-700 bg-red-50 border-red-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-semibold whitespace-nowrap ${map[health]}`}
    >
      {health} · {label}
    </span>
  );
}

export function InventoryStatusLabel({
  condition,
  checkStatus,
}: {
  condition: InventoryCondition;
  checkStatus: InventoryCheckStatus;
}) {
  const isOk = condition === 'Baik' && checkStatus === 'Tersedia';
  const isCrit = condition === 'Hilang' || condition === 'Rusak' || checkStatus === 'Tidak tersedia' || checkStatus === 'Rusak';
  return (
    <span
      className={`text-xs font-semibold whitespace-nowrap ${
        isOk ? 'text-emerald-700' : isCrit ? 'text-red-700' : 'text-amber-700'
      }`}
    >
      {checkStatus} · {condition}
    </span>
  );
}
