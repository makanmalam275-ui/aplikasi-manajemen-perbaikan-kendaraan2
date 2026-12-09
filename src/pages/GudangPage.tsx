import React, { useMemo, useState } from 'react';
import { Boxes, Pencil, Plus, PlusCircle, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleetData } from '../context/FleetDataContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { isFleetAdminRole, type WarehousePart } from '../types/fleet';
import {
  createWarehousePart,
  deleteWarehousePart,
  updateWarehousePart,
  type WarehousePartInput,
} from '../services/fleetService';
import { formatNumber, formatRupiah } from '../utils/format';

const EMPTY_PART: WarehousePartInput = {
  partCode: '',
  partName: '',
  category: 'Mesin',
  stock: 0,
  minStock: 2,
  unit: 'Pcs',
  unitPrice: 0,
  supplier: '',
  rackLocation: '',
  notes: '',
};

export function GudangPage() {
  const { profile } = useAuth();
  const { warehouseParts, loading } = useFleetData();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<WarehousePart | null>(null);
  const [form, setForm] = useState<WarehousePartInput>(EMPTY_PART);
  const [saving, setSaving] = useState(false);

  const [restockTarget, setRestockTarget] = useState<WarehousePart | null>(null);
  const [restockQty, setRestockQty] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState<WarehousePart | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = isFleetAdminRole(profile?.role);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warehouseParts
      .filter((p) => {
        if (lowOnly && p.stock > p.minStock) return false;
        if (!q) return true;
        return (
          p.partCode.toLowerCase().includes(q) ||
          p.partName.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.supplier || '').toLowerCase().includes(q) ||
          (p.rackLocation || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.partCode.localeCompare(b.partCode));
  }, [warehouseParts, search, lowOnly]);

  const stats = useMemo(() => {
    const totalSku = warehouseParts.length;
    const lowStockCount = warehouseParts.filter((p) => p.stock <= p.minStock).length;
    const totalValue = warehouseParts.reduce((acc, p) => acc + p.stock * p.unitPrice, 0);
    return { totalSku, lowStockCount, totalValue };
  }, [warehouseParts]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_PART);
    setModalOpen(true);
  };

  const openEdit = (p: WarehousePart) => {
    setEditing(p);
    setForm({
      partCode: p.partCode,
      partName: p.partName,
      category: p.category,
      stock: p.stock,
      minStock: p.minStock,
      unit: p.unit,
      unitPrice: p.unitPrice,
      supplier: p.supplier || '',
      rackLocation: p.rackLocation || '',
      notes: p.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      const actor = { uid: profile.uid, name: profile.displayName, role: profile.role };
      if (editing) {
        await updateWarehousePart(editing.id, form, actor);
        showToast(`Spare part ${form.partCode} berhasil diperbarui.`);
      } else {
        await createWarehousePart(form, actor);
        showToast(`Spare part ${form.partCode} ditambahkan ke gudang.`);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan data gudang.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget || !profile) return;
    const add = Math.max(1, Math.round(restockQty));
    setSaving(true);
    try {
      await updateWarehousePart(
        restockTarget.id,
        {
          partCode: restockTarget.partCode,
          partName: restockTarget.partName,
          category: restockTarget.category,
          stock: restockTarget.stock + add,
          minStock: restockTarget.minStock,
          unit: restockTarget.unit,
          unitPrice: restockTarget.unitPrice,
          supplier: restockTarget.supplier || '',
          rackLocation: restockTarget.rackLocation || '',
          notes: restockTarget.notes || '',
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role },
      );
      showToast(`Stok ${restockTarget.partName} bertambah +${add} ${restockTarget.unit}.`);
      setRestockTarget(null);
      setRestockQty(1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menambah stok.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !profile) return;
    setDeleting(true);
    try {
      await deleteWarehousePart(deleteTarget, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      showToast(`Spare part ${deleteTarget.partCode} dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus spare part.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Gudang Spare Part</h1>
          <p className="text-sm text-slate-600 mt-1">
            Stok suku cadang pusat perusahaan. Terhubung otomatis dengan pemakaian spare part pada
            pekerjaan perbaikan.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Suku Cadang
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Item Suku Cadang</div>
          <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1">
            {formatNumber(stats.totalSku)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Stok Menipis / Habis</div>
          <div
            className={`font-mono-num text-2xl font-bold mt-1 ${
              stats.lowStockCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {formatNumber(stats.lowStockCount)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Estimasi Nilai Aset Gudang</div>
          <div className="font-mono-num text-2xl font-bold text-[#0B1F3A] mt-1">
            {formatRupiah(stats.totalValue)}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode part, nama spare part, kategori, supplier, atau rak..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <button
          type="button"
          onClick={() => setLowOnly(!lowOnly)}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
            lowOnly
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          {lowOnly ? 'Menampilkan Stok Menipis Saja' : 'Filter Stok Menipis'}
        </button>
      </div>

      {/* Table */}
      {loading ? (
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <Boxes className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">Belum ada stok gudang</h3>
          <p className="text-sm text-slate-500">
            Tambahkan katalog suku cadang gudang (filter oli, kampas rem, v-belt, ban, aki, dll.)
            agar mekanik dapat memilih langsung saat perbaikan.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Kode & Nama Spare Part</th>
                  <th className="py-3 px-4">Kategori & Rak</th>
                  <th className="py-3 px-4 text-right">Stok Tersedia</th>
                  <th className="py-3 px-4">Status Stok</th>
                  <th className="py-3 px-4 text-right">Harga Satuan</th>
                  <th className="py-3 px-4 text-right">Nilai Stok</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((p) => {
                  const isOut = p.stock === 0;
                  const isLow = p.stock > 0 && p.stock <= p.minStock;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.partName}</div>
                        <div className="text-xs text-slate-500">
                          <span className="font-mono-num">{p.partCode}</span>
                          {p.supplier ? ` · ${p.supplier}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <div>{p.category}</div>
                        <div className="text-slate-400">Rak: {p.rackLocation || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-bold text-slate-900 whitespace-nowrap">
                        {formatNumber(p.stock)} {p.unit}
                        <div className="font-normal text-[11px] text-slate-400">
                          Min: {p.minStock} {p.unit}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            isOut
                              ? 'text-red-700'
                              : isLow
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {isOut ? 'Stok Habis' : isLow ? 'Stok Menipis' : 'Stok Aman'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-slate-700 whitespace-nowrap">
                        {formatRupiah(p.unitPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {formatRupiah(p.stock * p.unitPrice)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {canManage ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setRestockTarget(p);
                                setRestockQty(5);
                              }}
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                              title="Tambah Stok Masuk"
                            >
                              <PlusCircle className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="p-1.5 text-slate-500 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md cursor-pointer"
                              title="Edit Spare Part"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                              title="Hapus"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Lihat saja</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? `Edit ${editing.partCode}` : 'Tambah Suku Cadang Gudang'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Kode Part *</span>
                  <input
                    required
                    type="text"
                    value={form.partCode}
                    onChange={(e) => setForm({ ...form, partCode: e.target.value.toUpperCase() })}
                    placeholder="SP-FLT-001"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700">Nama Spare Part *</span>
                  <input
                    required
                    type="text"
                    value={form.partName}
                    onChange={(e) => setForm({ ...form, partName: e.target.value })}
                    placeholder="Filter Oli Mercedes-Benz OH 1626"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-4 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Kategori *</span>
                  <input
                    required
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="Mesin / Rem / AC"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Stok Awal *</span>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Batas Minimum *</span>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.minStock}
                    onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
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
                    placeholder="Pcs / Liter / Set"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Harga Satuan (Rp) *</span>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.unitPrice}
                    onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Supplier</span>
                  <input
                    type="text"
                    value={form.supplier || ''}
                    onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                    placeholder="Nama toko / distributor"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-slate-700">Lokasi Rak</span>
                  <input
                    type="text"
                    value={form.rackLocation || ''}
                    onChange={(e) => setForm({ ...form, rackLocation: e.target.value })}
                    placeholder="Rak A-02"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-xs font-medium text-slate-700">Catatan</span>
                <input
                  type="text"
                  value={form.notes || ''}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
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
                  {saving ? 'Menyimpan...' : 'Simpan Suku Cadang'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50">
          <form
            onSubmit={handleRestock}
            className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              Stok Masuk — {restockTarget.partName}
            </h3>
            <p className="text-xs text-slate-500">
              Stok saat ini:{' '}
              <strong className="font-mono-num text-slate-900">
                {restockTarget.stock} {restockTarget.unit}
              </strong>
            </p>
            <label className="space-y-1 block">
              <span className="text-xs font-medium text-slate-700">
                Jumlah Tambahan ({restockTarget.unit})
              </span>
              <input
                type="number"
                min={1}
                required
                value={restockQty}
                onChange={(e) => setRestockQty(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Tambah Stok'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus ${deleteTarget?.partName || ''}?`}
        description="Item ini akan dihapus permanen dari katalog gudang spare part."
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
