import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { loadTenantFinance } from '@/lib/tenant-payments-server';
import { buildReceiptsPDF } from '@/lib/finance-pdf';
import { isConfirmedPayment } from '@/lib/tenant-payments';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    const payment = await prisma.transaction.findUnique({ where: { id } });
    if (!payment) return NextResponse.json({ error: 'Payment not found.' }, { status: 404 });
    if (![payment.payerId, payment.payeeId].includes(auth.user.id) && auth.user.role !== 'admin')
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    if (!isConfirmedPayment(payment.status))
      return NextResponse.json(
        { error: 'A receipt is available only after payment confirmation.' },
        { status: 409 },
      );
    const data = await loadTenantFinance(payment.payerId, '');
    const receipt = data.payments.find((row) => row.id === id);
    if (!receipt) return NextResponse.json({ error: 'Receipt unavailable.' }, { status: 404 });
    const pdf = await buildReceiptsPDF([receipt]);
    const disposition = request.nextUrl.searchParams.get('view') === '1' ? 'inline' : 'attachment';
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${disposition}; filename="receipt-${id.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Receipt generation failed', error);
    return NextResponse.json(
      { error: 'Your receipt could not be generated. Please try again.' },
      { status: 503 },
    );
  }
}
