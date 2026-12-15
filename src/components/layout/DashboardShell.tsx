'use client'

import { useTranslations } from 'next-intl';
import React, { createContext, useContext } from 'react';
import TenantRailShell from './TenantRailShell';
import type { NavItem, NavSection } from '@/lib/navigation';
import { cn } from '@/lib/utils';

const DashboardShellContext = createContext(false);

interface DashboardShellProps {
  children: React.ReactNode;
  navigation: Array<NavItem | NavSection>;
  userRole?: string;
  userName?: string;
  userAvatar?: string;
  orgName?: string | null;
  shellLoading?: boolean;
  quickAction?: { href: string; label: string; icon?: React.ReactNode };
  hideGlobalSearch?: boolean;
}

export function DashboardSection({
  loading = false,
  error = null,
  skeleton,
  children,
  className,
  onRetry,
}: DashboardSectionProps) {
  const copyText = useTranslations();

  if (error) {
    return (
      <div className={cn('rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-center', className)} role="alert">
        <p className="text-destructive font-medium mb-1">{copyText('errors.unableToLoadThisSection')}</p>
        <p className="text-sm text-muted-foreground mb-3">{error.message}</p>
        {onRetry && <button onClick={onRetry} className="btn btn-secondary text-sm" style={{ padding: 'var(--space-sm) var(--space-lg)' }}>{copyText('common.retry')}</button>}
      </div>
    );
  }
  if (loading) {
    return <div aria-busy="true" aria-label={copyText('errors.loadingContent')} className={className}>{skeleton}</div>;
  }
  return <section className={className}>{children}</section>;
}

interface DashboardSectionProps {
  loading?: boolean;
  error?: Error | null;
  emptyMessage?: string;
  skeleton?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  onRetry?: () => void;
}

export function DashboardShell(props: DashboardShellProps) {
  const alreadyInsideShell = useContext(DashboardShellContext);
  if (alreadyInsideShell) return <>{props.children}</>;

  return (
    <DashboardShellContext.Provider value>
      <TenantRailShell {...props} hideGlobalSearch={props.hideGlobalSearch ?? false} />
    </DashboardShellContext.Provider>
  );
}

export default DashboardShell;
