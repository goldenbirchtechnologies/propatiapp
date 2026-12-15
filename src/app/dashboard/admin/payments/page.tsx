import { getTranslations } from 'next-intl/server';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { formatCurrency, parseKoboToNaira } from '@/lib/utils';
import { ADMIN_NAVIGATION } from '@/lib/navigation';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import Link from 'next/link';

export default async function AdminPaymentsPage() {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'admin') redirect(getRoleRedirectPath(user.role));

  const displayName = user.fullName || 'Admin';

  const [totalTransactions, recentTransactions, pendingTxns] = await Promise.all([
    prisma.transaction.count(),
    prisma.transaction.findMany({
      take: 15,
      orderBy: { createdAt: 'desc' },
      include: {
        listing: { select: { title: true } },
        payer: { select: { fullName: true } },
        payee: { select: { fullName: true } },
      },
    }),
    prisma.transaction.count({ where: { status: 'pending' } }),
  ]);

  return (
    <DashboardShell navigation={ADMIN_NAVIGATION} userRole="admin" userName={displayName} userAvatar={user.avatarUrl || undefined}>

      <ErrorBoundary>

      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight">{copyText('navigation.payments')}</h1>
          <p className="text-zinc-600 dark:text-zinc-400 mt-1">Monitor payment, rent, and agreement activity across the platform.</p>
          <Link href="/dashboard/admin/disbursements" className="mt-3 inline-flex rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800">Review landlord disbursements</Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">Total Transactions</p>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-2">{totalTransactions.toLocaleString()}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">{copyText('common.pending')}</p>
            <p className="text-2xl font-bold text-amber-600 mt-2">{pendingTxns.toLocaleString()}</p>
          </div>
          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950 p-6 ">
            <p className="text-zinc-600 dark:text-zinc-400 text-sm">Recent Volume</p>
            <p className="text-2xl font-bold text-zinc-900 dark:text-white mt-2">
              {formatCurrency(Number(recentTransactions.reduce((sum, t) => sum + Number(t.amount), 0)))}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-white dark:bg-zinc-950  overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-white/[0.08]">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">{copyText('workspace.recentTransactions')}</h2>
          </div>
          {recentTransactions.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-zinc-600 dark:text-zinc-400">No payment data yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-white/[0.08] text-left text-zinc-600 dark:text-zinc-400">
                    <th className="p-3 font-medium">{copyText('common.reference')}</th>
                    <th className="p-3 font-medium">{copyText('common.listing')}</th>
                    <th className="p-3 font-medium">{copyText('common.payer')}</th>
                    <th className="p-3 font-medium">{copyText('operations.payee')}</th>
                    <th className="p-3 font-medium text-right">{copyText('common.amount')}</th>
                    <th className="p-3 font-medium">{copyText('common.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTransactions.map((tx) => (
                    <tr key={tx.id} className="border-b border-zinc-200 dark:border-white/[0.08] last:border-0 hover:bg-zinc-100 dark:hover:bg-white dark:bg-zinc-900/50">
                      <td className="p-3 text-zinc-900 dark:text-white font-mono text-xs">{tx.reference ?? tx.id}</td>
                      <td className="p-3 text-zinc-900 dark:text-white">{tx.listing?.title ?? '—'}</td>
                      <td className="p-3 text-zinc-900 dark:text-white">{tx.payer?.fullName ?? '—'}</td>
                      <td className="p-3 text-zinc-900 dark:text-white">{tx.payee?.fullName ?? '—'}</td>
                      <td className="p-3 text-right">{formatCurrency(Number(tx.amount))}</td>
                      <td className="p-3">
                        <span className="inline-flex items-center rounded-full px-2 py-1 text-xs font-medium bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white">
                          {tx.status.replace(/_/g, ' ')}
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
    
      </ErrorBoundary>
</DashboardShell>
  );
}
