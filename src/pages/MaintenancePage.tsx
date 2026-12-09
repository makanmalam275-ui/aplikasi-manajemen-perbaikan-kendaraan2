import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Droplets, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleetData } from '../context/FleetDataContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ScheduleHealthLabel } from '../components/StatusText';
import {
  isFleetAdminRole,
  MAINTENANCE_TYPES,
  OIL_MAINTENANCE_TYPES,
  type MaintenanceSchedule,
  type MaintenanceType,
} from '../types/fleet';
import {
  completeMaintenanceSchedule,
  createMaintenanceSchedule,
  deleteMaintenanceSchedule,
} from '../services/fleetService';
import {
  addDaysISO,
  evaluateMaintenanceSchedule,
  formatDateID,
  formatKm,
  formatRupiah,
  todayISO,
} from '../utils/format';

interface MaintenancePageProps {
  mode: 'oli' | 'berkala';
  onOpenVehicle: (vehicleId: string) => void;
}

export function MaintenancePage({ mode, onOpenVehicle }: MaintenancePageProps) {
  const { profile } = useAuth();
  const { vehicles, maintenanceSchedules, maintenanceLogs, settings, loading } = useFleetData();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'jadwal' | 'histori'>('jadwal');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [healthFilter, setHealthFilter] = useState('ALL');

  const [createOpen, setCreateOpen] = useState(false);
  const [vehicleId, setVehicleId] = useState('');
  const [maintenanceType, setMaintenanceType] = useState<MaintenanceType>(
    mode === 'oli' ? 'Oli mesin' : 'Pemeriksaan kampas rem',
  );
  const [lastServiceOdometer, setLastServiceOdometer] = useState(0);
  const [lastServiceDate, setLastServiceDate] = useState(todayISO());
  const [intervalKm, setIntervalKm] = useState(10000);
  const [intervalDays, setIntervalDays] = useState(90);
  const [estimatedCost, setEstimatedCost] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Complete service modal
  const [completeTarget, setCompleteTarget] = useState<MaintenanceSchedule | null>(null);
  const [compOdometer, setCompOdometer] = useState(0);
  const [compDate, setCompDate] = useState(todayISO());
  const [compCost, setCompCost] = useState(0);
  const [compMechanic, setCompMechanic] = useState('');
  const [compNotes, setCompNotes] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<MaintenanceSchedule | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = isFleetAdminRole(profile?.role) || profile?.role === 'MEKANIK';
  const canDelete = isFleetAdminRole(profile?.role);
  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const typeOptions = mode === 'oli' ? OIL_MAINTENANCE_TYPES : [...MAINTENANCE_TYPES];

  const evaluatedSchedules = useMemo(() => {
    return maintenanceSchedules
      .filter((s) => {
        if (mode === 'oli' && !s.isOilType) return false;
        if (unitFilter !== 'ALL' && s.vehicleId !== unitFilter) return false;
        return true;
      })
      .map((s) => ({
        schedule: s,
        eval: evaluateMaintenanceSchedule(
          s,
          vehicleMap.get(s.vehicleId),
          settings.oilWarningKmThreshold,
          settings.oilWarningDaysThreshold,
        ),
      }))
      .filter((row) => healthFilter === 'ALL' || row.eval.health === healthFilter)
      .sort((a, b) => {
        const weight = { MERAH: 0, KUNING: 1, HIJAU: 2 };
        return weight[a.eval.health] - weight[b.eval.health];
      });
  }, [maintenanceSchedules, mode, unitFilter, healthFilter, vehicleMap, settings]);

  const filteredLogs = useMemo(
    () =>
      maintenanceLogs
        .filter((l) => {
          if (mode === 'oli' && !l.isOilType) return false;
          if (unitFilter !== 'ALL' && l.vehicleId !== unitFilter) return false;
          return true;
        })
        .sort((a, b) => b.serviceDate.localeCompare(a.serviceDate)),
    [maintenanceLogs, mode, unitFilter],
  );

  const openCreateModal = () => {
    if (vehicles.length === 0) {
      showToast('Tambahkan unit kendaraan di Data Armada terlebih dahulu.', 'error');
      return;
    }
    const firstVeh = vehicles[0];
    setVehicleId(firstVeh.id);
    setMaintenanceType(mode === 'oli' ? 'Oli mesin' : 'Pemeriksaan kampas rem');
    setLastServiceOdometer(firstVeh.lastOdometer);
    setLastServiceDate(todayISO());
    setIntervalKm(mode === 'oli' ? 10000 : 15000);
    setIntervalDays(mode === 'oli' ? 90 : 120);
    setEstimatedCost(0);
    setNotes('');
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const veh = vehicleMap.get(vehicleId);
    if (!veh) {
      showToast('Pilih unit kendaraan.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createMaintenanceSchedule(
        {
          vehicleId,
          maintenanceType,
          lastServiceOdometer,
          lastServiceDate,
          intervalKm,
          intervalDays,
          estimatedCost,
          notes,
        },
        veh,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
      );
      showToast(`Jadwal ${maintenanceType} untuk ${veh.hullNumber} berhasil dibuat.`);
      setCreateOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat jadwal.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openCompleteModal = (sched: MaintenanceSchedule) => {
    const veh = vehicleMap.get(sched.vehicleId);
    setCompleteTarget(sched);
    setCompOdometer(Math.max(sched.lastServiceOdometer, veh?.lastOdometer || 0));
    setCompDate(todayISO());
    setCompCost(sched.estimatedCost || 0);
    setCompMechanic(profile?.displayName || '');
    setCompNotes('');
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget || !profile) return;
    const veh = vehicleMap.get(completeTarget.vehicleId);
    if (!veh) return;
    setSaving(true);
    try {
      await completeMaintenanceSchedule(
        completeTarget,
        veh,
        {
          serviceOdometer: compOdometer,
          serviceDate: compDate,
          cost: compCost,
          mechanicName: compMechanic,
          notes: compNotes,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role },
      );
      showToast(
        `${completeTarget.maintenanceType} pada ${veh.hullNumber} dicatat selesai & target berikutnya otomatis diperbarui.`,
      );
      setCompleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mencatat penyelesaian.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !profile) return;
    setDeleting(true);
    try {
      await deleteMaintenanceSchedule(deleteTarget, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      showToast(`Jadwal ${deleteTarget.maintenanceType} dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus jadwal.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {mode === 'oli' ? 'Jadwal Ganti Oli' : 'Jadwal Perawatan Berkala'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Pengingat otomatis berbasis <strong>kilometer aktual</strong> dan{' '}
            <strong>tanggal kalender</strong>. Ambang peringatan Kuning:{' '}
            <span className="font-mono-num">
              {formatKm(settings.oilWarningKmThreshold)} / {settings.oilWarningDaysThreshold} hari
            </span>
            .
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {mode === 'oli' ? 'Tambah Jadwal Oli' : 'Tambah Jadwal Perawatan'}
          </button>
        )}
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('jadwal')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              activeTab === 'jadwal' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Jadwal Aktif ({evaluatedSchedules.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('histori')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              activeTab === 'histori' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600'
            }`}
          >
            Histori Selesai ({filteredLogs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Unit Armada</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.hullNumber} — {v.name}
              </option>
            ))}
          </select>
          {activeTab === 'jadwal' && (
            <select
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">Semua Status</option>
              <option value="MERAH">MERAH · Terlambat</option>
              <option value="KUNING">KUNING · Segera</option>
              <option value="HIJAU">HIJAU · Aman</option>
            </select>
          )}
        </div>
      </div>

      {/* Active Schedules Table */}
      {activeTab === 'jadwal' ? (
        loading ? (
          <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
        ) : evaluatedSchedules.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              {mode === 'oli' ? (
                <Droplets className="w-6 h-6" />
              ) : (
                <CalendarClock className="w-6 h-6" />
              )}
            </div>
            <h3 className="text-base font-semibold text-slate-900">Belum ada jadwal perawatan</h3>
            <p className="text-sm text-slate-500">
              Tambahkan interval kilometer dan hari untuk setiap unit agar sistem otomatis memberi
              peringatan HIJAU, KUNING, atau MERAH.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Unit Armada</th>
                    <th className="py-3 px-4">Jenis Perawatan</th>
                    <th className="py-3 px-4 text-right">KM Aktual</th>
                    <th className="py-3 px-4 text-right">Target KM Berikutnya</th>
                    <th className="py-3 px-4">Estimasi Tanggal</th>
                    <th className="py-3 px-4">Status Pengingat</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {evaluatedSchedules.map(({ schedule: s, eval: ev }) => (
                    <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenVehicle(s.vehicleId)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <div className="font-mono-num text-xs font-bold text-[#0B1F3A]">
                            {s.vehicleHullNumber}
                          </div>
                          <div className="text-xs text-slate-600">{s.vehicleName}</div>
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{s.maintenanceType}</div>
                        <div className="text-xs text-slate-400 font-mono-num">
                          Interval: {formatKm(s.intervalKm)} / {s.intervalDays} hari
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {formatKm(ev.currentOdometer)}
                        <div className="font-normal text-[11px] text-slate-400">
                          Terakhir: {formatKm(s.lastServiceOdometer)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-bold text-[#0B1F3A] whitespace-nowrap">
                        {formatKm(s.nextTargetOdometer)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono-num text-xs font-semibold text-slate-800">
                          {formatDateID(s.nextEstimatedDate)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Terakhir: {formatDateID(s.lastServiceDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <ScheduleHealthLabel health={ev.health} label={ev.label} />
                        <div className="text-[11px] text-slate-500 mt-1">{ev.reason}</div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => openCompleteModal(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Catat Selesai
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(s)}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Hapus Jadwal"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        /* Completed Service History */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada histori penggantian oli atau perawatan selesai.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Tanggal Servis</th>
                    <th className="py-3 px-4">Unit Armada</th>
                    <th className="py-3 px-4">Jenis Perawatan</th>
                    <th className="py-3 px-4 text-right">Kilometer Servis</th>
                    <th className="py-3 px-4">Mekanik</th>
                    <th className="py-3 px-4 text-right">Biaya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 px-4 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                        {formatDateID(l.serviceDate)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {l.vehicleHullNumber} · {l.vehicleName}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{l.maintenanceType}</div>
                        {l.notes && <div className="text-xs text-slate-500">{l.notes}</div>}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {formatKm(l.serviceOdometer)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {l.mechanicName || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-bold text-slate-900 whitespace-nowrap">
                        {formatRupiah(l.cost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal Create Schedule */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {mode === 'oli' ? 'Tambah Jadwal Ganti Oli' : 'Tambah Jadwal Perawatan Berkala'}
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Unit Kendaraan *</span>
                  <select
                    required
                    value={vehicleId}
                    onChange={(e) => {
                      const v = vehicleMap.get(e.target.value);
                      setVehicleId(e.target.value);
                      if (v) setLastServiceOdometer(v.lastOdometer);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.hullNumber} — {v.name} ({formatKm(v.lastOdometer)})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Jenis Perawatan *</span>
                  <select
                    value={maintenanceType}
                    onChange={(e) => setMaintenanceType(e.target.value as MaintenanceType)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {typeOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">KM Perawatan Terakhir *</span>
                  <input
                    required
                    type="number"
                    min={0}
                    value={lastServiceOdometer}
                    onChange={(e) => setLastServiceOdometer(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Tanggal Perawatan Terakhir *</span>
                  <input
                    required
                    type="date"
                    value={lastServiceDate}
                    onChange={(e) => setLastServiceDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Interval KM *</span>
                  <input
                    required
                    type="number"
                    min={500}
                    value={intervalKm}
                    onChange={(e) => setIntervalKm(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Interval Waktu (Hari) *</span>
                  <input
                    required
                    type="number"
                    min={7}
                    value={intervalDays}
                    onChange={(e) => setIntervalDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Estimasi Biaya (Rp)</span>
                  <input
                    type="number"
                    min={0}
                    value={estimatedCost}
                    onChange={(e) => setEstimatedCost(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              {/* Automatic Preview */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-600">Target Berikutnya Otomatis:</span>
                <span className="font-mono-num font-bold text-[#0B1F3A]">
                  {formatKm(lastServiceOdometer + intervalKm)} ·{' '}
                  {formatDateID(addDaysISO(lastServiceDate, intervalDays))}
                </span>
              </div>

              <label className="space-y-1 block">
                <span className="text-xs font-medium text-slate-700">Catatan (Merk oli / spesifikasi)</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: SAE 15W-40 28 liter + filter"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Complete Scheduled Maintenance */}
      {completeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50">
          <form
            onSubmit={handleComplete}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Catat Selesai — {completeTarget.maintenanceType}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {completeTarget.vehicleHullNumber} · {completeTarget.vehicleName}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs font-medium text-slate-700">KM Saat Servis *</span>
                <input
                  required
                  type="number"
                  min={completeTarget.lastServiceOdometer}
                  value={compOdometer}
                  onChange={(e) => setCompOdometer(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-xs font-medium text-slate-700">Tanggal Servis *</span>
                <input
                  required
                  type="date"
                  value={compDate}
                  onChange={(e) => setCompDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs font-medium text-slate-700">Biaya Aktual (Rp) *</span>
                <input
                  required
                  type="number"
                  min={0}
                  value={compCost}
                  onChange={(e) => setCompCost(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-xs font-medium text-slate-700">Mekanik / Bengkel</span>
                <input
                  type="text"
                  value={compMechanic}
                  onChange={(e) => setCompMechanic(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="text-xs font-medium text-slate-700">Catatan Pengerjaan</span>
              <input
                type="text"
                value={compNotes}
                onChange={(e) => setCompNotes(e.target.value)}
                placeholder="Keterangan pergantian oli / hasil inspeksi"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </label>

            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900">
              Jadwal berikutnya akan otomatis diperbarui ke{' '}
              <strong className="font-mono-num">
                {formatKm(compOdometer + completeTarget.intervalKm)}
              </strong>{' '}
              dan{' '}
              <strong className="font-mono-num">
                {formatDateID(addDaysISO(compDate, completeTarget.intervalDays))}
              </strong>
              .
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCompleteTarget(null)}
                className="px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan & Perbarui Jadwal'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus Jadwal ${deleteTarget?.maintenanceType || ''}?`}
        description={`Jadwal perawatan untuk ${deleteTarget?.vehicleHullNumber || ''} akan dihapus. Histori perawatan lama tetap tersimpan.`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
