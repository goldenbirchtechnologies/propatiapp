import { prisma } from '@/lib/prisma';
import {
  isConfirmedPayment,
  jsonRecord,
  linkedInvoiceId,
  paymentMethod,
  type TenantFinanceData,
} from './tenant-payments';

export async function loadTenantFinance(
  userId: string,
  tenantName: string,
): Promise<TenantFinanceData> {
  // Never turn a failed financial query into an apparent zero balance.
  const [payments, invoices] = await Promise.all([
    prisma.transaction.findMany({
      where: { payerId: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        listing: { select: { id: true, title: true, address: true } },
        payer: { select: { fullName: true } },
        payee: { select: { fullName: true } },
      },
    }),
    prisma.invoice.findMany({
      where: { tenantId: userId, status: { notIn: ['draft', 'cancelled'] } },
      orderBy: { dueDate: 'asc' },
      include: {
        listing: { select: { id: true, title: true, address: true } },
        landlord: { select: { fullName: true } },
      },
    }),
  ]);
  const records = payments.map((p) => {
    const providerDate = jsonRecord(p.paystackData).paid_at;
    const paidAt =
      p.paidAt?.toISOString() ??
      (isConfirmedPayment(p.status) &&
      typeof providerDate === 'string' &&
      Number.isFinite(Date.parse(providerDate))
        ? new Date(providerDate).toISOString()
        : null);
    return {
      id: p.id,
      reference: p.reference || p.paystackRef || p.id,
      hasGatewayReference: Boolean(p.reference || p.paystackRef),
      type: p.type,
      status: p.status,
      amountKobo: Number(p.amount),
      currency: p.currency || 'NGN',
      propertyId: p.listingId || '',
      property: p.listing?.title || 'Property payment',
      address: p.listing?.address || '',
      payer: p.payer.fullName,
      recipient: p.payee.fullName,
      description: p.description || '',
      method: paymentMethod(p.paystackData),
      createdAt: p.createdAt.toISOString(),
      paidAt,
      updatedAt: p.updatedAt.toISOString(),
      invoiceId: linkedInvoiceId(p.paystackData),
    };
  });
  return {
    payments: records,
    invoices: invoices.map((i) => {
      const linked = records.filter(
        (p) =>
          p.invoiceId === i.id &&
          p.amountKobo === Math.round(Number(i.amount) * 100) &&
          p.currency === i.currency,
      );
      const confirmed = linked.find((p) => isConfirmedPayment(p.status));
      return {
        id: i.id,
        reference: i.invoiceNumber,
        type: i.type,
        status: confirmed ? 'paid' : i.status,
        amountKobo: Math.round(Number(i.amount) * 100),
        currency: i.currency,
        propertyId: i.listingId || '',
        property: i.listing?.title || 'Tenancy invoice',
        address: i.listing?.address || '',
        recipient: i.landlord.fullName,
        dueDate: i.dueDate.toISOString(),
        createdAt: i.createdAt.toISOString(),
        paidAt: i.paidAt?.toISOString() ?? confirmed?.paidAt ?? null,
        pendingPaymentId: linked.find((p) => p.status === 'pending')?.id ?? null,
      };
    }),
    generatedAt: new Date().toISOString(),
    tenantName,
  };
}
