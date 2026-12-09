import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useFleetData } from '../context/FleetDataContext';
import { useToast } from '../components/Toast';
import {
  evaluateMaintenanceSchedule,
  exportToExcel,
  exportToPDF,
  formatDateID,
  formatKm,
  formatNumber,
  formatRupiah,
  todayISO,
} from '../utils/format';

type PeriodPreset = 'harian' | 'mingguan' | 'bulanan' | 'tahunan' | 'kustom' | 'semua';
type ReportType =
  | 'riwayat-perbaikan'
  | 'biaya-perbaikan'
  | 'pemakaian-part'
  | 'inventaris'
  | 'jadwal-perawatan'
  | 'penggantian-oli'
  | 'sering-rusak';

const REPORT_TYPES: { id: ReportType; label: string }[] = [
  { id: 'riwayat-perbaikan', label: '1. Laporan Riwayat Perbaikan' },
  { id: 'biaya-perbaikan', label: '2. Laporan Biaya Perbaikan' },
  { id: 'pemakaian-part', label: '3. Laporan Pemakaian Spare Part' },
  { id: 'inventaris', label: '4. Laporan Inventaris Kendaraan' },
  { id: 'jadwal-perawatan', label: '5. Laporan Jadwal Perawatan' },
  { id: 'penggantian-oli', label: '6. Laporan Penggantian Oli' },
  { id: 'sering-rusak', label: '7. Kendaraan Sering Mengalami Kerusakan' },
];

