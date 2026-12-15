import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { LANDLORD_NAVIGATION } from '@/lib/navigation';
import { prisma } from '@/lib/prisma';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Link from 'next/link';

export const metadata = {
  title: 'Agreements – Landlord',
  description: 'View and manage lease agreements for your properties.',
};

export default async function LandlordAgreementPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');

  const agreements = await prisma.agreement.findMany({
    where: { landlordId: user.id },
    include: {
      tenant: { select: { fullName: true } },
      listing: { select: { title: true, listingType: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  const statusBadgeVariant: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    draft: 'secondary',
    pending_signature: 'outline',
    active: 'default',
    expired: 'destructive',
    terminated: 'destructive',
  };

  return (
    <DashboardShell navigation={LANDLORD_NAVIGATION} userRole="landlord" userName={user.fullName} userAvatar={user.avatarUrl || undefined}>

      <ErrorBoundary>

      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight">Lease Agreements</h1>
          <p className="text-zinc-600 dark:text-zinc-400 mt-1">View and manage lease agreements for your properties.</p>
        </div>

        <div className="glass-card">
          <div className="px-6 py-5 border-b border-zinc-200 dark:border-white/[0.08]">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">{copyText('operations.allAgreements')}</h3>
          </div>
          <div className="p-6">
            {agreements.length === 0 ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400 py-6 text-center">
                No agreements yet. Agreements will appear here once tenants accept applications.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-zinc-600 dark:text-zinc-400 border-b">
                    <tr>
                      <th className="py-3 font-medium">{copyText('common.property')}</th>
                      <th className="py-3 font-medium">{copyText('navigation.tenant')}</th>
                      <th className="py-3 font-medium">{copyText('common.type')}</th>
                      <th className="py-3 font-medium">{copyText('navigation.rent')}</th>
                      <th className="py-3 font-medium">{copyText('common.period')}</th>
                      <th className="py-3 font-medium">{copyText('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agreements.map((agr) => (
                      <tr key={agr.id} className="border-b last:border-0">
                        <td className="py-3 font-medium"><Link className="text-primary underline" href={'/dashboard/landlord/agreements/'+agr.id+'/sign'}>{agr.listing.title}</Link></td>
                        <td className="py-3">{agr.tenant.fullName}</td>
                        <td className="py-3 capitalize">{agr.listing.listingType.replace('_', ' ')}</td>
                        <td className="py-3 font-mono">
                          {agr.rentAmount ? `₦${Number(agr.rentAmount).toLocaleString()}` : '—'}
                        </td>
                        <td className="py-3 text-zinc-600 dark:text-zinc-400">
                          {agr.startDate ? new Date(agr.startDate).toLocaleDateString('en-NG') : '—'} → {agr.endDate ? new Date(agr.endDate).toLocaleDateString('en-NG') : '—'}
                        </td>
                        <td className="py-3">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${statusBadgeVariant[agr.status] || 'bg-muted text-zinc-600 dark:text-zinc-400'}`}>
                            {agr.status.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    
      </ErrorBoundary>
</DashboardShell>
  );
}
