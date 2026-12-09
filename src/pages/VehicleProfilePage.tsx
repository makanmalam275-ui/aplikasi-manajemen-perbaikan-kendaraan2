import React, { useMemo, useState } from 'react';
import { ArrowLeft, Wrench, Droplets, ClipboardList, Receipt } from 'lucide-react';
import { useFleetData } from '../context/FleetDataContext';
import {
  DEFAULT_FLEET_IMAGES,
  type NavPage,
} from '../types/fleet';
import {
  evaluateMaintenanceSchedule,
  formatDateID,
  formatKm,
  formatRupiah,
} from '../utils/format';
import {
  InventoryStatusLabel,
  RepairStatusLabel,
  ScheduleHealthLabel,
  UrgencyLabel,
  VehicleStatusLabel,
} from '../components/StatusText';

interface VehicleProfilePageProps {
  vehicleId: string;
  onBack: () => void;
  onNavigate: (page: NavPage) => void;
}

type ProfileTab = 'perbaikan' | 'oli-servis' | 'inventaris' | 'biaya';

export function VehicleProfilePage({
  vehicleId,
  onBack,
  onNavigate,
}: VehicleProfilePageProps) {
  const {
    vehicles,
    repairs,
    vehicleInventories,
    maintenanceSchedules,
    maintenanceLogs,
    settings,
  } = useFleetData();

  const [tab, setTab] = useState<ProfileTab>('perbaikan');
  const vehicle = vehicles.find((v) => v.id === vehicleId);

  const unitRepairs = useMemo(
    () =>
      repairs
        .filter((r) => r.vehicleId === vehicleId)
        .sort((a, b) => b.reportDate.localeCompare(a.reportDate)),
    [repairs, vehicleId],
  );

  const unitSchedules = useMemo(
    () => maintenanceSchedules.filter((s) => s.vehicleId === vehicleId),
    [maintenanceSchedules, vehicleId],
  );

  const unitLogs = useMemo(
    () =>
      maintenanceLogs
        .filter((l) => l.vehicleId === vehicleId)
        .sort((a, b) => b.serviceDate.localeCompare(a.serviceDate)),
    [maintenanceLogs, vehicleId],
  );

  const unitInventory = useMemo(
    () => vehicleInventories.filter((i) => i.vehicleId === vehicleId),
    [vehicleInventories, vehicleId],
  );

  const costSummary = useMemo(() => {
    const repairCost = unitRepairs
      .filter((r) => r.status !== 'Ditolak / Dibatalkan')
      .reduce((sum, r) => sum + (r.totalCost || 0), 0);
    const serviceCost = unitLogs.reduce((sum, l) => sum + (l.cost || 0), 0);
    const ledger = [
      ...unitRepairs
        .filter((r) => r.status !== 'Ditolak / Dibatalkan' && (r.totalCost || 0) > 0)
        .map((r) => ({
          id: `r-${r.id}`,
          date: r.completionDate || r.reportDate,
          category: `Perbaikan · ${r.damageCategory}`,
          description: `${r.reportNumber} — ${r.damageType}`,
          amount: r.totalCost,
        })),
      ...unitLogs
        .filter((l) => (l.cost || 0) > 0)
        .map((l) => ({
          id: `m-${l.id}`,
          date: l.serviceDate,
          category: l.isOilType ? 'Ganti Oli' : 'Perawatan Berkala',
          description: `${l.maintenanceType} (${formatKm(l.serviceOdometer)})`,
          amount: l.cost,
        })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    return { repairCost, serviceCost, total: repairCost + serviceCost, ledger };
  }, [unitRepairs, unitLogs]);

  if (!vehicle) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
        <p className="text-sm text-slate-600">Data unit kendaraan tidak ditemukan.</p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] rounded-lg cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Data Armada
        </button>
      </div>
    );
  }

  const missingInventoryCount = unitInventory.filter(
    (i) => i.checkStatus !== 'Tersedia' || i.condition !== 'Baik',
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Data Armada
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('laporan-kerusakan')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#C81E2B] hover:bg-red-700 rounded-lg cursor-pointer whitespace-nowrap"
          >
            Lapor Kerusakan Unit
          </button>
        </div>
      </div>

      {/* Vehicle Header Profile Card */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-4 relative min-h-[220px] bg-slate-100">
          <img
            src={vehicle.photoUrl || DEFAULT_FLEET_IMAGES[vehicle.category]}
            alt={vehicle.name}
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = DEFAULT_FLEET_IMAGES[vehicle.category];
            }}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-8 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono-num font-semibold text-[#0B1F3A]">
                  {vehicle.hullNumber}
                </span>
                <span>·</span>
                <span>{vehicle.category}</span>
                <span>·</span>
                <span className="font-mono-num font-semibold text-slate-700">
                  {vehicle.plateNumber}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{vehicle.name}</h1>
              <div className="text-xs text-slate-500">
                {vehicle.brand} {vehicle.model} ({vehicle.year}) · Pengemudi Utama:{' '}
                <span className="text-slate-800 font-medium">
                  {vehicle.primaryDriverName || 'Belum ditetapkan'}
                </span>
              </div>
            </div>
            <div className="text-right space-y-1">
              <VehicleStatusLabel status={vehicle.status} />
              <div className="font-mono-num text-xl font-bold text-slate-900">
                {formatKm(vehicle.lastOdometer)}
              </div>
              <div className="text-[11px] text-slate-500">Odometer Terakhir</div>
            </div>
          </div>

          {/* Technical Spec Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <SpecItem label="Nomor Rangka" value={vehicle.chassisNumber || '—'} mono />
            <SpecItem label="Nomor Mesin" value={vehicle.engineNumber || '—'} mono />
            <SpecItem label="Jenis Mesin" value={vehicle.engineType || '—'} />
            <SpecItem
              label="Kapasitas & Transmisi"
              value={`${vehicle.passengerCapacity} Penumpang · ${vehicle.transmissionType}`}
            />
            <SpecItem label="Tanggal Pembelian" value={formatDateID(vehicle.purchaseDate)} />
            <SpecItem label="Total Perbaikan" value={`${unitRepairs.length} laporan`} mono />
            <SpecItem
              label="Total Pengeluaran"
              value={formatRupiah(costSummary.total)}
              mono
            />
            <SpecItem
              label="Inventaris Bermasalah"
              value={`${missingInventoryCount} dari ${unitInventory.length} item`}
              mono
            />
          </div>

          {vehicle.notes && (
            <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Catatan & Dokumen: </span>
              {vehicle.notes}
            </div>
          )}
        </div>
      </div>

      {/* Segmented Profile Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {[
          { id: 'perbaikan', label: `Timeline Perbaikan (${unitRepairs.length})`, icon: Wrench },
          { id: 'oli-servis', label: `Oli & Servis (${unitSchedules.length})`, icon: Droplets },
          { id: 'inventaris', label: `Inventaris Bus (${unitInventory.length})`, icon: ClipboardList },
          { id: 'biaya', label: 'Histori Biaya', icon: Receipt },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as ProfileTab)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                active ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Repair Timeline */}
      {tab === 'perbaikan' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Timeline Riwayat Perbaikan</h2>
            <button
              type="button"
              onClick={() => onNavigate('laporan-kerusakan')}
              className="text-xs font-semibold text-[#0B1F3A] hover:underline cursor-pointer"
            >
              Kelola di Modul Perbaikan
            </button>
          </div>
          {unitRepairs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Unit ini belum memiliki catatan kerusakan atau perbaikan.
            </p>
          ) : (
            <div className="space-y-4">
              {unitRepairs.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-lg border border-slate-200 bg-slate-50/40 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono-num font-bold text-[#0B1F3A]">
                        {r.reportNumber}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono-num text-slate-600">{formatDateID(r.reportDate)}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono-num text-slate-600">{formatKm(r.odometerAtDamage)}</span>
                      <span className="text-slate-300">·</span>
                      <UrgencyLabel urgency={r.urgency} />
                    </div>
                    <RepairStatusLabel status={r.status} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {r.damageCategory}: {r.damageType}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{r.description}</p>
                  </div>
                  {r.repairAction && (
                    <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded-md p-2.5">
                      <span className="font-semibold">Tindakan Perbaikan: </span>
                      {r.repairAction}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-xs text-slate-500">
                    <span>
                      Pelapor: {r.reporterName} · Mekanik/Bengkel: {r.mechanicName || '—'}
                    </span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      Total: {formatRupiah(r.totalCost)} (Jasa {formatRupiah(r.laborCost)} + Part{' '}
                      {formatRupiah(r.partsCost)})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Oil & Periodic Maintenance */}
      {tab === 'oli-servis' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Jadwal Aktif (KM & Tanggal)</h2>
              <button
                type="button"
                onClick={() => onNavigate('jadwal-oli')}
                className="text-xs font-semibold text-[#0B1F3A] hover:underline cursor-pointer"
              >
                Kelola Jadwal
              </button>
            </div>
            {unitSchedules.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                Belum ada jadwal ganti oli atau servis berkala untuk unit ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {unitSchedules.map((s) => {
                  const ev = evaluateMaintenanceSchedule(
                    s,
                    vehicle,
                    settings.oilWarningKmThreshold,
                    settings.oilWarningDaysThreshold,
                  );
                  return (
                    <div key={s.id} className="py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {s.maintenanceType}
                        </span>
                        <ScheduleHealthLabel health={ev.health} label={ev.label} />
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                        <span>
                          Terakhir: <strong className="font-mono-num">{formatKm(s.lastServiceOdometer)}</strong> ({formatDateID(s.lastServiceDate)})
                        </span>
                        <span>
                          Target: <strong className="font-mono-num">{formatKm(s.nextTargetOdometer)}</strong> ({formatDateID(s.nextEstimatedDate)})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">{ev.reason}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Histori Penggantian Oli & Servis</h2>
            {unitLogs.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                Belum ada histori penyelesaian servis berkala.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {unitLogs.map((l) => (
                  <div key={l.id} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{l.maintenanceType}</div>
                      <div className="text-xs text-slate-500">
                        {formatDateID(l.serviceDate)} · {formatKm(l.serviceOdometer)} · Mekanik:{' '}
                        {l.mechanicName || '—'}
                      </div>
                      {l.notes && <div className="text-xs text-slate-600 mt-1">{l.notes}</div>}
                    </div>
                    <div className="font-mono-num text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {formatRupiah(l.cost)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: On-Board Vehicle Inventory */}
      {tab === 'inventaris' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Inventaris & Perlengkapan di Unit</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventaris')}
              className="text-xs font-semibold text-[#0B1F3A] hover:underline cursor-pointer"
            >
              Buka Checklist Inventaris
            </button>
          </div>
          {unitInventory.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Belum ada barang inventaris dicatat pada unit ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Kode & Nama Barang</th>
                    <th className="py-3 px-4">Jenis & Kategori</th>
                    <th className="py-3 px-4">Lokasi Simpan</th>
                    <th className="py-3 px-4 text-right">Jumlah</th>
                    <th className="py-3 px-4">Status & Kondisi</th>
                    <th className="py-3 px-4">Terakhir Diperiksa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {unitInventory.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{item.itemName}</div>
                        <div className="font-mono-num text-xs text-slate-500">{item.itemCode}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{item.category}</div>
                        <div className="text-slate-400">
                          {item.inventoryType === 'HABIS_PAKAI' ? 'Habis Pakai' : 'Tidak Habis Pakai'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{item.storageLocation || '—'}</td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-slate-800">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="py-3 px-4">
                        <InventoryStatusLabel condition={item.condition} checkStatus={item.checkStatus} />
                      </td>
                      <td className="py-3 px-4 font-mono-num text-xs text-slate-500">
                        {formatDateID(item.lastCheckedDate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Cost History */}
      {tab === 'biaya' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Total Biaya Perbaikan</div>
              <div className="font-mono-num text-xl font-bold text-slate-900 mt-1">
                {formatRupiah(costSummary.repairCost)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Total Biaya Oli & Servis Berkala</div>
              <div className="font-mono-num text-xl font-bold text-slate-900 mt-1">
                {formatRupiah(costSummary.serviceCost)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Akumulasi Total Pengeluaran Unit</div>
              <div className="font-mono-num text-xl font-bold text-[#0B1F3A] mt-1">
                {formatRupiah(costSummary.total)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Rincian Histori Pengeluaran</h2>
            </div>
            {costSummary.ledger.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                Belum ada catatan pengeluaran biaya pada unit ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                      <th className="py-3 px-4">Tanggal</th>
                      <th className="py-3 px-4">Kategori</th>
                      <th className="py-3 px-4">Uraian Pekerjaan</th>
                      <th className="py-3 px-4 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {costSummary.ledger.map((row) => (
                      <tr key={row.id}>
                        <td className="py-3 px-4 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                          {formatDateID(row.date)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {row.category}
                        </td>
                        <td className="py-3 px-4 text-slate-800">{row.description}</td>
                        <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {formatRupiah(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SpecItem({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`text-slate-900 font-medium mt-0.5 truncate ${mono ? 'font-mono-num' : ''}`}>
        {value}
      </div>
    </div>
  );
}
