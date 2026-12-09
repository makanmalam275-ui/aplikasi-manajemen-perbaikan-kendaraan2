import React, { useMemo, useState } from 'react';
import {
  Bus,
  Eye,
  Gauge,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleetData } from '../context/FleetDataContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { VehicleStatusLabel } from '../components/StatusText';
import {
  DEFAULT_FLEET_IMAGES,
  isFleetAdminRole,
  VEHICLE_CATEGORIES,
  VEHICLE_STATUSES,
  type TransmissionType,
  type Vehicle,
  type VehicleCategory,
  type VehicleStatus,
} from '../types/fleet';
import {
  createVehicle,
  deleteVehicle,
  updateVehicle,
  updateVehicleOdometer,
  uploadFleetMedia,
  type VehicleInput,
} from '../services/fleetService';
import { formatKm } from '../utils/format';

interface ArmadaPageProps {
  onOpenVehicle: (vehicleId: string) => void;
}

const EMPTY_FORM: VehicleInput = {
  hullNumber: '',
  name: '',
  category: 'Big Bus',
  brand: '',
  model: '',
  year: new Date().getFullYear(),
  plateNumber: '',
  chassisNumber: '',
  engineNumber: '',
  passengerCapacity: 45,
  transmissionType: 'Manual',
  engineType: 'Diesel Turbo Intercooler',
  lastOdometer: 0,
  purchaseDate: '',
  photoUrl: '',
  primaryDriverName: '',
  status: 'READY',
  notes: '',
};