export function LaporanBiayaPage() {
  const {
    vehicles,
    repairs,
    vehicleInventories,
    maintenanceSchedules,
    maintenanceLogs,
    settings,
  } = useFleetData();
  const { showToast } = useToast();

  const [period, setPeriod] = useState<PeriodPreset>('bulanan');
  const [customFrom, setCustomFrom] = useState(todayISO().slice(0, 8) + '01');
  const [customTo, setCustomTo] = useState(todayISO());
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [reportType, setReportType] = useState<ReportType>('biaya-perbaikan');

  const dateBounds = useMemo(() => {
    const today = todayISO();
    const now = new Date();
    if (period === 'semua') return { from: '', to: '' };
    if (period === 'harian') return { from: today, to: today };
    if (period === 'mingguan') {
      const d = new Date(now);
      d.setDate(d.getDate() - 7);
      return { from: d.toISOString().slice(0, 10), to: today };
    }
    if (period === 'bulanan') {
      return { from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`, to: today };
    }
    if (period === 'tahunan') {
      return { from: `${now.getFullYear()}-01-01`, to: today };
    }
    return { from: customFrom, to: customTo };
  }, [period, customFrom, customTo]);

  const inRange = (dateStr?: string) => {
    if (!dateBounds.from && !dateBounds.to) return true;
    if (!dateStr) return false;
    if (dateBounds.from && dateStr < dateBounds.from) return false;
    if (dateBounds.to && dateStr > dateBounds.to) return false;
    return true;
  };

  const filteredRepairs = useMemo(
    () =>
      repairs.filter(
        (r) =>
          r.status !== 'Ditolak / Dibatalkan' &&
          (unitFilter === 'ALL' || r.vehicleId === unitFilter) &&
          inRange(r.reportDate),
      ),
    [repairs, unitFilter, dateBounds],
  );

  const filteredLogs = useMemo(
    () =>
      maintenanceLogs.filter(
        (l) =>
          (unitFilter === 'ALL' || l.vehicleId === unitFilter) && inRange(l.serviceDate),
      ),
    [maintenanceLogs, unitFilter, dateBounds],
  );

  // Cost Analysis Summary
  const analysis = useMemo(() => {
    const totalRepairCost = filteredRepairs.reduce((acc, r) => acc + (r.totalCost || 0), 0);
    const totalLaborCost = filteredRepairs.reduce((acc, r) => acc + (r.laborCost || 0), 0);
    const totalPartsCost = filteredRepairs.reduce((acc, r) => acc + (r.partsCost || 0), 0);
    const totalMaintenanceCost = filteredLogs.reduce((acc, l) => acc + (l.cost || 0), 0);

    const perUnitMap = new Map<
      string,
      {
        vehicleId: string;
        hullNumber: string;
        name: string;
        repairCount: number;
        repairCost: number;
        serviceCost: number;
        partsCost: number;
        totalCost: number;
      }
    >();

    for (const v of vehicles) {
      if (unitFilter !== 'ALL' && v.id !== unitFilter) continue;
      perUnitMap.set(v.id, {
        vehicleId: v.id,
        hullNumber: v.hullNumber,
        name: v.name,
        repairCount: 0,
        repairCost: 0,
        serviceCost: 0,
        partsCost: 0,
        totalCost: 0,
      });
    }

    for (const r of filteredRepairs) {
      const row = perUnitMap.get(r.vehicleId) || {
        vehicleId: r.vehicleId,
        hullNumber: r.vehicleHullNumber,
        name: r.vehicleName,
        repairCount: 0,
        repairCost: 0,
        serviceCost: 0,
        partsCost: 0,
        totalCost: 0,
      };
      row.repairCount += 1;
      row.repairCost += r.totalCost || 0;
      row.partsCost += r.partsCost || 0;
      row.totalCost += r.totalCost || 0;
      perUnitMap.set(r.vehicleId, row);
    }

    for (const l of filteredLogs) {
      const row = perUnitMap.get(l.vehicleId) || {
        vehicleId: l.vehicleId,
        hullNumber: l.vehicleHullNumber,
        name: l.vehicleName,
        repairCount: 0,
        repairCost: 0,
        serviceCost: 0,
        partsCost: 0,
        totalCost: 0,
      };
      row.serviceCost += l.cost || 0;
      row.totalCost += l.cost || 0;
      perUnitMap.set(l.vehicleId, row);
    }

    const perUnit = Array.from(perUnitMap.values()).sort((a, b) => b.totalCost - a.totalCost);

    const monthlyMap = new Map<string, { bulan: string; perbaikan: number; servis: number; total: number }>();
    for (const r of filteredRepairs) {
      const key = (r.reportDate || '').slice(0, 7);
      if (!key) continue;
      const cur = monthlyMap.get(key) || { bulan: key, perbaikan: 0, servis: 0, total: 0 };
      cur.perbaikan += r.totalCost || 0;
      cur.total += r.totalCost || 0;
      monthlyMap.set(key, cur);
    }
    for (const l of filteredLogs) {
      const key = (l.serviceDate || '').slice(0, 7);
      if (!key) continue;
      const cur = monthlyMap.get(key) || { bulan: key, perbaikan: 0, servis: 0, total: 0 };
      cur.servis += l.cost || 0;
      cur.total += l.cost || 0;
      monthlyMap.set(key, cur);
    }
    const monthlyRecap = Array.from(monthlyMap.values()).sort((a, b) => a.bulan.localeCompare(b.bulan));

    return {
      totalRepairCost,
      totalLaborCost,
      totalPartsCost,
      totalMaintenanceCost,
      grandTotal: totalRepairCost + totalMaintenanceCost,
      perUnit,
      monthlyRecap,
    };
  }, [vehicles, filteredRepairs, filteredLogs, unitFilter]);

  // Build tabular dataset for selected report type (used for screen preview + Excel + PDF)
  const activeDataset = useMemo(() => {
    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

    switch (reportType) {
      case 'riwayat-perbaikan': {
        const headers = ['No. Laporan', 'Tanggal', 'Unit', 'KM', 'Kategori', 'Kerusakan', 'Mekanik', 'Status', 'Total Biaya'];
        const rows = filteredRepairs.map((r) => [
          r.reportNumber,
          formatDateID(r.reportDate),
          `${r.vehicleHullNumber} - ${r.vehicleName}`,
          formatKm(r.odometerAtDamage),
          r.damageCategory,
          r.damageType,
          r.mechanicName || '-',
          r.status,
          formatRupiah(r.totalCost),
        ]);
        const excelRows = filteredRepairs.map((r) => ({
          'No Laporan': r.reportNumber,
          Tanggal: r.reportDate,
          'No Lambung': r.vehicleHullNumber,
          'Nama Unit': r.vehicleName,
          Kilometer: r.odometerAtDamage,
          Kategori: r.damageCategory,
          Kerusakan: r.damageType,
          Mekanik: r.mechanicName || '-',
          Status: r.status,
          'Biaya Jasa': r.laborCost,
          'Biaya Spare Part': r.partsCost,
          'Total Biaya': r.totalCost,
        }));
        return { title: 'Laporan Riwayat Perbaikan', headers, rows, excelRows };
      }

      case 'biaya-perbaikan': {
        const headers = ['No. Lambung', 'Nama Unit', 'Jml Kerusakan', 'Biaya Perbaikan', 'Biaya Spare Part', 'Biaya Servis/Oli', 'Total Pengeluaran'];
        const rows = analysis.perUnit.map((u) => [
          u.hullNumber,
          u.name,
          u.repairCount,
          formatRupiah(u.repairCost),
          formatRupiah(u.partsCost),
          formatRupiah(u.serviceCost),
          formatRupiah(u.totalCost),
        ]);
        const excelRows = analysis.perUnit.map((u) => ({
          'No Lambung': u.hullNumber,
          'Nama Unit': u.name,
          'Jumlah Kerusakan': u.repairCount,
          'Biaya Perbaikan': u.repairCost,
          'Pembelian Spare Part': u.partsCost,
          'Biaya Servis Berkala & Oli': u.serviceCost,
          'Total Pengeluaran': u.totalCost,
        }));
        return { title: 'Laporan Analisis Biaya per Unit', headers, rows, excelRows };
      }

      case 'pemakaian-part': {
        const items: {
          date: string;
          reportNumber: string;
          unit: string;
          partCode: string;
          partName: string;
          source: string;
          qty: number;
          unitName: string;
          subtotal: number;
        }[] = [];
        for (const r of filteredRepairs) {
          for (const p of r.partsUsed || []) {
            items.push({
              date: r.reportDate,
              reportNumber: r.reportNumber,
              unit: `${r.vehicleHullNumber} - ${r.vehicleName}`,
              partCode: p.partCode,
              partName: p.partName,
              source: p.fromWarehouse ? 'Gudang' : 'Beli Luar',
              qty: p.qty,
              unitName: p.unit,
              subtotal: p.qty * p.unitPrice,
            });
          }
        }
        const headers = ['Tanggal', 'No. Laporan', 'Unit', 'Kode Part', 'Nama Spare Part', 'Sumber', 'Qty', 'Subtotal'];
        const rows = items.map((i) => [
          formatDateID(i.date),
          i.reportNumber,
          i.unit,
          i.partCode,
          i.partName,
          i.source,
          `${i.qty} ${i.unitName}`,
          formatRupiah(i.subtotal),
        ]);
        const excelRows = items.map((i) => ({
          Tanggal: i.date,
          'No Laporan': i.reportNumber,
          Unit: i.unit,
          'Kode Part': i.partCode,
          'Nama Spare Part': i.partName,
          Sumber: i.source,
          Jumlah: i.qty,
          Satuan: i.unitName,
          Subtotal: i.subtotal,
        }));
        return { title: 'Laporan Pemakaian Spare Part', headers, rows, excelRows };
      }

      case 'inventaris': {
        const list = vehicleInventories.filter(
          (i) => unitFilter === 'ALL' || i.vehicleId === unitFilter,
        );
        const headers = ['Unit', 'Kode', 'Nama Barang', 'Jenis', 'Kategori', 'Jumlah', 'Status', 'Kondisi', 'Tgl Periksa'];
        const rows = list.map((i) => [
          `${i.vehicleHullNumber} - ${i.vehicleName}`,
          i.itemCode,
          i.itemName,
          i.inventoryType === 'HABIS_PAKAI' ? 'Habis Pakai' : 'Tidak Habis Pakai',
          i.category,
          `${i.quantity} ${i.unit}`,
          i.checkStatus,
          i.condition,
          formatDateID(i.lastCheckedDate),
        ]);
        const excelRows = list.map((i) => ({
          'No Lambung': i.vehicleHullNumber,
          'Nama Unit': i.vehicleName,
          Kode: i.itemCode,
          'Nama Barang': i.itemName,
          Jenis: i.inventoryType === 'HABIS_PAKAI' ? 'Habis Pakai' : 'Tidak Habis Pakai',
          Kategori: i.category,
          Jumlah: i.quantity,
          Satuan: i.unit,
          Status: i.checkStatus,
          Kondisi: i.condition,
          'Lokasi Simpan': i.storageLocation || '-',
          'Tanggal Periksa': i.lastCheckedDate,
        }));
        return { title: 'Laporan Inventaris Kendaraan', headers, rows, excelRows };
      }

      case 'jadwal-perawatan': {
        const list = maintenanceSchedules.filter(
          (s) => unitFilter === 'ALL' || s.vehicleId === unitFilter,
        );
        const headers = ['Unit', 'Jenis Perawatan', 'KM Aktual', 'Target KM', 'Estimasi Tgl', 'Status', 'Keterangan'];
        const rows = list.map((s) => {
          const ev = evaluateMaintenanceSchedule(
            s,
            vehicleMap.get(s.vehicleId),
            settings.oilWarningKmThreshold,
            settings.oilWarningDaysThreshold,
          );
          return [
            `${s.vehicleHullNumber} - ${s.vehicleName}`,
            s.maintenanceType,
            formatKm(ev.currentOdometer),
            formatKm(s.nextTargetOdometer),
            formatDateID(s.nextEstimatedDate),
            `${ev.health} (${ev.label})`,
            ev.reason,
          ];
        });
        const excelRows = list.map((s) => {
          const ev = evaluateMaintenanceSchedule(
            s,
            vehicleMap.get(s.vehicleId),
            settings.oilWarningKmThreshold,
            settings.oilWarningDaysThreshold,
          );
          return {
            'No Lambung': s.vehicleHullNumber,
            'Nama Unit': s.vehicleName,
            'Jenis Perawatan': s.maintenanceType,
            'KM Aktual': ev.currentOdometer,
            'Target KM': s.nextTargetOdometer,
            'Estimasi Tanggal': s.nextEstimatedDate,
            Status: `${ev.health} - ${ev.label}`,
            Keterangan: ev.reason,
          };
        });
        return { title: 'Laporan Jadwal Perawatan Berkala', headers, rows, excelRows };
      }

      case 'penggantian-oli': {
        const oilLogs = filteredLogs.filter((l) => l.isOilType);
        const headers = ['Tanggal', 'Unit', 'Jenis Oli / Filter', 'KM Servis', 'Mekanik', 'Biaya', 'Catatan'];
        const rows = oilLogs.map((l) => [
          formatDateID(l.serviceDate),
          `${l.vehicleHullNumber} - ${l.vehicleName}`,
          l.maintenanceType,
          formatKm(l.serviceOdometer),
          l.mechanicName || '-',
          formatRupiah(l.cost),
          l.notes || '-',
        ]);
        const excelRows = oilLogs.map((l) => ({
          Tanggal: l.serviceDate,
          'No Lambung': l.vehicleHullNumber,
          'Nama Unit': l.vehicleName,
          'Jenis Oli': l.maintenanceType,
          'KM Servis': l.serviceOdometer,
          Mekanik: l.mechanicName || '-',
          Biaya: l.cost,
          Catatan: l.notes || '-',
        }));
        return { title: 'Laporan Penggantian Oli', headers, rows, excelRows };
      }

      case 'sering-rusak': {
        const sorted = [...analysis.perUnit]
          .filter((u) => u.repairCount > 0)
          .sort((a, b) => b.repairCount - a.repairCount);
        const headers = ['Peringkat', 'No. Lambung', 'Nama Unit', 'Frekuensi Kerusakan', 'Total Biaya Perbaikan'];
        const rows = sorted.map((u, idx) => [
          idx + 1,
          u.hullNumber,
          u.name,
          `${u.repairCount} kali`,
          formatRupiah(u.repairCost),
        ]);
        const excelRows = sorted.map((u, idx) => ({
          Peringkat: idx + 1,
          'No Lambung': u.hullNumber,
          'Nama Unit': u.name,
          'Frekuensi Kerusakan': u.repairCount,
          'Total Biaya Perbaikan': u.repairCost,
        }));
        return { title: 'Laporan Kendaraan Sering Mengalami Kerusakan', headers, rows, excelRows };
      }
    }
  }, [reportType, filteredRepairs, filteredLogs, analysis, vehicleInventories, maintenanceSchedules, vehicles, unitFilter, settings]);

  const periodSubtitle =
    dateBounds.from || dateBounds.to
      ? `Periode ${formatDateID(dateBounds.from)} s/d ${formatDateID(dateBounds.to)}`
      : 'Seluruh Periode';

  const handleExportExcel = () => {
    if (activeDataset.excelRows.length === 0) {
      showToast('Tidak ada data untuk diekspor pada filter saat ini.', 'error');
      return;
    }
    exportToExcel(
      `AuraFleet_${reportType}_${todayISO()}`,
      activeDataset.title,
      activeDataset.excelRows,
    );
    showToast('File Excel (.xlsx) berhasil diunduh.');
  };

  const handleExportPDF = () => {
    if (activeDataset.rows.length === 0) {
      showToast('Tidak ada data untuk diekspor pada filter saat ini.', 'error');
      return;
    }
    exportToPDF(
      `AuraFleet_${reportType}_${todayISO()}`,
      activeDataset.title,
      periodSubtitle,
      activeDataset.headers,
      activeDataset.rows,
    );
    showToast('File PDF berhasil diunduh.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Laporan & Analisis Biaya Armada
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Rekapitulasi biaya perbaikan, pemakaian spare part, perawatan berkala, dan unduhan
            dokumen Excel/PDF untuk pimpinan.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Unduh Excel
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#C81E2B] hover:bg-red-700 rounded-lg whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Unduh PDF
          </button>
        </div>
      </div>

      {/* Period & Unit Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['harian', 'Harian'],
                ['mingguan', 'Mingguan'],
                ['bulanan', 'Bulanan'],
                ['tahunan', 'Tahunan'],
                ['kustom', 'Periode Kustom'],
                ['semua', 'Semua'],
              ] as [PeriodPreset, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  period === key
                    ? 'bg-white text-[#0B1F3A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Unit Kendaraan</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.hullNumber} — {v.name}
              </option>
            ))}
          </select>
        </div>

        {period === 'kustom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
            <span>Rentang Tanggal:</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-md"
            />
            <span>sampai</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-md"
            />
          </div>
        )}
      </div>

      {/* Cost KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Biaya Perbaikan</div>
          <div className="font-mono-num text-xl font-bold text-slate-900 mt-1">
            {formatRupiah(analysis.totalRepairCost)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {formatNumber(filteredRepairs.length)} laporan · Jasa {formatRupiah(analysis.totalLaborCost)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Pembelian Spare Part</div>
          <div className="font-mono-num text-xl font-bold text-slate-900 mt-1">
            {formatRupiah(analysis.totalPartsCost)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Gudang & pembelian luar</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Biaya Oli & Servis Berkala</div>
          <div className="font-mono-num text-xl font-bold text-slate-900 mt-1">
            {formatRupiah(analysis.totalMaintenanceCost)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {formatNumber(filteredLogs.length)} pengerjaan servis
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Grand Total Pengeluaran</div>
          <div className="font-mono-num text-xl font-bold text-[#0B1F3A] mt-1">
            {formatRupiah(analysis.grandTotal)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{periodSubtitle}</div>
        </div>
      </div>

      {/* Unit Cost Comparison Chart */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Perbandingan Biaya Perawatan Antarunit</h2>
            <p className="text-xs text-slate-500">{periodSubtitle}</p>
          </div>
          {analysis.perUnit.filter((u) => u.totalCost > 0).length === 0 ? (
            <div className="h-56 flex items-center justify-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
              Belum ada biaya pada periode ini.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analysis.perUnit.filter((u) => u.totalCost > 0).slice(0, 10)}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="hullNumber" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}jt` : `${v / 1000}rb`)}
                  />
                  <Tooltip
                    formatter={(val) => formatRupiah(Number(val ?? 0))}
                    contentStyle={{ borderRadius: 8, borderColor: '#cbd5e1', fontSize: 12 }}
                  />
                  <Bar dataKey="repairCost" name="Biaya Perbaikan" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="serviceCost" name="Biaya Servis/Oli" fill="#C81E2B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Rekapitulasi Biaya per Bulan</h2>
            <p className="text-xs text-slate-500">Total perbaikan dan servis berkala per bulan</p>
          </div>
          {analysis.monthlyRecap.length === 0 ? (
            <div className="h-56 flex items-center justify-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
              Belum ada data bulanan pada periode ini.
            </div>
          ) : (
            <div className="overflow-y-auto max-h-56">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Bulan</th>
                    <th className="py-2 px-3 text-right">Perbaikan</th>
                    <th className="py-2 px-3 text-right">Servis & Oli</th>
                    <th className="py-2 pl-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analysis.monthlyRecap.map((m) => (
                    <tr key={m.bulan}>
                      <td className="py-2.5 pr-3 font-mono-num font-semibold text-slate-800">{m.bulan}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-700">
                        {formatRupiah(m.perbaikan)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-700">
                        {formatRupiah(m.servis)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono-num font-bold text-[#0B1F3A]">
                        {formatRupiah(m.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* 7-Report Selector & Data Table Preview */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Jenis Laporan:</span>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white text-slate-900"
            >
              {REPORT_TYPES.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Download className="w-3.5 h-3.5" />
            <span>
              <strong className="font-mono-num text-slate-900">{activeDataset.rows.length}</strong> baris siap diunduh Excel / PDF
            </span>
          </div>
        </div>

        {activeDataset.rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada data untuk laporan ini pada rentang filter yang dipilih.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  {activeDataset.headers.map((h) => (
                    <th key={h} className="py-3 px-4 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {activeDataset.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="py-2.5 px-4 text-slate-800 whitespace-nowrap font-mono-num"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
