import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleetData } from '../context/FleetDataContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { InventoryStatusLabel } from '../components/StatusText';
import {
  INVENTORY_CATEGORIES,
  isFleetAdminRole,
  type InventoryCategory,
  type InventoryCheckStatus,
  type InventoryCondition,
  type InventoryType,
  type VehicleInventory,
} from '../types/fleet';
import {
  createVehicleInventory,
  deleteVehicleInventory,
  updateVehicleInventory,
  type VehicleInventoryInput,
} from '../services/fleetService';
import { formatDateID, todayISO } from '../utils/format';

export function InventarisPage() {
  const { profile } = useAuth();
  const { vehicles, vehicleInventories, loading } = useFleetData();
  const { showToast } = useToast();

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [onlyMissing, setOnlyMissing] = useState<boolean>(false);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleInventory | null>(null);
  const [form, setForm] = useState<VehicleInventoryInput | null>(null);
  const [saving, setSaving] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VehicleInventory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = isFleetAdminRole(profile?.role) || profile?.role === 'MEKANIK';
  const canDelete = isFleetAdminRole(profile?.role);
  const canInspect = canCreate || profile?.role === 'PENGEMUDI';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicleInventories
      .filter((item) => {
        if (selectedVehicleId !== 'ALL' && item.vehicleId !== selectedVehicleId) return false;
        if (typeFilter !== 'ALL' && item.inventoryType !== typeFilter) return false;
        if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
        if (
          onlyMissing &&
          item.checkStatus === 'Tersedia' &&
          item.condition === 'Baik'
        ) {
          return false;
        }
        if (!q) return true;
        return (
          item.itemName.toLowerCase().includes(q) ||
          item.itemCode.toLowerCase().includes(q) ||
          item.vehicleHullNumber.toLowerCase().includes(q) ||
          (item.storageLocation || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.vehicleHullNumber.localeCompare(b.vehicleHullNumber));
  }, [vehicleInventories, selectedVehicleId, typeFilter, categoryFilter, onlyMissing, search]);

  const unavailableItems = useMemo(
    () =>
      vehicleInventories.filter(
        (item) =>
          (selectedVehicleId === 'ALL' || item.vehicleId === selectedVehicleId) &&
          (item.checkStatus !== 'Tersedia' || item.condition !== 'Baik'),
      ),
    [vehicleInventories, selectedVehicleId],
  );

  const openCreate = () => {
    if (vehicles.length === 0) {
      showToast('Tambahkan unit kendaraan di Data Armada terlebih dahulu.', 'error');
      return;
    }
    const vehId = selectedVehicleId !== 'ALL' ? selectedVehicleId : vehicles[0].id;
    setEditing(null);
    setForm({
      vehicleId: vehId,
      itemCode: '',
      itemName: '',
      category: 'Peralatan keselamatan',
      inventoryType: 'TIDAK_HABIS_PAKAI',
      quantity: 1,
      unit: 'Unit',
      condition: 'Baik',
      checkStatus: 'Tersedia',
      lastCheckedDate: todayISO(),
      lastCheckedBy: profile?.displayName || '',
      storageLocation: '',
      photoUrl: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: VehicleInventory) => {
    setEditing(item);
    setForm({
      vehicleId: item.vehicleId,
      itemCode: item.itemCode,
      itemName: item.itemName,
      category: item.category,
      inventoryType: item.inventoryType,
      quantity: item.quantity,
      unit: item.unit,
      condition: item.condition,
      checkStatus: item.checkStatus,
      lastCheckedDate: item.lastCheckedDate || todayISO(),
      lastCheckedBy: item.lastCheckedBy || profile?.displayName || '',
      storageLocation: item.storageLocation || '',
      photoUrl: item.photoUrl || '',
      notes: item.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !profile) return;
    const veh = vehicles.find((v) => v.id === form.vehicleId);
    if (!veh) {
      showToast('Pilih unit kendaraan.', 'error');
      return;
    }
    setSaving(true);
    try {
      const actor = { uid: profile.uid, name: profile.displayName, role: profile.role };
      if (editing) {
        await updateVehicleInventory(editing, form, actor);
        showToast(`Inventaris ${form.itemName} berhasil diperbarui.`);
      } else {
        await createVehicleInventory(form, veh, actor);
        showToast(`Inventaris ${form.itemName} ditambahkan ke ${veh.hullNumber}.`);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan inventaris.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickChecklist = async (
    item: VehicleInventory,
    checkStatus: InventoryCheckStatus,
  ) => {
    if (!profile || !canInspect) return;
    setCheckingId(item.id);
    const derivedCondition: InventoryCondition =
      checkStatus === 'Tersedia'
        ? 'Baik'
        : checkStatus === 'Rusak'
          ? 'Rusak'
          : checkStatus === 'Tidak tersedia'
            ? 'Hilang'
            : 'Perlu Penggantian';
    try {
      await updateVehicleInventory(
        item,
        {
          checkStatus,
          condition: derivedCondition,
          lastCheckedDate: todayISO(),
          lastCheckedBy: profile.displayName,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role },
      );
      showToast(`Checklist ${item.itemName} (${item.vehicleHullNumber}): ${checkStatus}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui checklist.', 'error');
    } finally {
      setCheckingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !profile) return;
    setDeleting(true);
    try {
      await deleteVehicleInventory(deleteTarget, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      showToast(`Item ${deleteTarget.itemName} dihapus dari ${deleteTarget.vehicleHullNumber}.`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus item.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Inventaris Spare Part & Perlengkapan Bus
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Pencatatan dan checklist barang habis pakai & tidak habis pakai di setiap unit bus
            (terpisah dari stok gudang perusahaan).
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Inventaris Bus
          </button>
        )}
      </div>

      {/* Missing / Damaged Summary Strip */}
      {unavailableItems.length > 0 && (
        <div className="bg-red-50/70 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#C81E2B] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-red-900">
                {unavailableItems.length} Barang Belum Tersedia / Rusak / Perlu Ditambah
              </div>
              <p className="text-xs text-red-800 mt-0.5">
                {unavailableItems
                  .slice(0, 4)
                  .map((i) => `${i.vehicleHullNumber}: ${i.itemName} (${i.checkStatus})`)
                  .join(' · ')}
                {unavailableItems.length > 4 ? ` · +${unavailableItems.length - 4} lainnya` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOnlyMissing(!onlyMissing)}
            className="px-3.5 py-2 text-xs font-semibold text-red-900 bg-white border border-red-200 hover:bg-red-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            {onlyMissing ? 'Tampilkan Semua' : 'Filter Barang Bermasalah'}
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, nama barang, lokasi..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={selectedVehicleId}
            onChange={(e) => setSelectedVehicleId(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Unit Kendaraan</option>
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
            {INVENTORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'ALL', label: 'Semua' },
              { id: 'HABIS_PAKAI', label: 'Habis Pakai' },
              { id: 'TIDAK_HABIS_PAKAI', label: 'Aset / Alat' },
            ].map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => setTypeFilter(seg.id)}
                className={`flex-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  typeFilter === seg.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {seg.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Checklist & Inventory Table */}
      {loading ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">Belum ada data inventaris</h3>
          <p className="text-sm text-slate-500">
            Catat perlengkapan darurat (APAR, dongkrak, kunci roda, P3K) dan barang habis pakai
            (sekring, oli cadangan, air radiator) untuk setiap unit bus.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Unit</th>
                  <th className="py-3 px-4">Barang & Lokasi</th>
                  <th className="py-3 px-4">Jenis & Kategori</th>
                  <th className="py-3 px-4 text-right">Jumlah</th>
                  <th className="py-3 px-4">Checklist Pemeriksaan</th>
                  <th className="py-3 px-4">Pemeriksaan Terakhir</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono-num text-xs font-bold text-[#0B1F3A]">
                        {item.vehicleHullNumber}
                      </div>
                      <div className="text-xs text-slate-500 truncate max-w-[140px]">
                        {item.vehicleName}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{item.itemName}</div>
                      <div className="text-xs text-slate-500">
                        <span className="font-mono-num">{item.itemCode}</span>
                        {item.storageLocation ? ` · ${item.storageLocation}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <div>{item.category}</div>
                      <div className="text-slate-400">
                        {item.inventoryType === 'HABIS_PAKAI' ? 'Habis Pakai' : 'Tidak Habis Pakai'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-3 px-4">
                      {canInspect ? (
                        <div className="space-y-1">
                          <select
                            disabled={checkingId === item.id}
                            value={item.checkStatus}
                            onChange={(e) =>
                              void handleQuickChecklist(
                                item,
                                e.target.value as InventoryCheckStatus,
                              )
                            }
                            className={`px-2.5 py-1 text-xs font-semibold border rounded-md bg-white cursor-pointer ${
                              item.checkStatus === 'Tersedia'
                                ? 'border-emerald-200 text-emerald-700'
                                : item.checkStatus === 'Perlu ditambah'
                                  ? 'border-amber-200 text-amber-800'
                                  : 'border-red-200 text-red-700'
                            }`}
                          >
                            <option value="Tersedia">Tersedia</option>
                            <option value="Tidak tersedia">Tidak tersedia</option>
                            <option value="Rusak">Rusak</option>
                            <option value="Perlu ditambah">Perlu ditambah</option>
                          </select>
                          <div className="text-[11px] text-slate-400">Kondisi: {item.condition}</div>
                        </div>
                      ) : (
                        <InventoryStatusLabel
                          condition={item.condition}
                          checkStatus={item.checkStatus}
                        />
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                      <div className="font-mono-num">{formatDateID(item.lastCheckedDate)}</div>
                      <div className="text-[11px] text-slate-400">{item.lastCheckedBy || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="p-1.5 text-slate-500 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md cursor-pointer"
                            title="Edit Inventaris"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            title="Hapus Item"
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
      )}

      {/* Modal Add / Edit Vehicle Inventory */}
      {modalOpen && form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Inventaris Kendaraan' : 'Tambah Barang Inventaris Kendaraan'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Unit Kendaraan *</span>
                  <select
                    required
                    disabled={Boolean(editing)}
                    value={form.vehicleId}
                    onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.hullNumber} — {v.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Jenis Inventaris *</span>
                  <select
                    value={form.inventoryType}
                    onChange={(e) =>
                      setForm({ ...form, inventoryType: e.target.value as InventoryType })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="TIDAK_HABIS_PAKAI">Tidak Habis Pakai (Dongkrak, APAR, Toolkit)</option>
                    <option value="HABIS_PAKAI">Habis Pakai (Sekring, Oli Cadangan, Lap)</option>
                  </select>
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Kode Barang *</span>
                  <input
                    required
                    type="text"
                    value={form.itemCode}
                    onChange={(e) => setForm({ ...form, itemCode: e.target.value.toUpperCase() })}
                    placeholder="INV-APAR-01"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700">Nama Barang *</span>
                  <input
                    required
                    type="text"
                    value={form.itemName}
                    onChange={(e) => setForm({ ...form, itemName: e.target.value })}
                    placeholder="APAR 3 Kg / Dongkrak Buaya / Sekring Cadangan"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Kategori *</span>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as InventoryCategory })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {INVENTORY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Jumlah *</span>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Satuan *</span>
                  <input
                    required
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="Unit / Pcs / Liter / Set"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Status Ketersediaan *</span>
                  <select
                    value={form.checkStatus}
                    onChange={(e) =>
                      setForm({ ...form, checkStatus: e.target.value as InventoryCheckStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Tersedia">Tersedia</option>
                    <option value="Tidak tersedia">Tidak tersedia</option>
                    <option value="Rusak">Rusak</option>
                    <option value="Perlu ditambah">Perlu ditambah</option>
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Kondisi Barang *</span>
                  <select
                    value={form.condition}
                    onChange={(e) =>
                      setForm({ ...form, condition: e.target.value as InventoryCondition })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Baik">Baik</option>
                    <option value="Rusak">Rusak</option>
                    <option value="Hilang">Hilang</option>
                    <option value="Perlu Penggantian">Perlu Penggantian</option>
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Tanggal Pemeriksaan *</span>
                  <input
                    required
                    type="date"
                    value={form.lastCheckedDate}
                    onChange={(e) => setForm({ ...form, lastCheckedDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Lokasi Penyimpanan di Bus</span>
                  <input
                    type="text"
                    value={form.storageLocation || ''}
                    onChange={(e) => setForm({ ...form, storageLocation: e.target.value })}
                    placeholder="Bagasi kiri / Bawah kursi driver / Kabin depan"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Keterangan</span>
                  <input
                    type="text"
                    value={form.notes || ''}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Tanggal kadaluarsa APAR / catatan kondisi"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Inventaris'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus ${deleteTarget?.itemName || ''}?`}
        description={`Barang ini akan dihapus dari daftar inventaris ${deleteTarget?.vehicleHullNumber || ''}.`}
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
