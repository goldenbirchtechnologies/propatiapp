import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { paystack } from '@/lib/paystack';
import { collectionFees } from '@/lib/collection-fees';
import { effectivePlan } from '@/lib/billing';
import { getAppUrl } from '@/lib/urls';
import { jsonRecord } from '@/lib/tenant-payments';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // Serialize checkout creation across tabs. No amount or recipient comes from the browser.
        await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${id} FOR UPDATE`;
        const invoice = await tx.invoice.findFirst({
          where: { id, tenantId: auth.user.id },
          include: {
            listing: {
              select: {
                propertyId: true,
                spaceId: true,
                unit: { select: { organization: { select: { ownerId: true } } } },
              },
            },
          },
        });
        if (!invoice) return { error: 'Invoice not found.', status: 404 };
        if (!['sent', 'overdue'].includes(invoice.status))
          return { error: 'This invoice is no longer payable.', status: 409 };
        if (invoice.currency !== 'NGN')
          return {
            error:
              'Online checkout is available for NGN invoices. Contact your landlord for this currency.',
            status: 422,
          };
        const base = Math.round(Number(invoice.amount) * 100);
        if (!Number.isSafeInteger(base) || base <= 0)
          return { error: 'The invoice amount is invalid. Contact your landlord.', status: 422 };
        const existing = await tx.transaction.findFirst({
          where: {
            payerId: auth.user.id,
            status: { in: ['pending', 'in_escrow', 'commission_held', 'released'] },
            paystackData: { path: ['invoiceId'], equals: id },
          },
          orderBy: { createdAt: 'desc' },
        });
        if (existing) {
          const url = jsonRecord(existing.paystackData).authorizationUrl;
          if (existing.status === 'pending' && typeof url === 'string')
            return {
              authorizationUrl: url,
              reference: existing.reference,
              fees: jsonRecord(existing.paystackData).fees,
            };
          return {
            error:
              'A payment already exists for this invoice. Check its status before trying again.',
            status: 409,
          };
        }
        const reference = `PROPATI_INV_${randomBytes(12).toString('hex').toUpperCase()}`;
        const type = invoice.type === 'rent' ? 'rent' : 'service_charge';
        const billingOwner = invoice.listing?.unit?.organization?.ownerId ?? invoice.landlordId;
        const plan = invoice.type === 'service' ? await effectivePlan(billingOwner, tx) : null;
        const renewal =
          invoice.type === 'rent' &&
          !!invoice.agreementId &&
          !!(await tx.transaction.findFirst({
            where: {
              type: 'rent',
              status: { in: ['released', 'in_escrow'] },
              agreements: { some: { id: invoice.agreementId! } },
            },
          }));
        const fees = collectionFees(invoice.type === 'service' ? type : invoice.type, base, {
          plan: plan?.startsWith('ESTATE_') ? plan : undefined,
          renewal,
          vat: process.env.BILLING_VAT_ENABLED === 'true',
        });
        const { amount } = fees;
        const initialized = await paystack.initializePayment({
          email: auth.user.email,
          amount,
          reference,
          callback_url: `${getAppUrl()}/dashboard/tenant/payments/callback?reference=${reference}`,
          metadata: {
            invoiceId: id,
            invoiceNumber: invoice.invoiceNumber,
            userId: auth.user.id,
            type,
            collectionType: 'direct',
          },
          channels: ['card', 'bank', 'bank_transfer', 'ussd'],
        });
        if (!initialized.status || !initialized.data.authorization_url)
          throw new Error('Checkout could not be created. Please try again.');
        await tx.transaction.create({
          data: {
            reference,
            payerId: auth.user.id,
            payeeId: invoice.landlordId,
            listingId: invoice.listingId,
            propertyId: invoice.listing?.propertyId,
            spaceId: invoice.listing?.spaceId,
            type,
            status: 'pending',
            currency: invoice.currency,
            amount: BigInt(amount),
            platformFee: BigInt(fees.platformFee),
            agentCommission: 0,
            payeeAmount: BigInt(fees.payeeAmount),
            description: `Invoice ${invoice.invoiceNumber}`,
            paystackData: {
              fees,
              invoiceId: id,
              invoiceNumber: invoice.invoiceNumber,
              authorizationUrl: initialized.data.authorization_url,
            },
            ...(invoice.agreementId
              ? { agreements: { connect: { id: invoice.agreementId } } }
              : {}),
          },
        });
        return { authorizationUrl: initialized.data.authorization_url, reference, fees };
      },
      { maxWait: 10000, timeout: 20000 },
    );
    if ('error' in result)
      return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Invoice checkout failed', error);
    return NextResponse.json(
      {
        error:
          'Checkout is currently unavailable. Your invoice has not been marked as paid. Please try again.',
      },
      { status: 503 },
    );
  }
}
