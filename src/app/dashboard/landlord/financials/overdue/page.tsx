import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { prisma } from '@/lib/prisma';
import { localDay } from '@/lib/tenant-payments';
import Arrears from './Arrears';

export const metadata = {
  title: 'Arrears – Landlord',
  description: 'Track overdue rent and outstanding invoices.',
};

export default async function LandlordOverduePaymentsPage() {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'landlord') redirect('/dashboard');
  const agreement = {
    select: {
      tenant: { select: { fullName: true, email:true, id: true } },
      listing: { select: { title: true } },
    },
  };
  const [rent, invoices] = await Promise.all([
    prisma.rentSchedule.findMany({
      where: { agreement: { landlordId: user.id }, status: 'overdue' },
      select: { id: true, amount: true, dueDate: true, reminderSent: true, agreement },
    }),
    prisma.invoice.findMany({
      where: { landlordId: user.id, agreement: { landlordId: user.id }, status: 'overdue' },
      select: { id: true, amount: true, dueDate: true, agreement },
    }),
  ]);
  const today = Date.parse(localDay(new Date().toISOString()));
  const rows = [
    ...rent.map((r) => ({ ...r, kind: 'Rent', reminded: r.reminderSent > 0 })),
    ...invoices.map((i) => ({
      ...i,
      kind: 'Invoice',
      dueDate: localDay(i.dueDate.toISOString()),
      reminded: null,
    })),
  ]
    .flatMap((row) =>
      row.agreement
        ? [
            {
              id: row.id,
              kind: row.kind,
              amount: Number(row.amount),
              dueDate: row.dueDate,
              days: Math.max(0, Math.round((today - Date.parse(row.dueDate)) / 86400000)),
              reminded: row.reminded,
              tenantId: row.agreement.tenant.id,
              email: row.agreement.tenant.email,
              tenant: row.agreement.tenant.fullName,
              property: row.agreement.listing.title,
            },
          ]
        : [],
    )
    .sort((a, b) => b.days - a.days);
  return (
    <ErrorBoundary>
      <Arrears rows={rows} />
    </ErrorBoundary>
  );
}