export function ArmadaPage({ onOpenVehicle }: ArmadaPageProps) {
  const { profile } = useAuth();
  const { vehicles, loading } = useFleetData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<VehicleInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Quick odometer update modal
  const [odoTarget, setOdoTarget] = useState<Vehicle | null>(null);
  const [odoInput, setOdoInput] = useState<string>('');
  const [odoSaving, setOdoSaving] = useState(false);
  const [pendingAdminOverride, setPendingAdminOverride] = useState(false);

  const canManageFleet = isFleetAdminRole(profile?.role);
  const canUpdateOdo =
    canManageFleet || profile?.role === 'MEKANIK' || profile?.role === 'PENGEMUDI';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles
      .filter((v) => {
        if (catFilter !== 'ALL' && v.category !== catFilter) return false;
        if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
        if (!q) return true;
        return (
          v.hullNumber.toLowerCase().includes(q) ||
          v.name.toLowerCase().includes(q) ||
          v.plateNumber.toLowerCase().includes(q) ||
          v.brand.toLowerCase().includes(q) ||
          (v.primaryDriverName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.hullNumber.localeCompare(b.hullNumber));
  }, [vehicles, search, catFilter, statusFilter]);

  const openCreate = () => {
    setEditingVehicle(null);
    setForm({ ...EMPTY_FORM, photoUrl: DEFAULT_FLEET_IMAGES['Big Bus'] });
    setModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditingVehicle(v);
    setForm({
      hullNumber: v.hullNumber,
      name: v.name,
      category: v.category,
      brand: v.brand,
      model: v.model,
      year: v.year,
      plateNumber: v.plateNumber,
      chassisNumber: v.chassisNumber || '',
      engineNumber: v.engineNumber || '',
      passengerCapacity: v.passengerCapacity,
      transmissionType: v.transmissionType,
      engineType: v.engineType || '',
      lastOdometer: v.lastOdometer,
      purchaseDate: v.purchaseDate || '',
      photoUrl: v.photoUrl || DEFAULT_FLEET_IMAGES[v.category],
      primaryDriverName: v.primaryDriverName || '',
      status: v.status,
      notes: v.notes || '',
    });
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadFleetMedia(file, 'vehicles');
      setForm((prev) => ({ ...prev, photoUrl: url }));
      showToast('Foto kendaraan berhasil diunggah.');
    } catch {
      showToast('Gagal mengunggah ke Storage. Anda tetap dapat memasukkan URL foto.', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!form.hullNumber.trim() || !form.name.trim() || !form.plateNumber.trim()) {
      showToast('Nomor lambung, nama unit, dan nomor polisi wajib diisi.', 'error');
      return;
    }

    setSaving(true);
    try {
      const actor = { uid: profile.uid, name: profile.displayName, role: profile.role };
      if (editingVehicle) {
        await updateVehicle(editingVehicle.id, form, actor);
        showToast(`Data unit ${form.hullNumber} berhasil diperbarui.`);
      } else {
        await createVehicle(form, actor);
        showToast(`Unit baru ${form.hullNumber} berhasil ditambahkan.`);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan data kendaraan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !profile) return;
    setDeleting(true);
    try {
      await deleteVehicle(deleteTarget, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      showToast(`Unit ${deleteTarget.hullNumber} berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus unit.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const openOdometerModal = (v: Vehicle) => {
    setOdoTarget(v);
    setOdoInput(String(v.lastOdometer));
    setPendingAdminOverride(false);
  };

  const submitOdometer = async (overrideConfirmed = false) => {
    if (!odoTarget || !profile) return;
    const nextKm = Math.round(Number(odoInput));
    if (Number.isNaN(nextKm) || nextKm < 0) {
      showToast('Masukkan angka kilometer yang valid.', 'error');
      return;
    }

    if (nextKm < odoTarget.lastOdometer) {
      if (!canManageFleet) {
        showToast(
          `Kilometer baru tidak boleh lebih rendah dari ${formatKm(odoTarget.lastOdometer)}. Hubungi Admin Operasional untuk koreksi.`,
          'error',
        );
        return;
      }
      if (!overrideConfirmed) {
        setPendingAdminOverride(true);
        return;
      }
    }

    setOdoSaving(true);
    try {
      await updateVehicleOdometer(
        odoTarget,
        nextKm,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        overrideConfirmed,
      );
      showToast(`Kilometer ${odoTarget.hullNumber} diperbarui ke ${formatKm(nextKm)}.`);
      setOdoTarget(null);
      setPendingAdminOverride(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui kilometer.', 'error');
    } finally {
      setOdoSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Data Armada Kendaraan</h1>
          <p className="text-sm text-slate-600 mt-1">
            Master data seluruh unit Big Bus, Medium Bus, dan kendaraan operasional perusahaan.
          </p>
        </div>
        {canManageFleet && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Unit Kendaraan
          </button>
        )}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor lambung, nama unit, nopol, merek, atau pengemudi..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/20 focus:border-[#0B1F3A]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-[#0B1F3A]"
          >
            <option value="ALL">Semua Kategori</option>
            {VEHICLE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-[#0B1F3A]"
          >
            <option value="ALL">Semua Status</option>
            {VEHICLE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.value}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Fleet Table / Cards */}
      {loading ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <Bus className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            {vehicles.length === 0 ? 'Belum ada unit kendaraan' : 'Tidak ada unit yang cocok'}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {vehicles.length === 0
              ? 'Tambahkan unit armada pertama untuk mulai memantau kondisi kendaraan, kilometer, dan riwayat perawatan.'
              : 'Ubah kata kunci pencarian atau filter kategori dan status kendaraan.'}
          </p>
          {canManageFleet && vehicles.length === 0 && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Unit Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Unit Armada</th>
                  <th className="py-3 px-4">Kategori & Spesifikasi</th>
                  <th className="py-3 px-4">Nomor Polisi</th>
                  <th className="py-3 px-4">Pengemudi Utama</th>
                  <th className="py-3 px-4 text-right">Odometer Terakhir</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenVehicle(v.id)}
                        className="flex items-center gap-3 text-left group cursor-pointer"
                      >
                        <img
                          src={v.photoUrl || DEFAULT_FLEET_IMAGES[v.category]}
                          alt={v.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = DEFAULT_FLEET_IMAGES[v.category];
                          }}
                          className="w-14 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                        />
                        <div>
                          <div className="font-semibold text-slate-900 group-hover:text-[#0B1F3A] group-hover:underline">
                            {v.hullNumber} — {v.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {v.brand} {v.model} · {v.year}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{v.category}</div>
                      <div>
                        {v.passengerCapacity} seat · {v.transmissionType}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {v.plateNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {v.primaryDriverName || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {formatKm(v.lastOdometer)}
                    </td>
                    <td className="py-3 px-4">
                      <VehicleStatusLabel status={v.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenVehicle(v.id)}
                          className="p-1.5 text-slate-500 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md cursor-pointer"
                          title="Lihat Profil Lengkap"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canUpdateOdo && (
                          <button
                            type="button"
                            onClick={() => openOdometerModal(v)}
                            className="p-1.5 text-slate-500 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md cursor-pointer"
                            title="Perbarui Kilometer"
                          >
                            <Gauge className="w-4 h-4" />
                          </button>
                        )}
                        {canManageFleet && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(v)}
                              className="p-1.5 text-slate-500 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md cursor-pointer"
                              title="Edit Data Unit"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(v)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Hapus Unit"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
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

      {/* Create / Edit Vehicle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingVehicle ? `Edit Unit ${editingVehicle.hullNumber}` : 'Tambah Unit Kendaraan Baru'}
                </h2>
                <p className="text-xs text-slate-500">
                  Lengkapi spesifikasi teknis, identitas surat kendaraan, dan status operasional.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-5">
              <div className="grid sm:grid-cols-3 gap-4">
                <Field label="Nomor Lambung / Kode Unit *">
                  <input
                    required
                    type="text"
                    value={form.hullNumber}
                    onChange={(e) => setForm({ ...form, hullNumber: e.target.value })}
                    placeholder="Contoh: AK-01"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                </Field>
                <Field label="Nama Unit *" className="sm:col-span-2">
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Contoh: Aura Executive 01 Jetbus 5"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1F3A]"
                  />
                </Field>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <Field label="Jenis Kendaraan *">
                  <select
                    value={form.category}
                    onChange={(e) => {
                      const cat = e.target.value as VehicleCategory;
                      setForm({
                        ...form,
                        category: cat,
                        photoUrl:
                          !form.photoUrl ||
                          Object.values(DEFAULT_FLEET_IMAGES).includes(
                            form.photoUrl as (typeof DEFAULT_FLEET_IMAGES)[keyof typeof DEFAULT_FLEET_IMAGES],
                          )
                            ? DEFAULT_FLEET_IMAGES[cat]
                            : form.photoUrl,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {VEHICLE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Merek Kendaraan *">
                  <input
                    required
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="Mercedes-Benz / Hino / Isuzu"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </Field>
                <Field label="Tipe / Model *">
                  <input
                    required
                    type="text"
                    value={form.model}
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
                    placeholder="OH 1626 / RM 280 / NLR"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </Field>
              </div>

              <div className="grid sm:grid-cols-4 gap-4">
                <Field label="Tahun *">
                  <input
                    required
                    type="number"
                    min={1980}
                    max={2100}
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </Field>
                <Field label="Nomor Polisi *">
                  <input
                    required
                    type="text"
                    value={form.plateNumber}
                    onChange={(e) => setForm({ ...form, plateNumber: e.target.value.toUpperCase() })}
                    placeholder="B 7890 AK"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </Field>
                <Field label="Kapasitas Penumpang *">
                  <input
                    required
                    type="number"
                    min={1}
                    max={120}
                    value={form.passengerCapacity}
                    onChange={(e) => setForm({ ...form, passengerCapacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </Field>
                <Field label="Jenis Transmisi *">
                  <select
                    value={form.transmissionType}
                    onChange={(e) =>
                      setForm({ ...form, transmissionType: e.target.value as TransmissionType })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Manual">Manual</option>
                    <option value="Automatic">Automatic</option>
                    <option value="AMT">AMT</option>
                  </select>
                </Field>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <Field label="Nomor Rangka">
                  <input
                    type="text"
                    value={form.chassisNumber || ''}
                    onChange={(e) => setForm({ ...form, chassisNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </Field>
                <Field label="Nomor Mesin">
                  <input
                    type="text"
                    value={form.engineNumber || ''}
                    onChange={(e) => setForm({ ...form, engineNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </Field>
                <Field label="Jenis Mesin">
                  <input
                    type="text"
                    value={form.engineType || ''}
                    onChange={(e) => setForm({ ...form, engineType: e.target.value })}
                    placeholder="Euro 4 Diesel 6 Silinder"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </Field>
              </div>

              <div className="grid sm:grid-cols-4 gap-4">
                <Field label="Kilometer Terakhir *">
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.lastOdometer}
                    onChange={(e) => setForm({ ...form, lastOdometer: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </Field>
                <Field label="Tanggal Pembelian">
                  <input
                    type="date"
                    value={form.purchaseDate || ''}
                    onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </Field>
                <Field label="Pengemudi Utama">
                  <input
                    type="text"
                    value={form.primaryDriverName || ''}
                    onChange={(e) => setForm({ ...form, primaryDriverName: e.target.value })}
                    placeholder="Nama pengemudi"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </Field>
                <Field label="Status Kendaraan *">
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {VEHICLE_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="grid sm:grid-cols-3 gap-4 items-end">
                <Field label="Foto Kendaraan (URL atau Unggah)" className="sm:col-span-2">
                  <input
                    type="text"
                    value={form.photoUrl || ''}
                    onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
                    placeholder="/src/assets/images/..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </Field>
                <label className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>{uploadingPhoto ? 'Mengunggah...' : 'Unggah Foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                    className="hidden"
                  />
                </label>
              </div>

              <Field label="Catatan Tambahan / Dokumen">
                <textarea
                  rows={2}
                  value={form.notes || ''}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Info STNK, KIR, asuransi, atau catatan kondisi khusus..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </Field>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : editingVehicle ? 'Simpan Perubahan' : 'Simpan Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Odometer Modal */}
      {odoTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Perbarui Kilometer — {odoTarget.hullNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Odometer saat ini:{' '}
                  <span className="font-mono-num font-semibold text-slate-800">
                    {formatKm(odoTarget.lastOdometer)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOdoTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <Field label="Kilometer Terbaru (km)">
              <input
                type="number"
                min={0}
                value={odoInput}
                onChange={(e) => setOdoInput(e.target.value)}
                className="w-full px-3 py-2 text-base font-mono-num font-semibold border border-slate-200 rounded-lg"
              />
            </Field>
            <p className="text-xs text-slate-500 leading-relaxed">
              Sistem menolak pencatatan kilometer yang lebih rendah dari odometer terakhir kecuali
              dengan konfirmasi persetujuan Admin Operasional / Super Admin.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setOdoTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={odoSaving}
                onClick={() => void submitOdometer(false)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {odoSaving ? 'Menyimpan...' : 'Simpan Kilometer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Override Confirmation for Lower Odometer */}
      <ConfirmDialog
        open={pendingAdminOverride}
        title="Konfirmasi Penurunan Odometer (Persetujuan Admin)"
        description={`Anda memasukkan ${formatKm(Number(odoInput))} yang lebih rendah dari catatan terakhir (${formatKm(odoTarget?.lastOdometer || 0)}). Perubahan ini akan dicatat pada Audit Log sebagai koreksi admin. Lanjutkan?`}
        confirmLabel="Setujui Koreksi Admin"
        danger={false}
        loading={odoSaving}
        onConfirm={() => void submitOdometer(true)}
        onCancel={() => setPendingAdminOverride(false)}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus Unit ${deleteTarget?.hullNumber || ''}?`}
        description="Data master kendaraan ini akan dihapus permanen dari database armada. Riwayat perbaikan lama tetap tersimpan untuk arsip biaya."
        confirmLabel="Ya, Hapus Unit"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function Field({
  label,
  className = '',
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="block text-xs font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}
