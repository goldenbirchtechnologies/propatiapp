import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { loadTenantFinance } from '@/lib/tenant-payments-server';
import { isPayableInvoice } from '@/lib/tenant-payments';

// A failed query must never look like a settled balance or an empty account.
async function readSection<T>(name: string, query: PromiseLike<T>) {
  try {
    return await query;
  } catch (error) {
    console.error(`[tenant/overview] Failed to load ${name}`, error);
    return undefined;
  }
}

async function currentLease(tenantId: string, now: Date) {
  const agreement = await prisma.agreement.findFirst({
    where: {
      tenantId,
      type: { in: ['rental', 'share'] },
      status: 'fully_signed',
      startDate: { lte: now },
      endDate: { gte: now },
    },
    orderBy: { startDate: 'desc' },
    select: {
      id: true, startDate: true, endDate: true, rentAmount: true, rentPeriod: true, pdfUrl: true,
      country: { select: { currency: true } },
      listing: {
        select: {
          title: true, address: true,
          images: { orderBy: { isCover: 'desc' }, take: 1, select: { url: true } },
        },
      },
      rentSchedule: {
        where: { status: { in: ['upcoming', 'overdue'] }, paidAt: null },
        orderBy: { dueDate: 'asc' }, take: 1, select: { dueDate: true, amount: true },
      },
    },
  });
  if (!agreement?.startDate || !agreement.endDate) return null;
  const instalment = agreement.rentSchedule[0];
  const duration = agreement.endDate.getTime() - agreement.startDate.getTime();
  return {
    id: agreement.id,
    title: agreement.listing.title,
    address: agreement.listing.address,
    image: agreement.listing.images[0]?.url,
    pdfUrl: agreement.pdfUrl,
    start: agreement.startDate.toISOString(),
    end: agreement.endDate.toISOString(),
    elapsed: duration > 0 ? Math.round(100 * (now.getTime() - agreement.startDate.getTime()) / duration) : 0,
    rent: agreement.rentAmount == null ? null : Math.round(Number(agreement.rentAmount) * 100),
    period: agreement.rentPeriod,
    currency: agreement.country?.currency || 'NGN',
    instalment: instalment && { date: instalment.dueDate, amount: Math.round(Number(instalment.amount) * 100) },
  };
}

async function paymentOverview(tenantId: string, displayName: string) {
  // Use the payments page's reconciliation, including invoices settled via the gateway.
  const { invoices, payments } = await loadTenantFinance(tenantId, displayName);
  return {
    next: invoices.find(isPayableInvoice),
    recent: payments.slice(0, 5),
  };
}

export async function loadTenantOverview(tenantId: string, displayName: string) {
  const now = new Date();
  const open: Prisma.MaintenanceTicketWhereInput = { tenantId, status: { in: ['open', 'assigned', 'in_progress'] } };
  const [lease, finance, saved, applications, reservations, requests, tickets] = await Promise.all([
    readSection('agreement', currentLease(tenantId, now)),
    readSection('payments', paymentOverview(tenantId, displayName)),
    readSection('saved properties', prisma.savedListing.count({ where: { userId: tenantId } })),
    readSection('applications', prisma.application.count({ where: { tenantId } })),
    readSection('reservations', prisma.booking.count({ where: { guestId: tenantId, status: { not: 'cancelled' } } })),
    readSection('request count', prisma.maintenanceTicket.count({ where: open })),
    readSection('maintenance', prisma.maintenanceTicket.findMany({
      where: open,
      take: 3,
      orderBy: { updatedAt: 'desc' },
      select: { id: true, status: true, title: true, priority: true },
    })),
  ]);
  return { displayName, now, lease, finance, saved, applications, reservations, requests, tickets };
}

export type TenantOverview = Awaited<ReturnType<typeof loadTenantOverview>>;
