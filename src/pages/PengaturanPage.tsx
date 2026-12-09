import React, { useEffect, useMemo, useState } from 'react';
import { Database, Download, FileSpreadsheet, Save, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleetData } from '../context/FleetDataContext';
import { useToast } from '../components/Toast';
import { isFleetAdminRole, isManagerialRole } from '../types/fleet';
import { saveAppSettings } from '../services/fleetService';
import { exportJsonBackup, exportToExcel, todayISO } from '../utils/format';

export function PengaturanPage() {
  const { profile } = useAuth();
  const {
    settings,
    vehicles,
    repairs,
    vehicleInventories,
    warehouseParts,
    maintenanceSchedules,
    maintenanceLogs,
    auditLogs,
  } = useFleetData();
  const { showToast } = useToast();

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [companyAddress, setCompanyAddress] = useState(settings.companyAddress || '');
  const [companyPhone, setCompanyPhone] = useState(settings.companyPhone || '');
  const [kmThreshold, setKmThreshold] = useState(settings.oilWarningKmThreshold);
  const [daysThreshold, setDaysThreshold] = useState(settings.oilWarningDaysThreshold);
  const [saving, setSaving] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');

  useEffect(() => {
    setCompanyName(settings.companyName);
    setCompanyAddress(settings.companyAddress || '');
    setCompanyPhone(settings.companyPhone || '');
    setKmThreshold(settings.oilWarningKmThreshold);
    setDaysThreshold(settings.oilWarningDaysThreshold);
  }, [settings]);

  const canEditSettings = isFleetAdminRole(profile?.role);
  const canViewAudit = isManagerialRole(profile?.role);

  const filteredAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return [...auditLogs]
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      .filter((log) => {
        if (!q) return true;
        return (
          log.actorName.toLowerCase().includes(q) ||
          log.module.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.summary.toLowerCase().includes(q)
        );
      });
  }, [auditLogs, auditSearch]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !canEditSettings) return;
    setSaving(true);
    try {
      await saveAppSettings(
        {
          companyName,
          companyAddress,
          companyPhone,
          oilWarningKmThreshold: kmThreshold,
          oilWarningDaysThreshold: daysThreshold,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role },
      );
      showToast('Pengaturan perusahaan dan ambang batas pengingat berhasil disimpan.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleFullJsonBackup = () => {
    exportJsonBackup(`AuraFleet_Backup_${todayISO()}`, {
      exportedAt: new Date().toISOString(),
      company: settings,
      summary: {
        vehicles: vehicles.length,
        repairs: repairs.length,
        vehicleInventories: vehicleInventories.length,
        warehouseParts: warehouseParts.length,
        maintenanceSchedules: maintenanceSchedules.length,
        maintenanceLogs: maintenanceLogs.length,
      },
      data: {
        vehicles,
        repairs,
        vehicleInventories,
        warehouseParts,
        maintenanceSchedules,
        maintenanceLogs,
        auditLogs: canViewAudit ? auditLogs : [],
      },
    });
    showToast('Backup JSON lengkap seluruh database berhasil diunduh.');
  };

  const handleExportAuditExcel = () => {
    if (filteredAudits.length === 0) {
      showToast('Belum ada catatan audit log untuk diekspor.', 'error');
      return;
    }
    exportToExcel(
      `AuraFleet_AuditLog_${todayISO()}`,
      'Audit Log',
      filteredAudits.map((a) => ({
        Waktu: a.createdAt?.toDate ? a.createdAt.toDate().toLocaleString('id-ID') : '-',
        Pengguna: a.actorName,
        Peran: a.actorRole,
        Modul: a.module,
        Aksi: a.action,
        Ringkasan: a.summary,
      })),
    );
    showToast('File Excel Audit Log berhasil diunduh.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Pengaturan Sistem, Backup & Audit Log
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Atur identitas perusahaan, parameter pengingat oli/perawatan berkala, unduh backup data,
          serta tinjau jejak audit perubahan data.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Settings Form */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              Identitas Perusahaan & Parameter Pengingat
            </h2>
            <p className="text-xs text-slate-500">
              Ambang batas ini menentukan kapan jadwal ganti oli & servis berubah menjadi KUNING.
            </p>
          </div>

          <label className="space-y-1 block">
            <span className="text-xs font-medium text-slate-700">Nama Perusahaan</span>
            <input
              type="text"
              disabled={!canEditSettings}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </label>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="space-y-1 block">
              <span className="text-xs font-medium text-slate-700">Alamat Pool / Kantor</span>
              <input
                type="text"
                disabled={!canEditSettings}
                value={companyAddress}
                onChange={(e) => setCompanyAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-medium text-slate-700">Telepon Operasional</span>
              <input
                type="text"
                disabled={!canEditSettings}
                value={companyPhone}
                onChange={(e) => setCompanyPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <label className="space-y-1 block">
              <span className="text-xs font-medium text-slate-700">
                Peringatan KUNING Sebelum Target KM
              </span>
              <input
                type="number"
                min={100}
                max={50000}
                disabled={!canEditSettings}
                value={kmThreshold}
                onChange={(e) => setKmThreshold(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
              <span className="text-[11px] text-slate-400">Default: 1.000 km sebelum target</span>
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-medium text-slate-700">
                Peringatan KUNING Sebelum Target Hari
              </span>
              <input
                type="number"
                min={1}
                max={365}
                disabled={!canEditSettings}
                value={daysThreshold}
                onChange={(e) => setDaysThreshold(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg disabled:bg-slate-50"
              />
              <span className="text-[11px] text-slate-400">Default: 14 hari sebelum tanggal</span>
            </label>
          </div>

          {canEditSettings && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </div>
          )}
        </form>

        {/* Backup & Export Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-slate-100 text-[#0B1F3A]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Backup & Ekspor Data Lengkap</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Unduh seluruh salinan data armada, perbaikan, inventaris, gudang, jadwal, dan
                histori servis sebagai arsip cadangan.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            <div>
              <span className="text-slate-500">Unit Armada:</span>{' '}
              <strong className="font-mono-num text-slate-900">{vehicles.length}</strong>
            </div>
            <div>
              <span className="text-slate-500">Perbaikan:</span>{' '}
              <strong className="font-mono-num text-slate-900">{repairs.length}</strong>
            </div>
            <div>
              <span className="text-slate-500">Inventaris Bus:</span>{' '}
              <strong className="font-mono-num text-slate-900">{vehicleInventories.length}</strong>
            </div>
            <div>
              <span className="text-slate-500">Spare Part Gudang:</span>{' '}
              <strong className="font-mono-num text-slate-900">{warehouseParts.length}</strong>
            </div>
            <div>
              <span className="text-slate-500">Jadwal Servis:</span>{' '}
              <strong className="font-mono-num text-slate-900">{maintenanceSchedules.length}</strong>
            </div>
            <div>
              <span className="text-slate-500">Histori Servis:</span>{' '}
              <strong className="font-mono-num text-slate-900">{maintenanceLogs.length}</strong>
            </div>
          </div>

          <button
            type="button"
            onClick={handleFullJsonBackup}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Unduh Backup Database (.JSON)
          </button>
        </div>
      </div>

      {/* Audit Log Section */}
      {canViewAudit && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0B1F3A]" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Audit Log Perubahan Data ({filteredAudits.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Catatan permanen (tidak dapat diubah/dihapus) atas setiap mutasi data operasional.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Cari aktor, modul, aksi..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="button"
                onClick={handleExportAuditExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Ekspor Excel
              </button>
            </div>
          </div>

          {filteredAudits.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada aktivitas tercatat pada Audit Log.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500 sticky top-0">
                    <th className="py-2.5 px-4">Waktu</th>
                    <th className="py-2.5 px-4">Pengguna</th>
                    <th className="py-2.5 px-4">Modul & Aksi</th>
                    <th className="py-2.5 px-4">Ringkasan Perubahan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAudits.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono-num text-slate-500 whitespace-nowrap">
                        {log.createdAt?.toDate
                          ? log.createdAt.toDate().toLocaleString('id-ID')
                          : 'Baru saja'}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{log.actorName}</div>
                        <div className="text-[11px] text-slate-400">{log.actorRole}</div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-[#0B1F3A]">{log.module}</div>
                        <div className="font-mono-num text-[11px] text-slate-500">{log.action}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
