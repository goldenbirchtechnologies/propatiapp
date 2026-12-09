import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { loadTenantFinance } from '@/lib/tenant-payments-server';
import { buildReceiptsPDF } from '@/lib/finance-pdf';
import { isConfirmedPayment } from '@/lib/tenant-payments';
import { z } from 'zod';

export async function POST(request: NextRequest) {
  const auth = await withAuth(request, ['tenant']);
  if (auth instanceof NextResponse) return auth;
  try {
    const { ids } = z
      .object({ ids: z.array(z.string().min(1)).min(1).max(25) })
      .parse(await request.json());
    const data = await loadTenantFinance(auth.user.id, auth.user.fullName);
    const receipts = data.payments.filter(
      (p) => ids.includes(p.id) && isConfirmedPayment(p.status),
    );
    if (receipts.length !== new Set(ids).size)
      return NextResponse.json({ error: 'One or more receipts are unavailable.' }, { status: 404 });
    const pdf = await buildReceiptsPDF(receipts);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="propatibox-receipts.pdf"',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError)
      return NextResponse.json({ error: 'Select between 1 and 25 receipts.' }, { status: 400 });
    console.error('Receipt bundle failed', error);
    return NextResponse.json(
      { error: 'Receipts could not be generated. Please try again.' },
      { status: 503 },
    );
  }
}
