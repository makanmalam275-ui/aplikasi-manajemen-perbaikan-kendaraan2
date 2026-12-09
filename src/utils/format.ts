import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { MaintenanceSchedule, Vehicle } from '../types/fleet';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatKm(km: number): string {
  const safe = Number.isFinite(km) ? Math.round(km) : 0;
  return `${new Intl.NumberFormat('id-ID').format(safe)} km`;
}

export function formatNumber(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('id-ID').format(safe);
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(dateStr: string, days: number): string {
  const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return todayISO();
  base.setDate(base.getDate() + Math.max(1, Math.round(days)));
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateID(dateStr?: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function generateReportNumber(): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `REP-${ym}-${rand}`;
}

export type ScheduleHealth = 'HIJAU' | 'KUNING' | 'MERAH';

export interface ScheduleEvaluation {
  health: ScheduleHealth;
  label: string;
  currentOdometer: number;
  remainingKm: number;
  remainingDays: number;
  reason: string;
}

export function evaluateMaintenanceSchedule(
  schedule: MaintenanceSchedule,
  vehicle: Vehicle | undefined,
  kmThreshold = 1000,
  daysThreshold = 14,
): ScheduleEvaluation {
  const currentOdometer = vehicle ? vehicle.lastOdometer : schedule.lastServiceOdometer;
  const remainingKm = schedule.nextTargetOdometer - currentOdometer;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDate = new Date(`${schedule.nextEstimatedDate}T00:00:00`);
  const remainingDays = Number.isNaN(targetDate.getTime())
    ? 999
    : Math.ceil((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (remainingKm <= 0 || remainingDays <= 0) {
    const reasons: string[] = [];
    if (remainingKm <= 0) reasons.push(`Lewat ${formatNumber(Math.abs(remainingKm))} km`);
    if (remainingDays <= 0) reasons.push(`Lewat ${Math.abs(remainingDays)} hari`);
    return {
      health: 'MERAH',
      label: 'Terlambat',
      currentOdometer,
      remainingKm,
      remainingDays,
      reason: reasons.join(' · '),
    };
  }

  if (remainingKm <= kmThreshold || remainingDays <= daysThreshold) {
    const reasons: string[] = [];
    if (remainingKm <= kmThreshold) reasons.push(`Sisa ${formatNumber(remainingKm)} km`);
    if (remainingDays <= daysThreshold) reasons.push(`Sisa ${remainingDays} hari`);
    return {
      health: 'KUNING',
      label: 'Segera Dilakukan',
      currentOdometer,
      remainingKm,
      remainingDays,
      reason: reasons.join(' · '),
    };
  }

  return {
    health: 'HIJAU',
    label: 'Aman',
    currentOdometer,
    remainingKm,
    remainingDays,
    reason: `Sisa ${formatNumber(remainingKm)} km · ${remainingDays} hari`,
  };
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  rows: Record<string, string | number>[],
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function exportToPDF(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFillColor(11, 31, 58);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text('AURA FLEET MANAGEMENT — PO AURA KASIH TRANS', 14, 11);
  doc.setFontSize(9);
  doc.text(`${title}  |  ${subtitle}`, 14, 18);

  autoTable(doc, {
    startY: 30,
    head: [headers],
    body: rows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [11, 31, 58], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`${filename}.pdf`);
}

export function exportJsonBackup(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
