import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleetData } from '../context/FleetDataContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { RepairStatusLabel, UrgencyLabel } from '../components/StatusText';
import {
  canApproveRepairs,
  canEditRepairs,
  DAMAGE_CATEGORIES,
  isFleetAdminRole,
  REPAIR_STATUSES,
  URGENCY_LEVELS,
  type DamageCategory,
  type RepairOrder,
  type RepairPartItem,
  type RepairStatus,
  type UrgencyLevel,
} from '../types/fleet';
import {
  createRepairOrder,
  deleteRepairOrder,
  updateRepairOrder,
  uploadFleetMedia,
} from '../services/fleetService';
import {
  formatDateID,
  formatKm,
  formatRupiah,
  generateReportNumber,
  todayISO,
} from '../utils/format';

interface RepairsPageProps {
  mode: 'aktif' | 'riwayat';
  onOpenVehicle: (vehicleId: string) => void;
}

interface RepairFormState {
  reportNumber: string;
  reportDate: string;
  vehicleId: string;
  odometerAtDamage: number;
  reporterName: string;
  damageType: string;
  damageCategory: DamageCategory;
  description: string;
  mediaUrl: string;
  urgency: UrgencyLevel;
  repairAction: string;
  mechanicName: string;
  partsUsed: RepairPartItem[];
  laborCost: number;
  partsCost: number;
  startDate: string;
  completionDate: string;
  notes: string;
  status: RepairStatus;
  approvedBy: string;
}

