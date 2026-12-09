import React, { useState } from 'react';
import { Pencil, Plus, Shield, Trash2, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleetData } from '../context/FleetDataContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  getRoleLabel,
  USER_ROLES,
  type UserProfile,
  type UserRole,
} from '../types/fleet';
import {
  createStaffUser,
  deleteStaffUser,
  updateUserRoleAndStatus,
} from '../services/fleetService';

export function PenggunaPage() {
  const { profile, switchRole, setOperatorName } = useAuth();
  const { users, vehicles } = useFleetData();
  const { showToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('PENGEMUDI');
  const [isActive, setIsActive] = useState(true);
  const [assignedVehicleId, setAssignedVehicleId] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isSuperAdmin = profile.role === 'SUPER_ADMIN';

  const openCreate = () => {
    setEditing(null);
    setDisplayName('');
    setEmail('');
    setPhone('');
    setRole('PENGEMUDI');
    setIsActive(true);
    setAssignedVehicleId('');
    setModalOpen(true);
  };

  const openEdit = (u: UserProfile) => {
    setEditing(u);
    setDisplayName(u.displayName);
    setEmail(u.email || '');
    setPhone(u.phone || '');
    setRole(u.role);
    setIsActive(u.isActive);
    setAssignedVehicleId(u.assignedVehicleId || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      const actor = { uid: profile.uid, name: profile.displayName, role: profile.role };
      if (editing) {
        await updateUserRoleAndStatus(
          editing,
          { displayName, email, phone, role, isActive, assignedVehicleId },
          actor,
        );
        showToast(`Data staf ${displayName} berhasil diperbarui.`);
      } else {
        await createStaffUser(
          { displayName, email, phone, role, isActive, assignedVehicleId },
          actor,
        );
        showToast(`Staf ${displayName} berhasil ditambahkan.`);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan data staf.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteStaffUser(deleteTarget, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      showToast(`Staf ${deleteTarget.displayName} berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus staf.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Manajemen Staf & Peran Akses
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Kelola daftar personel PO Aura Kasih Trans dan beralih peran operasional secara langsung
            tanpa login email.
          </p>
        </div>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Staf / Pengguna
          </button>
        )}
      </div>

      {/* Role Matrix Overview */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {USER_ROLES.map((r) => (
          <div key={r.value} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A]">
              <Shield className="w-3.5 h-3.5 text-[#C81E2B]" />
              <span>{r.label}</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">{r.desc}</p>
          </div>
        ))}
      </div>

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Users className="w-4 h-4 text-[#0B1F3A]" />
            <span>Daftar Staf Operasional ({users.length})</span>
          </div>
        </div>

        {users.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada daftar staf tercatat. Klik <strong>Tambah Staf / Pengguna</strong> untuk
            mendaftarkan pimpinan, admin operasional, mekanik, atau pengemudi.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Nama & Kontak</th>
                  <th className="py-3 px-4">No. Telepon</th>
                  <th className="py-3 px-4">Peran Akses</th>
                  <th className="py-3 px-4">Unit Tugas</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((u) => {
                  const assignedVeh = vehicles.find((v) => v.id === u.assignedVehicleId);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{u.displayName}</div>
                        {u.email && <div className="text-xs text-slate-500">{u.email}</div>}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-xs text-slate-600">
                        {u.phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#0B1F3A]">
                        {getRoleLabel(u.role)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {assignedVeh ? `${assignedVeh.hullNumber} · ${assignedVeh.name}` : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-semibold ${
                            u.isActive ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setOperatorName(u.displayName);
                              switchRole(u.role);
                              showToast(`Beroperasi sebagai ${u.displayName} (${getRoleLabel(u.role)}).`);
                            }}
                            className="px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                          >
                            Gunakan Peran
                          </button>
                          {isSuperAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(u)}
                                className="p-1.5 text-slate-500 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md cursor-pointer"
                                title="Edit Staf"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                title="Hapus Staf"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Staff Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50">
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Data Staf' : 'Tambah Staf / Pengguna Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="space-y-1 block">
              <span className="text-xs font-medium text-slate-700">Nama Lengkap *</span>
              <input
                required
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Nama staf / mekanik / pengemudi"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs font-medium text-slate-700">No. Telepon / WA</span>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812..."
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-xs font-medium text-slate-700">Email (Opsional)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="opsional@perusahaan.id"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="text-xs font-medium text-slate-700">Tingkatan Peran *</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {USER_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-xs font-medium text-slate-700">
                Unit Penugasan (Opsional untuk Pengemudi)
              </span>
              <select
                value={assignedVehicleId}
                onChange={(e) => setAssignedVehicleId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Tidak ditentukan</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.hullNumber} — {v.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-sm text-slate-800 pt-1">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Status Staf Aktif</span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325C] rounded-lg cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Data'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus Staf ${deleteTarget?.displayName || ''}?`}
        description="Data staf ini akan dihapus dari daftar pengguna."
        confirmLabel="Ya, Hapus"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
