import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bus,
  CalendarClock,
  ClipboardList,
  Droplets,
  FileBarChart2,
  History,
  LayoutDashboard,
  Menu,
  Settings,
  Users,
  X,
  Boxes,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleetData } from '../context/FleetDataContext';
import { getRoleLabel, isManagerialRole, USER_ROLES, type NavPage, type UserRole } from '../types/fleet';

interface LayoutProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  breadcrumbSub?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

interface NavItem {
  id: NavPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  managerialOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'armada', label: 'Data Armada', icon: Bus },
  { id: 'laporan-kerusakan', label: 'Laporan Kerusakan', icon: AlertTriangle },
  { id: 'riwayat-perbaikan', label: 'Riwayat Perbaikan', icon: History },
  { id: 'inventaris', label: 'Inventaris Kendaraan', icon: ClipboardList },
  { id: 'gudang', label: 'Gudang Spare Part', icon: Boxes },
  { id: 'jadwal-oli', label: 'Jadwal Ganti Oli', icon: Droplets },
  { id: 'perawatan-berkala', label: 'Perawatan Berkala', icon: CalendarClock },
  { id: 'laporan-biaya', label: 'Laporan Biaya', icon: FileBarChart2 },
  { id: 'notifikasi', label: 'Notifikasi', icon: Bell },
  { id: 'pengguna', label: 'Pengguna', icon: Users, managerialOnly: true },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

export function Layout({
  activePage,
  onNavigate,
  breadcrumbSub,
  headerAction,
  children,
}: LayoutProps) {
  const { profile, switchRole } = useAuth();
  const { notifications, readNotificationIds, settings } = useFleetData();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !readNotificationIds.includes(n.id)).length;
  const activeItem = NAV_ITEMS.find((item) => item.id === activePage);
  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.managerialOnly || isManagerialRole(profile?.role),
  );

  const handleSelect = (page: NavPage) => {
    onNavigate(page);
    setDrawerOpen(false);
  };

  const renderSidebarBody = () => (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-white">
      {/* Brand Lockup */}
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
        >
          <div className="w-9 h-9 rounded-lg bg-[#C81E2B] flex items-center justify-center shrink-0">
            <Bus className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-white truncate">AURA FLEET</div>
            <div className="text-[11px] text-slate-300 truncate">
              {settings.companyName || 'PO Aura Kasih Trans'}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 text-slate-300 hover:text-white rounded-md"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Navigasi Utama">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#C81E2B] text-white'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0 opacity-90" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'notifikasi' && unreadCount > 0 && (
                <span
                  className={`font-mono-num text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#C81E2B] text-white'
                  }`}
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Role Switcher Footer */}
      <div className="p-4 border-t border-white/10 space-y-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-xs font-bold text-white shrink-0">
            {(profile?.displayName || 'AK').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">
              {profile?.displayName || 'Operator'}
            </div>
            <div className="text-[11px] text-slate-300 truncate">
              {getRoleLabel(profile?.role)}
            </div>
          </div>
        </div>
        <label className="block space-y-1">
          <span className="text-[10px] font-medium text-slate-400 block">Ganti Peran Akses</span>
          <select
            value={profile.role}
            onChange={(e) => switchRole(e.target.value as UserRole)}
            className="w-full px-2.5 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-lg focus:outline-none cursor-pointer"
          >
            {USER_ROLES.map((r) => (
              <option key={r.value} value={r.value} className="text-slate-900 bg-white">
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">
        {renderSidebarBody()}
      </aside>

      {/* Mobile Slide-over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {renderSidebarBody()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 font-medium whitespace-nowrap">
                AURA MS
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {activeItem?.label || 'Dashboard'}
              </span>
              {breadcrumbSub && (
                <>
                  <span className="text-slate-300">/</span>
                  <span className="text-slate-600 truncate">{breadcrumbSub}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {headerAction}
            <button
              type="button"
              onClick={() => onNavigate('notifikasi')}
              className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Pusat Notifikasi"
              title="Notifikasi Operasional"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded bg-[#C81E2B] text-white text-[10px] font-mono-num font-bold">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
