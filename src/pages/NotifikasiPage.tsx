import React, { useMemo, useState } from 'react';
import { ArrowRight, Bell, CheckCheck } from 'lucide-react';
import { useFleetData } from '../context/FleetDataContext';
import type { DerivedNotification, NavPage } from '../types/fleet';

interface NotifikasiPageProps {
  onNavigate: (page: NavPage) => void;
  onOpenVehicle: (vehicleId: string) => void;
}

export function NotifikasiPage({ onNavigate, onOpenVehicle }: NotifikasiPageProps) {
  const {
    notifications,
    readNotificationIds,
    markNotificationRead,
    markAllNotificationsRead,
  } = useFleetData();

  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'MERAH' | 'KUNING' | 'INFO'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const categories = useMemo(
    () => Array.from(new Set(notifications.map((n) => n.category))),
    [notifications],
  );

  const filtered = useMemo(
    () =>
      notifications.filter((n) => {
        if (severityFilter !== 'ALL' && n.severity !== severityFilter) return false;
        if (categoryFilter !== 'ALL' && n.category !== categoryFilter) return false;
        return true;
      }),
    [notifications, severityFilter, categoryFilter],
  );

  const unreadCount = notifications.filter((n) => !readNotificationIds.includes(n.id)).length;

  const handleOpen = (n: DerivedNotification) => {
    markNotificationRead(n.id);
    if (n.targetVehicleId && n.targetPage === 'armada') {
      onOpenVehicle(n.targetVehicleId);
    } else {
      onNavigate(n.targetPage);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Pusat Notifikasi & Pengingat
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Peringatan otomatis dari jadwal ganti oli, servis terlambat, laporan kerusakan, stok
            gudang menipis, inventaris rusak/hilang, dan kesiapan armada.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            Tandai Semua Dibaca ({unreadCount})
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              ['ALL', `Semua (${notifications.length})`],
              ['MERAH', `Kritis / Merah (${notifications.filter((n) => n.severity === 'MERAH').length})`],
              ['KUNING', `Peringatan / Kuning (${notifications.filter((n) => n.severity === 'KUNING').length})`],
              ['INFO', `Aktif (${notifications.filter((n) => n.severity === 'INFO').length})`],
            ] as ['ALL' | 'MERAH' | 'KUNING' | 'INFO', string][]
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setSeverityFilter(val)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                severityFilter === val ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Kategori Pengingat</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Notification List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
            <Bell className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            Seluruh Armada dalam Kondisi Terkendali
          </h3>
          <p className="text-sm text-slate-500">
            Tidak ada peringatan atau jadwal perawatan kritis pada kategori yang dipilih.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {filtered.map((n) => {
            const isRead = readNotificationIds.includes(n.id);
            const sevText =
              n.severity === 'MERAH'
                ? 'text-red-700'
                : n.severity === 'KUNING'
                  ? 'text-amber-700'
                  : 'text-[#0B1F3A]';
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => handleOpen(n)}
                className={`w-full text-left px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer ${
                  isRead ? 'opacity-70' : 'bg-white'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-bold ${sevText}`}>{n.severity}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-semibold text-slate-700">{n.category}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono-num text-slate-500">{n.timestampLabel}</span>
                    {!isRead && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-[#C81E2B] font-semibold">Baru</span>
                      </>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.description}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] whitespace-nowrap shrink-0 mt-1">
                  Buka Detail
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
