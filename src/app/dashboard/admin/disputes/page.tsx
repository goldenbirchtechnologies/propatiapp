import { getTranslations, getLocale } from 'next-intl/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import DashboardShell from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import Link from 'next/link';

export default async function AdminDisputesPage() {
  const copyText = await getTranslations();
  const regionTag = await getLocale() + '-NG';

  let disputes: Prisma.TransactionGetPayload<{ include: { listing: { select: { title: true } }; payer: { select: { fullName: true } }; payee: { select: { fullName: true } } } }>[] = [];
  try {
    disputes = await prisma.transaction.findMany({
      where: { confirmationStatus: 'disputed' },
      include: { listing: { select: { title: true } }, payer: { select: { fullName: true } }, payee: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  } catch (error) {
    console.error('AdminDisputesPage fetch failed', error);
  }

  return (
    <DashboardShell navigation={ADMIN_NAVIGATION}>

      <ErrorBoundary>

      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">{copyText('navigation.disputes')}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">Resolve transaction disputes.</p>
        {disputes.length === 0 ? (
          <p>No open disputes.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3">{copyText('common.transaction')}</th>
                  <th className="text-left p-3">Buyer</th>
                  <th className="text-left p-3">Seller</th>
                  <th className="text-left p-3">{copyText('common.created')}</th>
                  <th className="text-right p-3">{copyText('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {disputes.map((tx) => (
                  <tr key={tx.id} className="border-b">
                    <td className="p-3">{tx.listing?.title ?? tx.id}</td>
                    <td className="p-3">{tx.payer?.fullName ?? '—'}</td>
                    <td className="p-3">{tx.payee?.fullName ?? '—'}</td>
                    <td className="p-3">{new Date(tx.createdAt).toLocaleString(regionTag)}</td>
                    <td className="p-3 text-right">
                      <Link href={`/dashboard/admin/disputes/${tx.id}`} className="px-3 py-1.5 text-sm bg-primary text-on-primary rounded-lg">{copyText('common.review')}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    
      </ErrorBoundary>
</DashboardShell>
  );
}