export function RepairsPage({ mode, onOpenVehicle }: RepairsPageProps) {
  const { profile } = useAuth();
  const { vehicles, repairs, warehouseParts, loading } = useFleetData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RepairOrder | null>(null);
  const [form, setForm] = useState<RepairFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Add part mini-state inside modal
  const [selectedWhPartId, setSelectedWhPartId] = useState('');
  const [partQty, setPartQty] = useState(1);
  const [customPartName, setCustomPartName] = useState('');
  const [customPartPrice, setCustomPartPrice] = useState(0);

  const [deleteTarget, setDeleteTarget] = useState<RepairOrder | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isAdmin = isFleetAdminRole(profile?.role);
  const isMekanik = profile?.role === 'MEKANIK';
  const isPimpinan = profile?.role === 'PIMPINAN';
  const isDriver = profile?.role === 'PENGEMUDI';

  const filteredRepairs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return repairs
      .filter((r) => {
        if (mode === 'riwayat' && r.status !== 'Selesai' && r.status !== 'Ditolak / Dibatalkan') {
          return false;
        }
        if (mode === 'aktif' && (r.status === 'Selesai' || r.status === 'Ditolak / Dibatalkan')) {
          return false;
        }
        if (unitFilter !== 'ALL' && r.vehicleId !== unitFilter) return false;
        if (categoryFilter !== 'ALL' && r.damageCategory !== categoryFilter) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (dateFrom && r.reportDate < dateFrom) return false;
        if (dateTo && r.reportDate > dateTo) return false;
        if (!q) return true;
        return (
          r.reportNumber.toLowerCase().includes(q) ||
          r.vehicleHullNumber.toLowerCase().includes(q) ||
          r.vehicleName.toLowerCase().includes(q) ||
          r.damageType.toLowerCase().includes(q) ||
          r.reporterName.toLowerCase().includes(q) ||
          (r.mechanicName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.reportDate.localeCompare(a.reportDate));
  }, [repairs, mode, unitFilter, categoryFilter, statusFilter, dateFrom, dateTo, search]);

  const openCreateModal = () => {
    if (vehicles.length === 0) {
      showToast('Tambahkan minimal 1 unit kendaraan di Data Armada terlebih dahulu.', 'error');
      return;
    }
    const defaultVeh =
      vehicles.find((v) => v.id === profile?.assignedVehicleId) || vehicles[0];
    setEditing(null);
    setForm({
      reportNumber: generateReportNumber(),
      reportDate: todayISO(),
      vehicleId: defaultVeh.id,
      odometerAtDamage: defaultVeh.lastOdometer,
      reporterName: profile?.displayName || '',
      damageType: '',
      damageCategory: 'Mesin',
      description: '',
      mediaUrl: '',
      urgency: 'Sedang',
      repairAction: '',
      mechanicName: isMekanik ? profile?.displayName || '' : '',
      partsUsed: [],
      laborCost: 0,
      partsCost: 0,
      startDate: '',
      completionDate: '',
      notes: '',
      status: 'Laporan Baru',
      approvedBy: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (r: RepairOrder) => {
    setEditing(r);
    setForm({
      reportNumber: r.reportNumber,
      reportDate: r.reportDate,
      vehicleId: r.vehicleId,
      odometerAtDamage: r.odometerAtDamage,
      reporterName: r.reporterName,
      damageType: r.damageType,
      damageCategory: r.damageCategory,
      description: r.description,
      mediaUrl: r.mediaUrl || '',
      urgency: r.urgency,
      repairAction: r.repairAction || '',
      mechanicName: r.mechanicName || (isMekanik ? profile?.displayName || '' : ''),
      partsUsed: r.partsUsed || [],
      laborCost: r.laborCost || 0,
      partsCost: r.partsCost || 0,
      startDate: r.startDate || '',
      completionDate: r.completionDate || '',
      notes: r.notes || '',
      status: r.status,
      approvedBy: r.approvedBy || '',
    });
    setModalOpen(true);
  };

  const handleUploadMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !form) return;
    setUploadingMedia(true);
    try {
      const url = await uploadFleetMedia(file, 'repairs');
      setForm({ ...form, mediaUrl: url });
      showToast('Foto/video kerusakan berhasil diunggah.');
    } catch {
      showToast('Gagal mengunggah media ke Storage. Masukkan URL media secara manual.', 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const addWarehousePartToForm = () => {
    if (!form || !selectedWhPartId) return;
    const wp = warehouseParts.find((p) => p.id === selectedWhPartId);
    if (!wp) return;
    const qty = Math.max(1, Math.round(partQty));
    if (qty > wp.stock) {
      showToast(`Stok gudang ${wp.partName} tersisa ${wp.stock} ${wp.unit}.`, 'error');
      return;
    }
    const nextParts: RepairPartItem[] = [
      ...form.partsUsed,
      {
        partId: wp.id,
        partCode: wp.partCode,
        partName: wp.partName,
        qty,
        unit: wp.unit,
        unitPrice: wp.unitPrice,
        fromWarehouse: true,
        stockDeducted: false,
      },
    ];
    const nextPartsCost = nextParts.reduce((sum, p) => sum + p.qty * p.unitPrice, 0);
    setForm({ ...form, partsUsed: nextParts, partsCost: nextPartsCost });
    setSelectedWhPartId('');
    setPartQty(1);
  };

  const addCustomPartToForm = () => {
    if (!form || !customPartName.trim()) return;
    const qty = Math.max(1, Math.round(partQty));
    const nextParts: RepairPartItem[] = [
      ...form.partsUsed,
      {
        partCode: 'BELI-LUAR',
        partName: customPartName.trim(),
        qty,
        unit: 'Pcs',
        unitPrice: Math.max(0, Number(customPartPrice) || 0),
        fromWarehouse: false,
        stockDeducted: false,
      },
    ];
    const nextPartsCost = nextParts.reduce((sum, p) => sum + p.qty * p.unitPrice, 0);
    setForm({ ...form, partsUsed: nextParts, partsCost: nextPartsCost });
    setCustomPartName('');
    setCustomPartPrice(0);
    setPartQty(1);
  };

  const removePartFromForm = (index: number) => {
    if (!form) return;
    const target = form.partsUsed[index];
    if (target?.stockDeducted) {
      showToast('Spare part gudang yang sudah terpotong tidak dapat dihapus otomatis.', 'error');
      return;
    }
    const nextParts = form.partsUsed.filter((_, i) => i !== index);
    const nextPartsCost = nextParts.reduce((sum, p) => sum + p.qty * p.unitPrice, 0);
    setForm({ ...form, partsUsed: nextParts, partsCost: nextPartsCost });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !profile) return;
    const vehicle = vehicles.find((v) => v.id === form.vehicleId);
    if (!vehicle) {
      showToast('Pilih unit kendaraan yang valid.', 'error');
      return;
    }
    if (!form.damageType.trim() || !form.description.trim()) {
      showToast('Jenis kerusakan dan deskripsi detail wajib diisi.', 'error');
      return;
    }
    if (!editing && form.odometerAtDamage < vehicle.lastOdometer && !isAdmin) {
      showToast(
        `Kilometer saat kerusakan (${formatKm(form.odometerAtDamage)}) tidak boleh lebih rendah dari odometer terakhir (${formatKm(vehicle.lastOdometer)}).`,
        'error',
      );
      return;
    }

    setSaving(true);
    try {
      const actor = { uid: profile.uid, name: profile.displayName, role: profile.role };
      const computedPartsCost =
        form.partsUsed.length > 0
          ? form.partsUsed.reduce((sum, p) => sum + p.qty * p.unitPrice, 0)
          : form.partsCost;

      if (editing) {
        await updateRepairOrder(
          editing,
          {
            ...form,
            partsCost: computedPartsCost,
            totalCost: form.laborCost + computedPartsCost,
            completionDate:
              form.status === 'Selesai' && !form.completionDate
                ? todayISO()
                : form.completionDate,
          },
          actor,
          warehouseParts,
          vehicle,
        );
        showToast(
          form.status === 'Selesai'
            ? `Perbaikan ${form.reportNumber} selesai dan otomatis masuk Riwayat Perbaikan.`
            : `Laporan ${form.reportNumber} berhasil diperbarui.`,
        );
      } else {
        await createRepairOrder(
          {
            ...form,
            vehicleHullNumber: vehicle.hullNumber,
            vehicleName: vehicle.name,
            partsCost: isDriver ? 0 : computedPartsCost,
            laborCost: isDriver ? 0 : form.laborCost,
            totalCost: isDriver ? 0 : form.laborCost + computedPartsCost,
            status: isDriver ? 'Laporan Baru' : form.status,
          },
          vehicle,
          actor,
          warehouseParts,
          true,
        );
        showToast(`Laporan kerusakan ${form.reportNumber} berhasil disimpan.`);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan laporan perbaikan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickApproval = async (r: RepairOrder, approve: boolean) => {
    if (!profile) return;
    const vehicle = vehicles.find((v) => v.id === r.vehicleId);
    try {
      await updateRepairOrder(
        r,
        {
          status: approve ? 'Sedang Dikerjakan' : 'Ditolak / Dibatalkan',
          approvedBy: profile.displayName,
          startDate: approve && !r.startDate ? todayISO() : r.startDate,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        warehouseParts,
        vehicle,
      );
      showToast(
        approve
          ? `Laporan ${r.reportNumber} disetujui untuk dikerjakan.`
          : `Laporan ${r.reportNumber} ditolak / dibatalkan.`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses persetujuan.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !profile) return;
    setDeleting(true);
    try {
      await deleteRepairOrder(deleteTarget, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      showToast(`Laporan ${deleteTarget.reportNumber} berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus laporan.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const totalDisplayedCost = filteredRepairs.reduce((acc, r) => acc + (r.totalCost || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {mode === 'aktif' ? 'Laporan Kerusakan & Pekerjaan Aktif' : 'Riwayat Perbaikan Kendaraan'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {mode === 'aktif'
              ? 'Catat temuan kerusakan, proses persetujuan pimpinan, penugasan mekanik, dan pemakaian spare part gudang.'
              : 'Arsip lengkap perbaikan yang telah diselesaikan maupun dibatalkan beserta rincian biaya jasa dan suku cadang.'}
          </p>
        </div>
        {mode === 'aktif' && !isPimpinan && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#C81E2B] hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Laporan Kerusakan
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. laporan, unit, kerusakan, pelapor, mekanik..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
            />
          </div>
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Unit</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.hullNumber} — {v.name}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Kategori</option>
            {DAMAGE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Status</option>
            {REPAIR_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2">
            <span>Periode:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1 border border-slate-200 rounded-md"
            />
            <span>s/d</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1 border border-slate-200 rounded-md"
            />
            {(dateFrom || dateTo || unitFilter !== 'ALL' || categoryFilter !== 'ALL' || statusFilter !== 'ALL' || search) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setUnitFilter('ALL');
                  setCategoryFilter('ALL');
                  setStatusFilter('ALL');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="text-[#C81E2B] font-semibold hover:underline cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
          <div>
            Menampilkan <strong className="font-mono-num text-slate-900">{filteredRepairs.length}</strong> data · Total biaya:{' '}
            <strong className="font-mono-num text-[#0B1F3A]">{formatRupiah(totalDisplayedCost)}</strong>
          </div>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : filteredRepairs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <Wrench className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            {mode === 'aktif' ? 'Tidak ada laporan kerusakan aktif' : 'Belum ada riwayat perbaikan selesai'}
          </h3>
          <p className="text-sm text-slate-500">
            {mode === 'aktif'
              ? 'Semua laporan perbaikan telah dituntaskan atau belum ada kerusakan baru dilaporkan.'
              : 'Setiap pekerjaan perbaikan yang ditandai Selesai otomatis masuk ke daftar ini.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">No. Laporan & Tanggal</th>
                  <th className="py-3 px-4">Unit Armada</th>
                  <th className="py-3 px-4">Kerusakan & Urgensi</th>
                  <th className="py-3 px-4">Mekanik / Pelapor</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total Biaya</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRepairs.map((r) => {
                  const isTerminal = r.status === 'Selesai' || r.status === 'Ditolak / Dibatalkan';
                  const canEditRow =
                    profile?.role === 'SUPER_ADMIN' || (!isTerminal && canEditRepairs(profile?.role));
                  const showApprove =
                    canApproveRepairs(profile?.role) &&
                    (r.status === 'Laporan Baru' || r.status === 'Menunggu Persetujuan');

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono-num text-xs font-bold text-[#0B1F3A]">
                          {r.reportNumber}
                        </div>
                        <div className="font-mono-num text-xs text-slate-500">
                          {formatDateID(r.reportDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenVehicle(r.vehicleId)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <div className="font-semibold text-slate-900">
                            {r.vehicleHullNumber} · {r.vehicleName}
                          </div>
                          <div className="font-mono-num text-xs text-slate-500">
                            {formatKm(r.odometerAtDamage)}
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-slate-900 truncate">{r.damageType}</div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <span>{r.damageCategory}</span>
                          <span>·</span>
                          <UrgencyLabel urgency={r.urgency} />
                          {r.mediaUrl && (
                            <>
                              <span>·</span>
                              <a
                                href={r.mediaUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-[#0B1F3A] hover:underline"
                              >
                                Bukti
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <div className="font-medium text-slate-800">{r.mechanicName || 'Belum ditugaskan'}</div>
                        <div className="text-slate-400">Pelapor: {r.reporterName}</div>
                      </td>
                      <td className="py-3 px-4">
                        <RepairStatusLabel status={r.status} />
                        {r.approvedBy && (
                          <div className="text-[11px] text-slate-400">ACC: {r.approvedBy}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="font-mono-num text-xs font-bold text-slate-900">
                          {formatRupiah(r.totalCost)}
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-400">
                          {r.partsUsed?.length || 0} part
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {showApprove && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleQuickApproval(r, true)}
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                                title="Setujui Perbaikan"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleQuickApproval(r, false)}
                                className="p-1.5 text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                title="Tolak / Batalkan"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          {canEditRow && (
                            <button
                              type="button"
                              onClick={() => openEditModal(r)}
                              className="p-1.5 text-slate-500 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md cursor-pointer"
                              title="Kelola / Perbarui Perbaikan"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Hapus Laporan"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Repair Form Modal */}
      {modalOpen && form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editing ? `Perbaikan ${editing.reportNumber}` : 'Formulir Laporan Kerusakan Baru'}
                </h2>
                <p className="text-xs text-slate-500">
                  Pemakaian spare part dari gudang perusahaan otomatis mengurangi stok gudang saat disimpan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-5">
              {/* Row 1: Report Identity */}
              <div className="grid sm:grid-cols-4 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">No. Laporan Otomatis</span>
                  <input
                    type="text"
                    readOnly
                    value={form.reportNumber}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Tanggal Laporan *</span>
                  <input
                    type="date"
                    required
                    disabled={Boolean(editing && isMekanik)}
                    value={form.reportDate}
                    onChange={(e) => setForm({ ...form, reportDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700">Unit Kendaraan *</span>
                  <select
                    required
                    disabled={Boolean(editing)}
                    value={form.vehicleId}
                    onChange={(e) => {
                      const v = vehicles.find((item) => item.id === e.target.value);
                      setForm({
                        ...form,
                        vehicleId: e.target.value,
                        odometerAtDamage: v ? v.lastOdometer : form.odometerAtDamage,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.hullNumber} — {v.name} ({v.plateNumber})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Row 2: Odometer, Reporter, Category, Urgency */}
              <div className="grid sm:grid-cols-4 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">KM Saat Kerusakan *</span>
                  <input
                    type="number"
                    required
                    min={0}
                    disabled={Boolean(editing && isMekanik)}
                    value={form.odometerAtDamage}
                    onChange={(e) => setForm({ ...form, odometerAtDamage: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Pengemudi / Pelapor *</span>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editing && isMekanik)}
                    value={form.reporterName}
                    onChange={(e) => setForm({ ...form, reporterName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Kategori Kerusakan *</span>
                  <select
                    disabled={Boolean(editing && isMekanik)}
                    value={form.damageCategory}
                    onChange={(e) =>
                      setForm({ ...form, damageCategory: e.target.value as DamageCategory })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {DAMAGE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Tingkat Urgensi *</span>
                  <select
                    disabled={Boolean(editing && isMekanik)}
                    value={form.urgency}
                    onChange={(e) => setForm({ ...form, urgency: e.target.value as UrgencyLevel })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {URGENCY_LEVELS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Row 3: Damage Type & Description */}
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Jenis Kerusakan *</span>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editing && isMekanik)}
                    value={form.damageType}
                    onChange={(e) => setForm({ ...form, damageType: e.target.value })}
                    placeholder="Contoh: Kompresor AC tidak dingin / Kampas rem tipis"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <div className="flex items-end gap-2">
                  <label className="space-y-1 block flex-1">
                    <span className="text-xs font-medium text-slate-700">Foto / Video Kerusakan (URL)</span>
                    <input
                      type="text"
                      value={form.mediaUrl}
                      onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })}
                      placeholder="https://... atau unggah file"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer shrink-0">
                    <Upload className="w-4 h-4" />
                    <span>{uploadingMedia ? '...' : 'Unggah'}</span>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      onChange={handleUploadMedia}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <label className="space-y-1 block">
                <span className="text-xs font-medium text-slate-700">Deskripsi Kerusakan Detail *</span>
                <textarea
                  rows={2}
                  required
                  disabled={Boolean(editing && isMekanik)}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Jelaskan gejala, waktu kejadian, dan kondisi komponen..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>

              {/* Workshop Execution Section (Hidden for Pengemudi creating basic report) */}
              {!isDriver && (
                <div className="pt-4 border-t border-slate-200 space-y-4">
                  <div className="text-xs font-bold text-[#0B1F3A]">
                    Penanganan Bengkel, Pemakaian Spare Part & Biaya
                  </div>

                  <div className="grid sm:grid-cols-4 gap-4">
                    <label className="space-y-1 block">
                      <span className="text-xs font-medium text-slate-700">Status Pekerjaan *</span>
                      <select
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value as RepairStatus })}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        {REPAIR_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-medium text-slate-700">Mekanik / Bengkel</span>
                      <input
                        type="text"
                        value={form.mechanicName}
                        onChange={(e) => setForm({ ...form, mechanicName: e.target.value })}
                        placeholder="Nama mekanik atau bengkel"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-medium text-slate-700">Tanggal Mulai</span>
                      <input
                        type="date"
                        value={form.startDate}
                        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-medium text-slate-700">Tanggal Selesai</span>
                      <input
                        type="date"
                        value={form.completionDate}
                        onChange={(e) => setForm({ ...form, completionDate: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </label>
                  </div>

                  <label className="space-y-1 block">
                    <span className="text-xs font-medium text-slate-700">Tindakan Perbaikan</span>
                    <textarea
                      rows={2}
                      value={form.repairAction}
                      onChange={(e) => setForm({ ...form, repairAction: e.target.value })}
                      placeholder="Uraian pekerjaan yang dilakukan mekanik..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </label>

                  {/* Spare Parts Picker (Warehouse vs External) */}
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="text-xs font-semibold text-slate-800">
                      Daftar Spare Part yang Digunakan
                    </div>
                    <div className="grid sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-7">
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Ambil dari Gudang Perusahaan (otomatis kurangi stok)
                        </label>
                        <select
                          value={selectedWhPartId}
                          onChange={(e) => setSelectedWhPartId(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="">-- Pilih spare part gudang --</option>
                          {warehouseParts.map((wp) => (
                            <option key={wp.id} value={wp.id} disabled={wp.stock <= 0}>
                              [{wp.partCode}] {wp.partName} — Stok: {wp.stock} {wp.unit} ({formatRupiah(wp.unitPrice)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[11px] text-slate-500 block mb-1">Jumlah</label>
                        <input
                          type="number"
                          min={1}
                          value={partQty}
                          onChange={(e) => setPartQty(Number(e.target.value))}
                          className="w-full px-2.5 py-2 text-xs font-mono-num border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          onClick={addWarehousePartToForm}
                          disabled={!selectedWhPartId}
                          className="w-full px-3 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg disabled:opacity-40 cursor-pointer"
                        >
                          + Dari Gudang
                        </button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-12 gap-2 items-end pt-2 border-t border-slate-200">
                      <div className="sm:col-span-6">
                        <label className="text-[11px] text-slate-500 block mb-1">
                          Atau Pembelian Spare Part Luar (tidak potong stok gudang)
                        </label>
                        <input
                          type="text"
                          value={customPartName}
                          onChange={(e) => setCustomPartName(e.target.value)}
                          placeholder="Nama spare part pembelian luar"
                          className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="text-[11px] text-slate-500 block mb-1">Harga Satuan (Rp)</label>
                        <input
                          type="number"
                          min={0}
                          value={customPartPrice}
                          onChange={(e) => setCustomPartPrice(Number(e.target.value))}
                          className="w-full px-2.5 py-2 text-xs font-mono-num border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          onClick={addCustomPartToForm}
                          disabled={!customPartName.trim()}
                          className="w-full px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg disabled:opacity-40 cursor-pointer"
                        >
                          + Beli Luar
                        </button>
                      </div>
                    </div>

                    {form.partsUsed.length > 0 && (
                      <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
                        {form.partsUsed.map((p, idx) => (
                          <div
                            key={`${p.partCode}-${idx}`}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-slate-900">{p.partName}</span>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="font-mono-num text-slate-600">
                                {p.qty} {p.unit} × {formatRupiah(p.unitPrice)}
                              </span>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className={p.fromWarehouse ? 'text-[#0B1F3A] font-medium' : 'text-slate-500'}>
                                {p.fromWarehouse
                                  ? p.stockDeducted
                                    ? 'Gudang (terpotong)'
                                    : 'Gudang (akan dipotong)'
                                  : 'Pembelian Luar'}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono-num font-semibold text-slate-900">
                                {formatRupiah(p.qty * p.unitPrice)}
                              </span>
                              {!p.stockDeducted && (
                                <button
                                  type="button"
                                  onClick={() => removePartFromForm(idx)}
                                  className="text-red-600 hover:text-red-800 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Cost Summary Row */}
                  <div className="grid sm:grid-cols-3 gap-4">
                    <label className="space-y-1 block">
                      <span className="text-xs font-medium text-slate-700">Biaya Jasa Perbaikan (Rp)</span>
                      <input
                        type="number"
                        min={0}
                        value={form.laborCost}
                        onChange={(e) => setForm({ ...form, laborCost: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-xs font-medium text-slate-700">Biaya Spare Part (Rp)</span>
                      <input
                        type="number"
                        min={0}
                        readOnly={form.partsUsed.length > 0}
                        value={form.partsCost}
                        onChange={(e) => setForm({ ...form, partsCost: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg read-only:bg-slate-50"
                      />
                    </label>
                    <div className="space-y-1">
                      <span className="text-xs font-medium text-slate-700 block">Total Biaya Perbaikan</span>
                      <div className="px-3 py-2 text-sm font-mono-num font-bold text-[#0B1F3A] bg-slate-50 border border-slate-200 rounded-lg">
                        {formatRupiah((form.laborCost || 0) + (form.partsCost || 0))}
                      </div>
                    </div>
                  </div>

                  <label className="space-y-1 block">
                    <span className="text-xs font-medium text-slate-700">Catatan Tambahan</span>
                    <input
                      type="text"
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      placeholder="Garansi bengkel, catatan hasil uji jalan, dll."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Kirim Laporan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus Laporan ${deleteTarget?.reportNumber || ''}?`}
        description="Laporan perbaikan ini akan dihapus permanen dari database."
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
