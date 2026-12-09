import { NextResponse } from 'next/server';
import { prisma } from './prisma';
import { paystack } from './paystack';
import { isConfirmedPayment, jsonRecord } from './tenant-payments';
import { reconcilePaidInvoice } from './invoice-payment';
import { confirmPaystackPayment } from './confirm-paystack-payment';

export async function verifyStoredPayment(
  where: { id: string } | { reference: string },
  user: { id: string; role: string },
) {
  try {
    let payment = await prisma.transaction.findUnique({ where });
    if (!payment) return NextResponse.json({ error: 'Payment not found.' }, { status: 404 });
    if (![payment.payerId, payment.payeeId].includes(user.id) && user.role !== 'admin')
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (payment.status === 'refunded')
      return NextResponse.json({ error: 'This payment has been refunded.' }, { status: 409 });
    if (!isConfirmedPayment(payment.status)) {
      const reference = payment.reference || payment.paystackRef;
      if (!reference)
        return NextResponse.json(
          {
            error:
              'No gateway reference is available. Contact support with your payment reference.',
          },
          { status: 422 },
        );
      const result = await paystack.verifyTransaction(reference);
      const data = result.data;
      if (!result.status || !data)
        return NextResponse.json(
          { error: 'The payment provider could not confirm this payment. Please try again.' },
          { status: 502 },
        );
      // A successful API request is not a successful charge. Validate all money fields.
      if (
        data.reference !== reference ||
        !Number.isSafeInteger(data.amount) ||
        BigInt(data.amount) !== payment.amount ||
        data.currency !== (payment.currency || 'NGN')
      )
        return NextResponse.json(
          { error: 'The provider response does not match this payment. Contact support.' },
          { status: 409 },
        );
      const status = String(data.status);
      const gatewayData = { ...jsonRecord(payment.paystackData), ...jsonRecord(data) };
      if (status === 'success') {
        await confirmPaystackPayment({ ...data });
      } else if (['failed', 'abandoned'].includes(status)) {
        await prisma.transaction.updateMany({
          where: { id: payment.id, status: 'pending' },
          data: { status: 'failed', paystackData: gatewayData as never },
        });
      }
      payment = await prisma.transaction.findUnique({ where: { id: payment.id } });
      if (!payment) throw new Error('Payment unavailable after verification');
      if (!isConfirmedPayment(payment.status))
        return NextResponse.json(
          {
            success: false,
            retryable: payment.status === 'pending',
            status: payment.status,
            error:
              payment.status === 'failed'
                ? 'This payment was not completed. No receipt has been issued.'
                : 'Payment is still processing. Check again shortly; do not pay twice.',
          },
          { status: 409 },
        );
    }
    await reconcilePaidInvoice(payment.id);
    return NextResponse.json({
      success: true,
      status: payment.status,
      transaction: {
        id: payment.id,
        reference: payment.reference,
        status: payment.status,
        amount: payment.amount.toString(),
        currency: payment.currency,
        paidAt: payment.paidAt,
      },
    });
  } catch (error) {
    console.error('Payment verification failed', error);
    return NextResponse.json(
      {
        error:
          'Payment verification is currently unavailable. Please check again before making another payment.',
      },
      { status: 503 },
    );
  }
}
