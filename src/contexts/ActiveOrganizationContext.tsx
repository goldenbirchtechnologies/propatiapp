'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Organization } from '@/lib/api';

interface ActiveOrganizationContextValue {
  organization: Organization | null;
  organizations: Organization[];
  loading: boolean;
  setOrganization: (org: Organization | null) => void;
  refetch: () => void;
}

const ActiveOrganizationContext = createContext<ActiveOrganizationContextValue | undefined>(undefined);

const STORAGE_KEY = 'propati:activeOrgId';

export function ActiveOrganizationProvider({
  children,
  initialOrganizations = [],
  initialOrganization = null,
}: {
  children: ReactNode;
  initialOrganizations?: Organization[];
  initialOrganization?: Organization | null;
}) {
  const [organization, setOrganizationState] = useState<Organization | null>(initialOrganization);
  const [organizations, setOrganizations] = useState<Organization[]>(initialOrganizations);
  const [loading, setLoading] = useState(false);

  // On mount, restore persisted org preference from localStorage
  useEffect(() => {
    setLoading(true);
    let savedId: string | null = null;
    try { savedId = localStorage.getItem(STORAGE_KEY); } catch { /* Storage may be unavailable. Keep the in-memory selection. */ }
    if (savedId && initialOrganizations.length > 0) {
      const saved = initialOrganizations.find((o) => o.id === savedId);
      if (saved) {
        setOrganizationState(saved);
        try { if (typeof window !== 'undefined') localStorage.setItem(STORAGE_KEY, saved.id); } catch { /* Storage may be unavailable. Keep the in-memory selection. */ }
      }
    } else if (initialOrganizations.length > 0) {
      const first = initialOrganizations[0];
      setOrganizationState(first);
      try { if (typeof window !== 'undefined') localStorage.setItem(STORAGE_KEY, first.id); } catch { /* Storage may be unavailable. Keep the in-memory selection. */ }
    }
    setLoading(false);
  }, [initialOrganizations, initialOrganization]);

  const setOrganization = useCallback((org: Organization | null) => {
    setOrganizationState(org);
    if (org) setOrganizations(current => current.map(item => item.id === org.id ? org : item));
    try {
      if (typeof window !== 'undefined') {
        if (org) localStorage.setItem(STORAGE_KEY, org.id);
        else localStorage.removeItem(STORAGE_KEY);
      }
    } catch { /* Storage may be unavailable. Keep the in-memory selection. */ }
  }, []);

  const refetch = useCallback(() => {
    setLoading(true);
    setTimeout(() => setLoading(false), 100);
  }, []);

  return (
    <ActiveOrganizationContext.Provider
      value={{ organization, organizations, loading, setOrganization, refetch }}
    >
      {children}
    </ActiveOrganizationContext.Provider>
  );
}

export function useActiveOrganization() {
  const ctx = useContext(ActiveOrganizationContext);
  if (!ctx) {
    throw new Error('useActiveOrganization must be used within an ActiveOrganizationProvider');
  }
  return ctx;
}

export function useActiveOrganizationId() {
  const { organization, loading } = useActiveOrganization();
  return { orgId: organization?.id ?? null, loading };
}
