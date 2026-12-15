'use client';

import { useTranslations } from 'next-intl';
import TenantRailShell from '@/components/layout/TenantRailShell';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import Link from 'next/link';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function MaintenanceTicketError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const copyText = useTranslations();

  return (
    <TenantRailShell userRole="tenant" navigation={TENANT_NAVIGATION} hideOnboardingOverlay>
      <div
        role="alert"
        className="mx-auto max-w-xl rounded-xl border border-red-200 bg-white p-6 dark:border-red-900 dark:bg-zinc-900"
      >
        <AlertCircle aria-hidden="true" className="h-7 w-7 text-red-700 dark:text-red-300" />
        <h1 className="mt-4 text-xl font-semibold text-zinc-950 dark:text-white">
          Request could not be loaded
        </h1>
        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">
          Try again or return to your maintenance requests.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={reset}>{copyText('common.retry')}</Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/tenant/maintenance">All requests</Link>
          </Button>
        </div>
      </div>
    </TenantRailShell>
  );
}
