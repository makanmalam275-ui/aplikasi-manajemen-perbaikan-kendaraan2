import React, { createContext, useContext, useState } from 'react';
import { COMPANY_ID, type UserProfile, type UserRole } from '../types/fleet';

const OPERATOR_STORAGE_KEY = 'aura_fleet_direct_operator_v1';

interface StoredOperator {
  uid: string;
  displayName: string;
  role: UserRole;
}

const DEFAULT_OPERATOR: StoredOperator = {
  uid: 'operator-aura-main',
  displayName: 'Admin Operasional Aura',
  role: 'SUPER_ADMIN',
};

function loadStoredOperator(): StoredOperator {
  try {
    const raw = localStorage.getItem(OPERATOR_STORAGE_KEY);
    if (!raw) return DEFAULT_OPERATOR;
    const parsed = JSON.parse(raw) as Partial<StoredOperator>;
    const validRoles: UserRole[] = [
      'SUPER_ADMIN',
      'PIMPINAN',
      'ADMIN_OPERASIONAL',
      'MEKANIK',
      'PENGEMUDI',
    ];
    return {
      uid: parsed.uid || DEFAULT_OPERATOR.uid,
      displayName: parsed.displayName?.trim() || DEFAULT_OPERATOR.displayName,
      role: parsed.role && validRoles.includes(parsed.role) ? parsed.role : 'SUPER_ADMIN',
    };
  } catch {
    return DEFAULT_OPERATOR;
  }
}

interface AuthContextValue {
  profile: UserProfile;
  authReady: boolean;
  switchRole: (role: UserRole) => void;
  setOperatorName: (name: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [operator, setOperator] = useState<StoredOperator>(() => loadStoredOperator());

  const persist = (next: StoredOperator) => {
    setOperator(next);
    try {
      localStorage.setItem(OPERATOR_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const switchRole = (role: UserRole) => {
    persist({ ...operator, role });
  };

  const setOperatorName = (name: string) => {
    const trimmed = name.trim().slice(0, 120);
    if (trimmed.length >= 2) {
      persist({ ...operator, displayName: trimmed });
    }
  };

  const profile: UserProfile = {
    id: operator.uid,
    uid: operator.uid,
    displayName: operator.displayName,
    email: '',
    phone: '',
    role: operator.role,
    isActive: true,
    assignedVehicleId: '',
  };

  // Keep COMPANY_ID referenced so schema constants stay consistent
  void COMPANY_ID;

  return (
    <AuthContext.Provider value={{ profile, authReady: true, switchRole, setOperatorName }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return ctx;
}
