import { prisma } from '@/lib/prisma';
import { getCurrentUserWithProfile } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import InvoiceRecords from './InvoiceRecords';

export default async function ManagedInvoices({ receipts = false }: { receipts?: boolean }) {
  const user = await getCurrentUserWithProfile();
  if (!user || user.role !== 'estate_manager') redirect('/dashboard');

  const memberships = await prisma.orgMember.findMany({
    where: { userId: user.id, status: 'active' },
    select: { orgId: true },
  });
  const orgIds = memberships.map((m) => m.orgId);

  const orgListings =
    orgIds.length > 0
      ? await prisma.orgListing.findMany({
          where: { orgId: { in: orgIds } },
          select: { listingId: true },
        })
      : [];
  const listingIds = orgListings.map((l) => l.listingId);

  const invoices =
    listingIds.length > 0
      ? await prisma.invoice.findMany({
          where: { listingId: { in: listingIds } },
          include: {
            listing: { select: { id: true, title: true, address: true } },
            tenant: { select: { id: true, fullName: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 300,
        })
      : [];

  const rows = invoices.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    type: inv.type,
    amount: Number(inv.amount),
    currency: inv.currency,
    status: inv.status,
    dueDate: inv.dueDate.toISOString(),
    paidAt: inv.paidAt?.toISOString() ?? null,
    createdAt: inv.createdAt.toISOString(),
    pdfUrl: inv.pdfUrl,
    listing: inv.listing,
    tenant: inv.tenant,
    agreementId: inv.agreementId,
  }));

  return (
    <ErrorBoundary>
      <InvoiceRecords rows={rows} receipts={receipts} />
    </ErrorBoundary>
  );
}
