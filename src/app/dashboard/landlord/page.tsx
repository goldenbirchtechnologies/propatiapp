import { getTranslations } from 'next-intl/server';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getPortfolio } from './_portfolio/data';
import { monthlyReceipts, openStatuses, revenueWindow } from './_portfolio/model';
import LandlordDashboardClient from './LandlordDashboardClient';

export async function generateMetadata() {
  const copyText = await getTranslations();
  return {
    title: copyText('navigation.dashboard'),
    description: copyText('overview.overviewOfYourPropertiesApplicationsAndRevenue'),
  };
}

export default async function LandlordDashboardPage() {
  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'landlord') redirect(getRoleRedirectPath(user.role));

  const copyText = await getTranslations();
  const now = new Date();
  const months = revenueWindow(now);
  const payee = { payeeId: user.id, currency: 'NGN' };
  const ticketsWhere = {
    OR: [{ listing: { ownerId: user.id } }, { space: { property: { ownerId: user.id } } }],
    status: { in: [...openStatuses] },
  };
  const [assets, applications, maintenance, receipts, pending, tickets, tenancies] = await Promise.all([
    getPortfolio(user.id),
    prisma.application.count({ where: { landlordId: user.id, status: 'pending' } }),
    prisma.maintenanceTicket.count({ where: ticketsWhere }),
    prisma.transaction.findMany({
      where: {
        ...payee,
        status: 'released',
        OR: [
          { paidAt: { gte: months[0].start, lte: now } },
          { paidAt: null, createdAt: { gte: months[0].start, lte: now } },
        ],
      },
      select: { amount: true, paidAt: true, createdAt: true },
    }),
    prisma.transaction.count({ where: { ...payee, status: 'pending' } }),
    prisma.maintenanceTicket.findMany({
      where: ticketsWhere,
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        createdAt: true,
        space: { select: { identifier: true, property: { select: { name: true } } } },
        listing: { select: { title: true } },
      },
    }),
    prisma.agreement.findMany({
      where: { listing: { ownerId: user.id } },
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        tenant: { select: { fullName: true } },
        listing: { select: { title: true } },
        status: true,
        createdAt: true,
      },
    }),
  ]);
  return (
    <LandlordDashboardClient
      name={user.fullName || 'Landlord'}
      today={now.toISOString()}
      assets={assets}
      applications={applications}
      maintenance={maintenance}
      pending={pending}
      months={monthlyReceipts(months, receipts)}
      tickets={tickets.map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        at: t.createdAt.toISOString(),
        detail: t.space
          ? `${t.space.property.name} · ${t.space.identifier}`
          : t.listing?.title || t.priority,
      }))}
      tenancies={tenancies.map((t) => ({
        id: t.id,
        title: t.tenant?.fullName || copyText('navigation.tenant'),
        detail: t.listing?.title || copyText('common.agreement'),
        status: t.status,
        at: t.createdAt.toISOString(),
      }))}
    />
  );
}
