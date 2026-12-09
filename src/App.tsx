import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FleetDataProvider, useFleetData } from './context/FleetDataContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/Toast';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { ArmadaPage } from './pages/ArmadaPage';
import { VehicleProfilePage } from './pages/VehicleProfilePage';
import { RepairsPage } from './pages/RepairsPage';
import { InventarisPage } from './pages/InventarisPage';
import { GudangPage } from './pages/GudangPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { LaporanBiayaPage } from './pages/LaporanBiayaPage';
import { NotifikasiPage } from './pages/NotifikasiPage';
import { PenggunaPage } from './pages/PenggunaPage';
import { PengaturanPage } from './pages/PengaturanPage';
import { isManagerialRole, type NavPage } from './types/fleet';

function FleetAppShell() {
  const { profile } = useAuth();
  const { vehicles } = useFleetData();

  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

  const handleNavigate = (page: NavPage) => {
    setSelectedVehicleId(null);
    setActivePage(page);
  };

  const handleOpenVehicle = (vehicleId: string) => {
    setActivePage('armada');
    setSelectedVehicleId(vehicleId);
  };

  const selectedVehicle = selectedVehicleId
    ? vehicles.find((v) => v.id === selectedVehicleId)
    : undefined;

  const renderPage = () => {
    if (activePage === 'armada' && selectedVehicleId) {
      return (
        <VehicleProfilePage
          vehicleId={selectedVehicleId}
          onBack={() => setSelectedVehicleId(null)}
          onNavigate={handleNavigate}
        />
      );
    }

    switch (activePage) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={handleNavigate}
            onOpenVehicle={handleOpenVehicle}
          />
        );
      case 'armada':
        return <ArmadaPage onOpenVehicle={handleOpenVehicle} />;
      case 'laporan-kerusakan':
        return <RepairsPage mode="aktif" onOpenVehicle={handleOpenVehicle} />;
      case 'riwayat-perbaikan':
        return <RepairsPage mode="riwayat" onOpenVehicle={handleOpenVehicle} />;
      case 'inventaris':
        return <InventarisPage />;
      case 'gudang':
        return <GudangPage />;
      case 'jadwal-oli':
        return <MaintenancePage mode="oli" onOpenVehicle={handleOpenVehicle} />;
      case 'perawatan-berkala':
        return <MaintenancePage mode="berkala" onOpenVehicle={handleOpenVehicle} />;
      case 'laporan-biaya':
        return <LaporanBiayaPage />;
      case 'notifikasi':
        return (
          <NotifikasiPage
            onNavigate={handleNavigate}
            onOpenVehicle={handleOpenVehicle}
          />
        );
      case 'pengguna':
        return isManagerialRole(profile.role) ? (
          <PenggunaPage />
        ) : (
          <DashboardPage onNavigate={handleNavigate} onOpenVehicle={handleOpenVehicle} />
        );
      case 'pengaturan':
        return <PengaturanPage />;
    }
  };

  return (
    <Layout
      activePage={activePage}
      onNavigate={handleNavigate}
      breadcrumbSub={selectedVehicle ? `${selectedVehicle.hullNumber} · ${selectedVehicle.name}` : undefined}
    >
      {renderPage()}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <FleetDataProvider>
            <FleetAppShell />
          </FleetDataProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
