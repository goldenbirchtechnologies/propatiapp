import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import { isConfirmedPayment, linkedInvoiceId, jsonRecord } from './tenant-payments';

/** Re-entrant: provider callbacks and manual verification may arrive in either order. */
export async function reconcilePaidInvoice(
  transactionId: string,
  db: Pick<Prisma.TransactionClient, 'transaction' | 'invoice'> = prisma,
) {
  const payment = await db.transaction.findUnique({ where: { id: transactionId } });
  if (!payment || !isConfirmedPayment(payment.status)) return;
  const invoiceId = linkedInvoiceId(payment.paystackData);
  if (!invoiceId) return;
  const invoice = await db.invoice.findFirst({
    where: {
      id: invoiceId,
      tenantId: payment.payerId,
      landlordId: payment.payeeId,
      listingId: payment.listingId,
      currency: payment.currency || 'NGN',
    },
  });
  const fees = jsonRecord(jsonRecord(payment.paystackData).fees);
  const base =
    typeof fees.base === 'number' && fees.amount === Number(payment.amount)
      ? BigInt(fees.base)
      : payment.amount;
  if (!invoice || BigInt(Math.round(Number(invoice.amount) * 100)) !== base)
    throw new Error('Invoice payment does not match the issued invoice.');
  await db.invoice.updateMany({
    where: { id: invoiceId, status: { in: ['sent', 'overdue'] } },
    data: { status: 'paid', paidAt: payment.paidAt || new Date(), pdfUrl: null },
  });
}
