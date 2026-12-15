import { getTranslations } from 'next-intl/server';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LanguageSetting } from '@/components/features/localization/locale-switcher';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';

export default async function AdminSettingsPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'admin') redirect(getRoleRedirectPath(user.role));

  const displayName = user.fullName || 'Admin';

  const [userCount, listingCount, orgCount, activeOrgCount] = await Promise.all([
    prisma.user.count(),
    prisma.listing.count(),
    prisma.organisation.count(),
    prisma.organisation.count({ where: { verified: true } }),
  ]);

  return (
    <DashboardShell navigation={ADMIN_NAVIGATION} userRole="admin" userName={displayName} userAvatar={user.avatarUrl || undefined}>

      <ErrorBoundary>
        <LanguageSetting />

      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight">{copyText('navigation.settings')}</h1>
          <p className="text-zinc-600 dark:text-zinc-400 mt-1">Configure platform settings and preferences.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">{copyText('workflow.users')}</p>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-2">{userCount.toLocaleString()}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">Total Listings</p>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-2">{listingCount.toLocaleString()}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">Organisations</p>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-2">{orgCount.toLocaleString()}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">Verified Orgs</p>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-2">{activeOrgCount.toLocaleString()}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { href: '/dashboard/admin/settings/global', title: 'Global Settings', body: 'Platform-wide defaults, limits and integration keys.' },
            { href: '/dashboard/admin/settings/rules', title: 'Rules & Compliance', body: 'Jurisdiction rules, compliance events and document templates.' },
            { href: '/dashboard/admin/settings/countries', title: 'Countries', body: 'Supported countries, jurisdictions and feature capabilities.' },
            { href: '/dashboard/admin/settings/mfa', title: 'MFA Settings', body: 'TOTP enrolment and recovery codes for your admin account.' },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-zinc-950 p-6 hover:border-[#006c49] transition-colors"
            >
              <p className="font-semibold text-zinc-900 dark:text-white">{item.title}</p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">{item.body}</p>
            </Link>
          ))}
        </div>
      </div>
    
      </ErrorBoundary>
</DashboardShell>
  );
}