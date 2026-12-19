'use client';

import { createContext, useContext, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { saveEstateSelection } from '@/app/dashboard/workspaces/actions';
import { workspacePath } from '@/lib/workspace-selection';
import type { Organization } from '@/lib/api';

interface ActiveOrganizationContextValue {
  organization: Organization | null;
  organizations: Organization[];
  loading: boolean;
  setOrganization: (org: Organization | null) => void;
  refetch: () => void;
}

const ActiveOrganizationContext = createContext<ActiveOrganizationContextValue | undefined>(undefined);

export function ActiveOrganizationProvider({
  children, accountId, initialOrganizations, initialOrganization,
}: {
  children: ReactNode;
  accountId: string;
  initialOrganizations: Organization[];
  initialOrganization: Organization | null;
}) {
  const router = useRouter();
  const t = useTranslations('workspaces');
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function refetch() {
    startTransition(() => router.refresh());
  }

  function setOrganization(next: Organization | null) {
    if (pending || !next || !initialOrganizations.some(item => item.id === next.id)) return;
    // An edit to the current organisation refreshes its server copy, never trusts a client name or plan.
    if (next.id === initialOrganization?.id) return refetch();
    setFailed(false);
    startTransition(async () => {
      try {
        // Setting the cookie in the server action re-renders the layout and refreshes its grants.
        if (!await saveEstateSelection(accountId, next.id)) setFailed(true);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <ActiveOrganizationContext.Provider value={{
      organization: initialOrganization, organizations: initialOrganizations, loading: pending,
      setOrganization, refetch,
    }}>
      {failed && <div role="alert" className="fixed inset-x-4 top-3 z-[100] mx-auto max-w-lg rounded-lg border border-destructive bg-background p-4 text-sm">
        {t('unavailable')} <a href={workspacePath} className="underline">{t('switch')}</a>
      </div>}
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
