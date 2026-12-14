import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { prisma } from '@/lib/prisma';
import { localDay } from '@/lib/tenant-payments';
import RevenueForecastClient from './RevenueForecastClient';

export const metadata = { title: 'Revenue forecast – Landlord' };
export default async function LandlordRevenueForecastPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');
  const now = new Date();
  const today = localDay(now.toISOString());
  const year = today.slice(0, 4);
  const [transactions, listings] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        payeeId: user.id,
        status: 'released',
        createdAt: { gte: new Date(year + '-01-01T00:00:00+01:00'), lte: now },
      },
      select: { amount: true, createdAt: true },
    }),
    prisma.listing.count({ where: { ownerId: user.id } }),
  ]);
  const monthly = Array<number>(Number(today.slice(5, 7))).fill(0);
  for (const t of transactions) {
    const month = Number(localDay(t.createdAt.toISOString()).slice(5, 7));
    monthly[month - 1] += Number(t.amount);
  }
  return (
    <ErrorBoundary>
      <RevenueForecastClient
        today={today}
        monthly={monthly.map((n) => n / 100)}
        listings={listings}
        transactions={transactions.length}
      />
    </ErrorBoundary>
  );
}
