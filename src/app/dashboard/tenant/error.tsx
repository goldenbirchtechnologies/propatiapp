'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { TENANT_NAVIGATION } from '@/lib/navigation';
import TenantRailShell from '@/components/layout/TenantRailShell';

export default function TenantError({ reset }: { reset: () => void }) {
  const copyText = useTranslations();

  return (
    <TenantRailShell userRole="tenant" navigation={TENANT_NAVIGATION} hideOnboardingOverlay>
      <section
        role="alert"
        className="mx-auto max-w-lg rounded-2xl border border-border bg-card p-8 text-center"
      >
        <h1>We couldn’t load this page</h1>
        <p className="my-4 text-sm text-muted-foreground">Try again or return to your dashboard.</p>
        <div className="flex flex-wrap items-center justify-center gap-4 text-sm font-semibold">
          <button
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-primary-foreground"
            onClick={reset}
          >
            <RefreshCw size={16} />
            {copyText('common.tryAgain')}
          </button>
          <Link href="/dashboard/tenant" className="text-primary hover:underline">
            {copyText('navigation.dashboard')}
          </Link>
        </div>
      </section>
    </TenantRailShell>
  );
}
